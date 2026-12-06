import { describe, expect, it } from 'vitest'
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { glbJson, modelSize } from '../src/lib/models.ts'
import { makeModel, readStl, sizeOf, toGltfAxes } from './model.mjs'

/** A binary STL from a list of triangles, each nine numbers. */
function binaryStl(triangles) {
  const buf = Buffer.alloc(84 + triangles.length * 50)
  buf.writeUInt32LE(triangles.length, 80)
  triangles.forEach((t, i) => t.forEach((v, k) => buf.writeFloatLE(v, 84 + i * 50 + 12 + k * 4)))
  return buf
}

/** A w × d × h box sitting on the bed, as 12 triangles. */
function box(w, d, h) {
  const p = (x, y, z) => [x * w, y * d, z * h]
  const quads = [
    [p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0)],
    [p(0, 0, 1), p(0, 1, 1), p(1, 1, 1), p(1, 0, 1)],
    [p(0, 0, 0), p(0, 0, 1), p(1, 0, 1), p(1, 0, 0)],
    [p(0, 1, 0), p(1, 1, 0), p(1, 1, 1), p(0, 1, 1)],
    [p(0, 0, 0), p(0, 1, 0), p(0, 1, 1), p(0, 0, 1)],
    [p(1, 0, 0), p(1, 0, 1), p(1, 1, 1), p(1, 1, 0)],
  ]
  return quads.flatMap(([a, b, c, e]) => [[...a, ...b, ...c], [...a, ...c, ...e]])
}

/** A square surface `size` mm across, in `step` mm squares, with its height at each (x, y). */
function surface(size, step, z) {
  const tris = []
  const cells = Math.round(size / step)
  const q = (i, j) => [i * step, j * step, z(i * step, j * step)]
  for (let i = 0; i < cells; i++)
    for (let j = 0; j < cells; j++) tris.push([...q(i, j), ...q(i + 1, j), ...q(i + 1, j + 1)], [...q(i, j), ...q(i + 1, j + 1), ...q(i, j + 1)])
  return tris
}

/** An n × n sheet of 1 mm squares, flat or wavy. */
const sheet = (n, wave) => surface(n, 1, (x, y) => (wave ? Math.sin(x / 7) * 3 + Math.cos(y / 5) * 2 : 0))

/** Rolling hills 40 mm across, and their true facing at (x, y), worked out from the slopes (STL axes). */
const hills = () => surface(40, 0.5, (x, y) => 4 * Math.sin(x / 3) * Math.cos(y / 4))
function hillNormal(x, y) {
  const n = [-(4 / 3) * Math.cos(x / 3) * Math.cos(y / 4), Math.sin(x / 3) * Math.sin(y / 4), 1]
  const len = Math.hypot(...n)
  return n.map((v) => v / len)
}

/**
 * Reads a model back as the browser does, and gives each point in the STL's mm (for a sheet n mm wide, which the
 * script centres) with the normal stored for it, turned back to the STL's axes.
 */
async function readBack(glb, n) {
  await MeshoptDecoder.ready
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const doc = await io.readBinary(glb)
  const node = doc.getRoot().listNodes().find((x) => x.getMesh())
  const prim = node.getMesh().listPrimitives()[0]
  const position = prim.getAttribute('POSITION')
  const normal = prim.getAttribute('NORMAL')
  if (!normal) return []
  const m = node.getWorldMatrix() // undoes the compression's quantizing: a scale and a move
  const points = []
  for (let i = 0; i < position.getCount(); i++) {
    const [x, y, z] = position.getElement(i, [])
    const wx = m[0] * x + m[4] * y + m[8] * z + m[12]
    const wz = m[2] * x + m[6] * y + m[10] * z + m[14]
    const [nx, ny, nz] = normal.getElement(i, [])
    points.push({ x: wx * 1000 + n / 2, y: -wz * 1000 + n / 2, normal: [nx, -nz, ny] })
  }
  return points
}

const degrees = (a, b) => (Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180) / Math.PI

