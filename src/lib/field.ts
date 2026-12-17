// The background of the pages without art: About and Journal, Tools and Contact (agreed with Gil 15 Dec 2026; boards
// and notes in local/qa-2026-12-15/cells and local/qa-2026-12-15/easter-egg/NOTE.md). The home page grows a line;
// these pages show a field that lives on seeds (cell centres), not on a grid (Gil's idea).
// - Each seed holds a vector, a direction and a strength, as planar cell polarity does in a tissue: each cell points
//   one way, like the hairs on a fly's wing.
// - At rest the field is the curl of Perlin noise, a slow current that swirls and never pools, and it drifts.
// - The cursor writes into the seeds it passes (along its path, or toward itself), each seed turns toward its
//   Delaunay neighbours, and over its memory time it goes back to the current: flow lines up cells, and they relax.
// - About and Journal draw it as streamlets, Tools and Contact as wing hairs: Gil's two picks from the board.
// This file is the plain arithmetic; the page's canvas is src/client/field.ts.
import { Delaunay } from 'd3-delaunay'
import { current, hash } from './current'
import { falloff } from './lens'

import type { Look } from './fieldpages'

export type { Look }
export interface FieldLook {
  /** what the cursor writes: its direction of travel, or the direction toward itself (a cue the cells follow) */
  cursor: 'flow' | 'toward'
  /** px between seeds */
  spacing: number
  /** a glyph's length, as a share of the spacing */
  size: number
  /** s: how long the cursor's mark takes to fade back to the calm current */
  memory: number
  /** px: how far the cursor reaches */
  reach: number
  /** 0–1: how hard the cursor turns the seeds it reaches */
  push: number
  /** per s: how fast a seed turns toward its neighbours */
  pull: number
  /** 0–1: the calm current's strength, and its feature size in px */
  flow: number
  scale: number
  /** how fast the calm current drifts (0: still) */
  breathe: number
  /** the lines: width at rest and under the cursor (px), strength at rest and under the cursor (0–1) */
  base: number
  peak: number
  rest: number
  strength: number
  /** s: how fast the cursor's heat cools (the home page's 0.9), and the swell curve's softness (src/lib/lens.ts) */
  trail: number
  soft: number
}

/** Gil's two picks from the field board, 15 Dec 2026, as he copied them ("the hair is cool too"). */
export const LOOKS: Record<Look, FieldLook> = {
  stream: { cursor: 'flow', spacing: 8, size: 1, memory: 15, reach: 110, push: 1, pull: 2, flow: 0.6, scale: 1400, breathe: 2, base: 0.2, peak: 1, rest: 0.1, strength: 0.6, trail: 0.9, soft: 1 },
  hair: { cursor: 'toward', spacing: 11, size: 0.75, memory: 3.5, reach: 110, push: 0.7, pull: 2, flow: 0.6, scale: 420, breathe: 2, base: 0.5, peak: 1.8, rest: 0.18, strength: 0.6, trail: 0.9, soft: 0.8 },
}

// ---------- noise ----------

/** A repeatable number in [0, 1) for a pair of integers. */
export { STILL, current, driftSpeed, hash, perlin, perlinSlope, stillAfter } from './current'

// ---------- the seeds ----------

/** Seeds over a w × h paper about `spacing` apart: a jittered triangular lattice in rows, evened out by a couple of
 *  rounds of Lloyd's relaxation, then a ring of still ghosts just outside so the edge seeds have neighbours all round.
 *  The same paper gets the same seeds. Seeds keep their rows' order, so `rowY` (each seed's row) only grows. */
export function seedPaper(w: number, h: number, spacing: number, passes = 2): { pts: Float64Array; n: number; rowY: Float32Array; del: Delaunay<Float64Array> } {
  const sp = spacing, rowH = sp * 0.866
  const real: number[] = [], rows: number[] = []
  let r = 0
  for (let y = rowH / 2; y < h; y += rowH, r++) {
    for (let x = (r % 2 ? sp / 2 : 0) + sp / 4; x < w; x += sp) {
      const jx = (hash(Math.round(x * 7), Math.round(y * 7), 3) - 0.5) * sp * 0.45
      const jy = (hash(Math.round(y * 7), Math.round(x * 7), 5) - 0.5) * sp * 0.45
      real.push(x + jx, y + jy)
      rows.push(y)
    }
  }
  const n = real.length / 2, m = sp * 0.9
  const ghost: number[] = []
  for (let x = -m; x <= w + m; x += sp) ghost.push(x, -m, x, h + m)
  for (let y = 0; y <= h; y += sp) ghost.push(-m, y, w + m, y)
  const pts = Float64Array.from([...real, ...ghost])
  const del = new Delaunay(pts)
  for (let k = 0; k < passes; k++) {
    const vor = del.voronoi([-m, -m, w + m, h + m])
    for (let i = 0; i < n; i++) {
      const c = vor.cellPolygon(i)
      if (!c) continue
      let A = 0, X = 0, Y = 0
      for (let j = 0; j < c.length - 1; j++) {
        const [x0 = 0, y0 = 0] = c[j] ?? [], [x1 = 0, y1 = 0] = c[j + 1] ?? []
        const cr = x0 * y1 - x1 * y0
        A += cr
        X += (x0 + x1) * cr
        Y += (y0 + y1) * cr
      }
      if (Math.abs(A) > 1e-9) {
        pts[2 * i] = Math.max(1, Math.min(w - 1, X / (3 * A)))
        pts[2 * i + 1] = Math.max(1, Math.min(h - 1, Y / (3 * A)))
      }
    }
    del.update()
  }
  return { pts, n, rowY: Float32Array.from(rows), del }
}

