// The growth on the home page (board V-15, 10 Dec 2026; reworked 14 Dec 2026 into the page's background): Line
// Growth's engine grows each section's rule into its field, and a click plants a seed that grows with it. This file is the plain arithmetic
// the page needs round the engine: the paper and its holes, where a seed can go, how big the pointer's hole may
// be, the engine's settings and the smooth path. The engine itself is Line Growth's, unchanged (vendor/line-growth).
import { autoTune } from '../../vendor/line-growth/src/growth/autotune'
import type { GrowthParams, Strand } from '../../vendor/line-growth/src/growth/engine'
import type { Polygon } from '../../vendor/line-growth/src/growth/geometry'

/** x0, y0, x1, y1 in CSS pixels, from the hero's top-left corner. */
export type Rect = [number, number, number, number]

export const FIELD = {
  /** One gap between nodes for every line on the canvas: coarse, so the full ground reads as an even, calm texture. */
  segment: 5,
  /** The gap between neighbouring lines once grown, and the gap the outermost line keeps from the canvas's edge
   * (the edge pushes a little harder than the lines push each other), measured with these settings on 14 Dec 2026
   * (local/qa-2026-12-14/measure/spacing.ts). The canvas is set in by their difference, so the white margin at the
   * sheet's frame is one line gap wide, as Gil asked: the edge reads as the next gap in the pattern. */
  lineGap: 8.8,
  edgeGap: 10.1,
  /** Nodes a section brings per square px of its band, a seed's own share, and the canvas's ceiling. */
  nodesPerArea: 1 / 36,
  seedNodes: 600,
  maxNodes: 120000,
  /** A seed's first ring, how far apart a section's own seeds are, and how far from a line a click may plant. */
  seedRadius: 10,
  seedSpacing: 300,
  plantClear: 16,
  /** How far in from the canvas's sides a rule's line starts, and the rows of small seeds that hem it in on both
   * sides, so it can only crinkle into a seam, not grow into a comb: their distance from the rule and spacing. */
  end: 20,
  hemOffset: 22,
  hemSpacing: 56,
  /** A hem seed above a rule may sit this near the lines already there, and its ring is this small, so it never
   * crosses them. */
  hemClear: 10,
  hemRadius: 6,
  /** Steps per drawn frame, and the engine's step scaled down, so the growth is slow enough to watch. */
  perFrame: 1,
  calm: 0.6,
  /** Steps after the canvas reaches its length before it stops, and frames a section's lines may add no nodes
   * before its corals settle into the ground. */
  settleSteps: 150,
  settleFrames: 90,
  /** A line is redrawn only once a node has moved this far, in px, since it was last drawn (15 Dec 2026: rewriting every
   *  path of a regrowing section each frame, and every path on the page every 30 frames, made hovering stutter). */
  redrawShift: 0.25,
  /** How far into the window a section must come to join. */
  reveal: 60,
  /** How near a line a click must be to clear it: just over half a line gap, so on a full canvas every click finds
   * the line it is on, and on open paper a click plants a seed instead. */
  pickReach: 5,
  /** How long a cleared line takes to fade, in ms. */
  fadeMs: 600,
  /** How much a line's two ends move against a middle node: 1, as freely, so a rule's ends slide along the margin
   * and settle where the seam pulls them (Gil, 14 Dec 2026: "the end should be flexible"). Line Growth's own
   * default, 0.15, kept them nearly where they started. */
  endDamping: 1,
  /** The hover ease (Gil's pick on the live board, 14 Dec 2026): under a resting or moving pointer the folds ease out
   * and crowded points drop, then grow back once the pointer moves on. Reach in px, a fade to nothing at its edge;
   * strength the share of the way to the neighbours' middle each tick; each tick moves a point at most `easeMove` px,
   * well under one line gap, and at most `easeHz` ticks a second. */
  easeReach: 80,
  easeStrength: 0.6,
  easeMove: 1.5,
  easeHz: 30,
  /** A pointer that stays within `easeStill` px for `easeRestMs` has eased its clearing; the ease then rests too, so
   * the canvas can settle (QA 14 Dec 2026: a resting mouse kept the canvas growing at full speed for as long as it
   * stayed). */
  easeStill: 6,
  easeRestMs: 10000,
  /** The canvas stops once `stopWindow` steps add fewer than `stopGain` nodes: the engine's own test waits for 300
   * steps with none at all, and a trickle kept the worker busy for about two minutes after the drawing looked done. */
  stopWindow: 300,
  stopGain: 24,
} as const

