// The park key plan as a generator: one seed in, one park out. The eight gardens keep their places and letters
// (so the map still works for finding your way), and the seed changes everything else: the cells, the paths,
// the lake and the walks. Plain TypeScript with no DOM; it runs at build time.
//
// The cells and the shape operations come from Voronoi Studio and the walks from Route Map Studio, both git
// submodules in vendor/, so a fix in either app reaches the park with a submodule update.
import { buildDiagram, uniqueEdges } from '../../vendor/voronoi-studio/src/voronoi/diagram'
import { clipHalfPlane, ellipsePolygon, normalize, type Polygon } from '../../vendor/voronoi-studio/src/voronoi/geometry'
import { createRng } from '../../vendor/voronoi-studio/src/voronoi/random'
import { sheetRegion } from '../../vendor/voronoi-studio/src/voronoi/region'
import { relax } from '../../vendor/voronoi-studio/src/voronoi/relax'
import { seedPoints } from '../../vendor/voronoi-studio/src/voronoi/seeding'
import { difference, offset } from '../../vendor/voronoi-studio/src/voronoi/shape'
import { buildGraph, nearestNode, shortestPath } from '../../vendor/route-map-studio/src/map/graph'
import type { Feature, LonLat } from '../../vendor/route-map-studio/src/map/types'
import { DOOR, PLAN, ROOMS, type RoomKey } from '../lib/keyplan'
import { withSteadyMath } from './steady-math'

export type Pt = [number, number]
export type { Polygon }

const W = PLAN.width
const H = PLAN.height
/** The gate in the bottom wall, and the line its path follows up to the fountain. */
export const GATE = { from: DOOR.from, to: DOOR.to, x: (DOOR.from + DOOR.to) / 2 }
/** The fountain plaza inside the gate: centre x, centre y, radius. */
export const PLAZA: readonly [number, number, number] = [4, 12.6, 1.9]
/** Half a path: lawns pull back this far from every garden edge and from the wall, so every path is one width. */
export const HALF = 0.55
/** The lake keeps a full path from the lawns, the same gap as between two lawns (Gil's pick on board P-4). */
const LAKE_GAP = 2 * HALF
/** The side of a 24 px square at the full 3.4 px a unit: every garden's link holds one, centred on its letter. */
export const TARGET = 24 / 3.4
/** Half the letter's knockout in the 150 px footer (11 by 12 px at 3.4 px a unit), plus a little air. */
export const LETTER_HALF: Pt = [(10 * 0.62 + 5) / (150 / W) / 2 + 0.3, (10 * 0.95 + 2.5) / (150 / W) / 2 + 0.3]

export interface Park {
  seed: number
  /** One set of rings per garden, in ROOMS order. */
  lawns: Polygon[][]
  /**
   * Each garden's link area: its whole share of the park (its cells, with half of every path round it and its
   * part of the lake), plus a TARGET square round its letter. The areas tile the plan, so a tap anywhere lands
   * on a garden, and each holds a 24 px square in the full-size footer (WCAG 2.2, SC 2.5.8).
   */
  areas: Polygon[][]
  lake: Polygon[]
  /** The red walk from the gate to each garden, along the paths. */
  walks: Record<RoomKey, Pt[]>
  /** Why this seed can't be used. A park with any problem is left out of the pool. */
  problems: string[]
}

const DENSITY = { mode: 'none' as const, strength: 1, angle: 0, invert: false }
const rect = sheetRegion(W, H, 'rect')
const at = <T>(list: ArrayLike<T>, i: number): T => list[i] as T

export function areaOf(rings: Polygon[]): number {
  let total = 0
  for (const ring of rings) {
    let s = 0
    ring.forEach(([x, y], i) => {
      const [x2, y2] = at(ring, (i + 1) % ring.length)
      s += x * y2 - x2 * y
    })
    total += Math.abs(s) / 2
  }
  return total
}

/** Even-odd point in polygon test over all the rings, so holes count as outside. */
export function inside(rings: Polygon[], x: number, y: number): boolean {
  let c = false
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = at(r, i)
      const [xj, yj] = at(r, j)
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
    }
  }
  return c
}

/**
 * Can an axis-aligned square of this side sit wholly inside the shape? WCAG 2.2's target size test (SC 2.5.8)
 * asks this of every link, 24 by 24 CSS px. Tries corners on a 0.25-unit grid; a square is inside when its edges
 * are and no corner of the shape pokes into it.
 */
