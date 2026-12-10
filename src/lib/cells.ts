// Voronoi drawn round the packed work index (board V-18, 10 Dec 2026; Gil's pick: Delaunay links on the main
// index, fine cells on each series page). The pictures stay whole and round; the lines go in the paper between.
// Plain arithmetic with a seeded random, so the same plates always get the same lines.
import { Delaunay } from 'd3-delaunay'
import { PACK, type Packed } from './pack'

/** How the lines are drawn. */
export const CELLS = {
  /** On the main index each picture is drawn this much smaller than its plate, so the links between show. */
  picture: PACK.picture,
  /** Two plates of one series are linked when their centres are closer than this many times their radii. */
  reach: 1.35,
  /** A fine cell is kept when its point lies within this many px of a plate's edge (wide frame, phone). */
  margin: 16,
  marginStacked: 12,
  /** Cells per px²: a sparse floor, and a peak at each picture's edge falling away over `falloff` px. */
  floor: 1 / 300,
  peak: 1 / 14,
  falloff: 6,
  /** How far an outside wall bulges, as a share of its length (a half circle is 0.5). */
  bubble: 0.3,
  /** Lloyd steps that even out the cells. */
  steps: 14,
} as const

const f1 = (v: number) => String(Math.round(v * 10) / 10)

/**
 * The Delaunay links between neighbouring plates of one series, as an SVG path: each runs from one picture's edge
 * to the other's, the pictures being `CELLS.picture` of their plates. About 0.14 ms for 74 plates, so the page
 * redraws it on every frame of a move.
 */
export function linkPath(p: Pick<Packed, 'plates'>): string {
  const n = p.plates.length
  if (n < 2) return ''
  const pts = new Float64Array(2 * n)
  p.plates.forEach((a, i) => {
    pts[2 * i] = a.x
    pts[2 * i + 1] = a.y
  })
  const d = new Delaunay(pts)
  const out: string[] = []
  const add = (i: number, j: number) => {
    const a = p.plates[i]
    const b = p.plates[j]
    if (!a || !b || a.group !== b.group) return
    const L = Math.hypot(b.x - a.x, b.y - a.y)
    if (L > (a.r + b.r) * CELLS.reach || L <= (a.r + b.r) * CELLS.picture) return
    const ux = (b.x - a.x) / L
    const uy = (b.y - a.y) / L
    const ra = a.r * CELLS.picture
    const rb = b.r * CELLS.picture
    out.push(`M${f1(a.x + ux * ra)},${f1(a.y + uy * ra)}L${f1(b.x - ux * rb)},${f1(b.y - uy * rb)}`)
  }
  const { triangles, halfedges } = d
  for (let e = 0; e < triangles.length; e++) {
    if ((halfedges[e] ?? -1) > e) continue // each shared edge once
    add(triangles[e] ?? 0, triangles[e % 3 === 2 ? e - 2 : e + 1] ?? 0)
  }
  // fewer than three plates, or all in a line: no triangles, so link them in order
  if (!triangles.length) for (let i = 1; i < n; i++) add(i - 1, i)
  return out.join('')
}

/** A small seeded random (mulberry32), so a layout always gets the same cells. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface CellOptions {
  width: number
  /** The row of series names on top, which the cells keep below. */
  head: number
  stack: boolean
  seed?: number
}

/**
 * The fine cells round the pictures, as an SVG path: a field of Voronoi cells, small at each picture's edge and
 * growing away from it (Voronoi Studio's density gradient), relaxed with Lloyd steps weighted by the density
 * squared. A cell is kept when its point lies near a plate, and left out where it would meet the frame's edge or
 * a series' name, so each series ends in a ragged edge of whole cells.
 */
