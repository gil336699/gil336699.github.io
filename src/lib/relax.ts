// Relaxing grown lines round one spot (Gil, 14 Dec 2026: "when user click it relax instead of add ring", then "not
// trigger by click but hover"). Two kinds:
// - relaxAround, Lloyd's relaxation: each node near the spot moves part of the way to the centre of its Voronoi
//   cell, the patch of paper nearer it than any other node, so the lines there spread evenly.
// - easeAround: each node moves toward the middle of its two neighbours, so folds ease out and the lines shorten;
//   crowded nodes are dropped, which hands their share of the budget back so the patch grows again.
// Both keep the lines in order: only nodes inside the radius move, a move is capped well under the gap between lines,
// and a move that would make two lines cross is dropped. Only the nodes near the spot are looked at, so the cost
// follows the radius, not the size of the drawing. Plain TypeScript, no DOM, deterministic.
import { Delaunay } from 'd3-delaunay'

export type Line = { closed: boolean; points: Float64Array }

export type RelaxOptions = {
  radius: number // px: nodes this far from the spot move, fading to nothing at the edge
  rounds: number
  strength: number // 0–1: how far a node at the spot moves toward its target each round
  maxMove: number // px: the most any node moves in one round
  frame: [number, number, number, number] // the canvas; Lloyd cells are clipped to it
}

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

// Whether segments a–b and c–d cross at a point inside both.
function crosses(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): boolean {
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx)
  const d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx)
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
  const d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax)
  return d1 * d2 < 0 && d3 * d4 < 0
}

type Node = [number, number] // [line, index into its points]

const copy = (lines: Line[]) => lines.map(l => ({ closed: l.closed, points: Float64Array.from(l.points) }))

// The nodes within `reach` of (x, y).
function nodesNear(lines: Line[], x: number, y: number, reach: number): Node[] {
  const out: Node[] = []
  for (let s = 0; s < lines.length; s++) {
    const p = lines[s]!.points
    for (let i = 0; i < p.length; i += 2) if (Math.abs(p[i]! - x) < reach && Math.abs(p[i + 1]! - y) < reach && Math.hypot(p[i]! - x, p[i + 1]! - y) < reach) out.push([s, i])
  }
  return out
}

// Applies each move [node, dx, dy] unless one of the node's two edges would then cross an edge of a node in `near`.
// A grid of 16 px cells (wider than any edge plus a move) keeps the check to the few edges close by.
function applySafely(lines: Line[], near: Node[], moves: [number, number, number][]): number {
  const C = 16, grid = new Map<number, number[]>()
  const key = (gx: number, gy: number) => gx * 65536 + gy
  near.forEach(([s, i], t) => {
    const p = lines[s]!.points, k = key(Math.floor(p[i]! / C), Math.floor(p[i + 1]! / C))
    const cell = grid.get(k); if (cell) cell.push(t); else grid.set(k, [t])
  })
  let applied = 0
  for (const [k, mx, my] of moves) {
    const [s, i] = near[k]!
    const l = lines[s]!, p = l.points, n = p.length / 2, j = i / 2
    const nx = p[i]! + mx, ny = p[i + 1]! + my
    const nbrs: number[] = []
    if (j > 0 || l.closed) nbrs.push(((j - 1 + n) % n) * 2)
    if (j < n - 1 || l.closed) nbrs.push(((j + 1) % n) * 2)
    let ok = true
    const gx = Math.floor(nx / C), gy = Math.floor(ny / C)
    for (let ox = -1; ox <= 1 && ok; ox++) for (let oy = -1; oy <= 1 && ok; oy++) {
      const cell = grid.get(key(gx + ox, gy + oy)); if (!cell) continue
      for (const t of cell) {
        const [s2, i2] = near[t]!
        const l2 = lines[s2]!, p2 = l2.points, n2 = p2.length / 2, j2 = i2 / 2
        const ends: number[] = []
        if (j2 < n2 - 1 || l2.closed) ends.push(((j2 + 1) % n2) * 2)
        if (j2 > 0 || l2.closed) ends.push(((j2 - 1 + n2) % n2) * 2)
        for (const i3 of ends) for (const q of nbrs) {
          if (s2 === s && (i2 === i || i3 === i || i2 === q || i3 === q)) continue
          if (crosses(nx, ny, p[q]!, p[q + 1]!, p2[i2]!, p2[i2 + 1]!, p2[i3]!, p2[i3 + 1]!)) { ok = false; break }
        }
        if (!ok) break
      }
    }
    if (!ok) continue
    p[i] = nx; p[i + 1] = ny
    applied++
  }
  return applied
}

// Whether the edge from node a to node b of line s would cross an edge of any node in `near` (other than its own).
function shortcutCrosses(lines: Line[], near: Node[], s: number, a: number, b: number): boolean {
  const p = lines[s]!.points, ax = p[a]!, ay = p[a + 1]!, bx = p[b]!, by = p[b + 1]!
  const x0 = Math.min(ax, bx) - 8, x1 = Math.max(ax, bx) + 8, y0 = Math.min(ay, by) - 8, y1 = Math.max(ay, by) + 8
  for (const [s2, i2] of near) {
    const l2 = lines[s2]!, p2 = l2.points, n2 = p2.length / 2, j2 = i2 / 2
    if (p2[i2]! < x0 || p2[i2]! > x1 || p2[i2 + 1]! < y0 || p2[i2 + 1]! > y1) continue
    if (j2 >= n2 - 1 && !l2.closed) continue
    const i3 = ((j2 + 1) % n2) * 2
    if (s2 === s && (i2 === a || i3 === a || i2 === b || i3 === b)) continue
    if (crosses(ax, ay, bx, by, p2[i2]!, p2[i2 + 1]!, p2[i3]!, p2[i3 + 1]!)) return true
  }
  return false
}