export function holdsSquare(rings: Polygon[], side: number): boolean {
  const pts = rings.flat()
  if (!pts.length) return false
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const n = Math.max(4, Math.ceil(side / 0.25))
  for (let x = Math.min(...xs); x + side <= Math.max(...xs); x += 0.25) {
    for (let y = Math.min(...ys); y + side <= Math.max(...ys); y += 0.25) {
      if (!inside(rings, x + side / 2, y + side / 2)) continue
      let ok = true
      for (let i = 0; i <= n && ok; i++) {
        const t = (side * i) / n
        ok = inside(rings, x + t, y) && inside(rings, x + t, y + side) && inside(rings, x, y + t) && inside(rings, x + side, y + t)
      }
      if (ok && pts.every(([px, py]) => px <= x || px >= x + side || py <= y || py >= y + side)) return true
    }
  }
  return false
}

function nearestAnchor(x: number, y: number): number {
  let best = 0
  let bd = Infinity
  ROOMS.forEach((a, i) => {
    const d = (x - a.at[0]) ** 2 + (y - a.at[1]) ** 2
    if (d < bd) {
      bd = d
      best = i
    }
  })
  return best
}

/** The intersection of two shapes, from two differences. */
const both = (x: Polygon[], y: Polygon[]) => difference(x, difference(x, y))

/**
 * What a step along the wall walk costs a walk, against 1 for a step on the paths through the park, so a walk takes
 * the wall walk only where there is no fair way through. At 1, over half of all walking ran along the wall, which
 * read as a red underline on it (board W-1); at 3 it is under 3 %.
 */
export const WALL_WALK_COST = 3
/** What ending on the wall walk adds to a walk, in units, so a walk ends on a path beside its garden where it can. */
export const WALL_END_COST = 4

/**
 * The park for one seed, the same bits on every computer: Math.sin, Math.cos and Math.atan2 differ in the last bit
 * between chips, so they run as the steady versions while the park is made (steady-math.ts).
 */
export function makePark(seed: number, costs: { wallCost?: number; wallEnd?: number } = {}): Park {
  return withSteadyMath(() => buildPark(seed, costs))
}

