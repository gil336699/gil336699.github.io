import { describe, expect, it } from 'vitest'
import { easeAround, relaxAround, type Line } from './relax'
import { FIELD } from './growth'

const frame: [number, number, number, number] = [0, 0, 400, 400]
const opts = { radius: 80, rounds: 1, strength: 0.6, maxMove: 1.5, frame, segment: 5 }
const length = (l: Line) => { let s = 0; for (let i = 2; i < l.points.length; i += 2) s += Math.hypot(l.points[i]! - l.points[i - 2]!, l.points[i + 1]! - l.points[i - 1]!); return s }
// a zigzag along y, nodes `step` apart in x, swinging `amp` either side
const zigzag = (y: number, x0: number, x1: number, step: number, amp: number): Line => {
  const pts: number[] = []
  for (let x = x0, k = 0; x <= x1; x += step, k++) pts.push(x, y + (k % 2 ? amp : -amp))
  return { closed: false, points: Float64Array.from(pts) }
}
function crossings(lines: Line[]): number {
  const segs: [number, number, number, number, number, number][] = []
  lines.forEach((l, s) => { for (let i = 2; i < l.points.length; i += 2) segs.push([l.points[i - 2]!, l.points[i - 1]!, l.points[i]!, l.points[i + 1]!, s, i]) })
  const side = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
  let n = 0
  for (let a = 0; a < segs.length; a++) for (let b = a + 1; b < segs.length; b++) {
    const [p, q] = [segs[a]!, segs[b]!]
    if (p[4] === q[4] && Math.abs(p[5] - q[5]) <= 2) continue // neighbours share a node
    if (side(p[0], p[1], p[2], p[3], q[0], q[1]) * side(p[0], p[1], p[2], p[3], q[2], q[3]) < 0 && side(q[0], q[1], q[2], q[3], p[0], p[1]) * side(q[0], q[1], q[2], q[3], p[2], p[3]) < 0) n++
  }
  return n
}

describe('the hover ease (Gil, 14 Dec 2026)', () => {
  it('eases folds out round the pointer only, and leaves the input and far lines alone', () => {
    const near = zigzag(200, 60, 340, 4, 3), far = zigzag(380, 120, 280, 4, 3)
    const before = Float64Array.from(near.points)
    let lines: Line[] = [near, far]
    for (let k = 0; k < 20; k++) lines = easeAround(lines, 200, 200, opts).lines
    expect(length(lines[0]!)).toBeLessThan(length(near) * 0.8) // the folds under the pointer eased out
    expect(Array.from(near.points)).toEqual(Array.from(before)) // the input is left as it was
    expect(lines[1]).toBe(far) // a line out of reach isn't even copied
    // nodes beyond the reach haven't moved: the one at x = 100, 100 px out, is looked at but fades to nothing
    const out = lines[0]!.points, i = 2 * 10
    expect([out[i], out[i + 1]]).toEqual([before[i], before[i + 1]])
  })

  it('drops crowded points inside the reach, keeping the line ends', () => {
    const dense = zigzag(200, 150, 250, 2, 0.2) // nodes 2 px apart, well under 0.6 of a 5 px segment
    const r = easeAround([dense], 200, 200, opts)
    expect(r.dropped).toBeGreaterThan(10)
    const p = r.lines[0]!.points
    expect([p[0], p[p.length - 2]]).toEqual([150, dense.points[dense.points.length - 2]])
  })

  it('never makes two lines cross, however long the pointer rests', () => {
    // a hairpin round a short line in its pocket: easing pulls the hairpin's tip back through the short line
    const pts: number[] = []
    for (let x = 150; x <= 250; x += 5) pts.push(x, 190)
    for (let y = 195; y <= 205; y += 5) pts.push(250, y)
    for (let x = 250; x >= 150; x -= 5) pts.push(x, 210)
    const pin: Line = { closed: false, points: Float64Array.from(pts) }
    const stub: Line = { closed: false, points: Float64Array.from([240, 197, 240, 200, 240, 203]) }
    let lines: Line[] = [pin, stub]
    expect(crossings(lines)).toBe(0)
    // checked every tick: without the guard the tip passes right through the short line and out the far side
    let crossed = 0
    for (let k = 0; k < 80; k++) { lines = easeAround(lines, 245, 200, { ...opts, strength: 1, maxMove: 3 }).lines; crossed += crossings(lines) }
    expect(crossed).toBe(0)
    let tip = 0
    for (let i = 0; i < lines[0]!.points.length; i += 2) tip = Math.max(tip, lines[0]!.points[i]!)
    expect(tip).toBeGreaterThan(240) // held at the short line
  })

  it('moves a point at most a small part of one line gap per tick', () => {
    expect(FIELD.easeMove).toBeLessThan(FIELD.lineGap / 4)
    expect(FIELD.easeReach).toBeGreaterThan(4 * FIELD.lineGap)
    const r = easeAround([zigzag(200, 120, 280, 4, 6)], 200, 200, { ...opts, strength: 1 })
    const a = zigzag(200, 120, 280, 4, 6).points, b = r.lines[0]!.points
    let most = 0
    for (let i = 0; i < a.length; i += 2) most = Math.max(most, Math.hypot(a[i]! - b[i]!, a[i + 1]! - b[i + 1]!))
    expect(most).toBeLessThanOrEqual(opts.maxMove + 1e-9)
  })
})

describe('Lloyd relax', () => {
  it('evens out bunched lines round the spot and leaves far nodes alone', () => {
    // three straight lines, the middle one much nearer the top one
    const line = (y: number): Line => { const pts: number[] = []; for (let x = 100; x <= 300; x += 5) pts.push(x, y); return { closed: false, points: Float64Array.from(pts) } }
    let lines = [line(190), line(193), line(210)]
    let moved = 0
    for (let k = 0; k < 10; k++) { const r = relaxAround(lines, 200, 200, { radius: 60, rounds: 1, strength: 0.8, maxMove: 1.5, frame }); lines = r.lines; moved += r.moved }
    expect(moved).toBeGreaterThan(0)
    const mid = lines[1]!.points, i = 2 * 20 // the node that started at x = 200
    expect(mid[i + 1]!).toBeGreaterThan(195) // pushed away from its crowded neighbour
    expect(mid[1]).toBe(193) // its first node, 100 px away, hasn't moved
    expect(crossings(lines)).toBe(0)
  })
})