const capped = (mx: number, my: number, max: number): [number, number] => {
  const len = Math.hypot(mx, my)
  return len > max ? [(mx * max) / len, (my * max) / len] : [mx, my]
}

/** Lloyd's relaxation round (x, y). Returns new lines (the input is left as it was) and how many node moves were made. */
export function relaxAround(lines: Line[], x: number, y: number, o: RelaxOptions): { lines: Line[]; moved: number } {
  const out = copy(lines)
  const near = nodesNear(out, x, y, o.radius + 3 * o.maxMove + 24) // a ring a little wider holds the cells' shape
  if (near.length < 3) return { lines: out, moved: 0 }
  const coords = new Float64Array(2 * near.length)
  let moved = 0
  for (let round = 0; round < o.rounds; round++) {
    near.forEach(([s, i], k) => { coords[2 * k] = out[s]!.points[i]!; coords[2 * k + 1] = out[s]!.points[i + 1]! })
    const vor = new Delaunay(coords).voronoi(o.frame)
    const moves: [number, number, number][] = []
    for (let k = 0; k < near.length; k++) {
      const px = coords[2 * k]!, py = coords[2 * k + 1]!
      const w = o.strength * smooth(1 - Math.hypot(px - x, py - y) / o.radius)
      if (w <= 0) continue
      const cell = vor.cellPolygon(k)
      if (!cell) continue
      let a = 0, cx = 0, cy = 0 // the cell's centroid (shoelace)
      for (let j = 0; j < cell.length - 1; j++) {
        const [x0, y0] = cell[j]!, [x1, y1] = cell[j + 1]!
        const c = x0 * y1 - x1 * y0
        a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c
      }
      if (Math.abs(a) < 1e-9) continue
      const [mx, my] = capped((cx / (3 * a) - px) * w, (cy / (3 * a) - py) * w, o.maxMove)
      if (Math.hypot(mx, my) > 1e-4) moves.push([k, mx, my])
    }
    moved += applySafely(out, near, moves)
  }
  return { lines: out, moved }
}

/** Eases the folds round (x, y) and drops crowded nodes there. Returns new lines and how many nodes were dropped. */
export function easeAround(lines: Line[], x: number, y: number, o: RelaxOptions & { segment: number }): { lines: Line[]; dropped: number; moved: number; touched: number[] } {
  // only the lines that reach the spot are copied; the rest are shared with the input, which is left as it was
  const out = lines.slice()
  const near = nodesNear(lines, x, y, o.radius + 24)
  const touched = [...new Set(near.map(([s]) => s))]
  for (const s of touched) out[s] = { closed: lines[s]!.closed, points: Float64Array.from(lines[s]!.points) }
  let moved = 0
  for (let round = 0; round < o.rounds; round++) {
    const moves: [number, number, number][] = []
    near.forEach(([s, i], k) => {
      const l = out[s]!, p = l.points, n = p.length / 2, j = i / 2
      if (!l.closed && (j === 0 || j === n - 1)) return
      const w = o.strength * smooth(1 - Math.hypot(p[i]! - x, p[i + 1]! - y) / o.radius)
      if (w <= 0) return
      const a = 2 * ((j - 1 + n) % n), b = 2 * ((j + 1) % n)
      const [mx, my] = capped(((p[a]! + p[b]!) / 2 - p[i]!) * w, ((p[a + 1]! + p[b + 1]!) / 2 - p[i + 1]!) * w, o.maxMove)
      if (Math.hypot(mx, my) > 1e-4) moves.push([k, mx, my])
    })
    moved += applySafely(out, near, moves)
  }
  // drop crowded nodes inside the radius, only on the lines that reach it
  let dropped = 0
  for (const s of touched) {
    const l = out[s]!, p = l.points, n = p.length / 2, keep: number[] = []
    for (let j = 0; j < n; j++) {
      const i = 2 * j
      const end = !l.closed && (j === 0 || j === n - 1)
      if (keep.length && !end && Math.hypot(p[i]! - x, p[i + 1]! - y) < o.radius) {
        const k = keep[keep.length - 1]!
        // dropped only if the shortcut from the last kept node to the next one crosses nothing
        const nx = 2 * ((j + 1) % n)
        if (Math.hypot(p[i]! - p[k]!, p[i + 1]! - p[k + 1]!) < 0.6 * o.segment && !shortcutCrosses(out, near, s, k, nx)) continue
      }
      keep.push(i)
    }
    if (keep.length === n || keep.length < (l.closed ? 3 : 2)) continue
    const q = new Float64Array(2 * keep.length)
    keep.forEach((i, k) => { q[2 * k] = p[i]!; q[2 * k + 1] = p[i + 1]! })
    dropped += n - keep.length
    out[s] = { closed: l.closed, points: q }
  }
  return { lines: out, dropped, moved, touched }
}
