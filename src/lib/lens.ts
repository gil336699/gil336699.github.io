// The cursor's field on the home page's growth (Gil, 15 Dec 2026: "make the stroke thinner and create a field for
// the cursor, and as the cursor passes the lines become thicker… even the colour could change as the cursor goes,
// go crazy, make people have fun").
//
// The pointer leaves heat on a grid of small cells, which cools over the trail time. Lines stay thin on the SVG; a
// canvas over them redraws only the pieces in warm cells, thicker and in a colour set by the heat (and, in some
// looks, by when or how fast the pointer passed). The work each frame follows the warm cells, not the 120,000 nodes.
// Pure arithmetic here, so it can be tested; the canvas and the pointer are in src/client/lens.ts.
import type { Strand } from '../../vendor/line-growth/src/growth/engine'

export type LensColour = 'ink' | 'warm' | 'rainbow' | 'speed'

export interface LensSettings {
  /** On or off. */
  on: boolean
  /** Every line's width away from the pointer, in px (it was 1 px before the field). */
  base: number
  /** A line's width at the hottest point, in px. */
  peak: number
  /** How far the pointer's field reaches, in px. */
  reach: number
  /** How long a warm line takes to cool, in seconds (0: only under the pointer). */
  trail: number
  /** How strong a hot line is, 0 to 1 (the settled lines are 0.12). */
  strength: number
  colour: LensColour
  /** A click sends a ring of heat out across the lines. */
  ripple: boolean
  /** A soft wider pass under hot lines. */
  glow: boolean
  /** A resting pointer keeps its field warm (otherwise only a moving one warms). */
  rest: boolean
  /** How softly the field fades out at its edge, 0 to 1: widths and strength ease in from the rim, so the warm patch has
   *  no edge you can see (Gil, 15 Dec 2026: "make the field soft faded"). */
  soft: number
}

/** Gil's pick from the live board (15 Dec 2026, his second): thin ink lines, 0.4 px, that swell to 1.8 px and 40 %
 *  strength under the pointer, a 90 px reach and a short trail, no glow, no click ripple; plus the soft edge he asked
 *  for. */
export const LENS: LensSettings = {
  on: true,
  base: 0.4,
  peak: 1.8,
  reach: 90,
  trail: 0.9,
  strength: 0.4,
  colour: 'ink',
  ripple: false,
  glow: false,
  rest: true,
  soft: 0.8,
}

/** Cell size of the heat grid, in px. */
export const CELL = 12

/** Smooth bump: 1 at the centre, 0 at `reach` and beyond, flat at both ends. */
export function falloff(d: number, reach: number): number {
  if (reach <= 0 || d >= reach) return 0
  const t = 1 - (d / reach) ** 2
  return t * t
}

/** The heat on the grid, with a tone (0 to 1) each cell keeps from the pointer that last warmed it most. */
export class HeatField {
  readonly heat: Float32Array
  readonly tone: Float32Array
  private readonly flag: Uint8Array
  /** The warm cells, so cooling and drawing never walk the whole grid. */
  active: number[] = []

  constructor(readonly cols: number, readonly rows: number, readonly cell = CELL) {
    this.heat = new Float32Array(cols * rows)
    this.tone = new Float32Array(cols * rows)
    this.flag = new Uint8Array(cols * rows)
  }

  private warm(k: number, h: number, tone: number) {
    if (h <= (this.heat[k] ?? 0)) return
    this.heat[k] = h
    this.tone[k] = tone
    if (!this.flag[k]) {
      this.flag[k] = 1
      this.active.push(k)
    }
  }

  /** The pointer's field at (x, y): each cell gets at least the field's heat there. */
  deposit(x: number, y: number, reach: number, tone: number, amount = 1): void {
    const c = this.cell
    const c0 = Math.max(0, Math.floor((x - reach) / c)), c1 = Math.min(this.cols - 1, Math.floor((x + reach) / c))
    const r0 = Math.max(0, Math.floor((y - reach) / c)), r1 = Math.min(this.rows - 1, Math.floor((y + reach) / c))
    for (let r = r0; r <= r1; r++) {
      for (let q = c0; q <= c1; q++) {
        const h = falloff(Math.hypot((q + 0.5) * c - x, (r + 0.5) * c - y), reach) * amount
        if (h > 0.01) this.warm(r * this.cols + q, h, tone)
      }
    }
  }

  /** A ring of heat: a band `band` px wide at radius `radius` round (x, y). */
  ring(x: number, y: number, radius: number, band: number, amount: number, tone: number): void {
    const c = this.cell
    const out = radius + band
    const c0 = Math.max(0, Math.floor((x - out) / c)), c1 = Math.min(this.cols - 1, Math.floor((x + out) / c))
    const r0 = Math.max(0, Math.floor((y - out) / c)), r1 = Math.min(this.rows - 1, Math.floor((y + out) / c))
    for (let r = r0; r <= r1; r++) {
      for (let q = c0; q <= c1; q++) {
        const d = Math.abs(Math.hypot((q + 0.5) * c - x, (r + 0.5) * c - y) - radius)
        const h = falloff(d, band) * amount
        if (h > 0.01) this.warm(r * this.cols + q, h, tone)
      }
    }
  }

