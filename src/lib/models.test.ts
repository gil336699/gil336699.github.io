import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MAX_MODEL_BYTES, glbJson, modelColours, modelLayers, readModel } from './models'
import { glb } from './models.fixture'

const SIZED = { asset: { version: '2.0' }, scene: 0, scenes: [{ extras: { sizeMm: [173.9, 67.9, 29.3] } }] }

let dir: string
const ctx = () => ({ dir, url: '/content/work/a', file: 'content/work/a/index.md' })

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'model-'))
  mkdirSync(dir, { recursive: true })
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('a model beside a sheet', () => {
  it('gives its address, file size and real size in mm', () => {
    writeFileSync(join(dir, 'tray.glb'), glb(SIZED))
    const m = readModel('./tray.glb', ctx())
    expect(m.src).toBe('/content/work/a/tray.glb')
    expect(m.sizeMm).toEqual([173.9, 67.9, 29.3])
    expect(m.bytes).toBeGreaterThan(20)
  })

  it('says whether it is made of coloured parts, for the Colour look', () => {
    writeFileSync(join(dir, 'tray.glb'), glb(SIZED))
    expect(readModel('./tray.glb', ctx()).colours).toBe(false)
    const coloured = { ...SIZED, scenes: [{ extras: { sizeMm: [145.2, 164.3, 143.8], colours: true } }] }
    writeFileSync(join(dir, 'brain.glb'), glb(coloured))
    expect(readModel('./brain.glb', ctx()).colours).toBe(true)
    expect(modelColours({ scenes: [{ extras: { colours: 'yes' } }] })).toBe(false)
    expect(modelColours({})).toBe(false)
  })

  it('reads the names of its layers, outside first, for the Layer buttons', () => {
    writeFileSync(join(dir, 'tray.glb'), glb(SIZED))
    expect(readModel('./tray.glb', ctx()).layers).toEqual([])
    const layered = { ...SIZED, scenes: [{ extras: { sizeMm: [10.3, 13.2, 7.4], layers: [{ name: 'Outside', parts: [0] }, { name: ' Deep ', parts: [1] }] } }] }
    writeFileSync(join(dir, 'brain.glb'), glb(layered))
    expect(readModel('./brain.glb', ctx()).layers).toEqual(['Outside', 'Deep'])
    // one layer, or a layer without a name, is no layering
    expect(modelLayers({ scenes: [{ extras: { layers: [{ name: 'All', parts: [0] }] } }] })).toEqual([])
    expect(modelLayers({ scenes: [{ extras: { layers: [{ name: 'Outside' }, { name: '' }] } }] })).toEqual([])
    expect(modelLayers({})).toEqual([])
  })

  it('must sit in the sheet’s own folder', () => {
    expect(() => readModel('../b/tray.glb', ctx())).toThrow(/keep the model \.\.\/b\/tray\.glb in the same folder/)
  })

  it('must be a GLB, with the way to make one', () => {
    writeFileSync(join(dir, 'tray.stl'), 'solid x')
    expect(() => readModel('./tray.stl', ctx())).toThrow(/isn't a GLB model\. Run "npm run model/)
    writeFileSync(join(dir, 'fake.glb'), 'solid x endsolid x, not a glb at all')
    expect(() => readModel('./fake.glb', ctx())).toThrow('content/work/a/index.md: ./fake.glb is not a GLB file')
  })

  it('names a missing file', () => {
    expect(() => readModel('./gone.glb', ctx())).toThrow(/can't find the model \.\/gone\.glb/)
  })

  it('refuses a model too big for a phone, with the fix', () => {
    const big = glb(SIZED)
    writeFileSync(join(dir, 'big.glb'), Buffer.concat([big, Buffer.alloc(MAX_MODEL_BYTES)]))
    expect(() => readModel('./big.glb', ctx())).toThrow(/more than 1\.5 MB\. Make it again with fewer triangles/)
  })

  it('needs the size npm run model writes in', () => {
    writeFileSync(join(dir, 'plain.glb'), glb({ asset: { version: '2.0' }, scenes: [{}] }))
    expect(() => readModel('./plain.glb', ctx())).toThrow(/has no size in millimetres\. Make it with "npm run model"/)
  })

  it('reads the JSON part of a GLB and refuses glTF 1', () => {
    expect(glbJson(glb(SIZED)).scene).toBe(0)
    const old = glb(SIZED)
    old.writeUInt32LE(1, 4)
    expect(() => glbJson(old)).toThrow('is not a glTF 2.0 file')
  })
})
