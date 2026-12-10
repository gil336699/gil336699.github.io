// The detail callout (board V-13, A): a circle on a sheet's picture, a leader, and the area redrawn round beside it at
// a stated scale, lettered A, B, C, as a drawing set's details are. These are the rules that can be tested on their
// own; src/client/detail.ts draws it.

/** The most a detail enlarges, and the least worth showing. */
export const DETAIL_MAX = 4
export const DETAIL_MIN = 1.5
/** The most details a picture keeps pinned; a fourth replaces the oldest. */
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

/**
 * Where a detail of radius `R` goes for a circle of radius `rc` at (x, y), in a box `w` by `h` (the plate), leaving
 * `gap` between them and `below` under the detail for its label. It tries beside the circle on the side away from the
 * middle, then the other side, then above, below and the four diagonals, and takes the first place inside the box that
 * covers neither its own circle nor any circle in `avoid` (the other details and their rings); if none is clear, the
 * one that covers least. Returns the detail's centre.
 */
export function placeDetail(x: number, y: number, rc: number, R: number, w: number, h: number, gap = 24, below = 26, avoid: readonly Circle[] = []): { x: number; y: number } {
  const reach = rc + gap + R
  const away = x > w / 2 ? -1 : 1
  const turns: [number, number][] = [[away, 0], [-away, 0], [0, -1], [0, 1], [away, -1], [away, 1], [-away, -1], [-away, 1]]
  const inBox = (cx: number, cy: number) => cx - R >= 0 && cx + R <= w && cy - R >= 0 && cy + R + below <= h
  const clamp = (cx: number, cy: number) => ({ x: Math.min(Math.max(cx, R), Math.max(R, w - R)), y: Math.min(Math.max(cy, R), Math.max(R, h - R - below)) })
  const cover = (c: { x: number; y: number }) =>
    [{ x, y, r: rc }, ...avoid].reduce((sum, o) => sum + Math.max(0, o.r + R + 6 - Math.hypot(c.x - o.x, c.y - o.y)), 0)
  let best = clamp(x + away * reach, y)
  let least = Infinity
  for (const [dx, dy] of turns) {
    const n = Math.hypot(dx, dy)
    const raw = { x: x + (dx / n) * reach, y: y + (dy / n) * reach }
    // beside the circle the detail may slide up or down to stay in the box; elsewhere it must fit as it is
    const c = dy === 0 ? clamp(raw.x, raw.y) : raw
    if (dy === 0 ? !(raw.x - R >= 0 && raw.x + R <= w) : !inBox(c.x, c.y)) continue
    const k = cover(c)
    if (k === 0) return c
    if (k < least) {
      least = k
      best = c
    }
  }
  return best
}

export interface Pin {
  /** which of the sheet's pictures, in page order */
  picture: number
  /** the point, as fractions of the picture's width and height */
  fx: number
  fy: number
}

/** Pins written into the address, so a detail can be shared: `#details=0:0.300,0.360;0:0.512,0.488`. */
export function pinsToHash(pins: readonly Pin[]): string {
  if (!pins.length) return ''
  return `#details=${pins.map((p) => `${String(p.picture)}:${p.fx.toFixed(3)},${p.fy.toFixed(3)}`).join(';')}`
}

/** Reads pins back from the address; anything malformed is skipped, and each picture keeps at most DETAIL_PINS. */
export function pinsFromHash(hash: string): Pin[] {
  const m = /^#details=(.+)$/.exec(hash)
  if (!m?.[1]) return []
  const pins: Pin[] = []
  for (const part of m[1].split(';')) {
    const p = /^(\d{1,2}):(\d*\.?\d+),(\d*\.?\d+)$/.exec(part)
    if (!p) continue
    const pin = { picture: Number(p[1]), fx: Number(p[2]), fy: Number(p[3]) }
    if (pin.fx > 1 || pin.fy > 1) continue
    if (pins.filter((q) => q.picture === pin.picture).length >= DETAIL_PINS) continue
    pins.push(pin)
  }
  return pins
}