function buildPark(seed: number, { wallCost = WALL_WALK_COST, wallEnd = WALL_END_COST }: { wallCost?: number; wallEnd?: number }): Park {
  const problems: string[] = []
  const rng = createRng(seed * 7919 + 13)

  // ---- cells and gardens (Voronoi Studio) ----
  const seeds = seedPoints({ count: 48, placement: 'even', autoSpacing: true, spacing: 1, tries: 30, jitter: 0, seed, density: DENSITY }, rect)
  const pts = relax(seeds.points, rect, DENSITY, 40).points
  const { cells, internal } = buildDiagram(pts, rect)
  const sites = [...Array(pts.length / 2).keys()].map((k): Pt => [at(pts, 2 * k), at(pts, 2 * k + 1)])
  const district = sites.map(([x, y]) => nearestAnchor(x, y))
  // every cell under a letter (with a path's width of air) joins that letter's garden, so no path runs under a
  // letter; a cell under two letters stays with the nearer one
  const claims = cells.map(() => new Set<number>())
  ROOMS.forEach((a, g) => {
    if (!a.letter) return
    const hx = LETTER_HALF[0] - 0.3 + HALF + 0.35
    const hy = LETTER_HALF[1] - 0.3 + HALF + 0.35
    cells.forEach((c, k) => {
      const ring = c?.[0]
      if (!ring) return
      for (let i = 0; i <= 6; i++) {
        for (let j = 0; j <= 6; j++) {
          if (inside([ring], a.at[0] - hx + (2 * hx * i) / 6, a.at[1] - hy + (2 * hy * j) / 6)) {
            claims[k]?.add(g)
            return
          }
        }
      }
    })
  })
  claims.forEach((c, k) => {
    if (c.size === 1) district[k] = at([...c], 0)
  })
  const pairOf = (s: readonly number[]) => {
    const mx = (at(s, 0) + at(s, 2)) / 2
    const my = (at(s, 1) + at(s, 3)) / 2
    const near = sites.map(([x, y], k) => [(x - mx) ** 2 + (y - my) ** 2, k] as const).sort((a, b) => a[0] - b[0])
    return [near[0]?.[1] ?? 0, near[1]?.[1] ?? 0] as const
  }
  // the paths run between gardens, along cell edges whose two cells belong to different gardens
  const mains = internal.filter((s) => {
    const [a, b] = pairOf(s)
    return district[a] !== district[b]
  })
  const { boundary } = uniqueEdges(cells)

  // ---- lawns: merged cells, pulled in from the wall and the paths, rounded inside and out ----
  const offWall = (c: Polygon) => clipHalfPlane(clipHalfPlane(clipHalfPlane(clipHalfPlane(c, 1, 0, HALF), -1, 0, -(W - HALF)), 0, 1, HALF), 0, -1, -(H - HALF))
  const plazaCut = ellipsePolygon(PLAZA[0], PLAZA[1], PLAZA[2] + 0.45, PLAZA[2] + 0.45, 64)
  const gatePath: Polygon = [[GATE.x - HALF, H + 1], [GATE.x + HALF, H + 1], [GATE.x + HALF, PLAZA[1]], [GATE.x - HALF, PLAZA[1]]]
  const rough = ROOMS.map((_, i) => {
    const own = cells.flatMap((c, k) => (c && district[k] === i ? [offWall(normalize(at(c, 0)))] : []))
    let r = offset(offset(own, 0.02), -(HALF + 0.02))
    r = offset(offset(r, -1.3), 1.3) // round the outside corners
    r = offset(offset(r, 0.9), -0.9) // round the inside corners
    return difference(difference(r, [plazaCut]), [gatePath]) // one at a time: the two overlap and wind opposite ways
  })

  // ---- the lake: a wobbly ellipse in the open middle, kept clear of the letters (round-cornered, so the shore
  // gets coves rather than straight cuts) and shrunk until the letters and walls take little of it ----
  let lake: Polygon[] = []
  const edge = 2 * HALF + LAKE_GAP
  const room: Polygon = [[GATE.x + 4.6, edge], [W - edge, edge], [W - edge, H - edge], [GATE.x + 4.6, H - edge]]
  const boxes = ROOMS.flatMap((an): Polygon[] => {
    if (!an.letter) return []
    const hx = LETTER_HALF[0] - 0.3
    const hy = LETTER_HALF[1] - 0.3
    return [[[an.at[0] - hx, an.at[1] - hy], [an.at[0] + hx, an.at[1] - hy], [an.at[0] + hx, an.at[1] + hy], [an.at[0] - hx, an.at[1] + hy]]]
  })
  const free = difference([room], offset(boxes, LAKE_GAP + 0.35))
  let best = 0
  for (let tries = 0; tries < 14; tries++) {
    const cx = 22 + rng() * 5
    const cy = 9.5 + rng() * 3
    const rx = 5.5 + rng() * 3
    const ry = 3.4 + rng() * 1.6
    const tilt = (rng() - 0.5) * 0.5
    const f1 = rng() * 6.28
    const f2 = rng() * 6.28
    const a1 = 0.08 + rng() * 0.12
    const a2 = 0.05 + rng() * 0.08
    for (const scale of [1, 0.92, 0.85, 0.78, 0.72, 0.66]) {
      const e: Polygon = [...Array(96).keys()].map((i): Pt => {
        const t = (i / 96) * Math.PI * 2
        const k = (1 + a1 * Math.sin(2 * t + f1) + a2 * Math.sin(3 * t + f2)) * scale
        const x = Math.cos(t) * rx * k
        const y = Math.sin(t) * ry * k
        return [cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt)]
      })
      let k = both([e], free)
      if (areaOf(k) < 0.85 * areaOf([e])) continue // still too much cut away: shrink
      k = offset(offset(k, -1.2), 1.2)
      k = offset(offset(k, 0.8), -0.8)
      const big = k.map((ring) => [ring]).sort((p, q) => areaOf(q) - areaOf(p))[0] ?? []
      if (areaOf(big) > best && areaOf(big) > 30) {
        lake = big
        best = areaOf(big)
      }
      break
    }
  }
  const inner: Polygon = [[0, 0], [W, 0], [W, H], [0, H]]
  let dry = rough
  if (!lake.length) problems.push('no room for the lake')
  else dry = dry.map((r) => difference(r, offset(lake, LAKE_GAP)))
  const water = both(offset(lake, 0.001), [inner])
  const lawns = dry.map((r) => offset(offset(r, -0.55), 0.55).filter((ring) => areaOf([ring]) > 3)) // no slivers by the water

  // ---- each garden's link: its cells, plus a square round its letter a little over 24 px (WCAG 2.2, SC 2.5.8), so
  // every link holds one in the full-size footer. A square gives up any other garden's lawn it reaches over, as long
  // as it still holds 24 px; the closest two letters, home and M, are 8.35 units apart, so no two squares overlap ----
  const side = TARGET + 0.3
  const mine = ROOMS.map((r, i): Polygon[] => {
    const [x, y] = [r.at[0] - side / 2, r.at[1] - side / 2]
    const square = normalize([[x, y], [x + side, y], [x + side, y + side], [x, y + side]])
    const cut = difference([square], lawns.filter((_, j) => j !== i).flat())
    return holdsSquare(cut, TARGET) ? cut : [square]
  })
  const merge = (rings: Polygon[]) => offset(offset(rings, 0.001), -0.001) // a union that keeps the outline where it was
  const areas = ROOMS.map((_, i) => {
    const share = merge(cells.flatMap((c, k) => (c && district[k] === i ? [normalize(at(c, 0))] : [])))
    return merge([...difference(share, mine.filter((_, j) => j !== i).flat()), ...at(mine, i)])
  })

  // ---- walks from the gate to each garden (Route Map Studio), smoothed ----
  // Route Map Studio works in longitude and latitude; the plan's units map onto a tiny patch of the globe
  const toLL = (x: number, y: number): LonLat => [x * 1e-4, -y * 1e-4]
  const fromLL = (p: LonLat): Pt => [p[0] / 1e-4, -p[1] / 1e-4]
  const clampX = (x: number) => Math.min(W - HALF, Math.max(HALF, x))
  const clampY = (y: number) => Math.min(H - HALF, Math.max(HALF, y))
  const segs = [...mains, ...boundary].map((s): [Pt, Pt] => [[clampX(at(s, 0)), clampY(at(s, 1))], [clampX(at(s, 2)), clampY(at(s, 3))]])
  const feats: Feature[] = []
  const line = (p: Pt[]) => feats.push({ layer: 'paths', kind: 'line', hw: 'footway', parts: [p.map(([x, y]) => toLL(x, y))] })
  if (lake.length) {
    // the shore walk runs down the middle of the gap round the lake; paths that reach the water join it
    const wet = offset(lake, HALF)
    const first = wet[0] ?? []
    const ring = first.filter((_, i) => i % Math.max(1, Math.floor(first.length / 48)) === 0)
    for (let i = 0; i < ring.length; i++) line([at(ring, i), at(ring, (i + 1) % ring.length)])
    const nearestOnRing = (p: Pt) => ring.reduce((b, q) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(b[0] - p[0], b[1] - p[1]) ? q : b), at(ring, 0))
    for (const [a, b] of segs) {
      const steps = 24
      const pts: Pt[] = [...Array(steps + 1).keys()].map((k) => [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps])
      const dryAt = pts.map(([x, y]) => !inside(wet, x, y))
      // keep the dry runs, and tie each end that meets the shore walk to it
      let k = 0
      while (k <= steps) {
        if (!dryAt[k]) {
          k++
          continue
        }
        const s0 = k
        while (k <= steps && dryAt[k]) k++
        const p0 = at(pts, s0)
        const p1 = at(pts, k - 1)
        if (k - 1 > s0) line([p0, p1])
        if (s0 > 0) line([p0, nearestOnRing(p0)])
        if (k - 1 < steps) line([p1, nearestOnRing(p1)])
      }
    }
  } else for (const sg of segs) line(sg)
  const g0 = buildGraph(feats)
  feats.push({ layer: 'paths', kind: 'line', hw: 'footway', parts: [[toLL(GATE.x, H), at(g0.nodes, nearestNode(g0, toLL(GATE.x, H - HALF)))]] })
  const graph = buildGraph(feats)
  // the wall walk runs down the middle of the gap inside the wall, where the clamps put it
  const along = (p: Pt) => [p[0] - HALF, p[0] - (W - HALF), p[1] - HALF, p[1] - (H - HALF)].map((d) => Math.abs(d) < 1e-6)
  const onWall = (p: Pt, q: Pt) => {
    const [a, b] = [along(p), along(q)]
    return a.some((v, k) => v && b[k])
  }
  if (wallCost !== 1) {
    graph.adj.forEach((edges, i) => {
      for (const e of edges) if (onWall(fromLL(at(graph.nodes, i)), fromLL(at(graph.nodes, e.to)))) e.w *= wallCost
    })
  }
  const from = nearestNode(graph, toLL(GATE.x, H))
  const touches = (x: number, y: number) => {
    const d = sites.map(([sx, sy]) => Math.hypot(sx - x, sy - y))
    const min = Math.min(...d)
    return new Set(d.flatMap((v, k) => (v < min + 1e-3 ? [at(district, k)] : [])))
  }
  const lengthOf = (p: Pt[]) =>
    p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - at(p, i)[0], q[1] - at(p, i)[1]) * (onWall(at(p, i), q) ? wallCost : 1), 0)
  const walks = {} as Record<RoomKey, Pt[]>
  ROOMS.forEach((a, idx) => {
    if (a.key === 'home') {
      walks.home = [[GATE.x, H], [GATE.x, PLAZA[1] + PLAZA[2] + 0.25]]
      return
    }
    let route: Pt[] = []
    let bl = Infinity
    graph.nodes.forEach((node, i) => {
      const [x, y] = fromLL(node)
      const ux = x === HALF ? 0 : x === W - HALF ? W : x
      const uy = y === HALF ? 0 : y === H - HALF ? H : y
      if (!touches(ux, uy).has(idx)) return
      const p = (shortestPath(graph, from, i) ?? []).map(fromLL)
      if (!p.length) return
      const l = lengthOf(p) + 0.6 * Math.hypot(x - a.at[0], y - a.at[1]) + (along([x, y]).some(Boolean) ? wallEnd : 0)
      if (l < bl) {
        bl = l
        route = p
      }
    })
    walks[a.key] = chaikin(route, 3)
  })

  // ---- checks: a seed that fails any of these is left out ----
  ROOMS.forEach((a, g) => {
    const lawn = at(lawns, g)
    if (!lawn.length) {
      problems.push(`${a.key}: no lawn`)
      return
    }
    if (a.letter) {
      const hx = LETTER_HALF[0] - 0.3
      const hy = LETTER_HALF[1] - 0.3
      const corners: Pt[] = [[a.at[0] - hx, a.at[1] - hy], [a.at[0] + hx, a.at[1] - hy], [a.at[0] - hx, a.at[1] + hy], [a.at[0] + hx, a.at[1] + hy]]
      if (!corners.every(([x, y]) => inside(lawn, x, y))) problems.push(`${a.key}: letter off its lawn`)
    }
    if (!offset(lawn, -1.6).length) problems.push(`${a.key}: lawn thinner than 3.2 units`)
    if (!holdsSquare(at(areas, g), TARGET)) problems.push(`${a.key}: link can't hold a 24 px square`)
    if (a.key !== 'home' && lawn.length > 1) problems.push(`${a.key}: the lake splits the garden`)
    const w = walks[a.key]
    if (w.length < 2) problems.push(`${a.key}: no walk`)
    else {
      // the walk keeps to the paths: under 3 % of it may brush a lawn, where the curve cuts a corner
      const onLawn = w.filter(([x, y]) => lawns.some((l) => inside(l, x, y))).length
      if (onLawn / w.length > 0.03) problems.push(`${a.key}: walk crosses a lawn (${String(Math.round((onLawn / w.length) * 100))} %)`)
      const wet = w.filter(([x, y]) => inside(water, x, y)).length
      if (wet / w.length > 0.02) problems.push(`${a.key}: walk goes through water`)
    }
  })
  return { seed, lawns, areas, lake: water, walks, problems }
}

/** Chaikin's corner cutting, ends kept: turns the walk's straight legs into a curve. */
function chaikin(p: Pt[], times: number): Pt[] {
  let q = p
  for (let t = 0; t < times; t++) {
    if (q.length < 3) return q
    const out: Pt[] = [at(q, 0)]
    for (let i = 0; i < q.length - 1; i++) {
      const [ax, ay] = at(q, i)
      const [bx, by] = at(q, i + 1)
      out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75])
    }
    out.push(at(q, q.length - 1))
    q = out
  }
  return q
}