/** Each real seed's Delaunay neighbours among the real seeds, as one list: seed i's run from start[i] to start[i+1]. */
export function neighbours(del: Delaunay<Float64Array>, n: number): { start: Uint32Array; list: Uint32Array } {
  const count = new Uint32Array(n + 1)
  const { triangles, halfedges } = del
  const each = (fn: (i: number, j: number) => void) => {
    for (let e = 0; e < halfedges.length; e++) {
      const o = halfedges[e] ?? -1
      if (o !== -1 && o < e) continue // each edge once
      const i = triangles[e] ?? 0, j = triangles[e % 3 === 2 ? e - 2 : e + 1] ?? 0
      if (i < n && j < n) fn(i, j)
    }
  }
  each((i, j) => {
    count[i + 1] = (count[i + 1] ?? 0) + 1
    count[j + 1] = (count[j + 1] ?? 0) + 1
  })
  for (let i = 0; i < n; i++) count[i + 1] = (count[i + 1] ?? 0) + (count[i] ?? 0)
  const start = count.slice(), fill = count.slice(0, n), list = new Uint32Array(count[n] ?? 0)
  const add = (i: number, j: number) => {
    const at = fill[i] ?? 0
    list[at] = j
    fill[i] = at + 1
  }
  each((i, j) => {
    add(i, j)
    add(j, i)
  })
  return { start, list }
}

/** The first index whose row is at or below y (rows only grow). */
function firstRow(rowY: Float32Array, y: number): number {
  let lo = 0, hi = rowY.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if ((rowY[mid] ?? 0) < y) lo = mid + 1
    else hi = mid
  }
  return lo
}

/** Distance from (px, py) to the segment a–b. */
export function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const ex = bx - ax, ey = by - ay, len = ex * ex + ey * ey
  const t = len > 0 ? Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / len)) : 0
  return Math.hypot(ax + t * ex - px, ay + t * ey - py)
}

/**
 * The field on the seeds of one paper. Only a band of seeds near the window is worked each frame; a seed that comes
 * into the band starts calm (it was out of sight longer than its memory, or never stirred).
 */
export class SeedField {
  readonly n: number
  readonly pts: Float64Array
  readonly rowY: Float32Array
  readonly del: Delaunay<Float64Array>
  readonly nb: { start: Uint32Array; list: Uint32Array }
  /** the field at each seed: a vector, its length the strength (0 to 1); the calm current; the cursor's heat */
  readonly q: Float32Array
  readonly qb: Float32Array
  readonly heat: Float32Array
  /** each seed's tint, 0–7 */
  readonly tint: Uint8Array
  clock = 0
  private tick = 0
  private lo = 0
  private hi = 0
  private readonly sum: Float32Array

  constructor(readonly w: number, readonly h: number, readonly look: FieldLook, passes = 2) {
    const s = seedPaper(w, h, look.spacing, passes)
    this.n = s.n
    this.pts = s.pts
    this.rowY = s.rowY
    this.del = s.del
    this.nb = neighbours(s.del, s.n)
    this.q = new Float32Array(2 * s.n)
    this.qb = new Float32Array(2 * s.n)
    this.heat = new Float32Array(s.n)
    this.sum = new Float32Array(2 * s.n)
    this.tint = Uint8Array.from({ length: s.n }, (_, i) => Math.floor(hash(i, 17, 9) * 8))
  }

  /** The seeds with rows between y0 and y1, as [lo, hi). */
  range(y0: number, y1: number): [number, number] {
    return [firstRow(this.rowY, y0 - this.look.spacing), firstRow(this.rowY, y1 + this.look.spacing)]
  }

  /** The calm current at seeds lo to hi now (every third one if `part`). */
  calm(lo: number, hi: number, part = false): void {
    const t = this.clock * this.look.breathe * 0.05, third = this.tick++ % 3, { pts, qb, look } = this
    for (let i = lo; i < hi; i++) {
      if (part && i % 3 !== third) continue
      const [vx, vy] = current(pts[2 * i] ?? 0, pts[2 * i + 1] ?? 0, t, look.scale)
      qb[2 * i] = look.flow * vx
      qb[2 * i + 1] = look.flow * vy
    }
  }

