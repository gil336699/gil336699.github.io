// Turns an STL file into a small 3D model for a work sheet:
//   npm run model -- <file.stl> content/work/<slug>/<name>.glb [--triangles 200000]
// It reads the STL in millimetres with Z up, as slicers and CAD apps write it, and writes a binary glTF (GLB) in
// metres with Y up, as glTF expects. On the way it welds the triangles into one surface, shades it smooth (sharp
// edges stay sharp), simplifies it to about --triangles, and compresses it (meshopt), which makes a printable model
// 18 to 45 times smaller: 14 to 48 MB STL files come out at 0.75 to 1.05 MB. The model's real size goes into the file, so the work page can show its dimensions
// without running any script.
import { readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Document, Logger, NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { center, meshopt, simplify, weld } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { MAX_MODEL_BYTES, glbJson, modelSize } from '../src/lib/models.ts'

/** Enough triangles that a print's surface texture still reads in the ink drawing, at about 1 MB. */
export const DEFAULT_TRIANGLES = 200_000

/** Reads a binary or text STL. Returns the corners of every triangle in a row, in the file's own units (mm). */
export function readStl(data) {
  const bytes = new Uint8Array(data)
  if (bytes.byteLength >= 84) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const count = view.getUint32(80, true)
    if (84 + count * 50 === bytes.byteLength) {
      const out = new Float32Array(count * 9)
      for (let t = 0; t < count; t++) {
        const at = 84 + t * 50 + 12 // skip the facet normal; it is worked out again from the corners
        for (let k = 0; k < 9; k++) out[t * 9 + k] = view.getFloat32(at + k * 4, true)
      }
      return out
    }
  }
  const text = new TextDecoder().decode(bytes)
  if (!/^\s*solid/.test(text)) throw new Error('is not an STL file')
  const values = []
  for (const m of text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) values.push(Number(m[1]), Number(m[2]), Number(m[3]))
  if (!values.length || values.length % 9 || values.some((v) => !Number.isFinite(v))) throw new Error('is a damaged STL file')
  return new Float32Array(values)
}

/** Width, depth and height (x, y, z of the STL) in millimetres, to 0.1 mm. */
export function sizeOf(positions) {
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < positions.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      const v = positions[i + a]
      if (v < lo[a]) lo[a] = v
      if (v > hi[a]) hi[a] = v
    }
  }
  return hi.map((h, a) => Math.round((h - lo[a]) * 10) / 10)
}

/** From an STL's millimetres with Z up to glTF's metres with Y up. The STL's front (-y) faces glTF's +z. */
export function toGltfAxes(positions) {
  const out = new Float32Array(positions.length)
  for (let i = 0; i < positions.length; i += 3) {
    out[i] = positions[i] / 1000
    out[i + 1] = positions[i + 2] / 1000
    out[i + 2] = -positions[i + 1] / 1000
  }
  return out
}

/**
 * Edges that fold more than this stay sharp, as with Blender's Smooth by Angle; gentler folds shade smooth. A print's
 * bed edge folds 90°. Blender starts at 30°, but grown tubes fold up to 45° between their facets (the lily pad tray's
 * ribs: 5 % of edges fold more than 30°, 0.2 % more than 60°), and splitting them made the ribs faceted and the model
 * 3.5 MB.
 */
export const CREASE_DEGREES = 60

/**
 * Smooth normals, like Blender's Shade Smooth with Smooth by Angle. Each corner's normal is the area-weighted average
 * of the faces round its point that turn less than CREASE_DEGREES from its own face, so curves shade as one surface
 * while a sharp edge, such as the bed edge of a tray, keeps a crisp light and dark side. They are worked out on the
 * full-detail surface, before it is simplified, so the clay look shades the print's real curves instead of the
 * simplified mesh's patchwork. The corners come out one per face; the weld after this joins those that match again.
 */
