import { describe, expect, it } from 'vitest'
import { aboveFinger, clearness, detailOf, found, gridFor, leftAt, listed, LOOKED, missed, rest, share, type Looked } from './looked'

/** A 40 by 30 grid with detail only in the given squares of 4 by 4 cells. */
function grid(...spots: [number, number, number][]): Looked {
  const g: Looked = { cols: 40, rows: 30, detail: new Float32Array(1200), time: new Float32Array(1200) }
  for (const [x, y, d] of spots) for (let r = y; r < y + 4; r++) for (let c = x; c < x + 4; c++) g.detail[r * 40 + c] = d
  return g
}

describe('where you look', () => {
  it('lays a grid of square cells over the picture', () => {
    expect(gridFor(2800, 2800)).toEqual({ cols: 28, rows: 28 })
    expect(gridFor(4200, 2100)).toEqual({ cols: 56, rows: 28 })
    expect(gridFor(4000, 400)).toEqual({ cols: 200, rows: 20 }) // a strip: fewer cells, still square
  })

  it('finds detail at edges, none on paper, flat colour or faint noise', () => {
    const k = 4
    const px = new Uint8ClampedArray(3 * k * k * 4).fill(255)
    for (let y = 0; y < k; y++) for (let x = 0; x < 3 * k; x++) {
      const v = x < k ? 255 : x < 2 * k ? (x % 2 ? 0 : 255) : 120 + (x + y) % 2 // paper, black and white lines, noisy grey
      for (let c = 0; c < 3; c++) px[4 * (y * 3 * k + x) + c] = v
    }
    const d = detailOf(px, 3, 1, k)
    expect(d[1]).toBe(0.5) // black and white: half of what colour counts
    expect(d[2]).toBe(0)
    expect(d[0]).toBe(0)
    expect([...detailOf(new Uint8ClampedArray(64).fill(200), 1, 1, 4)]).toEqual([1]) // all flat: every part counts the same
  })

  it('counts a part only once the spot has rested on it, and not in a quick sweep', () => {
    const g = grid([4, 4, 1], [30, 20, 1])
    expect(share(g)).toBe(0)
    expect(rest(g, 6, 6, 4, LOOKED / 2)).toBe(false)
    expect(share(g)).toBe(0)
    expect(rest(g, 6, 6, 4, LOOKED / 2)).toBe(true)
    expect(share(g)).toBeCloseTo(0.5, 6)
  })

  it('points out what was passed by, the richest first, apart from each other, and nothing on empty paper', () => {
    const g = grid([4, 4, 0.5], [30, 20, 1], [20, 4, 0.8], [4, 22, 0.3])
    const p = missed(g, 3)
    expect(p).toHaveLength(3)
    expect(Math.hypot(p[0]!.x - 32, p[0]!.y - 22)).toBeLessThan(1.5)
    expect(Math.hypot(p[1]!.x - 22, p[1]!.y - 6)).toBeLessThan(1.5)
    expect(Math.hypot(p[2]!.x - 6, p[2]!.y - 6)).toBeLessThan(1.5)
    for (const q of p) rest(g, q.x, q.y, 3, 1)
    expect(missed(g, 3)).toHaveLength(1)
    rest(g, 6, 24, 4, 1)
    expect(share(g)).toBe(1)
    expect(missed(g, 3)).toEqual([])
    expect(share(g)).toBeGreaterThan(0.95)
  })

  it('always points out the richest place on a sparse, wide picture, until nearly all of it was looked at', () => {
    const g: Looked = { cols: 200, rows: 28, detail: new Float32Array(5600), time: new Float32Array(5600) }
    for (let c = 0; c < 200; c++) g.detail[14 * 200 + c] = 0.5 // one line across: "nothing big" would be false (QA, 2 Jan 2027)
    for (let x = 0; x < 30; x++) rest(g, x, 14, 2.3, 1)
    expect(share(g)).toBeLessThan(0.2)
    expect(missed(g, 2.3).length).toBeGreaterThan(0)
  })

  it('draws the edge of what was looked at without steps, clear inside and nothing far away', () => {
    const g = grid()
    rest(g, 20, 15, 6, 1)
    const a = clearness(g)
    expect(a[15 * 40 + 20]).toBe(1)
    expect(a[15 * 40 + 35]).toBe(0)
    const edge = [...a.slice(15 * 40 + 20, 15 * 40 + 32)]
    for (let i = 1; i < edge.length; i++) expect(edge[i - 1]! - edge[i]!).toBeLessThanOrEqual(0.51)
    expect(edge.filter((v) => v > 0 && v < 1).length).toBeGreaterThan(1)
  })

  it('calls a place found once most of what was left there is looked at', () => {
    const g = grid([30, 20, 1])
    const [p] = missed(g, 3)
    expect(found(g, p!, 3)).toBe(false)
    rest(g, p!.x, p!.y, 3, LOOKED)
    expect(leftAt(g, p!.x, p!.y, 3)).toBe(0)
    expect(found(g, p!, 3)).toBe(true)
  })

  it('keeps the spot above a finger, and still reaches the foot of the picture', () => {
    expect(aboveFinger(300, 600, 80)).toBe(220)
    expect(aboveFinger(600, 600, 80)).toBe(600)
    expect(aboveFinger(20, 600, 80)).toBe(0)
    let last = -1
    for (let y = 0; y <= 240; y += 10) { const s = aboveFinger(y, 240, 90); expect(s).toBeGreaterThanOrEqual(last); last = s }
  })

  it('lists letters as a sentence does', () => expect([listed([]), listed(['A']), listed(['A', 'B']), listed(['A', 'B', 'C'])]).toEqual(['', 'A', 'A and B', 'A, B and C']))
})
