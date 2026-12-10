import { describe, expect, it } from 'vitest'
import { CELLS, cellPath, linkPath } from './cells'
import { PACK, packOptions, packPlates, type PackItem, type Plate } from './pack'

type Pt = [number, number]
interface Arc {
  from: Pt
  to: Pt
  r: number
  sweep: number
}
/** Each M…Z (or M…L) shape of an SVG path: its vertices, and the arcs (A r,r 0 large sweep x,y) between them. */
function parse(d: string): { points: Pt[]; arcs: Arc[] }[] {
  return d
    .split('M')
    .filter(Boolean)
    .map((s) => {
      const points: Pt[] = []
      const arcs: Arc[] = []
      for (const cmd of ('M' + s.replace('Z', '')).match(/[MLA][^MLA]*/g) ?? []) {
        const nums = cmd.slice(1).trim().split(/[ ,]+/).map(Number)
        const to: Pt = [nums[nums.length - 2] ?? 0, nums[nums.length - 1] ?? 0]
        const from = points[points.length - 1]
        if (cmd[0] === 'A' && from) arcs.push({ from, to, r: nums[0] ?? 0, sweep: nums[4] ?? 0 })
        points.push(to)
      }
      return { points, arcs }
    })
}
const shapes = (d: string) => parse(d).map((s) => s.points)

/** The middle of an arc: the point it bulges out to, from its ends, radius and sweep flag (small arcs only). */
function peak(a: Arc): Pt {
  const [px, py] = a.from
  const [qx, qy] = a.to
  const c = Math.hypot(qx - px, qy - py)
  const h = Math.sqrt(Math.max(0, a.r * a.r - (c * c) / 4))
  const ux = -(qy - py) / c
  const uy = (qx - px) / c
  const mx = (px + qx) / 2
  const my = (py + qy) / 2
  for (const s of [1, -1]) {
    const cx = mx + ux * h * s
    const cy = my + uy * h * s
    // the small arc's middle is on the far side of the chord from the centre
    const tx = mx - ux * s * (a.r - h)
    const ty = my - uy * s * (a.r - h)
    if (((px - cx) * (ty - cy) - (py - cy) * (tx - cx) > 0 ? 1 : 0) === a.sweep) return [tx, ty]
  }
  return [mx, my]
}

/** Whether a point lies inside a polygon by more than `by` px (even-odd, then distance to its sides). */
function inside(pt: Pt, poly: Pt[], by: number): boolean {
  const [x, y] = pt
  let odd = false
  let near = Infinity
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i] ?? [0, 0]
    const [bx, by2] = poly[j] ?? [0, 0]
    if (ay > y !== by2 > y && x < ((bx - ax) * (y - ay)) / (by2 - ay) + ax) odd = !odd
    const L = Math.hypot(bx - ax, by2 - ay) || 1
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by2 - ay)) / (L * L)))
    near = Math.min(near, Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by2 - ay))))
  }
  return odd && near > by
}

describe('the links on the main index (board V-18, 10 Dec 2026)', () => {
  const plate = (key: string, group: string, x: number, y: number, r = 40): Plate => ({ key, group, x, y, r })

  it('links neighbours of one series from picture edge to picture edge, and never two series', () => {
    // three in a row in M, and one of D just as close to the last
    const plates = [plate('M-1', 'M', 100, 100), plate('M-2', 'M', 186, 100), plate('M-3', 'M', 272, 100), plate('D-1', 'D', 358, 100)]
    const links = shapes(linkPath({ plates }))
    expect(links).toHaveLength(2)
    for (const [[x1, y1], [x2, y2]] of links as [[number, number], [number, number]][]) {
      expect(y1).toBe(100)
      expect(y2).toBe(100)
      // the pictures are drawn smaller than their plates; the links start and end on their edges
      expect(Math.abs(x2 - x1)).toBeCloseTo(86 - 2 * 40 * CELLS.picture, 0)
      expect(Math.max(x1, x2)).toBeLessThan(358 - 40 * CELLS.picture)
    }
  })

  it('leaves out a pair too far apart to read as neighbours, and the long way round a triangle', () => {
    const far = linkPath({ plates: [plate('M-1', 'M', 100, 100), plate('M-2', 'M', 100 + 80 * CELLS.reach + 5, 100)] })
    expect(far).toBe('')
    // four in a square: the sides are linked, the diagonals are not both drawn (they would cross)
    const sq = shapes(linkPath({ plates: [plate('a', 'M', 0, 0), plate('b', 'M', 90, 0), plate('c', 'M', 90, 90), plate('d', 'M', 0, 90)] }))
    expect(sq.length).toBeLessThanOrEqual(5)
    expect(sq.length).toBeGreaterThanOrEqual(4)
  })
})

