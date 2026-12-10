// The growth line on the home page (board V-15, Q2 and Q3, 10 Dec 2026): Line Growth's engine grows red coral
// on the hero's empty paper, keeping off the headline, the lede and the plate. This file is the plain arithmetic
// the page needs round the engine: the paper and its holes, where a seed can go, how big the pointer's hole may
// be, the engine's settings and the smooth path. The engine itself is Line Growth's, unchanged (vendor/line-growth).
import { autoTune } from '../../vendor/line-growth/src/growth/autotune'
import type { GrowthParams, Strand } from '../../vendor/line-growth/src/growth/engine'
import type { Polygon } from '../../vendor/line-growth/src/growth/geometry'
import { smoothSegments } from '../../vendor/line-growth/src/lib/smooth'

/** x0, y0, x1, y1 in CSS pixels, from the hero's top-left corner. */
export type Rect = [number, number, number, number]

export const GROW = {
  /** Seeds: the ideal gap between nodes, the nodes each seed may add, and its first ring. */
  seedSegment: 3,
  seedNodes: 1800,
  seedRadius: 14,
  /** The most seeds on the paper, the first included. */
  maxSeeds: 6,
  /** A seed needs this much paper round it, and a click this far from any line. */
  room: 60,
  plantClear: 24,
  /** The pointer's hole: at most this big, kept this far from the nearest node, and none smaller than `holeMin`. */
  holeMax: 52,
  holeGap: 9,
  holeMin: 14,
  /** The rule: half the band's height round the rule, and the node gap on a wide and a narrow screen. */
  ruleHalf: 26,
  ruleSegment: 2.5,
  ruleSegmentNarrow: 2,
  /** How far in from the band's sides the rule's line starts, and how many edges at each end start it growing. */
  ruleEnd: 8,
  ruleKick: 8,
  /** Steps per drawn frame (reduced motion: as many as fit, drawn once at the end). */
  perFrame: 4,
  /** Steps after the line reaches its length before it stops, and the most steps a run may take. */
  settleSteps: 150,
  maxSteps: 2400,
} as const

export const rectRing = ([x0, y0, x1, y1]: Rect): Polygon => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
]

export const pad = ([x0, y0, x1, y1]: Rect, by: number): Rect => [x0 - by, y0 - by, x1 + by, y1 + by]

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

/** The roomiest spot on the paper: the point of a fine grid farthest from every edge and hole. */
export function seedSpot(paper: Rect, holes: readonly Rect[], cells = 48): { x: number; y: number; room: number } {
  const [x0, y0, x1, y1] = paper
  let best = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, room: -Infinity }
  for (let i = 0; i < cells; i++)
    for (let j = 0; j < cells; j++) {
      const x = x0 + ((i + 0.5) / cells) * (x1 - x0)
      const y = y0 + ((j + 0.5) / cells) * (y1 - y0)
      const room = clearance(x, y, paper, holes)
      if (room > best.room) best = { x, y, room }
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

/** Whether a click at (x, y) may plant a seed: on the paper, clear of the holes and of every line. */
export function canPlant(x: number, y: number, paper: Rect, holes: readonly Rect[], strands: readonly Strand[]): boolean {
  return clearance(x, y, paper, holes) >= GROW.seedRadius + GROW.holeGap && nearestNode(x, y, strands) >= GROW.plantClear
}

/**
 * The pointer's hole at (x, y): as big as `holeMax` but never reaching a node, so the lines bend away from the
 * pointer instead of jumping onto the hole's edge (the engine moves any node left outside the paper onto the
 * nearest edge). 0 means no hole.
 */
export function pointerHole(x: number, y: number, strands: readonly Strand[]): number {
  const r = Math.min(GROW.holeMax, nearestNode(x, y, strands) - GROW.holeGap)
  return r >= GROW.holeMin ? r : 0
}

/**
 * The rule's straight line from x0 to x1 at y: nodes `segment` apart, except the last GROW.ruleKick edges at each
 * end, which are a little longer than the engine splits at. They split on the first step with the engine's sideways
 * nudge, so the line always starts growing, from both ends (board V-15, 2D and 2F). An evenly spaced straight line
 * can lie still: at 320 and 414 px wide it never grew.
 */
export function ruleLine(x0: number, x1: number, y: number, segment: number): Float64Array {
  const kick = segment * 1.3
  const k = GROW.ruleKick
  const middle = x1 - x0 - 2 * k * kick
  if (middle < segment) return Float64Array.from([x0, y, x1, y])
  const n = Math.max(1, Math.round(middle / segment))
  const xs: number[] = [x0]
  for (let i = 1; i <= k; i++) xs.push(x0 + i * kick)
  for (let i = 1; i <= n; i++) xs.push(x0 + k * kick + (i * middle) / n)
  for (let i = 1; i <= k; i++) xs.push(x0 + k * kick + middle + i * kick)
  return Float64Array.from(xs.flatMap((x) => [x, y]))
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
  }
}

const n1 = (v: number) => (Math.round(v * 10) / 10).toString()

/** The lines as one SVG path: smooth curves through every node, as Line Growth's smooth export draws them. */
export function pathOf(strands: readonly Strand[]): string {
  let d = ''
  for (const s of strands) {
    if (s.points.length < 4) continue
    d += `M${n1(s.points[0] ?? 0)},${n1(s.points[1] ?? 0)}`
    for (const [ax, ay, bx, by, x, y] of smoothSegments(s)) d += `C${n1(ax)},${n1(ay)} ${n1(bx)},${n1(by)} ${n1(x)},${n1(y)}`
    if (s.closed) d += 'Z'
  }
  return d
}