/**
 * Seeds spread evenly over a field, so it fills as several corals meeting each other and the rule's line, not as one
 * comb hanging from the rule: a grid about `spacing` apart, every other row shifted half a cell, each point nudged a
 * little by a fixed hash so the result is the same on every visit. None sits in the rule's first `top` px.
 */
export function fieldSeeds([x0, y0, x1, y1]: Rect, spacing: number, top: number): [number, number][] {
  const out: [number, number][] = []
  const w = x1 - x0
  const h = y1 - y0 - top
  if (w < spacing / 2 || h < spacing / 2) return out
  const cols = Math.max(1, Math.round(w / spacing))
  const rows = Math.max(1, Math.round(h / spacing))
  const cw = w / cols
  const rh = h / rows
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      // odd rows sit between the even rows' columns; with one column they sit a quarter to the side instead
      const u = r % 2 === 0 ? c + 0.5 : cols === 1 ? 0.5 + (r % 4 === 1 ? 0.25 : -0.25) : c + 1
      if (u >= cols) continue
      const hx = Math.sin((r * 31 + c * 17 + 1) * 12.9898) * 0.22
      const hy = Math.sin((r * 13 + c * 29 + 3) * 78.233) * 0.22
      out.push([x0 + (u + hx) * cw, y0 + top + (r + 0.5 + hy) * rh])
    }
  return out
}

/** A repeatable number in [0, 1) for a pair of whole numbers. */
const hash01 = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v) }

/**
 * Seeds at random in the gaps (Gil, 14 Dec 2026: "random added between points"): as many as fieldSeeds would place,
 * each the best of a dozen repeatable random tries, the one farthest from the seeds already placed (and kept off the
 * sides), so they scatter unevenly but never bunch. The same on every visit.
 */
export function scatterSeeds([x0, y0, x1, y1]: Rect, spacing: number, top: number, avoid: [number, number][] = []): [number, number][] {
  const count = fieldSeeds([x0, y0, x1, y1], spacing, top).length
  const out: [number, number][] = []
  const ya = y0 + top
  for (let n = 0; n < count; n++) {
    let best: [number, number] | null = null, score = -1
    for (let t = 0; t < 12; t++) {
      const x = x0 + hash01(n, t) * (x1 - x0), y = ya + hash01(t + 101, n + 7) * (y1 - ya)
      let d = 2 * Math.min(x - x0, x1 - x, y - ya, y1 - y)
      for (const [px, py] of out) d = Math.min(d, Math.hypot(px - x, py - y))
      for (const [px, py] of avoid) d = Math.min(d, Math.hypot(px - x, py - y))
      if (d > score) { score = d; best = [x, y] }
    }
    out.push(best!)
  }
  return out
}

/** The most open spot within `reach` of (x, y): the best of a dozen repeatable tries, farthest from every point. */
export function openSpot(x: number, y: number, reach: number, points: Float64Array[], salt: number): [number, number, number] {
  let best: [number, number, number] = [x, y, -1]
  for (let t = 0; t < 12; t++) {
    const a = 2 * Math.PI * hash01(salt, t), r = reach * Math.sqrt(hash01(t + 31, salt + 5))
    const cx = x + r * Math.cos(a), cy = y + r * Math.sin(a)
    let d = Infinity
    for (const p of points) for (let k = 0; k < p.length; k += 2) { const e = Math.hypot(p[k]! - cx, p[k + 1]! - cy); if (e < d) d = e }
    if (d > best[2]) best = [cx, cy, d]
  }
  return best
}

/** The seeds that hem a rule in: a row above and a row below, staggered, `offset` from the line. */
export function hemSeeds(x0: number, x1: number, y: number, offset: number, spacing: number): [number, number][] {
  const out: [number, number][] = []
  const n = Math.max(1, Math.round((x1 - x0) / spacing))
  const step = (x1 - x0) / n
  for (let i = 0; i < n; i++) {
    out.push([x0 + (i + 0.5) * step, y - offset])
    out.push([x0 + (i + 1) * step - (i === n - 1 ? step / 2 : 0), y + offset])
  }
  return out
}

