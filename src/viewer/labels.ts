// Labels on the 3D view, set out as on a technical drawing (Gil, 7 Dec 2026): each named group of parts gets a thin
// leader line from a dot on its surface to its name, in a column beside the model. ISO 128-2 ends a leader that
// lands on a surface with a dot five times the line's width, and the names sit level at the leader's end. Each
// leader is drawn over a wider line in the paper's colour (a halo, as Elsevier's artwork rules ask for leaders over
// busy line work), so it reads across the model's colours and lines.
// Plain functions, so they can be tested without a browser; src/viewer/viewer.ts draws what they return.

/** A label from the model: its text and the numbers of the parts it names, as the viewer numbers them (from 1). */
export interface LabelGroup {
  text: string
  parts: number[]
}

/** Where a label's leader lands: the point of its visible area farthest inside it, and how many pixels show. */
export interface Anchor {
  text: string
  x: number
  y: number
  area: number
}

/** The leader's line weight in CSS px, the dot's diameter (ISO 128-2: 5 x the line) and the halo's width. */
export const LEADER = { line: 0.75, dot: 3.75, halo: 3, rowGap: 6, shoulder: 10, gap: 14 } as const

/**
 * Whether the labels show (board V-6, Gil's picks): in the Colour look, where the lobes' colours show how far each
 * reaches, and only while the model stands still (a flat view, paused, or after a drag), so nothing moves under them.
 */
export function showLabels(look: string, moving: boolean): boolean {
  return look === 'colour' && !moving
}

/** Reads the model's labels from its glTF extras, keeping only well-formed ones. */
export function modelLabels(extras: unknown): LabelGroup[] {
  const list = (extras as { labels?: unknown } | null)?.labels
  if (!Array.isArray(list)) return []
  return list.flatMap((l: unknown) => {
    const { text, parts } = (l ?? {}) as { text?: unknown; parts?: unknown }
    if (typeof text !== 'string' || !text.trim() || !Array.isArray(parts)) return []
    const nums = parts.filter((p): p is number => Number.isInteger(p) && (p as number) >= 0)
    // the model file counts its pieces from 0; the viewer numbers parts from 1, as the ID pass writes them
    return nums.length ? [{ text: text.trim(), parts: nums.map((p) => p + 1) }] : []
  })
}

/**
 * Each part's name, by part number, for the hover and the tap: the first standing label that holds it, then the
 * first of the names kept for the cursor alone.
 */
export function partNames(labels: LabelGroup[], hoverOnly: LabelGroup[] = []): string[] {
  const names: string[] = []
  for (const l of [...labels, ...hoverOnly]) for (const n of l.parts) names[n] ??= l.text
  return names
}

/**
 * Finds each label's anchor in a picture of part numbers (one byte a pixel, row 0 at the top, 0 for paper): the
 * pixel of the label's parts that is farthest from any other pixel (a two-pass 3-4 chamfer distance), so the dot sits
 * well inside the area that shows. A label is left out when its widest place is under `minDepth` pixels from the
 * area's edge (a sliver at the outline, which a dot can't land inside clearly).
 */
export function findAnchors(ids: Uint8Array, w: number, h: number, groups: LabelGroup[], minDepth: number): Anchor[] {
  const out: Anchor[] = []
  const d = new Float32Array(w * h)
  const big = 1e9
  for (const g of groups) {
    const mine = new Set(g.parts)
    let area = 0
    for (let i = 0; i < w * h; i++) {
      const inside = mine.has(ids[i] ?? 0)
      if (inside) area++
      d[i] = inside ? big : 0
    }
    if (!area) continue
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : (d[y * w + x] ?? 0))
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        if (!d[i]) continue
        d[i] = Math.min(d[i] ?? big, at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4)
      }
    let best = -1
    let sx = 0
    let sy = 0
    for (let y = h - 1; y >= 0; y--)
      for (let x = w - 1; x >= 0; x--) {
        const i = y * w + x
        if (!d[i]) continue
        const v = Math.min(d[i] ?? big, at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4)
        d[i] = v
        best = Math.max(best, v)
        sx += x
        sy += y
      }
    // of the deepest pixels (a long area has a ridge of them), the one nearest the area's middle
    const [mx, my] = [sx / area, sy / area]
    let bx = 0
    let by = 0
    let near = Infinity
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (d[y * w + x] !== best) continue
        const r = (x - mx) ** 2 + (y - my) ** 2
        if (r < near) {
          near = r
          bx = x
          by = y
        }
      }
    // the chamfer counts 3 a pixel straight across
    if (best / 3 >= minDepth) out.push({ text: g.text, x: bx + 0.5, y: by + 0.5, area })
  }
  return out
}