describe('npm run model', () => {
  it('reads binary and text STL files', () => {
    const tris = box(10, 20, 30)
    expect(readStl(binaryStl(tris))).toHaveLength(12 * 9)
    const text = `solid t\n${tris.map((t) => `facet normal 0 0 1\nouter loop\n${[0, 3, 6].map((k) => `vertex ${t[k]} ${t[k + 1]} ${t[k + 2]}`).join('\n')}\nendloop\nendfacet`).join('\n')}\nendsolid t\n`
    expect(Array.from(readStl(Buffer.from(text)))).toEqual(Array.from(readStl(binaryStl(tris))))
    expect(() => readStl(Buffer.from('hello there, not a mesh'))).toThrow('is not an STL file')
  })

  it('measures width, depth and height in mm, and turns Z up into glTF’s Y up in metres', () => {
    const corners = readStl(binaryStl(box(10, 20, 30)))
    expect(sizeOf(corners)).toEqual([10, 20, 30])
    expect(Array.from(toGltfAxes(new Float32Array([1, 2, 3])))).toEqual([0.001, 0.003, -0.002].map(Math.fround))
  })

  it('writes a compressed GLB that carries its size for the site', async () => {
    const { glb, sizeMm, trianglesIn, trianglesOut } = await makeModel(binaryStl(box(173.9, 67.9, 29.3)))
    expect(trianglesIn).toBe(12)
    expect(trianglesOut).toBe(12)
    const json = glbJson(glb)
    expect(modelSize(json)).toEqual(sizeMm)
    expect(sizeMm).toEqual([173.9, 67.9, 29.3])
    expect(json.extensionsUsed).toContain('EXT_meshopt_compression')
  })

  it('stores smooth normals worked out on the full-detail surface, before it is simplified', async () => {
    const flat = await readBack((await makeModel(binaryStl(sheet(20, false)))).glb, 20)
    expect(flat.length).toBeGreaterThan(0)
    for (const p of flat) expect(degrees(p.normal, [0, 0, 1])).toBeLessThan(1) // up stays up through the axis change
    // Simplified to about a third, the hills keep the facing of their full-detail surface: 1.6° off on average,
    // most of it from storing each normal in 8 bits. Normals worked out on the simplified triangles are 2.3° off.
    const made = await makeModel(binaryStl(hills()), { triangles: 1280 })
    expect(made.trianglesOut).toBeLessThan(12_800 / 2)
    const points = (await readBack(made.glb, 40)).filter((p) => p.x > 2 && p.x < 38 && p.y > 2 && p.y < 38)
    expect(points.length).toBeGreaterThan(1000)
    const error = points.reduce((sum, p) => sum + degrees(p.normal, hillNormal(p.x, p.y)), 0) / points.length
    expect(error).toBeLessThan(2)
  })

  it('keeps edges that fold more than 60° sharp, as Smooth by Angle does', async () => {
    // a box: each side keeps its own normal, so its corners don't shade as if rounded
    const made = await makeModel(binaryStl(box(40, 30, 20)))
    expect(made.trianglesOut).toBe(12)
    const points = await readBack(made.glb, 0)
    expect(points).toHaveLength(24) // 8 corners, each split three ways
    for (const p of points) expect(Math.max(...p.normal.map(Math.abs))).toBeCloseTo(1, 2)
  })

  it('simplifies to the triangles asked for, but never bends the surface more than 0.1 % of its size', async () => {
    const flat = await makeModel(binaryStl(sheet(60, false)), { triangles: 1000 })
    expect(flat.trianglesIn).toBe(7200)
    expect(flat.trianglesOut).toBeLessThanOrEqual(1000)
    // the waves need more than 1,000 triangles to keep their shape, so it stops short of the target
    const wavy = await makeModel(binaryStl(sheet(60, true)), { triangles: 1000 })
    expect(wavy.trianglesOut).toBeGreaterThan(1000)
    expect(wavy.trianglesOut).toBeLessThan(7200 / 2)
  })
})
