// The drawing rules of the 3D viewer, kept apart from three.js so they can be tested on their own: which sizes a
// view dimensions, how a flat view fits its sheet, the scale bar's blocks, and when the model loads and turns.

export type View = 'plan' | 'front' | 'side' | 'axo'
export const VIEWS: readonly View[] = ['plan', 'front', 'side', 'axo']
export const VIEW_NAMES: Record<View, string> = { plan: 'Plan', front: 'Front', side: 'Side', axo: 'Axonometric' }

/**
 * The looks (3D viewer board V-1): Lines, look A, inks every fold and outline on the sheet's paper, black on
 * white or white on the blueprint; Clay, look B, shades the form in soft grey under one light and inks only the
 * sharp folds and outlines, on the white picture mat in both modes, like the site's other pictures. Colour (board
 * V-4, G) shows each part of a model made of coloured parts in David Goodsell's way: even colours, as the model
 * gives them, with the form shown by shadows in the folds and by the lines. Only models made of coloured parts offer it.
 */
export type Look = 'lines' | 'clay' | 'colour'
export const LOOKS: readonly Look[] = ['lines', 'clay', 'colour']
export const LOOK_NAMES: Record<Look, string> = { lines: 'Lines', clay: 'Clay', colour: 'Colour' }
/** How sharp a fold (change of facing) or a step in depth has to be before it is inked, in each look. */
export const EDGE_THRESHOLDS: Record<Look, { fold: number; depth: number }> = {
  lines: { fold: 0.12, depth: 0.0015 },
  clay: { fold: 0.35, depth: 0.004 },
  colour: { fold: 0.35, depth: 0.004 },
}
/** The looks a model offers: Colour only when it is made of coloured parts. */
export function looksFor(colours: boolean): Look[] {
  return LOOKS.filter((l) => l !== 'colour' || colours)
}
/** Looks that shade the folds, as Goodsell's Illustrate does (board V-4: G, and H for Clay). */
export const FOLD_SHADOWS: Record<Look, boolean> = { lines: false, clay: true, colour: true }

/**
 * Line weights (board V-4, C and E), as multiples of the inside lines, after technical illustration (Kulkarni 2017:
 * a 0.35 mm outline against 0.18 mm inside lines): the outline round the model, steps in depth inside it, and the
 * lines between a model's parts. Folds stay the thinnest. The lines between parts are as thin as a fold (Gil, 8 Dec
 * 2026: on a coloured model nearly every inside line is one, and at 1.6 they read almost as heavy as the outline,
 * measured 4 px against 6 px), so the outline is 2.5 times every line inside it.
 */
export const LINE_WEIGHTS = { outline: 2.5, steps: 2, parts: 1 }
/** Pixels the viewer draws per CSS pixel on every screen, so every line is supersampled (as Molecule Studio does). */
export const PIXELS_PER_CSS = 2

/**
 * How far past the model's edge the outline is drawn, in pixels, for inside lines `step` pixels apart. An inside line
 * is about two steps wide (the pixels either side of an edge), and the outline also takes the edge pixel inside the
 * model, so the outline ends `ratio` times as wide as an inside line.
 */
export function outlineReach(ratio: number, step: number): number {
  return ratio > 1 ? (2 * ratio - 1) * step : 0
}

/**
 * The view the turntable turns from: a view the visitor dragged to keeps its angle and turns round the vertical axis
 * from there (Gil, 8 Dec 2026); a flat drawing view goes back to the axonometric first.
 */
export function turnFrom(view: View | 'free'): 'axo' | 'free' {
  return view === 'free' ? 'free' : 'axo'
}

/**
 * The cursor's field (Gil, 8 Dec 2026): a ring round the cursor, `share` of the stage's shorter side across its
 * radius. The parts whose centres fall inside it move aside, away from the cursor, so a visitor looks into the model
 * wherever the cursor goes. The front parts, the ones in the way, move the most, and the deep ones hardly at all.
 */
