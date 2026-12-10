// Turns an STL or OBJ file into a small 3D model for a work sheet:
//   npm run model -- <file.stl or file.obj> content/work/<slug>/<name>.glb [--triangles 200000] [--error 0.001]
//     [--crease 60] [--skip <OBJ materials, comma separated>] [--colours <colours.json>] [--labels <labels.json>]
//     [--layers <layers.json>] [--names <names.json>]
// An OBJ (such as a 3D Slicer export) keeps its parts and their colours from the .mtl file beside it, each part as its
// own piece of the model, so the viewer can show them in colour. Its millimetres are read like an STL's. A colours
// file, {"material": "#rrggbb"}, gives parts colours of your own, such as one family of colours for each lobe of a brain.
// A labels file, {"Frontal lobe": ["material", ...]}, names groups of parts, which the viewer labels with leader lines.
// It reads the STL in millimetres with Z up, as slicers and CAD apps write it, and writes a binary glTF (GLB) in
// metres with Y up, as glTF expects. On the way it welds the triangles into one surface, shades it smooth (sharp
// edges stay sharp), simplifies it to about --triangles, and compresses it (meshopt), which makes a printable model
// 18 to 45 times smaller: 14 to 48 MB STL files come out at 0.75 to 1.05 MB. The model's real size goes into the
// file, so the work page can show its dimensions without running any script.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Document, Logger, NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { center, meshopt, simplify, weld } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { MAX_MODEL_BYTES, glbJson, modelSize } from '../src/lib/models.ts'

/**
 * How far simplifying may move the surface, as a share of the model's size. A print's surface keeps its texture at
 * 0.001; a scan's stepped surface (a 3D Slicer export) needs more before it gets down to the triangles asked for.
 */
export const DEFAULT_ERROR = 0.001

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

/**
 * Reads a Wavefront OBJ: its points, and its faces in groups by material (usemtl), split into triangles. Returns the
 * corners of every triangle of each group in a row, like readStl, with the group's material name, and the material
 * file it names (mtllib), if any.
 */
export function readObj(text) {
  const points = []
  const groups = new Map()
  let corners = null
  const use = (material) => {
    if (!groups.has(material)) groups.set(material, [])
    corners = groups.get(material)
  }
  let mtllib = null
  for (let at = 0; at < text.length; ) {
    let end = text.indexOf('\n', at)
    if (end < 0) end = text.length
    const line = text.slice(at, end).trim()
    at = end + 1
    if (line.startsWith('v ')) {
      const [, x, y, z] = line.split(/\s+/)
      points.push(Number(x), Number(y), Number(z))
    } else if (line.startsWith('f ')) {
      if (!corners) use('')
      // each corner is point/texture/normal; only the point counts, from 1, or from the end if negative
      const ids = line.slice(2).trim().split(/\s+/).map((c) => {
        const n = parseInt(c, 10)
        return n < 0 ? points.length / 3 + n : n - 1
      })
      for (let k = 1; k + 1 < ids.length; k++) corners.push(ids[0], ids[k], ids[k + 1])
    } else if (line.startsWith('usemtl ')) {
      use(line.slice(7).trim())
    } else if (line.startsWith('mtllib ')) {
      mtllib = line.slice(7).trim()
    }
  }
  const count = points.length / 3
  if (!count || points.some((v) => !Number.isFinite(v))) throw new Error('is a damaged OBJ file')
  const parts = []
  for (const [material, ids] of groups) {
    if (!ids.length) continue
    const out = new Float32Array(ids.length * 3)
    ids.forEach((id, c) => {
      if (!(id >= 0 && id < count)) throw new Error('is a damaged OBJ file')
      out[c * 3] = points[id * 3]
      out[c * 3 + 1] = points[id * 3 + 1]
      out[c * 3 + 2] = points[id * 3 + 2]
    })
    parts.push({ material, corners: out })
  }
  if (!parts.length) throw new Error('has no triangles')
  return { parts, mtllib }
}