/** How far the canvas sits inside the main area: the line gap less the gap the edge keeps (here a hair outside). */
export const canvasInset = (): number => FIELD.lineGap - FIELD.edgeGap

const HUES = [0, 10, -8, 16, -14, 5, -4, 13] as const
const LIGHTS = [0, 0.04, -0.03, 0.06, -0.05, 0.02, 0.07, -0.02] as const

/**
 * Each line's own red: the house red turned a few degrees and a few points lighter or darker, so lines read as one
 * family but each its own (Gil, 14 Dec 2026). A CSS colour, so dark mode's red is the start there.
 */
export function fieldTint(field: number, line: number): string {
  const k = (field * 3 + line) % HUES.length
  const dl = LIGHTS[(field + 2 * line) % LIGHTS.length] ?? 0
  return `oklch(from var(--red) calc(l + ${String(dl)}) c calc(h + ${String(HUES[k] ?? 0)}))`
}



export const rectRing = ([x0, y0, x1, y1]: Rect): Polygon => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
]


/** How far (x, y) is from the paper's edge or the nearest hole; 0 or less when it is in a hole or off the paper. */
export function clearance(x: number, y: number, paper: Rect, holes: readonly Rect[]): number {
  const [x0, y0, x1, y1] = paper
  let best = Math.min(x - x0, x1 - x, y - y0, y1 - y)
  for (const [a, b, c, d] of holes) {
    const dx = Math.max(a - x, 0, x - c)
    const dy = Math.max(b - y, 0, y - d)
    best = Math.min(best, dx === 0 && dy === 0 ? -Math.min(x - a, c - x, y - b, d - y) : Math.hypot(dx, dy))
  }
  return best
}

/** The nearest node's distance from (x, y), over every strand. */
export function nearestNode(x: number, y: number, strands: readonly Strand[]): number {
  let best = Infinity
  for (const s of strands) {
    const p = s.points
    for (let i = 0; i < p.length; i += 2) {
      const dx = (p[i] ?? 0) - x
      const dy = (p[i + 1] ?? 0) - y
      const d = dx * dx + dy * dy
      if (d < best) best = d
    }
  }
  return Math.sqrt(best)
}

/**
 * The line a click at (x, y) is on: the strand whose nearest edge is within `reach` px, the closest if several, or -1.
 * Edges, not only nodes, so a click between two nodes of the same line still finds it (Gil, 14 Dec 2026: "when user
 * click on a curve that curve will disappear").
 */
export function lineAt(x: number, y: number, strands: readonly Strand[], reach: number): number {
  let best = reach * reach
  let hit = -1
  strands.forEach((s, k) => {
    const p = s.points
    const n = p.length / 2
    const edges = s.closed ? n : n - 1
    for (let i = 0; i < edges; i++) {
      const j = (i + 1) % n
      const ax = p[2 * i] ?? 0, ay = p[2 * i + 1] ?? 0
      const bx = p[2 * j] ?? 0, by = p[2 * j + 1] ?? 0
      const ex = bx - ax, ey = by - ay
      const len = ex * ex + ey * ey
      const t = len > 0 ? Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / len)) : 0
      const dx = ax + t * ex - x, dy = ay + t * ey - y
      const d = dx * dx + dy * dy
      if (d < best) { best = d; hit = k }
    }
    if (n === 1) {
      const dx = (p[0] ?? 0) - x, dy = (p[1] ?? 0) - y
      if (dx * dx + dy * dy < best) { best = dx * dx + dy * dy; hit = k }
    }
  })
  return hit
}

/** Whether a click at (x, y) may plant a seed: on the paper with room for its ring, clear of the holes and every line. */
export function canPlant(x: number, y: number, paper: Rect, holes: readonly Rect[], strands: readonly Strand[], clear: number = FIELD.plantClear): boolean {
  return clearance(x, y, paper, holes) >= FIELD.seedRadius + 4 && nearestNode(x, y, strands) >= clear
}

