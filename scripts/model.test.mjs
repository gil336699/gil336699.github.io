import { describe, expect, it } from 'vitest'
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { glbJson, modelColours, modelSize } from '../src/lib/models.ts'
import { colourScale, makeModel, makeObjModel, readColours, readLabels, readLayers, readMtl, readObj, readStl, sizeOf, toGltfAxes } from './model.mjs'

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

  // a 10 mm cube in two coloured halves, as 3D Slicer writes an OBJ: a quad per side, and the last part counting
  // its points back from the end
  const CUBE_OBJ = [
    '# 3D Slicer output. SPACE=LPS', 'mtllib cube.mtl',
    'v 0 0 0', 'v 10 0 0', 'v 10 10 0', 'v 0 10 0', 'v 0 0 10', 'v 10 0 10', 'v 10 10 10', 'v 0 10 10',
    'usemtl red', 'f 1//1 4//4 3//3 2//2', 'f 5 6 7 8', 'f 1 2 6 5',
    'usemtl green', 'f 2 3 7 6', 'f 3 4 8 7', 'f -8 -4 -1 -5',
  ].join('\n')
  const CUBE_MTL = 'newmtl red\nKd 0.3 0 0\nnewmtl green\nKd 0 0.2 0\nKd broken\n'

  it('refuses a model of more parts than the viewer can tell apart (255)', async () => {
    const lines = ['v 0 0 0', 'v 1 0 0', 'v 0 1 0']
    for (let i = 0; i < 256; i++) lines.push(`usemtl m${String(i)}`, 'f 1 2 3')
    await expect(makeObjModel(lines.join('\n'), '')).rejects.toThrow('has 256 parts; the viewer tells at most 255 apart')
    await expect(makeObjModel(lines.slice(0, 3 + 255 * 2).join('\n'), '')).resolves.toBeTruthy()
  })

  it('reads an OBJ by material, splitting each polygon into triangles', () => {
    const { parts, mtllib } = readObj(CUBE_OBJ)
    expect(mtllib).toBe('cube.mtl')
    expect(parts.map((p) => [p.material, p.corners.length / 9])).toEqual([['red', 6], ['green', 6]])
    expect(sizeOf(...parts.map((p) => p.corners))).toEqual([10, 10, 10])
    // -8 -4 -1 -5 are points 1, 5, 8 and 4: the cube's x = 0 side
    expect([...parts[1].corners.slice(36)].filter((_, i) => i % 3 === 0)).toEqual([0, 0, 0, 0, 0, 0])
    expect(() => readObj('v 0 0 0\nf 1 2 3')).toThrow('is a damaged OBJ file')
    expect(() => readObj('v 0 0 0')).toThrow('has no triangles')
  })

  it('reads each material’s colour, and brightens colours an exporter stored dimmed', () => {
    const colours = readMtl(CUBE_MTL)
    expect([...colours]).toEqual([['red', [0.3, 0, 0]], ['green', [0, 0.2, 0]]])
    expect(colourScale(colours)).toBeCloseTo(1 / 0.3)
    expect(colourScale(new Map([['a', [1, 0.5, 0]]]))).toBe(1)
    expect(colourScale(new Map())).toBe(1)
  })

  it('writes a coloured part per material, marked for the viewer’s Colour look, leaving out skipped parts', async () => {
    const made = await makeObjModel(CUBE_OBJ, CUBE_MTL)
    const json = glbJson(made.glb)
    expect(modelColours(json)).toBe(true)
    expect(modelSize(json)).toEqual([10, 10, 10])
    expect(json.meshes[0].primitives).toHaveLength(2)
    // red at a third is brought to full red, written in linear light as glTF asks
    expect(json.materials.map((m) => m.pbrMetallicRoughness.baseColorFactor.map((c) => Math.round(c * 1000) / 1000)))
      .toEqual([[1, 0, 0, 1], [0, 0.402, 0, 1]])
    const one = glbJson((await makeObjModel(CUBE_OBJ, CUBE_MTL, { skip: ['green'] })).glb)
    expect(one.meshes[0].primitives).toHaveLength(1)
    expect(modelSize(one)).toEqual([10, 10, 10])
    // one coloured part has nothing to tell apart, so it doesn't offer the Colour look
    expect(modelColours(one)).toBe(false)
    // an STL has no parts or colours, so it doesn't offer the Colour look
    expect(modelColours(glbJson((await makeModel(binaryStl(box(10, 10, 10)))).glb))).toBe(false)
  })

  it('gives the parts colours of your own from a colours file, and names any part it leaves out', async () => {
    const own = readColours('{"red": "#ff8000", "green": "#0000FF"}')
    expect([...own]).toEqual([['red', [1, 128 / 255, 0]], ['green', [0, 0, 1]]])
    const json = glbJson((await makeObjModel(CUBE_OBJ, CUBE_MTL, { colours: own })).glb)
    // written in linear light: sRGB 128/255 is 0.216
    expect(json.materials.map((m) => m.pbrMetallicRoughness.baseColorFactor.map((c) => Math.round(c * 1000) / 1000)))
      .toEqual([[1, 0.216, 0, 1], [0, 0, 1, 1]])
    await expect(makeObjModel(CUBE_OBJ, CUBE_MTL, { colours: readColours('{"red": "#ff0000"}') })).rejects.toThrow("has parts the colours file doesn't name: green")
    expect(() => readColours('{"red": "red"}')).toThrow('gives "red" the colour "red"; write it as "#rrggbb"')
    expect(() => readColours('[1]')).toThrow('should list "material": "#rrggbb" pairs')
    expect(() => readColours('{')).toThrow('is not a JSON file')
  })

  it('names groups of parts from a labels file, by their place in the model, for the viewer’s leader lines', async () => {
    const labels = readLabels('{"Whole cube": ["red", "green"], " Green side ": ["green"]}')
    expect([...labels]).toEqual([['Whole cube', ['red', 'green']], ['Green side', ['green']]])
    const json = glbJson((await makeObjModel(CUBE_OBJ, CUBE_MTL, { labels })).glb)
    expect(json.scenes[0].extras.labels).toEqual([{ text: 'Whole cube', parts: [0, 1] }, { text: 'Green side', parts: [1] }])
    // a skipped part moves the rest up, and the labels follow
    const skipped = glbJson((await makeObjModel(CUBE_OBJ, CUBE_MTL, { skip: ['red'], labels: readLabels('{"Green": ["green"]}') })).glb)
    expect(skipped.scenes[0].extras.labels).toEqual([{ text: 'Green', parts: [0] }])
    // without a labels file there are none
    expect(glbJson((await makeObjModel(CUBE_OBJ, CUBE_MTL)).glb).scenes[0].extras.labels).toBeUndefined()
    expect(Object.keys(glbJson((await makeObjModel(CUBE_OBJ, CUBE_MTL, { labels: readLabels('{}') })).glb).scenes[0].extras)).not.toContain('labels')
    await expect(makeObjModel(CUBE_OBJ, CUBE_MTL, { skip: ['red'], labels: readLabels('{"Red": ["red"]}') })).rejects.toThrow('has no parts called red for the label "Red"')
    expect(() => readLabels('{"Red": "red"}')).toThrow('gives "Red" "red"; give each label a list of materials')
    expect(() => readLabels('{"Red": []}')).toThrow('give each label a list of materials')
    expect(() => readLabels('[1]')).toThrow('should list "label": ["material", ...] pairs')
    expect(() => readLabels('{')).toThrow('is not a JSON file')
  })

  it('puts every part in one layer, outside first, so a visitor can peel the model a layer at a time (Gil, 8 Dec 2026)', async () => {
    const layers = readLayers('{"Outside": ["red"], "Deep": ["green"]}')
    const json = glbJson((await makeObjModel(CUBE_OBJ, CUBE_MTL, { layers })).glb)
    expect(json.scenes[0].extras.layers).toEqual([{ name: 'Outside', parts: [0] }, { name: 'Deep', parts: [1] }])
    // no layers file, no layers
    expect(glbJson((await makeObjModel(CUBE_OBJ, CUBE_MTL)).glb).scenes[0].extras.layers).toBeUndefined()
    // a part in no layer, or in two, or a layer with a part the model lacks, is named
    await expect(makeObjModel(CUBE_OBJ, CUBE_MTL, { layers: readLayers('{"Outside": ["red"], "Deep": ["red"]}') })).rejects.toThrow('has parts in no layer: green')
    await expect(makeObjModel(CUBE_OBJ, CUBE_MTL, { layers: readLayers('{"Outside": ["red", "green"], "Deep": ["green"]}') })).rejects.toThrow('has parts in more than one layer: green')
    await expect(makeObjModel(CUBE_OBJ, CUBE_MTL, { skip: ['red'], layers: readLayers('{"Outside": ["red"], "Deep": ["green"]}') })).rejects.toThrow('has no parts called red for the layer "Outside"')
    // one layer is no peeling at all
    expect(() => readLayers('{"All": ["red", "green"]}')).toThrow('should name two layers or more, outside first')
  })

  it('names parts for the cursor alone, apart from the standing labels', async () => {
    const json = glbJson((await makeObjModel(CUBE_OBJ, CUBE_MTL, { labels: readLabels('{"Red": ["red"]}'), names: readLabels('{"Green side": ["green"]}') })).glb)
    expect(json.scenes[0].extras.labels).toEqual([{ text: 'Red', parts: [0] }])
    expect(json.scenes[0].extras.names).toEqual([{ text: 'Green side', parts: [1] }])
    expect(glbJson((await makeObjModel(CUBE_OBJ, CUBE_MTL)).glb).scenes[0].extras.names).toBeUndefined()
    await expect(makeObjModel(CUBE_OBJ, CUBE_MTL, { skip: ['green'], names: readLabels('{"Green": ["green"]}') })).rejects.toThrow('has no parts called green for the name "Green"')
  })
})
