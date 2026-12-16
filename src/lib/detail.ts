// The detail callout (board V-13, A): a circle on a sheet's picture, a leader, and the area redrawn round beside it at
// a stated scale, lettered A, B, C, as a drawing set's details are. These are the rules that can be tested on their
// own; src/client/detail.ts draws it.

/**
 * Whether the detail callout is on when a sheet opens (Gil, 15 Dec 2026: "the detail magnifying effect should be off by
 * default and allow user to turn it on as needed"). Off unless the visitor turned it on before (`stored` is what Magnify
 * saved) or the address carries pinned details, which someone shared to be seen.
 */
export const DETAILS_KEY = 'gil-details' // prefixed: Gil's other apps share this origin's storage
export function detailsOn(stored: string | null, hash: string): boolean {
  return stored === 'on' || pinsFromHash(hash).length > 0
}

/** The most a detail enlarges, and the least worth showing. */
export const DETAIL_MAX = 4
export const DETAIL_MIN = 1.5
/** The most details a picture keeps pinned; a fourth replaces the oldest, and takes its letter. */
export const DETAIL_PINS = 3
export const DETAIL_LETTERS = ['A', 'B', 'C'] as const

/**
 * How much a detail enlarges a picture shown `shown` CSS px wide from a file `natural` px wide: up to DETAIL_MAX, in
 * half steps, and never past the file's own pixels (so it stays sharp). Null when the file has too little to show.
 */
export function detailScale(natural: number, shown: number): number | null {
  if (!(natural > 0) || !(shown > 0)) return null
  const k = Math.floor(Math.min(DETAIL_MAX, natural / shown) * 2) / 2
  return k >= DETAIL_MIN ? k : null
}

/**
 * How much a detail enlarges the picture as shown: "×4", "×1.5" (Gil, board V-14, 9 Dec 2026). Not "4 : 1", which on a
 * drawing (ISO 5455) means four times real size, and the picture on screen has no real size.
 */
export function scaleText(k: number): string {
  return `×${String(k)}`
}

/** A circle already drawn on the plate, which a new detail keeps clear of. */
export interface Circle {
  x: number
  y: number
  r: number
}

/** Room a detail keeps from the plate's edges: its 4 px mat ring and a little air, so it never sits on a rule. */
export const DETAIL_EDGE = 8

export interface PlaceOptions {
  /** how far the detail keeps from the plate's edges */
  edge?: number
  /** half the width of the label under the detail, which must stay inside the plate too */
  labelHalf?: number
  /** the top of the plate's visible part, under the pinned title strip; the detail goes below it where it can */
  top?: number
  /** the labels of the details placed before, which the new detail and its label keep clear of */
  labels?: readonly Box[]
}

/** A label's box on the plate. */
export interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

/** How far a circle reaches into a box: 0 when they don't touch. */
function circleInBox(c: Circle, b: Box): number {
  const px = Math.min(Math.max(c.x, b.x0), b.x1)
  const py = Math.min(Math.max(c.y, b.y0), b.y1)
  return Math.max(0, c.r - Math.hypot(c.x - px, c.y - py))
}

/** How far two boxes overlap: 0 when they don't. */
function boxInBox(a: Box, b: Box): number {
  return Math.max(0, Math.min(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)))
}

/** The box of a detail's label: centred under a detail of radius `R` at (x, y), `half` each side, `below` tall with its gap. */
export function labelBox(x: number, y: number, R: number, half: number, below: number): Box {
  return { x0: x - half, y0: y + R + 6, x1: x + half, y1: y + R + below }
}

/**
 * Where a detail of radius `R` goes for a circle of radius `rc` at (x, y), in a box `w` by `h` (the plate), leaving
 * `gap` between them and `below` under the detail for its label. It tries beside the circle on the side away from the
 * middle, then the other side, then above, below and the four diagonals, then the same ring of places further out, and
 * takes the first place inside the box that covers neither its own circle nor any circle in `avoid` (the other
 * details, their rings and their labels); if none is clear, the one that covers least. Everything keeps `edge` from
 * the box's sides, the label included, and stays below `top` (the pinned strip) when the plate has the room.
 * Returns the detail's centre, and how much it still covers (0 when it is clear).
 */