/**
 * A section's rule as a line on the canvas: straight, its edges just under the split length so it doesn't grow on its
 * own, with a wobble under a pixel. The corals growing from above and below press it into a wavy seam where they
 * meet, as two plates of bone make a suture (14 Dec 2026).
 */
export function ruleStrand(x0: number, x1: number, y: number, segment: number): { closed: false; points: Float64Array } {
  const n = Math.max(1, Math.round((x1 - x0) / segment))
  const out = new Float64Array(2 * (n + 1))
  for (let i = 0; i <= n; i++) {
    out[2 * i] = x0 + (i * (x1 - x0)) / n
    out[2 * i + 1] = i === 0 || i === n ? y : y + 0.4 * Math.sin(i * 12.9898)
  }
  return { closed: false, points: out }
}

/** A circle as a ring of points, about `step` px apart. */
export function circle(x: number, y: number, r: number, step = 4): Polygon {
  const n = Math.max(12, Math.ceil((2 * Math.PI * r) / step))
  return Array.from({ length: n }, (_, i): [number, number] => [x + r * Math.cos((2 * Math.PI * i) / n), y + r * Math.sin((2 * Math.PI * i) / n)])
}

/**
 * The engine's settings for lines of this gap between nodes: Line Growth's Auto tune for the paper, with its
 * lengths scaled to the gap, as the board's prototypes ran (10 Dec 2026). randomness breaks a round seed's symmetry.
 */
export function growthParams(paper: Rect, startLength: number, paperLength: number, closed: boolean, segment: number, maxNodes: number): GrowthParams {
  const t = autoTune(paper, startLength, paperLength, closed)
  const f = segment / t.segmentLength
  return {
    maxNodes,
    segmentLength: segment,
    repelRadius: t.repelRadius * f,
    repulsion: t.repulsion,
    alignment: t.alignment,
    attraction: t.attraction,
    stepSize: t.stepSize * f,
    randomness: 0.3,
    seed: 7,
    endDamping: FIELD.endDamping,
  }
}


/** Coordinates go into paths in tenths of a px, as whole numbers: the section groups scale them back by 0.1. */
export const PATH_SCALE = 10

/** The lines as one SVG path: smooth curves through every node, as Line Growth's smooth export draws them
 *  (Catmull–Rom handles, a sixth of the way toward the neighbours), in tenths of a px as whole numbers.
 *  It runs for every line that changes, every frame: the version that wrote decimals through `smoothSegments` was a
 *  fifth of the home page's time while hovering (15 Dec 2026); whole numbers and no arrays per piece make it about
 *  four times faster, and the path 14 % shorter for the browser to read. */
export function pathOf(strands: readonly Strand[]): string {
  const r = (v: number) => Math.round(v * PATH_SCALE)
  let d = ''
  for (const s of strands) {
    const p = s.points
    const n = p.length / 2
    if (n < 2) continue
    const closed = s.closed
    d += 'M' + String(r(p[0] ?? 0)) + ' ' + String(r(p[1] ?? 0))
    const count = closed ? n : n - 1
    for (let i = 0; i < count; i++) {
      const i0 = closed ? (i - 1 + n) % n : Math.max(0, i - 1)
      const i2 = closed ? (i + 1) % n : i + 1
      const i3 = closed ? (i + 2) % n : Math.min(n - 1, i + 2)
      const x0 = p[2 * i0] ?? 0, y0 = p[2 * i0 + 1] ?? 0, x1 = p[2 * i] ?? 0, y1 = p[2 * i + 1] ?? 0
      const x2 = p[2 * i2] ?? 0, y2 = p[2 * i2 + 1] ?? 0, x3 = p[2 * i3] ?? 0, y3 = p[2 * i3 + 1] ?? 0
      d += 'C' + String(r(x1 + (x2 - x0) / 6)) + ' ' + String(r(y1 + (y2 - y0) / 6)) + ' ' + String(r(x2 - (x3 - x1) / 6)) + ' ' +
        String(r(y2 - (y3 - y1) / 6)) + ' ' + String(r(x2)) + ' ' + String(r(y2))
    }
    if (closed) d += 'Z'
  }
  return d
}

