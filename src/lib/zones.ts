// Zone marks as on an ISO 5457 drawing sheet (clause 4.4). Fields are 50 mm long, counted outward
// from the centring marks in the middle of each edge, and what is left over is added to the corner
// fields. Numbers run left to right along the top and bottom; capital letters run top to bottom down
// the sides, without I and O. The same rule draws the screen sheet and the printed A3 sheet.

export const FIELD_MM = 50

/** The browser's nominal millimetre: 96 CSS px per inch. Exact on paper, only roughly right on screens. */
export const NOMINAL_PX_PER_MM = 96 / 25.4

/**
 * Where the field lines fall along an edge of the given length, in the same unit as `length`.
 * Each half gets round(half / field) fields, at least one, so corner fields end up between half and
 * one and a half fields long. Returns the edges, starting at 0 and ending at `length`.
 */
export function fieldEdges(length: number, field = FIELD_MM): number[] {
  if (!(length > 0) || !(field > 0)) return []
  const half = length / 2
  const perHalf = Math.max(1, Math.round(half / field))
  const edges = [0]
  for (let k = perHalf - 1; k >= 1; k--) edges.push(half - k * field)
  edges.push(half)
  for (let k = 1; k < perHalf; k++) edges.push(half + k * field)
  edges.push(length)
  return edges
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

/**
 * The letter for the field at `index` down a side: A to Z without I and O, then two letters as
 * spreadsheet columns count, AA, AB … AZ, BA, so a long post's zones stay two letters wide.
 */
export function zoneLetter(index: number): string {
  const n = LETTERS.length
  let name = ''
  for (let i = Math.max(0, Math.floor(index)) + 1; i > 0; i = Math.floor((i - 1) / n)) name = LETTERS[(i - 1) % n]! + name
  return name
}

/** Which field of `edges` (from fieldEdges, in any unit) holds `at`: its index, or -1 outside them all. */
export function fieldAt(edges: readonly number[], at: number): number {
  for (let i = 0; i + 1 < edges.length; i++) if (at >= edges[i]! && at < edges[i + 1]!) return i
  return -1
}

/** A zone's name as a drawing's zones are read aloud: the row's letter, then the column's number, "C4". */
export function zoneName(row: number, column: number): string {
  return `${zoneLetter(row)}${String(column + 1)}`
}

// The printed sheet: A3 landscape laid out as in ISO 5457:1999. A 20 mm filing margin on the left and
// 10 mm on the other edges to the frame, a 5 mm grid reference band just outside the frame, and the
// title block in the bottom right corner of the drawing space (at most 180 mm wide, as in ISO 7200).
export const A3 = { width: 420, height: 297 }
export const FRAME = { top: 10, right: 10, bottom: 10, left: 20 }
export const BAND = 5
export const TITLE_BLOCK = { width: 180, height: 24 }

/** Space the page content keeps from the edges of each printed sheet, so it stays inside the frame. */
export const PRINT_INSET = {
  top: FRAME.top + BAND,
  right: FRAME.right + BAND,
  bottom: FRAME.bottom + TITLE_BLOCK.height + BAND,
  left: FRAME.left + BAND,
}

/**
 * The scale bar lengths the screen footer can show, longest first, with the length of each black or white
 * block. 50 mm is one zone; narrower cells, as on phones, get a shorter bar.
 */
export const BAR_LENGTHS = [
  { length: 50, block: 10 },
  { length: 20, block: 5 },
  { length: 10, block: 2 },
] as const

export type Bar = (typeof BAR_LENGTHS)[number]

/** The longest bar that fits `roomPx` in the browser's millimetres, or the shortest one when none fits. */
export function barFor(roomPx: number): Bar {
  return BAR_LENGTHS.find((b) => b.length * NOMINAL_PX_PER_MM <= roomPx) ?? BAR_LENGTHS[2]
}

/**
 * The strip under the drawing space, left of the title block, holds a 100 mm reference scale and the key plan.
 * Page content stops PRINT_INSET.bottom above the sheet's edge, so nothing on the page can run into them, and
 * the key plan ends short of the centring mark in the middle of the bottom edge.
 */
export const PRINT_SCALE = { left: FRAME.left + BAND, top: 270, length: 100, block: 10 }
export const PRINT_KEYPLAN = { left: 146, bottom: FRAME.bottom, width: 56, height: TITLE_BLOCK.height }