function smoothNormals(creaseDegrees = CREASE_DEGREES) {
  const crease = Math.cos((creaseDegrees * Math.PI) / 180)
  return (doc) => {
    const buffer = doc.getRoot().listBuffers()[0]
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        const oldPosition = prim.getAttribute('POSITION')
        const oldIndex = prim.getIndices()
        if (!oldPosition || !oldIndex) continue
        const p = oldPosition.getArray()
        const index = oldIndex.getArray()
        const faces = index.length / 3
        const points = p.length / 3

        // each face's normal (its length is twice the face's area, so bigger faces count for more) and its direction
        const area = new Float64Array(faces * 3)
        const facing = new Float64Array(faces * 3)
        for (let t = 0; t < faces; t++) {
          const a = index[t * 3] * 3
          const b = index[t * 3 + 1] * 3
          const c = index[t * 3 + 2] * 3
          const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2]
          const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]
          const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
          const len = Math.hypot(nx, ny, nz)
          area.set([nx, ny, nz], t * 3)
          if (len > 0) facing.set([nx / len, ny / len, nz / len], t * 3)
        }

        // the faces round each point, in a fixed order, so corners that sum the same faces get the same normal
        const first = new Uint32Array(points + 1)
        for (let c = 0; c < index.length; c++) first[index[c] + 1]++
        for (let v = 0; v < points; v++) first[v + 1] += first[v]
        const next = first.slice(0, points)
        const round = new Uint32Array(index.length)
        for (let c = 0; c < index.length; c++) round[next[index[c]]++] = Math.floor(c / 3)

        const position = new Float32Array(index.length * 3)
        const normal = new Float32Array(index.length * 3)
        for (let c = 0; c < index.length; c++) {
          const v = index[c]
          const t = Math.floor(c / 3)
          const fx = facing[t * 3], fy = facing[t * 3 + 1], fz = facing[t * 3 + 2]
          const flat = fx === 0 && fy === 0 && fz === 0 // a face with no area takes all its neighbours
          let x = 0, y = 0, z = 0
          for (let k = first[v]; k < first[v + 1]; k++) {
            const f = round[k] * 3
            if (!flat && fx * facing[f] + fy * facing[f + 1] + fz * facing[f + 2] < crease) continue
            x += area[f]
            y += area[f + 1]
            z += area[f + 2]
          }
          const len = Math.hypot(x, y, z) || 1
          normal.set([x / len, y / len, z / len], c * 3)
          position.set([p[v * 3], p[v * 3 + 1], p[v * 3 + 2]], c * 3)
        }
        prim.setIndices(null)
        prim.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(position).setBuffer(buffer))
        prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(normal).setBuffer(buffer))
        oldPosition.dispose()
        oldIndex.dispose()
      }
    }
  }
}

function countTriangles(doc) {
  let n = 0
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const index = prim.getIndices()
      n += (index ? index.getCount() : (prim.getAttribute('POSITION')?.getCount() ?? 0)) / 3
    }
  }
  return n
}

/** Makes the GLB. Returns its bytes with the size in mm and the triangle counts before and after. */
export async function makeModel(stl, { name = 'model', triangles = DEFAULT_TRIANGLES } = {}) {
  const corners = readStl(stl)
  const trianglesIn = corners.length / 9
  if (!trianglesIn) throw new Error('has no triangles')
  const sizeMm = sizeOf(corners)
  await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])

  const doc = new Document().setLogger(new Logger(Logger.Verbosity.WARN))
  const buffer = doc.createBuffer()
  const position = doc.createAccessor().setType('VEC3').setArray(toGltfAxes(corners)).setBuffer(buffer)
  const mesh = doc.createMesh(name).addPrimitive(doc.createPrimitive().setAttribute('POSITION', position))
  const scene = doc.createScene(name).addChild(doc.createNode(name).setMesh(mesh))
  // Read back by src/lib/models.ts for the work page's title block.
  scene.setExtras({ sizeMm, madeWith: 'npm run model' })
  doc.getRoot().setDefaultScene(scene)

  const steps = [weld(), smoothNormals(), weld()]
  if (trianglesIn > triangles) {
    steps.push(simplify({ simplifier: MeshoptSimplifier, ratio: triangles / trianglesIn, error: 0.001 }))
  }
  steps.push(center({ pivot: 'below' }), meshopt({ encoder: MeshoptEncoder, level: 'high' }))
  await doc.transform(...steps)
  const trianglesOut = countTriangles(doc)

  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
  const glb = await io.writeBinary(doc)
  return { glb, sizeMm, trianglesIn, trianglesOut }
}

async function main(argv) {
  const args = argv.filter((a) => !a.startsWith('--'))
  const t = argv.indexOf('--triangles')
  const triangles = t >= 0 ? Number(argv[t + 1]) : DEFAULT_TRIANGLES
  if (t >= 0) args.splice(args.indexOf(argv[t + 1]), 1)
  const [input, output] = args
  if (!input || !output || !/\.glb$/i.test(output) || !(triangles > 0)) {
    console.error('Usage: npm run model -- <file.stl> content/work/<slug>/<name>.glb [--triangles 200000]')
    process.exit(1)
  }
  let made
  try {
    made = await makeModel(readFileSync(input), { name: basename(output, '.glb'), triangles })
  } catch (e) {
    console.error(`${input} ${e.message}`)
    process.exit(1)
  }
  const { glb, sizeMm, trianglesIn, trianglesOut } = made
  // the same checks the build runs, so a model that is made here is a model the site takes
  if (!modelSize(glbJson(glb))) throw new Error('the size did not make it into the model')
  writeFileSync(output, glb)
  const kb = (n) => `${Math.round(n / 1000).toLocaleString('en-US')} KB`
  console.log(`${output}: ${trianglesIn.toLocaleString('en-US')} triangles in, ${trianglesOut.toLocaleString('en-US')} out, ${kb(glb.byteLength)}`)
  console.log(`Size: ${sizeMm.join(' x ')} mm (width x depth x height)`)
  if (glb.byteLength > MAX_MODEL_BYTES) {
    console.log(`That is over the site's ${kb(MAX_MODEL_BYTES)}. Run it again with --triangles ${Math.floor(trianglesOut * 0.6)}.`)
  } else {
    console.log(`Add this line to the sheet's index.md: model: ./${basename(output)}`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2))