export const FIELD = { share: 0.2, push: 0.85 } as const
/** How quickly the parts follow (ms): about two thirds of the way in this time, so they glide and never jump. */
export const FOLLOW_MS = 90

/**
 * How far, in screen px, the field moves a part whose centre is (`dx`, `dy`) px from the cursor, with the field `r`
 * px across its radius. A part at the cursor goes to `push` of the radius, one at the ring stays put, and the moves
 * between run evenly, so nothing jumps as the ring passes. A part right under the cursor goes along `fallback`.
 */
export function fieldPush(dx: number, dy: number, r: number, fallback: readonly [number, number] = [0, -1]): [number, number] {
  const d = Math.hypot(dx, dy)
  if (!(r > 0) || d >= r) return [0, 0]
  let [ux, uy] = d > 1e-6 ? [dx / d, dy / d] : fallback
  const f = Math.hypot(ux, uy) || 1
  ux /= f
  uy /= f
  const by = (r - d) * FIELD.push
  return [ux * by, uy * by]
}

/** How much of the field's move a part takes, from its depth `z` toward the viewer (−radius at the back, +radius at the front). */
export function frontWeight(z: number, radius: number): number {
  return ease((z / (radius || 1) + 0.3) / 0.8)
}

/** Moves `current` toward `target` over `dt` ms, as a weight on a spring would settle (at once when `tau` is 0). */
export function follow(current: number, target: number, dt: number, tau = FOLLOW_MS): number {
  return tau > 0 ? target + (current - target) * Math.exp(-Math.max(0, dt) / tau) : target
}

/** A part shows when its layer is the one on show or deeper (layers count from 0, outside). */
export function shownAt(partLayer: number, layer: number): boolean {
  return partLayer >= layer
}
/** The field moves only the parts of the layer on show, so it opens a window one layer down. */
export function fieldMoves(partLayer: number, layer: number): boolean {
  return partLayer === layer
}

/** Smoothstep, held at 0 and 1 outside them. */
export function ease(t: number): number {
  const k = Math.min(1, Math.max(0, t))
  return k * k * (3 - 2 * k)
}

/** The look a model starts in until a visitor picks one: Colour, or Lines for a model without coloured parts. */
export function firstLook(colours: boolean): Look {
  return colours ? 'colour' : 'lines'
}
/** The look a visitor picked last, kept in their browser so it follows them from sheet to sheet. */
export const LOOK_KEY = 'gil-model-look'
/** The visitor's saved look, or Colour when they haven't picked one (a model without colours shows it as Lines). */
export function savedLook(value: string | null): Look {
  return value === 'lines' || value === 'clay' ? value : 'colour'
}

/** Width, depth and height in mm, as the part sits on the print bed. */
export type SizeMm = readonly [number, number, number]

/** Seconds for one slow turn of the turntable. */
export const TURN_SECONDS = 40
/** How far an arrow key turns the model. */
export const KEY_TURN_DEGREES = 15

/** The across and up sizes a flat view shows, in mm: a plan shows width and depth, the elevations show height. */
export function viewExtents(view: Exclude<View, 'axo'>, [w, d, h]: SizeMm): [number, number] {
  if (view === 'plan') return [w, d]
  if (view === 'front') return [w, h]
  return [d, h]
}

/** The axonometric's elevation, 35.26° above the horizon: it starts as an isometric view and keeps this tilt as it turns. */
export const AXO_ELEVATION = Math.asin(1 / Math.sqrt(3))
/** How far a visitor can tilt the model by dragging, as elevations above the horizon. */
export const TILT_RANGE: readonly [number, number] = [(10 * Math.PI) / 180, (60 * Math.PI) / 180]
/** How far the Up and Down arrow keys tilt the model. */
export const KEY_TILT_DEGREES = 10

/** An elevation held inside TILT_RANGE. */
export function clampTilt(elevation: number): number {
  return Math.min(TILT_RANGE[1], Math.max(TILT_RANGE[0], elevation))
}

/**
 * Where the camera looks from once a visitor turns a flat view by hand, as a unit vector (Y up): the same bearing,
 * tilted into TILT_RANGE. The plan looks straight down and has no bearing, so it tips toward the front.
 */