/** The diffuse colour (Kd) of each material in a .mtl file, as sRGB numbers from 0 to 1. */
export function readMtl(text) {
  const colours = new Map()
  let name = null
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (line.startsWith('newmtl ')) name = line.slice(7).trim()
    else if (name !== null && line.startsWith('Kd ')) {
      const rgb = line.slice(3).trim().split(/\s+/).map(Number)
      if (rgb.length === 3 && rgb.every((v) => Number.isFinite(v) && v >= 0)) colours.set(name, rgb)
    }
  }
  return colours
}

/**
 * Some exporters write each colour dimmed by the lighting (3D Slicer's OBJ files store them at a third), so the
 * colours are scaled together until the brightest channel is full. Returns the scale.
 */
export function colourScale(colours) {
  const top = Math.max(0, ...[...colours.values()].flat())
  return top > 0 && top < 1 ? 1 / top : 1
}

/** Width, depth and height (x, y, z of the STL) in millimetres, to 0.1 mm. */
export function sizeOf(...partsCorners) {
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (const positions of partsCorners) for (let i = 0; i < positions.length; i += 3) {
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

/** An sRGB channel (0 to 1) as the linear value glTF colours are written in. */
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)

/** Makes the GLB from an STL. Returns its bytes with the size in mm and the triangle counts before and after. */
export async function makeModel(stl, options = {}) {
  return buildModel([{ corners: readStl(stl) }], options)
}

/**
 * Makes the GLB from an OBJ and its .mtl text (or null): one piece for each material, in that material's colour,
 * the colours scaled by colourScale. Returns what makeModel does, and the scale.
 */
/** Reads a colours file, {"material": "#rrggbb"}, as sRGB numbers from 0 to 1. */
export function readColours(text) {
  let json
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error('is not a JSON file')
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error('should list "material": "#rrggbb" pairs')
  const colours = new Map()
  for (const [name, hex] of Object.entries(json)) {
    const m = typeof hex === 'string' ? /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex) : null
    if (!m) throw new Error(`gives "${name}" the colour ${JSON.stringify(hex)}; write it as "#rrggbb"`)
    colours.set(name, [m[1], m[2], m[3]].map((h) => parseInt(h, 16) / 255))
  }
  return colours
}

/** Reads a labels file, {"label": ["material", ...]}, as a Map from each label to its materials. */
export function readLabels(text) {
  let json
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error('is not a JSON file')
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error('should list "label": ["material", ...] pairs')
  const labels = new Map()
  for (const [text, materials] of Object.entries(json)) {
    if (!text.trim() || !Array.isArray(materials) || !materials.length || !materials.every((m) => typeof m === 'string')) {
      throw new Error(`gives "${text}" ${JSON.stringify(materials)}; give each label a list of materials`)
    }
    labels.set(text.trim(), materials)
  }
  return labels
}

/**
 * Reads a layers file, {"layer": ["material", ...]}, outside first, as a Map from each layer to its materials. A
 * visitor peels the model a layer at a time (board V-11, A): each layer shows its own parts and every deeper one.
 */
export function readLayers(text) {
  const layers = readLabels(text)
  if (layers.size < 2) throw new Error('should name two layers or more, outside first')
  return layers
}

