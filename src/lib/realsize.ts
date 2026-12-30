// The rules of a 3D model at its real size (30 Dec 2026): a bank card held against the glass tells the page how many
// pixels a millimetre takes on this screen, the model is drawn at that size, and two jaws measure it. No DOM here, so
// the rules can be tested. The page is src/client/realsize.ts.

/** A bank card, driving licence or library card: ISO/IEC 7810, size ID-1, in mm, with its corner's radius. */
export const CARD = { long: 85.6, short: 53.98, radius: 3.18 } as const
/** CSS px per mm on any screen people hold or sit at: a big monitor with its page zoomed in at the low end, a small phone at the high end. */
export const PX_RANGE = { low: 1, high: 8.5 } as const

/** The outline to start from: smaller than a card on any phone or laptop, so it asks to be fitted, never to be believed. */
export function firstOutline(touch: boolean): number {
  return touch ? 4.4 : 3
}

/** Whether the card lies on its side in a window this wide, in CSS px; a phone held upright takes it standing. */
export function cardLies(width: number): boolean {
  return width >= 560
}
/** The card's width in the outline, in mm: the only side that has to be matched, so the other may run off a low window. */
export function cardWidth(width: number): number {
  return cardLies(width) ? CARD.long : CARD.short
}
/** The largest scale whose outline still fits a window this wide, with `edge` px at each side. */
export function mostPx(width: number, edge = 10): number {
  return Math.max(PX_RANGE.low, Math.min(PX_RANGE.high, (width - 2 * edge) / cardWidth(width)))
}

export interface Screen {
  /** screen width and height in CSS px, and device pixels per CSS px (a pinch-zoom counts) */
  width: number
  height: number
  ratio: number
  /** the page zoom of a browser that doesn't put it in `ratio` (Safari on a Mac), as near as the window tells; or 1 */
  zoom: number
}
const sides = (s: Screen) => [...[s.width, s.height].sort((a, b) => a - b), s.zoom].join(' ')

/** What the browser keeps: device pixels per mm, which page zoom doesn't change, and the screen it was set on. */
export function keep(pxPerMm: number, s: Screen): string {
  return JSON.stringify({ d: Math.round(pxPerMm * s.ratio * 1000) / 1000, on: sides(s) })
}
/** CSS px per mm on this screen, or null when it was never set, was set on another screen or zoom, or can't be right. */
export function kept(text: string | null, s: Screen): number | null {
  try {
    const v = JSON.parse(text ?? 'null') as { d?: unknown; on?: unknown } | null
    if (!v || typeof v.d !== 'number' || v.on !== sides(s)) return null
    const px = v.d / s.ratio
    return px >= PX_RANGE.low / 8 && px <= PX_RANGE.high * 4 ? px : null // a zoomed page has other CSS px
  } catch {
    return null
  }
}

export type Point = readonly [number, number]
export const between = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])

/**
 * Where the jaws stand at first, in mm from the model's middle: 20 mm apart, on the model; or under one too small to
 * hold them, such as the mouse brain, with `low` the furthest down (in mm) that still shows in the window.
 */
export function firstJaws([across, up]: readonly [number, number], low = Infinity): [Point, Point] {
  const y = across < 40 ? Math.max(0, Math.min(up / 2 + 17, low)) : 0
  return [[-10, y], [10, y]]
}

/** Whether the card's outline shows under the model: only where the model fits on it, or bits of it show round the edges. */
export function onCard([across, up]: readonly [number, number], lies: boolean): boolean {
  return lies ? across < CARD.long && up < CARD.short : across < CARD.short && up < CARD.long
}

/** How far the model may be slid, in px from the window's middle: a finger's width of it always stays in the window. */
export function slide(at: number, windowPx: number, modelPx: number, left = 44): number {
  const most = Math.max(0, windowPx / 2 + modelPx / 2 - left)
  return Math.min(most, Math.max(-most, at))
}

/** A jaw, square to the line it measures along: its two ends, `reach` px either side of the point. */
export function jaw(at: Point, other: Point, reach: number): [Point, Point] {
  const d = between(at, other)
  const [ux, uy] = d > 0.01 ? [(other[0] - at[0]) / d, (other[1] - at[1]) / d] : [1, 0]
  return [[at[0] - uy * reach, at[1] + ux * reach], [at[0] + uy * reach, at[1] - ux * reach]]
}

/** The scale on its way from the fitted view to real size, `t` from 0 to 1: even steps of growing or shrinking. */
export function onTheWay(from: number, to: number, t: number): number {
  const k = Math.min(1, Math.max(0, t))
  return from * (to / from) ** (1 - (1 - k) ** 3)
}
