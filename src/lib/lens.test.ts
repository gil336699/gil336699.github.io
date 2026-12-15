import { describe, expect, it } from 'vitest'
import { CELL, HeatField, LENS, falloff, lensHue, segmentGrid, swell } from './lens'

describe('the cursor field (15 Dec 2026)', () => {
  it('keeps Gil’s pick from the live board, with a soft edge', () => {
    expect(LENS).toEqual({ on: true, base: 0.4, peak: 1.8, reach: 90, trail: 0.9, strength: 0.4, colour: 'ink', ripple: false, glow: false, rest: true, soft: 0.8 })
  })

  it('falls off smoothly from 1 at the pointer to 0 at the reach', () => {
    expect(falloff(0, 90)).toBe(1)
    expect(falloff(90, 90)).toBe(0)
    expect(falloff(200, 90)).toBe(0)
    let prev = 1
    for (let d = 5; d < 90; d += 5) { const v = falloff(d, 90); expect(v).toBeLessThan(prev); prev = v }
    expect(falloff(89, 90)).toBeLessThan(0.001) // flat at the rim: no edge where it ends
  })

  it('swells a line only near the middle of the field, with no step at the rim, and softer means a smaller rim', () => {
    expect(swell(0, 0.8)).toBe(0)
    expect(swell(1, 0.8)).toBe(1)
    expect(swell(0.05, 0.8)).toBeLessThan(0.002)
    expect(swell(0.99, 0.8)).toBeGreaterThan(0.995) // flat at the top too, so the middle of the field is evenly thick
    expect(swell(0.5, 0.8)).toBeLessThan(swell(0.5, 0))
    let prev = 0
    for (let h = 0.05; h <= 1; h += 0.05) { const v = swell(h, 0.8); expect(v).toBeGreaterThan(prev); prev = v }
  })

  it('warms the cells under the pointer and cools them over the trail', () => {
    const f = new HeatField(20, 20)
    f.deposit(10 * CELL, 10 * CELL, 60, 0.3)
    expect(f.sample(10 * CELL, 10 * CELL)).toBeGreaterThan(0.9)
    expect(f.sample(0, 0)).toBe(0)
    const warm = f.active.length
    expect(warm).toBeGreaterThan(10)
    f.cool(0.9, 0.9) // one trail: about a third left
    expect(f.sample(10 * CELL, 10 * CELL)).toBeGreaterThan(0.3)
    expect(f.sample(10 * CELL, 10 * CELL)).toBeLessThan(0.4)
    f.cool(1, 0) // no trail: gone at once, and the list of warm cells empties
    expect(f.active).toHaveLength(0)
    expect(f.sample(10 * CELL, 10 * CELL)).toBe(0)
    f.deposit(10 * CELL, 10 * CELL, 60, 0.3) // a cell that cooled away warms again, and is cooled and drawn again
    expect(f.active).toHaveLength(warm)
  })

  it('files every line piece under the cell its middle falls in', () => {
    const line = { closed: false, points: new Float64Array([1, 1, 30, 1, 30, 30]) } // two pieces
    const ring = { closed: true, points: new Float64Array([50, 50, 60, 50, 60, 60]) } // three pieces
    const g = segmentGrid([line, ring], 8, 8)
    expect(g.segs.length / 2).toBe(5)
    const cellOf = (x: number, y: number) => Math.floor(y / CELL) * 8 + Math.floor(x / CELL)
    const inCell = (k: number) => { const out: string[] = []; for (let e = g.start[k] ?? 0; e < (g.start[k + 1] ?? 0); e++) out.push(`${String(g.segs[2 * e])}:${String(g.segs[2 * e + 1])}`); return out }
    expect(inCell(cellOf(15.5, 1))).toContain('0:0')
    expect(inCell(cellOf(30, 15.5))).toContain('0:1')
    expect(inCell(cellOf(55, 55))).toContain('1:2') // the ring's closing piece, from the last node back to the first
  })

  it('keeps the house red in Ink and warms it in Warm', () => {
    expect(lensHue('ink', 1, 0.5, 3)).toBe(3)
    expect(lensHue('warm', 1, 0, 3)).toBeGreaterThan(30)
  })
})