export async function makeObjModel(obj, mtl, { skip = [], colours: own, labels: named, layers: peeled, names: hover, ...options } = {}) {
  // parts that never show from outside, such as the ventricles inside the brain, can be left out by material
  const parts = readObj(obj).parts.filter((p) => !skip.includes(p.material))
  const colours = mtl ? readMtl(mtl) : new Map()
  const scale = colourScale(colours)
  const missing = own ? parts.filter((p) => !own.has(p.material)).map((p) => p.material) : []
  if (missing.length) throw new Error(`has parts the colours file doesn't name: ${missing.join(', ')}`)
  // each label as the numbers of its pieces, in the order the model keeps them (the viewer's part numbers less 1)
  const numbered = (list, what) =>
    list
      ? [...list].map(([text, materials]) => {
          const unknown = materials.filter((m) => !parts.some((p) => p.material === m))
          if (unknown.length) throw new Error(`has no parts called ${unknown.join(', ')} for the ${what} "${text}"`)
          return { text, parts: parts.flatMap((p, i) => (materials.includes(p.material) ? [i] : [])) }
        })
      : undefined
  const labels = numbered(named, 'label')
  // names shown only for the part under the cursor or a tap, never as a standing label: small areas whose long
  // names would crowd the column of labels
  const names = numbered(hover, 'name')
  // every part in exactly one layer, so each part is peeled at one step and never shown twice or lost
  let layers
  if (peeled) {
    const where = parts.map((p) => [...peeled].filter(([, materials]) => materials.includes(p.material)).map(([name]) => name))
    const none = parts.filter((_, i) => !where[i].length).map((p) => p.material)
    if (none.length) throw new Error(`has parts in no layer: ${none.join(', ')}`)
    const twice = parts.filter((_, i) => where[i].length > 1).map((p) => p.material)
    if (twice.length) throw new Error(`has parts in more than one layer: ${twice.join(', ')}`)
    for (const [name, materials] of peeled) {
      const unknown = materials.filter((m) => !parts.some((p) => p.material === m))
      if (unknown.length) throw new Error(`has no parts called ${unknown.join(', ')} for the layer "${name}"`)
    }
    layers = [...peeled].map(([name, materials]) => ({ name, parts: parts.flatMap((p, i) => (materials.includes(p.material) ? [i] : [])) }))
  }
  const made = await buildModel(
    parts.map((p) => ({ corners: p.corners, colour: own ? own.get(p.material) : colours.get(p.material)?.map((c) => Math.min(1, c * scale)) })),
    { ...options, labels, layers, names },
  )
  return { ...made, scale }
}

/** The most parts a model can have: the viewer numbers them 1 to 255. */
export const MAX_PARTS = 255