describe('the fine cells on a series page (board V-18, 10 Dec 2026)', () => {
  const studio: PackItem[] = Array.from({ length: 12 }, (_, i) => ({ key: `S-${String(501 + i)}`, group: 'S' }))
  const four: PackItem[] = [
    ...Array.from({ length: 20 }, (_, i) => ({ key: `M-${String(101 + i)}`, group: 'M' })),
    ...Array.from({ length: 10 }, (_, i) => ({ key: `D-${String(201 + i)}`, group: 'D' })),
    ...studio,
  ]
  const groups = ['M', 'D', 'T', 'F', 'S']

  it('draws whole cells near the pictures only, inside the frame and below the names', () => {
    for (const [width, list] of [
      [1270, studio],
      [312, studio],
      [312, four],
    ] as const) {
      const o = packOptions(width, list, groups)
      const p = packPlates(list, o)
      const cells = shapes(cellPath(p, { width, head: PACK.head, stack: o.stack }))
      expect(cells.length).toBeGreaterThan(200)
      const near = (x: number, y: number) => Math.min(...p.plates.map((a) => Math.hypot(x - a.x, y - a.y) - a.r))
      for (const cell of cells) {
        expect(cell.length).toBeGreaterThanOrEqual(3)
        for (const [x, y] of cell) {
          // never cut by the frame
          expect(x).toBeGreaterThan(0.5)
          expect(x).toBeLessThan(width - 0.5)
          expect(y).toBeGreaterThan(PACK.head + 0.5)
          expect(y).toBeLessThan(p.height - 0.5)
          // a ragged edge close round the pictures, not a field over the whole frame
          expect(near(x, y)).toBeLessThan(CELLS.margin + 40)
        }
        // never over a series' name (stacked, the names sit between the series)
        const cx = cell.reduce((s, q) => s + q[0], 0) / cell.length
        const cy = cell.reduce((s, q) => s + q[1], 0) / cell.length
        for (const l of p.labels) expect(cy > l.y - 4 && cy < l.y + PACK.head - 8 && Math.abs(cx - l.x) < 110).toBe(false)
      }
    }
  }, 30_000)

  it('rounds the cells on the edge into bubbles: outside walls bulge out, into open paper only (Gil, 10 Dec 2026)', () => {
    for (const [width, list] of [
      [1270, studio],
      [312, four],
    ] as const) {
      const o = packOptions(width, list, groups)
      const p = packPlates(list, o)
      const cells = parse(cellPath(p, { width, head: PACK.head, stack: o.stack }))
      const arcs = cells.flatMap((c) => c.arcs.map((a) => ({ a, c })))
      // the edge is a rim of bubbles; the walls inside stay straight
      expect(arcs.length).toBeGreaterThan(100)
      expect(cells.filter((c) => c.arcs.length).length).toBeLessThan(cells.length * 0.4)
      const boxes = cells.map((c) => [Math.min(...c.points.map((q) => q[0])), Math.min(...c.points.map((q) => q[1])), Math.max(...c.points.map((q) => q[0])), Math.max(...c.points.map((q) => q[1]))])
      const wrong: string[] = []
      for (const { a, c } of arcs) {
        const [tx, ty] = peak(a)
        const n = c.points.length
        const mx = c.points.reduce((t, q) => t + q[0], 0) / n
        const my = c.points.reduce((t, q) => t + q[1], 0) / n
        // outwards, away from the cell's middle
        const mid: Pt = [(a.from[0] + a.to[0]) / 2, (a.from[1] + a.to[1]) / 2]
        if (Math.hypot(tx - mx, ty - my) <= Math.hypot(mid[0] - mx, mid[1] - my)) wrong.push(`inwards at ${String(tx)},${String(ty)}`)
        // never into a picture (those walls stay straight under it) or into another drawn cell
        if (p.plates.some((q) => Math.hypot(tx - q.x, ty - q.y) < q.r - 1.5)) wrong.push(`into a picture at ${String(tx)},${String(ty)}`)
        cells.forEach((other, k) => {
          const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = boxes[k] ?? []
          if (other !== c && tx > x0 && tx < x1 && ty > y0 && ty < y1 && inside([tx, ty], other.points, 0.5)) wrong.push(`into a cell at ${String(tx)},${String(ty)}`)
        })
      }
      expect(wrong).toEqual([])
      // no two bubbles cross: each arc as a polyline of 8 pieces, tested against the others nearby
      const poly = (a: Arc): Pt[] => {
        const [tx, ty] = peak(a)
        // a quadratic through the ends and the middle is close enough to a small arc for this
        const qx = 2 * tx - (a.from[0] + a.to[0]) / 2
        const qy = 2 * ty - (a.from[1] + a.to[1]) / 2
        return Array.from({ length: 9 }, (_, k) => {
          const t = k / 8
          return [(1 - t) ** 2 * a.from[0] + 2 * t * (1 - t) * qx + t * t * a.to[0], (1 - t) ** 2 * a.from[1] + 2 * t * (1 - t) * qy + t * t * a.to[1]] as Pt
        })
      }
      const cross = (p1: Pt, p2: Pt, p3: Pt, p4: Pt) => {
        const d = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        return d(p1, p2, p3) * d(p1, p2, p4) < 0 && d(p3, p4, p1) * d(p3, p4, p2) < 0
      }
      const lines = arcs.map(({ a, c }) => ({ c, pts: poly(a) }))
      let crossings = 0
      for (let i = 0; i < lines.length; i++) {
        for (let j = i + 1; j < lines.length; j++) {
          const A = lines[i]
          const B = lines[j]
          if (!A || !B || A.c === B.c) continue
          const a0 = A.pts[0] ?? [0, 0]
          const b0 = B.pts[0] ?? [0, 0]
          if (Math.abs(a0[0] - b0[0]) > 30 || Math.abs(a0[1] - b0[1]) > 30) continue
          // skip the first and last pieces, where bubbles meet at a shared corner
          for (let u = 1; u < 7; u++) for (let v = 1; v < 7; v++) if (cross(A.pts[u] ?? a0, A.pts[u + 1] ?? a0, B.pts[v] ?? b0, B.pts[v + 1] ?? b0)) crossings++
        }
      }
      expect(crossings).toBe(0)
    }
  }, 30_000)

  it('makes the same cells for the same plates, so a layout never flickers', () => {
    const o = packOptions(1270, studio, groups)
    const p = packPlates(studio, o)
    const a = cellPath(p, { width: 1270, head: PACK.head, stack: false })
    expect(cellPath(p, { width: 1270, head: PACK.head, stack: false })).toBe(a)
    expect(cellPath(p, { width: 1270, head: PACK.head, stack: false, seed: 9 })).not.toBe(a)
  })

  it('grades the cells: small at a picture’s edge, larger further out', () => {
    const o = packOptions(1270, studio, groups)
    const p = packPlates(studio, o)
    const cells = shapes(cellPath(p, { width: 1270, head: PACK.head, stack: false }))
    const area = (c: [number, number][]) => Math.abs(c.reduce((s, [x, y], i) => s + x * (c[(i + 1) % c.length]?.[1] ?? 0) - (c[(i + 1) % c.length]?.[0] ?? 0) * y, 0)) / 2
    const near = (c: [number, number][]) => {
      const cx = c.reduce((s, q) => s + q[0], 0) / c.length
      const cy = c.reduce((s, q) => s + q[1], 0) / c.length
      return Math.min(...p.plates.map((a) => Math.hypot(cx - a.x, cy - a.y) - a.r))
    }
    const median = (v: number[]) => v.sort((x, y) => x - y)[Math.floor(v.length / 2)] ?? 0
    const inner = median(cells.filter((c) => near(c) < 4).map(area))
    const outer = median(cells.filter((c) => near(c) > 10).map(area))
    expect(outer).toBeGreaterThan(inner * 1.5)
  })
})