  /** Works the seeds between y0 and y1 from now on; those coming into the band start calm. */
  band(y0: number, y1: number): void {
    const [lo, hi] = this.range(y0, y1)
    const fresh = (a: number, b: number) => {
      if (b <= a) return
      this.calm(a, b)
      this.q.set(this.qb.subarray(2 * a, 2 * b), 2 * a)
      this.heat.fill(0, a, b)
    }
    if (this.hi <= this.lo || hi <= this.lo || lo >= this.hi) fresh(lo, hi)
    else {
      fresh(lo, Math.min(hi, this.lo))
      fresh(Math.max(lo, this.hi), hi)
    }
    this.lo = lo
    this.hi = hi
  }

  /**
   * One step of dt seconds. The pointer (and where it was last step) in paper px, or null. The calm current drifts at
   * `drift` times its speed (0: still; see driftSpeed): its clock runs only as fast, so it eases to a stop and starts
   * again where it stopped, never with a jump. Returns how much changed: `busy` counts the field turning, `stirred`
   * only the heat (the cursor's trail).
   */
  step(dt: number, pointer: readonly [number, number] | null, last: readonly [number, number] | null, drift: number): { busy: number; stirred: number } {
    const { lo, hi, pts, q, qb, heat, look, sum } = this
    const { start, list } = this.nb
    this.clock += dt * drift
    if (drift > 0) this.calm(lo, hi, true)
    let dq = 0, dHeat = 0
    const kh = Math.exp(-dt / Math.max(0.05, look.trail))
    const heat0 = heat.slice(lo, hi)
    for (let i = lo; i < hi; i++) {
      const v = (heat[i] ?? 0) * kh
      heat[i] = v < 0.005 ? 0 : v
    }
    // 1. the cursor writes its direction into the seeds it reaches, and warms them
    if (pointer) {
      const [px, py] = pointer, [lx, ly] = last ?? pointer
      const vx = px - lx, vy = py - ly, len = Math.hypot(vx, vy)
      const ux = len > 0 ? vx / len : 0, uy = len > 0 ? vy / len : 0
      const R = look.reach
      const [a, b] = this.range(Math.min(py, ly) - R, Math.max(py, ly) + R)
      const x0 = Math.min(px, lx) - R, x1 = Math.max(px, lx) + R
      for (let i = Math.max(a, lo); i < Math.min(b, hi); i++) {
        const x = pts[2 * i] ?? 0, y = pts[2 * i + 1] ?? 0
        if (x < x0 || x > x1) continue
        const wgt = falloff(segDist(x, y, lx, ly, px, py), R)
        if (wgt <= 0) continue
        let tx = ux, ty = uy, k = wgt * Math.min(1, len / 8) * look.push
        if (look.cursor === 'toward') {
          const dx = px - x, dy = py - y, d = Math.hypot(dx, dy) || 1
          tx = dx / d
          ty = dy / d
          k = wgt * look.push * Math.min(1, dt * 8)
        }
        if (k > 0) {
          const ox = q[2 * i] ?? 0, oy = q[2 * i + 1] ?? 0
          q[2 * i] = ox + k * (tx - ox)
          q[2 * i + 1] = oy + k * (ty - oy)
          dq = Math.max(dq, Math.abs((q[2 * i] ?? 0) - ox) + Math.abs((q[2 * i + 1] ?? 0) - oy))
        }
        if (wgt > (heat[i] ?? 0)) heat[i] = wgt
      }
    }
    // 2. each seed turns toward its neighbours (cell polarity) and back to the calm current over its memory time
    for (let i = lo; i < hi; i++) {
      let sx = 0, sy = 0
      const s0 = start[i] ?? 0, s1 = start[i + 1] ?? 0
      for (let e = s0; e < s1; e++) {
        const j = list[e] ?? 0
        sx += q[2 * j] ?? 0
        sy += q[2 * j + 1] ?? 0
      }
      const c = s1 - s0
      sum[2 * i] = c ? sx / c : (q[2 * i] ?? 0)
      sum[2 * i + 1] = c ? sy / c : (q[2 * i + 1] ?? 0)
    }
    const kp = 1 - Math.exp(-dt * look.pull), km = 1 - Math.exp(-dt / Math.max(0.05, look.memory))
    for (let i = lo; i < hi; i++) {
      let x = q[2 * i] ?? 0, y = q[2 * i + 1] ?? 0
      x += kp * ((sum[2 * i] ?? 0) - x)
      y += kp * ((sum[2 * i + 1] ?? 0) - y)
      const nx = x + km * ((qb[2 * i] ?? 0) - x), ny = y + km * ((qb[2 * i + 1] ?? 0) - y)
      dq = Math.max(dq, Math.abs(nx - (q[2 * i] ?? 0)) + Math.abs(ny - (q[2 * i + 1] ?? 0)))
      q[2 * i] = nx
      q[2 * i + 1] = ny
      dHeat = Math.max(dHeat, Math.abs((heat[i] ?? 0) - (heat0[i - lo] ?? 0)))
    }
    return { busy: Math.max(dq, dHeat) / 0.002, stirred: dHeat / 0.002 }
  }
}