async function buildModel(parts, { name = 'model', triangles = DEFAULT_TRIANGLES, error = DEFAULT_ERROR, crease = CREASE_DEGREES, labels, layers, names } = {}) {
  const trianglesIn = parts.reduce((n, p) => n + p.corners.length / 9, 0)
  if (!trianglesIn) throw new Error('has no triangles')
  // the viewer tells parts apart by a number from 1 to 255 in one 8-bit channel
  if (parts.length > MAX_PARTS) throw new Error(`has ${String(parts.length)} parts; the viewer tells at most ${String(MAX_PARTS)} apart (join some, or leave some out with --skip)`)
  const sizeMm = sizeOf(...parts.map((p) => p.corners))
  await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])

  const doc = new Document().setLogger(new Logger(Logger.Verbosity.WARN))
  const buffer = doc.createBuffer()
  const mesh = doc.createMesh(name)
  // the Colour look shows parts apart, so a model with one coloured part draws in Lines and Clay alone
  const coloured = parts.filter((p) => p.colour).length > 1
  parts.forEach((part, i) => {
    const position = doc.createAccessor().setType('VEC3').setArray(toGltfAxes(part.corners)).setBuffer(buffer)
    const prim = doc.createPrimitive().setAttribute('POSITION', position)
    if (part.colour) {
      const [r, g, b] = part.colour.map(linear)
      prim.setMaterial(doc.createMaterial(`part ${String(i + 1)}`).setBaseColorFactor([r, g, b, 1]).setRoughnessFactor(1).setMetallicFactor(0))
    }
    mesh.addPrimitive(prim)
  })
  const scene = doc.createScene(name).addChild(doc.createNode(name).setMesh(mesh))
  // Read back by src/lib/models.ts for the work page's title block, and for the viewer's colour look.
  scene.setExtras({ sizeMm, madeWith: 'npm run model', ...(coloured ? { colours: true } : {}), ...(labels?.length ? { labels } : {}), ...(layers?.length ? { layers } : {}), ...(names?.length ? { names } : {}) })
  doc.getRoot().setDefaultScene(scene)

  const steps = [weld(), smoothNormals(crease), weld()]
  if (trianglesIn > triangles) {
    steps.push(simplify({ simplifier: MeshoptSimplifier, ratio: triangles / trianglesIn, error }))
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
  const e = argv.indexOf('--error')
  const error = e >= 0 ? Number(argv[e + 1]) : DEFAULT_ERROR
  if (e >= 0) args.splice(args.indexOf(argv[e + 1]), 1)
  // a scan's surface steps at every voxel; --crease 180 shades it smooth all over, so no step splits it
  const k = argv.indexOf('--crease')
  const crease = k >= 0 ? Number(argv[k + 1]) : CREASE_DEGREES
  if (k >= 0) args.splice(args.indexOf(argv[k + 1]), 1)
  const s = argv.indexOf('--skip')
  const skip = s >= 0 ? (argv[s + 1] ?? '').split(',').filter(Boolean) : []
  if (s >= 0) args.splice(args.indexOf(argv[s + 1]), 1)
  const c = argv.indexOf('--colours')
  const coloursFile = c >= 0 ? argv[c + 1] : undefined
  if (c >= 0) args.splice(args.indexOf(argv[c + 1]), 1)
  const l = argv.indexOf('--labels')
  const labelsFile = l >= 0 ? argv[l + 1] : undefined
  if (l >= 0) args.splice(args.indexOf(argv[l + 1]), 1)
  const y = argv.indexOf('--layers')
  const layersFile = y >= 0 ? argv[y + 1] : undefined
  if (y >= 0) args.splice(args.indexOf(argv[y + 1]), 1)
  const nm = argv.indexOf('--names')
  const namesFile = nm >= 0 ? argv[nm + 1] : undefined
  if (nm >= 0) args.splice(args.indexOf(argv[nm + 1]), 1)
  const [input, output] = args
  if (!input || !output || !/\.glb$/i.test(output) || !(triangles > 0) || !(error > 0) || !(crease > 0 && crease <= 180)) {
    console.error('Usage: npm run model -- <file.stl or file.obj> content/work/<slug>/<name>.glb [--triangles 200000] [--error 0.001] [--crease 60] [--skip <OBJ materials>] [--colours <colours.json>] [--labels <labels.json>] [--layers <layers.json>] [--names <names.json>]')
    process.exit(1)
  }
  let colours
  try {
    colours = coloursFile ? readColours(readFileSync(coloursFile, 'utf8')) : undefined
  } catch (e) {
    console.error(`${coloursFile} ${e.code === 'ENOENT' ? "can't be found" : e.message}`)
    process.exit(1)
  }
  let labels
  try {
    labels = labelsFile ? readLabels(readFileSync(labelsFile, 'utf8')) : undefined
  } catch (e) {
    console.error(`${labelsFile} ${e.code === 'ENOENT' ? "can't be found" : e.message}`)
    process.exit(1)
  }
  if (labels && !/\.obj$/i.test(input)) {
    console.error('--labels names an OBJ file\'s parts, so it needs an OBJ file')
    process.exit(1)
  }
  let layers
  try {
    layers = layersFile ? readLayers(readFileSync(layersFile, 'utf8')) : undefined
  } catch (e) {
    console.error(`${layersFile} ${e.code === 'ENOENT' ? "can't be found" : e.message}`)
    process.exit(1)
  }
  let names
  try {
    names = namesFile ? readLabels(readFileSync(namesFile, 'utf8')) : undefined
  } catch (e) {
    console.error(`${namesFile} ${e.code === 'ENOENT' ? "can't be found" : e.message}`)
    process.exit(1)
  }
  if (names && !/\.obj$/i.test(input)) {
    console.error('--names names an OBJ file\'s parts, so it needs an OBJ file')
    process.exit(1)
  }
  if (layers && !/\.obj$/i.test(input)) {
    console.error('--layers names an OBJ file\'s parts, so it needs an OBJ file')
    process.exit(1)
  }
  let made
  try {
    const options = { name: basename(output, '.glb'), triangles, error, crease, skip, colours, labels, layers, names }
    if (/\.obj$/i.test(input)) {
      const text = readFileSync(input, 'latin1')
      const lib = /^mtllib (.+)$/m.exec(text)?.[1]?.trim()
      const mtlPath = lib ? join(dirname(input), lib) : null
      const mtl = mtlPath && existsSync(mtlPath) ? readFileSync(mtlPath, 'latin1') : null
      made = await makeObjModel(text, mtl, options)
      if (coloursFile) console.log(`Colours from ${coloursFile}`)
      else console.log(mtl ? `Colours from ${lib}, scaled by ${made.scale.toFixed(2)}` : 'No .mtl file beside it: the model has no colours')
    } else {
      made = await makeModel(readFileSync(input), options)
    }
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