export function freeDirection([x, y, z]: readonly [number, number, number]): [number, number, number] {
  const flat = Math.hypot(x, z)
  const bearing = flat > 1e-6 ? Math.atan2(x, z) : 0
  const e = clampTilt(Math.atan2(y, flat))
  return [Math.cos(e) * Math.sin(bearing), Math.sin(e), Math.cos(e) * Math.cos(bearing)]
}

/** The longest gap between two frames the turntable counts, in ms, so a tab shown again doesn't jump the model round. */
export const MAX_TURN_MS = 100

/** How far the turntable turns in `ms`, in radians (one turn every TURN_SECONDS). */
export function turnStep(ms: number): number {
  return ((Math.min(MAX_TURN_MS, Math.max(0, ms)) / 1000) * 2 * Math.PI) / TURN_SECONDS
}

/** The most drawing-buffer pixels the viewer asks for (two 4K screens' worth), so big windows don't run out of memory. */
export const PIXEL_BUDGET = 16_000_000

/**
 * Pixels per CSS px for a stage `width` by `height`: PIXELS_PER_CSS, less only when the buffers would pass the GPU's
 * largest texture or PIXEL_BUDGET.
 */
export function bufferRatio(width: number, height: number, maxTexture: number): number {
  const w = Math.max(1, width)
  const h = Math.max(1, height)
  return Math.min(PIXELS_PER_CSS, maxTexture / w, maxTexture / h, Math.sqrt(PIXEL_BUDGET / (w * h)))
}

/**
 * The hint under the model. A touch screen turns with a sideways swipe and names with a tap. A mouse turns with a drag;
 * on a model with named parts it names the part under the cursor, and the cursor's ring opens the model too unless the
 * visitor asked for less motion.
 */
export function viewerHint(coarse: boolean, named: boolean, moving: boolean): { short: string; long: string } {
  const short = coarse ? 'Swipe sideways to turn' : 'Drag to turn'
  if (!named) return { short, long: short }
  return { short, long: coarse ? 'Swipe sideways to turn, tap to name' : moving ? 'Drag to turn, hover to look inside' : 'Drag to turn, hover to name' }
}

export interface TurnBounds {
  /** furthest any point is from the vertical axis the model turns on */
  half: number
  /** highest and lowest any point can appear, at any turn and any tilt in TILT_RANGE */
  top: number
  bottom: number
}

/**
 * The room the model needs on a turntable, measured from its points: `up` is each point's height above the middle
 * and `out` its distance from the turning axis. Seen from an elevation e, a point appears at up·cos e ± out·sin e,
 * the sign depending on the turn, so the highest and lowest of those over the tilt range never leave the frame.
 */
export function turnBounds(up: ArrayLike<number>, out: ArrayLike<number>): TurnBounds {
  const steps = 6
  const elevations = [AXO_ELEVATION]
  for (let i = 0; i <= steps; i++) elevations.push(TILT_RANGE[0] + ((TILT_RANGE[1] - TILT_RANGE[0]) * i) / steps)
  const cos = elevations.map(Math.cos)
  const sin = elevations.map(Math.sin)
  let half = 0
  let top = -Infinity
  let bottom = Infinity
  for (let i = 0; i < up.length; i++) {
    const u = up[i] ?? 0
    const o = out[i] ?? 0
    if (o > half) half = o
    for (let k = 0; k < cos.length; k++) {
      const c = u * (cos[k] ?? 1)
      const s = o * (sin[k] ?? 0)
      if (c + s > top) top = c + s
      if (c - s < bottom) bottom = c - s
    }
  }
  if (!Number.isFinite(top)) return { half: 1, top: 1, bottom: -1 }
  return { half, top, bottom }
}

/**
 * The camera's box for the turning model, in the model's units, with a little room round it. `side` is the share of
 * the width kept free at each side, for a column of labels; the model shrinks only when it would reach into it.
 */