export function placeDetail(x: number, y: number, rc: number, R: number, w: number, h: number, gap = 24, below = 26, avoid: readonly Circle[] = [], options: PlaceOptions = {}): { x: number; y: number; cover: number } {
  const edge = options.edge ?? 0
  const half = Math.max(R, options.labelHalf ?? 0)
  const floor = h - edge - R - below
  // the pinned strip counts only where the plate has room under it for a whole detail
  const top = Math.max(edge, options.top ?? 0) + R <= floor ? Math.max(edge, options.top ?? 0) : edge
  const x0 = edge + half
  const x1 = w - edge - half
  const y0 = top + R
  const inBox = (c: { x: number; y: number }) => c.x >= x0 - 0.5 && c.x <= x1 + 0.5 && c.y >= y0 - 0.5 && c.y <= floor + 0.5
  const clamp = (cx: number, cy: number) => ({ x: Math.min(Math.max(cx, x0), Math.max(x0, x1)), y: Math.min(Math.max(cy, y0), Math.max(y0, floor)) })
  const labels = options.labels ?? []
  const own = options.labelHalf ?? 0
  const cover = (c: { x: number; y: number }) => {
    const lens = { x: c.x, y: c.y, r: R + 6 }
    const label = labelBox(c.x, c.y, R, own, below)
    let sum = [{ x, y, r: rc }, ...avoid].reduce((t, o) => t + Math.max(0, o.r + R + 6 - Math.hypot(c.x - o.x, c.y - o.y)), 0)
    // its label keeps off the other details and the rings, and both keep off the labels already placed
    if (own > 0) sum += [{ x, y, r: rc }, ...avoid].reduce((t, o) => t + circleInBox({ x: o.x, y: o.y, r: o.r + 4 }, label), 0)
    for (const b of labels) sum += circleInBox(lens, b) + (own > 0 ? boxInBox(label, b) : 0)
    return sum
  }
  const away = x > w / 2 ? -1 : 1
  const turns: [number, number][] = [[away, 0], [-away, 0], [0, -1], [0, 1], [away, -1], [away, 1], [-away, -1], [-away, 1]]
  const reach = rc + gap + R
  let best = clamp(x + away * reach, y)
  let least = Infinity
  for (const far of [1, 1.5, 2, 2.6]) {
    for (const [dx, dy] of turns) {
      const n = Math.hypot(dx, dy)
      const raw = { x: x + (dx / n) * reach * far, y: y + (dy / n) * reach * far }
      // beside the circle the detail may slide up or down to stay in the box; elsewhere it must fit as it is
      const c = dy === 0 ? { x: raw.x, y: clamp(raw.x, raw.y).y } : raw
      if (!inBox(c)) continue
      const k = cover(c)
      if (k === 0) return { ...c, cover: 0 }
      if (k < least) {
        least = k
        best = c
      }
    }
  }
  // none of those is clear: look over the whole plate, nearest first among the clear places
  const step = Math.max(8, R / 4)
  let near = Infinity
  for (let cy = y0; cy <= floor + 0.5; cy += step) {
    for (let cx = x0; cx <= x1 + 0.5; cx += step) {
      const c = { x: cx, y: cy }
      const k = cover(c)
      const d = Math.hypot(cx - x, cy - y)
      if (k < least || (k === least && d < near)) {
        least = k
        near = d
        best = c
      }
    }
  }
  return { ...best, cover: least === Infinity ? cover(best) : least }
}

/** A detail's letter. */
export type DetailLetter = (typeof DETAIL_LETTERS)[number]

/** A pinned detail: the point, as fractions of the picture's width and height, and the letter it keeps. */
export interface LetteredPin {
  fx: number
  fy: number
  letter: DetailLetter
}

/** The letter the next pin takes: the first one free, or, with every letter in use, the oldest pin's. */
export function nextLetter(pins: readonly LetteredPin[]): DetailLetter {
  if (pins.length >= DETAIL_PINS && pins[0]) return pins[0].letter
  return DETAIL_LETTERS.find((l) => !pins.some((p) => p.letter === l)) ?? DETAIL_LETTERS[0]
}

/**
 * Pins a new detail. Pins are kept oldest first; a fourth takes the place, and the letter, of the oldest, and the
 * others keep theirs, so a shared link to "Detail B" still points at the same spot (QA, 12 Dec 2026).
 */
export function addPin(pins: readonly LetteredPin[], at: { fx: number; fy: number }): LetteredPin[] {
  const letter = nextLetter(pins)
  const kept = pins.length >= DETAIL_PINS ? pins.slice(1) : pins
  return [...kept, { fx: at.fx, fy: at.fy, letter }]
}

/** Gives letters to pins read from an address: each keeps its own if it has one not taken, the rest get free ones. */
export function letterPins(pins: readonly { fx: number; fy: number; letter?: string }[]): LetteredPin[] {
  const out: LetteredPin[] = []
  const taken = new Set<string>()
  for (const p of pins) if (p.letter && (DETAIL_LETTERS as readonly string[]).includes(p.letter)) taken.add(p.letter)
  const used = new Set<string>()
  for (const p of pins.slice(0, DETAIL_PINS)) {
    const own = p.letter && taken.has(p.letter) && !used.has(p.letter) ? (p.letter as DetailLetter) : undefined
    const letter = own ?? DETAIL_LETTERS.find((l) => !used.has(l) && !taken.has(l)) ?? DETAIL_LETTERS.find((l) => !used.has(l))!
    used.add(letter)
    out.push({ fx: p.fx, fy: p.fy, letter })
  }
  return out
}

export interface Pin {
  /** which of the sheet's pictures, in page order */
  picture: number
  /** the point, as fractions of the picture's width and height */
  fx: number
  fy: number
  /** the letter the pin keeps, when it has one */
  letter?: string
}

/** Pins written into the address, so a detail can be shared: `#details=0:0.300,0.360,A;0:0.512,0.488,C`. */
export function pinsToHash(pins: readonly Pin[]): string {
  if (!pins.length) return ''
  return `#details=${pins.map((p) => `${String(p.picture)}:${p.fx.toFixed(3)},${p.fy.toFixed(3)}${p.letter ? `,${p.letter}` : ''}`).join(';')}`
}

/** Reads pins back from the address; anything malformed is skipped, and each picture keeps at most DETAIL_PINS. */
export function pinsFromHash(hash: string): Pin[] {
  const m = /^#details=(.+)$/.exec(hash)
  if (!m?.[1]) return []
  const pins: Pin[] = []
  for (const part of m[1].split(';')) {
    const p = /^(\d{1,2}):(\d*\.?\d+),(\d*\.?\d+)(?:,([A-Z]))?$/.exec(part)
    if (!p) continue
    const pin: Pin = { picture: Number(p[1]), fx: Number(p[2]), fy: Number(p[3]) }
    if (p[4]) pin.letter = p[4]
    if (pin.fx > 1 || pin.fy > 1) continue
    if (pins.filter((q) => q.picture === pin.picture).length >= DETAIL_PINS) continue
    pins.push(pin)
  }
  return pins
}