export function cellPath(p: Packed, o: CellOptions): string {
  const w = o.width
  const h = p.height
  const top = o.head
  if (!p.plates.length || w <= 0 || h <= top) return ''
  const margin = o.stack ? CELLS.marginStacked : CELLS.margin
  // distance to the nearest plate's edge, on a 4 px grid (negative inside a plate)
  const G = 4
  const gw = Math.ceil(w / G) + 1
  const gh = Math.ceil(h / G) + 1
  const dist = new Float32Array(gw * gh)
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      let d = Infinity
      for (const a of p.plates) d = Math.min(d, Math.hypot(i * G - a.x, j * G - a.y) - a.r)
      dist[j * gw + i] = d
    }
  }
  const dAt = (x: number, y: number) => {
    const i = Math.min(gw - 1, Math.max(0, Math.round(x / G)))
    const j = Math.min(gh - 1, Math.max(0, Math.round(y / G)))
    return dist[j * gw + i] ?? Infinity
  }
  // dense at the edge on both sides, so the cells just outside a picture are small; the floor only outside
  const dens = (d: number) => (d > 0 ? CELLS.floor : 0) + CELLS.peak * Math.exp(-Math.abs(d) / CELLS.falloff)
  // points only where they shape a kept cell: up to a band beyond the margin
  const band = margin + 40
  let total = 0
  let max = 0
  for (let j = Math.ceil(top / G); j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      const d = dist[j * gw + i] ?? Infinity
      if (d > band) continue
      const v = dens(d)
      total += v * G * G
      max = Math.max(max, v)
    }
  }
  const n = Math.round(total)
  if (n < 3) return ''
  const random = rng(o.seed ?? 5)
  const pts = new Float64Array(2 * n)
  for (let k = 0, tries = 0; k < n && tries < n * 400; tries++) {
    const x = random() * w
    const y = top + random() * (h - top)
    const d = dAt(x, y)
    if (d > band || random() * max >= dens(d)) continue
    pts[2 * k] = x
    pts[2 * k + 1] = y
    k++
  }
  const bounds: [number, number, number, number] = [0, top, w, h]
  const delaunay = new Delaunay(pts)
  let voronoi = delaunay.voronoi(bounds)
  for (let s = 0; s < CELLS.steps; s++) {
    for (let i = 0; i < n; i++) {
      const poly = voronoi.cellPolygon(i)
      if (!poly || poly.length < 4) continue
      const [ax, ay] = poly[0] ?? [0, 0]
      let W = 0
      let cx = 0
      let cy = 0
      for (let k = 1; k < poly.length - 2; k++) {
        const [bx, by] = poly[k] ?? [0, 0]
        const [qx, qy] = poly[k + 1] ?? [0, 0]
        const area = Math.abs((bx - ax) * (qy - ay) - (qx - ax) * (by - ay)) / 2
        const mx = (ax + bx + qx) / 3
        const my = (ay + by + qy) / 3
        const v = dens(dAt(mx, my))
        const m = area * v * v
        W += m
        cx += mx * m
        cy += my * m
      }
      if (W > 0) {
        pts[2 * i] = cx / W
        pts[2 * i + 1] = cy / W
      }
    }
    delaunay.update()
    voronoi = delaunay.voronoi(bounds)
  }
  // which cells are drawn (1), and which of the others are open paper (2: too far from a plate; 3: by the
  // frame's edge or a name); the rest lie under the pictures
  const kept = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const x = pts[2 * i] ?? 0
    const y = pts[2 * i + 1] ?? 0
    if (dAt(x, y) > margin) {
      kept[i] = 2
      continue
    }
    if (dAt(x, y) > 0) kept[i] = 3
    // never over a series' name
    if (p.labels.some((l) => y < l.y + top - 8 && y > l.y - 4 && Math.abs(x - l.x) < 110)) continue
    const poly = voronoi.cellPolygon(i)
    if (!poly) continue
    // a cell cut by the frame's edge would end in a straight line; one wholly under a picture is never seen
    let edge = false
    let seen = false
    for (const [px, py] of poly) {
      if (px < 0.5 || px > w - 0.5 || py < top + 0.5 || py > h - 0.5) edge = true
      if (dAt(px, py) > -2) seen = true
    }
    if (!edge && seen) kept[i] = 1
  }
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    if (kept[i] !== 1) continue
    const poly = voronoi.cellPolygon(i)
    if (poly) out.push(bubbleCell(i, poly.slice(0, -1) as [number, number][], pts, [...voronoi.neighbors(i)], kept))
  }
  return out.join('')
}

/**
 * One cell's outline. Its walls shared with drawn cells stay straight; each run of walls on the outside (next to
 * a cell that isn't drawn) becomes one arc bulging outwards, so the edge of a series looks like gathered bubbles,
 * as a raft of soap bubbles meets the air (Gil, 10 Dec 2026).
 */