// ---------- Construction lines: the home page's easter egg (agreed with Gil 15 Dec 2026, local/qa-2026-12-15/easter-egg) ----------
// Draw a loop on open paper with the mouse (or rest a finger there) and the Voronoi cells of the lines' own nodes show
// inside it as thin construction lines. A few rounds of Lloyd relaxation even the nodes out, then the cells fade and
// the growth carries on: the cells the other pages show are hidden in this page's lines.
export const EGG = {
  /** px: the circle a finger's long press draws */
  radius: 110,
  /** Lloyd rounds, and the ms between them so the evening out can be watched */
  rounds: 14,
  every: 110,
  /** the share of the way to its cell's centre a node moves each round, and the most it moves (px) */
  strength: 0.6,
  maxMove: 1.2,
  /** ms the construction lines take to show, stay once the rounds are done, and take to fade */
  appear: 350,
  hold: 1400,
  fade: 1600,
  /** how far from round a drawn loop may be: the spread of its radius, as a share of it */
  tolerance: 0.4,
  /** ms a finger must rest for the long press, and how far (px) it may wander meanwhile */
  holdMs: 550,
  still: 10,
  /** ms after a drawn loop or a long press in which the click it ends in neither plants nor clears */
  swallowMs: 400,
}

/** The circle (x, y, r) a loop drawn by hand meant, or null if it wasn't one: at least 150 px long, back near where it
 *  began (or running past it), going at least 306° (1.7π) round its centre, and round enough. A square or a wobbly
 *  loop counts; an arc, a line or a flat oval does not. The radius is kept to 40–260 px. */
export function loopCircle(pts: readonly (readonly [number, number])[], tolerance: number = EGG.tolerance): [number, number, number] | null {
  if (pts.length < 12) return null
  let len = 0, cx = 0, cy = 0
  for (let k = 0; k < pts.length; k++) {
    const [x, y] = pts[k] ?? [0, 0]
    cx += x
    cy += y
    if (k > 0) len += Math.hypot(x - (pts[k - 1]?.[0] ?? 0), y - (pts[k - 1]?.[1] ?? 0))
  }
  if (len < 150) return null
  cx /= pts.length
  cy /= pts.length
  const rs = pts.map(([x, y]) => Math.hypot(x - cx, y - cy))
  const mean = rs.reduce((a, b) => a + b, 0) / rs.length
  const sd = Math.sqrt(rs.reduce((a, b) => a + (b - mean) ** 2, 0) / rs.length)
  let turn = 0
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1] ?? [0, 0], b = pts[k] ?? [0, 0]
    let d = Math.atan2(b[1] - cy, b[0] - cx) - Math.atan2(a[1] - cy, a[0] - cx)
    if (d > Math.PI) d -= 2 * Math.PI
    if (d < -Math.PI) d += 2 * Math.PI
    turn += d
  }
  if (mean < 25 || sd / mean > tolerance || Math.abs(turn) < 1.7 * Math.PI) return null
  // closed: somewhere in its second half the stroke comes back near where it began (a hand often runs past it)
  const [fx, fy] = pts[0] ?? [0, 0], near = Math.max(30, 0.45 * mean)
  let closed = false
  for (let k = Math.floor(pts.length / 2); k < pts.length && !closed; k++) closed = Math.hypot((pts[k]?.[0] ?? 0) - fx, (pts[k]?.[1] ?? 0) - fy) <= near
  if (!closed) return null
  return [cx, cy, Math.min(260, Math.max(40, mean))]
}

/** Every node of the lines within `reach` of (x, y), as flat x, y pairs for a Delaunay triangulation. */
export function nodesWithin(strands: readonly Strand[], x: number, y: number, reach: number): Float64Array {
  const r2 = reach * reach, out: number[] = []
  for (const s of strands) {
    const p = s.points
    for (let k = 0; k + 1 < p.length; k += 2) {
      const dx = (p[k] ?? 0) - x, dy = (p[k + 1] ?? 0) - y
      if (dx * dx + dy * dy < r2) out.push(p[k] ?? 0, p[k + 1] ?? 0)
    }
  }
  return Float64Array.from(out)
}
