// Checks a 3D model next to its Markdown file and reads its real size, so the work page can show the model's
// dimensions in millimetres before any script runs. Models are made with `npm run model`, which simplifies and
// compresses an STL file and writes its size into the model. This file uses only Node's own modules, so the
// model script (plain Node) can import it too.
import { readFileSync, statSync } from 'node:fs'
import { join, normalize } from 'node:path'

/** Largest model file the site accepts. `npm run model` brings a printable STL well under it. */
export const MAX_MODEL_BYTES = 1_500_000

export interface Model {
  src: string
  bytes: number
  /** Width, depth and height in millimetres, as the part sits on the print bed. */
  sizeMm: [number, number, number]
  /** Made of coloured parts (an OBJ with its colours, by `npm run model`), so the viewer offers the Colour look. */
  colours: boolean
  /** The model's layers, outside first, for the Layer buttons (board V-11, A); none when it isn't layered. */
  layers: string[]
}

export interface ModelContext {
  dir: string
  url: string
  file: string
}

const GLB_MAGIC = 0x46546c67 // "glTF"
const JSON_CHUNK = 0x4e4f534a // "JSON"

function mb(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(1)} MB`
}

/** Reads the JSON part of a binary glTF (GLB) file. Throws a plain message when the file isn't one. */
export function glbJson(data: Uint8Array): Record<string, unknown> {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  if (data.byteLength < 20 || view.getUint32(0, true) !== GLB_MAGIC) throw new Error('is not a GLB file')
  if (view.getUint32(4, true) !== 2) throw new Error('is not a glTF 2.0 file')
  const length = view.getUint32(12, true)
  if (view.getUint32(16, true) !== JSON_CHUNK || 20 + length > data.byteLength) throw new Error('is a damaged GLB file')
  const json: unknown = JSON.parse(new TextDecoder().decode(data.subarray(20, 20 + length)))
  if (!json || typeof json !== 'object') throw new Error('is a damaged GLB file')
  return json as Record<string, unknown>
}

/** The size `npm run model` writes into the model's scene, in millimetres, or undefined if it isn't there. */
export function modelSize(json: Record<string, unknown>): [number, number, number] | undefined {
  const scenes = json.scenes
  const index = typeof json.scene === 'number' ? json.scene : 0
  if (!Array.isArray(scenes)) return undefined
  const extras = (scenes[index] as { extras?: { sizeMm?: unknown } } | undefined)?.extras
  const size = extras?.sizeMm
  if (!Array.isArray(size) || size.length !== 3 || !size.every((v) => typeof v === 'number' && v > 0)) return undefined
  return [size[0], size[1], size[2]] as [number, number, number]
}

/** Whether `npm run model` made the model from coloured parts. */
export function modelColours(json: Record<string, unknown>): boolean {
  const scenes = json.scenes
  const index = typeof json.scene === 'number' ? json.scene : 0
  if (!Array.isArray(scenes)) return false
  return (scenes[index] as { extras?: { colours?: unknown } } | undefined)?.extras?.colours === true
}

/** The names of the layers `npm run model --layers` writes in, outside first; none unless there are two or more. */
export function modelLayers(json: Record<string, unknown>): string[] {
  const scenes = json.scenes
  const index = typeof json.scene === 'number' ? json.scene : 0
  if (!Array.isArray(scenes)) return []
  const list = (scenes[index] as { extras?: { layers?: unknown } } | undefined)?.extras?.layers
  if (!Array.isArray(list)) return []
  const names = list.map((l: unknown) => (l as { name?: unknown } | null)?.name)
  return names.length >= 2 && names.every((n): n is string => typeof n === 'string' && n.trim() !== '') ? names.map((n) => n.trim()) : []
}

export function readModel(path: string, ctx: ModelContext): Model {
  const rel = normalize(path.replace(/^\.\//, ''))
  if (rel.startsWith('..') || rel.startsWith('/')) {
    throw new Error(`${ctx.file}: keep the model ${path} in the same folder as the file`)
  }
  if (!/\.glb$/i.test(rel)) {
    throw new Error(`${ctx.file}: ${path} isn't a GLB model. Run "npm run model -- <file.stl> <folder>/<name>.glb" to make one.`)
  }
  const onDisk = join(ctx.dir, rel)
  let bytes: number
  try {
    bytes = statSync(onDisk).size
  } catch {
    throw new Error(`${ctx.file}: can't find the model ${path} in ${ctx.dir}`)
  }
  if (bytes > MAX_MODEL_BYTES) {
    throw new Error(
      `${ctx.file}: ${path} is ${mb(bytes)}, more than ${mb(MAX_MODEL_BYTES)}. Make it again with fewer triangles: "npm run model -- <file.stl> <folder>/<name>.glb --triangles 100000".`,
    )
  }
  let json: Record<string, unknown>
  try {
    json = glbJson(readFileSync(onDisk))
  } catch (e) {
    throw new Error(`${ctx.file}: ${path} ${(e as Error).message}`)
  }
  const sizeMm = modelSize(json)
  if (!sizeMm) {
    throw new Error(`${ctx.file}: ${path} has no size in millimetres. Make it with "npm run model", which writes the size in.`)
  }
  return { src: encodeURI(`${ctx.url}/${rel.split('\\').join('/')}`), bytes, sizeMm, colours: modelColours(json), layers: modelLayers(json) }
}