export function fitTurntable(b: TurnBounds, aspect: number, room = 1.06, side = 0) {
  const keep = 1 - 2 * Math.min(Math.max(side, 0), 0.4)
  const usable = aspect * keep
  let x = b.half * room
  let top = b.top * room
  let bottom = b.bottom * room
  const tall = top - bottom
  if ((2 * x) / tall > usable) {
    const extra = ((2 * x) / usable - tall) / 2
    top += extra
    bottom -= extra
    x /= keep
  } else {
    x = (tall * aspect) / 2
  }
  return { left: -x, right: x, top, bottom }
}

/**
 * The turning model's frame with the hint's line kept clear above it, where a turn could bring the model under the
 * hint: on a phone the words ran over the top of M-117's brain (QA, 30 Dec 2026). `hint` is the hint's width and the
 * height it takes from the stage's top, in px. A model that can't reach the words keeps its size.
 */
export function clearOfHint(b: TurnBounds, width: number, height: number, hint: { width: number; height: number }, side = 0) {
  const fit = fitTurntable(b, width / height, undefined, side)
  const px = height / (fit.top - fit.bottom)
  const under = b.half * px > width / 2 - hint.width && (fit.top - b.top) * px < hint.height
  if (!hint.height || !under || hint.height > height / 4) return fit
  const low = fitTurntable(b, width / (height - hint.height), undefined, side)
  return { ...low, top: low.top + (hint.height * (low.top - low.bottom)) / (height - hint.height) }
}

/** Room round a flat view for its dimension lines (right and below) and the scale bar (bottom left), in px. */
export const SHEET_MARGINS = { left: 24, right: 72, top: 24, bottom: 96 } as const

/**
 * Fits a flat view's extents inside the sheet's margins. Returns the scale in px per mm, and where the middle of
 * the part lands on the sheet, so the dimension lines and the scale bar always have their room.
 */
export function fitFlatView(extents: [number, number], width: number, height: number) {
  const m = SHEET_MARGINS
  const across = Math.max(1, width - m.left - m.right)
  const up = Math.max(1, height - m.top - m.bottom)
  const pxPerMm = Math.min(across / extents[0], up / extents[1])
  return { pxPerMm, cx: m.left + across / 2, cy: m.top + up / 2 }
}

/**
 * Block length for a four-block scale bar: the longest round length whose bar stays within half the drawing's width
 * (and at least 96 px, so its 0 and its length never touch), so it reads as a reference, never longer than the part.
 */
export function scaleBarBlock(pxPerMm: number, drawingPx: number): number {
  const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500]
  const room = Math.max(96, drawingPx / 2)
  let pick = steps[0] ?? 1
  for (const mm of steps) if (4 * mm * pxPerMm <= room) pick = mm
  return pick
}

/**
 * A length as a drawing gives it: whole millimetres, or tenths under 20 mm, where a whole millimetre is too coarse. A
 * round length, such as a scale bar's, stays whole.
 */
function mmNumber(value: number): string {
  return value < 19.95 && !Number.isInteger(value) ? value.toFixed(1) : String(Math.round(value))
}
/** Dimensions read in whole millimetres, as on a drawing, and in tenths on a small part. */
export function mm(value: number): string {
  return `${mmNumber(value)} mm`
}

/** The size line in the title block: width × depth × height. */
export function sizeLine(size: SizeMm): string {
  return `${size.map(mmNumber).join(' × ')} mm`
}

export interface Visitor {
  saveData: boolean
  reducedMotion: boolean
}

/**
 * Visitors who asked to save data get a button, so the model only downloads when they want it. Everyone else gets
 * the model as it scrolls into view. It turns on its own unless the visitor asked for less motion.
 */
export function loadPlan(v: Visitor): { load: 'button' | 'in-view'; turn: boolean } {
  return { load: v.saveData ? 'button' : 'in-view', turn: !v.reducedMotion }
}

/** File size in the words of the load button: "0.6 MB". */
export function megabytes(bytes: number): string {
  return `${(Math.max(bytes, 100_000) / 1_000_000).toFixed(1)} MB`
}