  /** Cools every warm cell over `dt` seconds; a trail of `trail` seconds keeps about a third of its heat after it. */
  cool(dt: number, trail: number): void {
    const keep = trail > 0 ? Math.exp(-dt / trail) : 0
    const next: number[] = []
    for (const k of this.active) {
      const h = (this.heat[k] ?? 0) * keep
      if (h > 0.01) {
        this.heat[k] = h
        next.push(k)
      } else {
        this.heat[k] = 0
        this.flag[k] = 0
      }
    }
    this.active = next
  }

  /** The heat at (x, y), blended from the four nearest cells, so widths change smoothly along a line. */
  sample(x: number, y: number): number {
    const c = this.cell
    const fx = x / c - 0.5, fy = y / c - 0.5
    const q = Math.floor(fx), r = Math.floor(fy)
    const tx = fx - q, ty = fy - r
    const at = (qq: number, rr: number) => (qq < 0 || rr < 0 || qq >= this.cols || rr >= this.rows ? 0 : this.heat[rr * this.cols + qq] ?? 0)
    return (at(q, r) * (1 - tx) + at(q + 1, r) * tx) * (1 - ty) + (at(q, r + 1) * (1 - tx) + at(q + 1, r + 1) * tx) * ty
  }
}

/** Every line piece filed by the cell its middle falls in: `start[k]..start[k + 1]` index `segs`, two numbers a
 *  piece (the strand and its first node). Built by counting, in two passes, so it costs a few ms for 120,000 nodes. */
export function segmentGrid(strands: readonly Strand[], cols: number, rows: number, cell = CELL): { start: Int32Array; segs: Int32Array } {
  const start = new Int32Array(cols * rows + 1)
  const cellOf = (s: Strand, i: number, n: number) => {
    const j = (i + 1) % n
    const x = ((s.points[2 * i] ?? 0) + (s.points[2 * j] ?? 0)) / 2
    const y = ((s.points[2 * i + 1] ?? 0) + (s.points[2 * j + 1] ?? 0)) / 2
    const q = Math.floor(x / cell), r = Math.floor(y / cell)
    return q < 0 || r < 0 || q >= cols || r >= rows ? -1 : r * cols + q
  }
  for (const s of strands) {
    const n = s.points.length / 2
    const e = s.closed ? n : n - 1
    for (let i = 0; i < e; i++) {
      const k = cellOf(s, i, n)
      if (k >= 0) start[k + 1] = (start[k + 1] ?? 0) + 1
    }
  }
  for (let k = 0; k < cols * rows; k++) start[k + 1] = (start[k + 1] ?? 0) + (start[k] ?? 0)
  const fill = start.slice(0, cols * rows)
  const segs = new Int32Array(2 * (start[cols * rows] ?? 0))
  strands.forEach((s, si) => {
    const n = s.points.length / 2
    const e = s.closed ? n : n - 1
    for (let i = 0; i < e; i++) {
      const k = cellOf(s, i, n)
      if (k < 0) continue
      const at = fill[k] ?? 0
      segs[2 * at] = si
      segs[2 * at + 1] = i
      fill[k] = at + 1
    }
  })
  return { start, segs }
}

/** A hot line's colour: a hue (degrees) and lightness shift from the house red, by the look. `heat` and `tone` are 0
 *  to 1. Ink keeps the red; Warm turns it to orange and gold as it heats; Rainbow runs the hue round with the tone
 *  (the time the pointer passed); Speed goes from red at a crawl to violet at a dash. */
export function lensHue(colour: LensColour, heat: number, tone: number, baseHue: number): number {
  switch (colour) {
    case 'ink': return baseHue
    case 'warm': return baseHue + 42 * heat
    case 'rainbow': return (baseHue + 360 * tone) % 360
    case 'speed': return (baseHue - 80 * tone + 360) % 360
  }
}

/** How much of the full swell a line gets at a heat of 0 to 1: a curve that leaves the rim almost untouched and
 *  saves the swell for the middle, steeper the softer the field. Flat at both ends, so there is no step at the rim. */
export function swell(heat: number, soft: number): number {
  const h = Math.max(0, Math.min(1, heat))
  const eased = h * h * (3 - 2 * h) // smoothstep: no kink where a line enters the field
  return eased ** (1 + 1.5 * Math.max(0, Math.min(1, soft)))
}

/** A width and hue step, so a frame strokes a few dozen paths, not thousands of pieces. */
export function bucket(value: number, steps: number): number {
  return Math.max(0, Math.min(steps - 1, Math.round(value * (steps - 1))))
}