/** A label set out on the sheet: the dot, the end of the leader, and where the name starts (all in CSS px). */
export interface Placed {
  text: string
  side: 'left' | 'right'
  ax: number
  ay: number
  /** where the leader meets the short level line under the name */
  ex: number
  ey: number
  /** the name's x (its right end on the left, its left end on the right) */
  tx: number
}

/**
 * Sets the labels out in two columns, left and right of the model's outline (x0 to x1, y0 to y1, in CSS px), each
 * label on the side its anchor is on. A column's labels are spread evenly down the model's height, in the order of
 * their anchors from top to bottom, so no two leaders cross and each leader runs at a slant (a level leader would
 * read as a dimension line), at least a row apart and inside the sheet (0 to height). Each column sits `gap`
 * outside the outline.
 */
export function placeLabels(anchors: Anchor[], x0: number, x1: number, y0: number, y1: number, height: number, row: number): Placed[] {
  const mid = (x0 + x1) / 2
  const placed: Placed[] = []
  for (const side of ['left', 'right'] as const) {
    const mine = anchors.filter((a) => (a.x < mid) === (side === 'left')).sort((a, b) => a.y - b.y)
    const n = mine.length
    // evenly spaced slots down the model, each in the middle of its share of the height
    const slot = (y1 - y0) / Math.max(1, n)
    const ys = mine.map((_, i) => y0 + slot * (i + 0.5))
    // a row apart, pulled up from the bottom edge, then kept below the top edge
    const bottom = height - row / 2
    for (let i = n - 1; i >= 0; i--) ys[i] = Math.min(ys[i] ?? 0, i === n - 1 ? bottom : (ys[i + 1] ?? 0) - row)
    for (let i = 0; i < n; i++) ys[i] = Math.max(ys[i] ?? 0, i === 0 ? row / 2 : (ys[i - 1] ?? 0) + row)
    const ex = side === 'left' ? x0 - LEADER.gap : x1 + LEADER.gap
    const tx = side === 'left' ? ex - LEADER.shoulder : ex + LEADER.shoulder
    // two leaders whose anchors lie at different depths into the model can still cross; swapping their names
    // uncrosses them (each swap shortens the pair, so a few passes settle)
    for (let pass = 0; pass < n; pass++) {
      let swapped = false
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const a = mine[i]
          const b = mine[j]
          if (a && b && crosses(a.x, a.y, ex, ys[i] ?? 0, b.x, b.y, ex, ys[j] ?? 0)) {
            mine[i] = b
            mine[j] = a
            swapped = true
          }
        }
      if (!swapped) break
    }
    mine.forEach((a, i) => placed.push({ text: a.text, side, ax: a.x, ay: a.y, ex, ey: ys[i] ?? a.y, tx }))
  }
  return placed
}

/** Whether the segments p1-p2 and p3-p4 cross (touching ends do not count). */
export function crosses(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, x4: number, y4: number): boolean {
  const d = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
  const d1 = d(x3, y3, x4, y4, x1, y1)
  const d2 = d(x3, y3, x4, y4, x2, y2)
  const d3 = d(x1, y1, x2, y2, x3, y3)
  const d4 = d(x1, y1, x2, y2, x4, y4)
  return d1 * d2 < 0 && d3 * d4 < 0
}

/** A balloon's radius in CSS px: room for two digits in the note size, as ISO 6433's item references are drawn. */
export const BALLOON = { r: 9, gap: 2 } as const

/**
 * Names or balloons (board V-13, A, 9 Dec 2026): a sheet too narrow for even half of the names beside the model (a
 * phone, or a model in a narrow column) numbers each part instead, with a key under the title block, so every part
 * that shows is still named. While half or more of the names fit, they stay as names, and the smallest go.
 */
export function wantsBalloons(anchors: number, fit: number): boolean {
  return anchors > 0 && fit * 2 < anchors
}

/** Each label's number in the key: its place in the model's own list of labels, so a part keeps its number as the model turns. */
export function balloonNumbers(labels: LabelGroup[]): Map<string, number> {
  const numbers = new Map<string, number>()
  for (const l of labels) if (!numbers.has(l.text)) numbers.set(l.text, numbers.size + 1)
  return numbers
}

/**
 * The balloons that show: one on each anchor, the largest areas first, leaving out one that would touch a balloon
 * already placed or cross the sheet's edge. The key still lists it.
 */
export function placeBalloons(anchors: Anchor[], width: number, height: number, r: number = BALLOON.r, gap: number = BALLOON.gap): Anchor[] {
  const placed: Anchor[] = []
  for (const a of [...anchors].sort((p, q) => q.area - p.area)) {
    if (a.x - r < 0 || a.y - r < 0 || a.x + r > width || a.y + r > height) continue
    if (placed.some((p) => Math.hypot(p.x - a.x, p.y - a.y) < 2 * r + gap)) continue
    placed.push(a)
  }
  return placed
}