function bubbleCell(i: number, poly: [number, number][], pts: Float64Array, around: number[], kept: Uint8Array): string {
  const sx = pts[2 * i] ?? 0
  const sy = pts[2 * i + 1] ?? 0
  const m = poly.length
  // for each wall k (from vertex k to k + 1): does it face open paper, and how far is the open cell's point?
  // (walls facing a cell under a picture stay straight: the picture hides them)
  const room = poly.map(([ax, ay], k) => {
    const [bx, by] = poly[(k + 1) % m] ?? [ax, ay]
    const mx = (ax + bx) / 2
    const my = (ay + by) / 2
    const di = Math.hypot(mx - sx, my - sy)
    for (const j of around) {
      // the wall between two cells is the line equally far from both points
      const dj = Math.hypot(mx - (pts[2 * j] ?? 0), my - (pts[2 * j + 1] ?? 0))
      if (Math.abs(dj - di) < 0.25) return kept[j] === 2 || kept[j] === 3 ? dj : 0
    }
    return 0
  })
  const inner = room.map((r) => r === 0)
  if (inner.every((v) => !v)) {
    // alone: a round bubble of the same area
    let area = 0
    poly.forEach(([ax, ay], k) => {
      const [bx, by] = poly[(k + 1) % m] ?? [ax, ay]
      area += ax * by - bx * ay
    })
    const r = Math.sqrt(Math.abs(area) / 2 / Math.PI)
    return `M${f1(sx - r)},${f1(sy)}A${f1(r)},${f1(r)} 0 1 0 ${f1(sx + r)},${f1(sy)}A${f1(r)},${f1(r)} 0 1 0 ${f1(sx - r)},${f1(sy)}Z`
  }
  if (inner.every(Boolean)) return 'M' + poly.map(([x, y]) => `${f1(x)},${f1(y)}`).join('L') + 'Z'
  // start on the first outside wall after an inner one, so each outside run is whole
  let start = 0
  while (inner[start]) start++
  while (!inner[(start - 1 + m) % m]) start = (start - 1 + m) % m
  const at = (k: number) => poly[(start + k) % m] ?? [0, 0]
  const isInner = (k: number) => inner[(start + k) % m] ?? false
  let d = `M${f1(at(0)[0])},${f1(at(0)[1])}`
  let k = 0
  while (k < m) {
    if (isInner(k)) {
      d += `L${f1(at(k + 1)[0])},${f1(at(k + 1)[1])}`
      k++
      continue
    }
    // a run of outside walls, from vertex k to vertex e
    let e = k
    while (e < m && !isInner(e)) e++
    const run: [number, number][] = []
    for (let q = k; q <= e; q++) run.push(at(q))
    // a bubble reaches under half way to the open cell's point, so two from either side never meet
    let most = Infinity
    for (let q = k; q < e; q++) most = Math.min(most, (room[(start + q) % m] ?? 0) * 0.45)
    d += arcs(run, sx, sy, most)
    k = e
  }
  return d + 'Z'
}

/**
 * Arcs over a run of outside walls (its vertices, in order), each bulging outwards past the walls it replaces and
 * at most a half circle. A run that turns too far for one arc is split at its middle vertex.
 */
function arcs(run: [number, number][], sx: number, sy: number, most: number): string {
  const [ax, ay] = run[0] ?? [0, 0]
  const [bx, by] = run[run.length - 1] ?? [0, 0]
  const c = Math.hypot(bx - ax, by - ay)
  const end = `L${f1(bx)},${f1(by)}`
  if (c < 0.2) return end
  let nx = -(by - ay) / c
  let ny = (bx - ax) / c
  const inside = run.slice(1, -1)
  // outwards: towards the walls replaced, or for one wall away from the cell's point
  const side = inside.length
    ? inside.reduce((t, [x, y]) => t + (x - ax) * nx + (y - ay) * ny, 0)
    : nx * ((ax + bx) / 2 - sx) + ny * ((ay + by) / 2 - sy)
  if (side < 0) {
    nx = -nx
    ny = -ny
  }
  const offsets = inside.map(([x, y]) => (x - ax) * nx + (y - ay) * ny)
  const reach = Math.max(0, ...offsets)
  if (inside.length && (reach > c * 0.45 || offsets.some((o) => o < -0.1))) {
    const mid = Math.floor(run.length / 2)
    return arcs(run.slice(0, mid + 1), sx, sy, most) + arcs(run.slice(mid), sx, sy, most)
  }
  const sag = Math.min(c / 2, Math.max(reach * 1.15, Math.min(c * CELLS.bubble, most)))
  const r = (c * c) / 4 / (2 * sag) + sag / 2
  // SVG's sweep flag: 1 when the arc turns from A through its peak the way the axes turn (clockwise on screen)
  const cx = (ax + bx) / 2 - nx * (r - sag)
  const cy = (ay + by) / 2 - ny * (r - sag)
  const px = (ax + bx) / 2 + nx * sag
  const py = (ay + by) / 2 + ny * sag
  const sweep = (ax - cx) * (py - cy) - (ay - cy) * (px - cx) > 0 ? 1 : 0
  return `A${f1(r)},${f1(r)} 0 0 ${String(sweep)} ${f1(bx)},${f1(by)}`
}
