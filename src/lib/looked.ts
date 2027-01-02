// The rules of "Where you look" (src/client/looked.ts, 2 Jan 2027): which parts of a picture hold detail, which of
// them a reader's clear spot has rested on, and the places it passed by. Plain TypeScript, no browser parts.

/** How long a part must be clear to count as looked at, in seconds: a sweep across it doesn't (an eye often rests 0.2 to 0.3 s). */
export const LOOKED = 0.2
/** A place passed by is pointed out when at least this share of it is detail; on a sparse picture the richest one always is. */
export const WORTH = 0.2
/** From this share of the detail on, the spot has stopped nearly everywhere, and nothing more is pointed out. */
export const NEARLY = 0.95
/** Places pointed out at most, as many as a sheet pins details. */
export const PLACES = 3

/** The picture as a grid of cells about a 28th of its shorter side: how much detail each holds, how long it was clear. */
export interface Looked {
  cols: number
  rows: number
  /** 0 to 1: nothing on blank paper, 1 at coloured lines and edges, half that at lettering and grey */
  detail: Float32Array
  /** seconds in the clear spot */
  time: Float32Array
}

export function gridFor(width: number, height: number): { cols: number; rows: number } {
  const cell = Math.max(Math.min(width, height) / 28, Math.max(width, height) / 200) // square, also on a long strip
  return { cols: Math.max(1, Math.round(width / cell)), rows: Math.max(1, Math.round(height / cell)) }
}

/**
 * How much detail each cell holds, from a small copy of the picture, `k` pixels to a cell: how much its brightness
 * changes from pixel to pixel. It is capped at what a middling part of the picture holds, so a block of lettering counts
 * no more than a well-drawn bone, and grey or black and white counts half as much as colour, so beside a painting the
 * captions come last (in a picture without colour everything is halved, so nothing changes). Paper, flat colour and the faint noise of a JPEG count for nothing. It is an estimate of detail, not of meaning.
 */
export function detailOf(rgba: Uint8ClampedArray, cols: number, rows: number, k: number): Float32Array {
  const w = cols * k
  const light = (x: number, y: number) => {
    const i = 4 * (y * w + x)
    const a = (rgba[i + 3] ?? 255) / 255 // see-through lies on white paper
    return (0.299 * (rgba[i] ?? 0) + 0.587 * (rgba[i + 1] ?? 0) + 0.114 * (rgba[i + 2] ?? 0)) * a + 255 * (1 - a)
  }
  const out = new Float32Array(cols * rows)
  const vivid = new Float32Array(cols * rows)
  const some: number[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let sum = 0
      let colour = 0
      for (let y = r * k; y < (r + 1) * k; y++) {
        for (let x = c * k; x < (c + 1) * k; x++) {
          const here = light(x, y)
          const i = 4 * (y * w + x)
          colour += Math.max(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!) - Math.min(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!)
          if (x + 1 < w) sum += Math.abs(light(x + 1, y) - here)
          if (y + 1 < rows * k) sum += Math.abs(light(x, y + 1) - here)
        }
      }
      const mean = sum / (k * k)
      if (mean < 2) continue
      out[r * cols + c] = mean
      vivid[r * cols + c] = 0.5 + 0.5 * Math.min(1, colour / (k * k) / 24)
      some.push(mean)
    }
  }
  const cap = some.sort((a, b) => a - b)[some.length >> 1]
  if (cap) for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(Math.min(1, out[i]! / cap)) * vivid[i]!
  else out.fill(1) // one flat colour, or a browser that hides the pixels: every part counts the same
  return out
}

/** Calls `each` for every cell whose middle is within `r` (in cells) of (x, y). */
function within(g: Looked, x: number, y: number, r: number, each: (i: number, c: number, w: number) => void) {
  for (let row = Math.max(0, Math.floor(y - r)); row <= Math.min(g.rows - 1, Math.ceil(y + r)); row++) {
    for (let col = Math.max(0, Math.floor(x - r)); col <= Math.min(g.cols - 1, Math.ceil(x + r)); col++) {
      if (Math.hypot(col + 0.5 - x, row + 0.5 - y) <= r) each(row * g.cols + col, col, row)
    }
  }
}

/** The clear spot rests at (x, y), in cells, for `dt` seconds. Returns whether a part became looked at. */
export function rest(g: Looked, x: number, y: number, r: number, dt: number): boolean {
  let fresh = false
  within(g, x, y, r, (i) => {
    const before = g.time[i]!
    g.time[i] = before + dt
    if (before < LOOKED && before + dt >= LOOKED) fresh = true
  })
  return fresh
}

const unseen = (g: Looked, i: number) => (g.time[i]! < LOOKED ? g.detail[i]! : 0)

/** The share of the picture's detail looked at, 0 to 1. */
export function share(g: Looked): number {
  let all = 0
  let left = 0
  for (let i = 0; i < g.detail.length; i++) {
    all += g.detail[i]!
    left += unseen(g, i)
  }
  return all > 0 ? 1 - left / all : 0
}

/** The detail not looked at within `r` of (x, y), in the grid's own units. */
export function leftAt(g: Looked, x: number, y: number, r: number): number {
  let sum = 0
  within(g, x, y, r, (i) => { sum += unseen(g, i) })
  return sum
}

export interface Place {
  /** the middle, in cells */
  x: number
  y: number
  /** the detail passed by there */
  left: number
}

/** The places that hold most of what was passed by, the richest first, none over another. */
export function missed(g: Looked, r: number): Place[] {
  const places: Place[] = []
  if (share(g) >= NEARLY) return places
  const full = Math.PI * r * r // a place that is detail all over
  while (places.length < PLACES) {
    let best: Place | null = null
    for (let row = 0; row < g.rows; row++) {
      for (let col = 0; col < g.cols; col++) {
        const x = col + 0.5
        const y = row + 0.5
        if (places.some((p) => Math.hypot(p.x - x, p.y - y) < 2.2 * r)) continue
        const left = leftAt(g, x, y, r)
        if (!best || left > best.left) best = { x, y, left }
      }
    }
    if (!best?.left || (places.length && best.left < WORTH * full)) break
    places.push(best)
  }
  return places
}

/** Whether a place passed by has been looked at since: most of what was left there is gone. */
export function found(g: Looked, p: Place, r: number): boolean {
  return leftAt(g, p.x, p.y, r) < 0.4 * p.left
}

/** How clear each cell is drawn, 0 to 1, with the steps of the grid smoothed away at the edge of what was looked at. */
export function clearness(g: Looked): Float32Array {
  let from = Float32Array.from(g.time, (t) => (t >= LOOKED ? 1 : 0))
  for (let pass = 0; pass < 2; pass++) {
    const to = new Float32Array(from.length)
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        let sum = 0
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) sum += from[Math.min(g.rows - 1, Math.max(0, r + dr)) * g.cols + Math.min(g.cols - 1, Math.max(0, c + dc))]!
        to[r * g.cols + c] = sum / 9
      }
    }
    from = to
  }
  return from.map((v) => Math.min(1, v * 1.5))
}

/**
 * Where the clear spot goes for a finger at `y` in a stage `height` tall: `lift` above it, so the finger doesn't cover
 * it, and less and less near the foot, so the foot of the picture can be reached too.
 */
export function aboveFinger(y: number, height: number, lift: number): number {
  const up = Math.min(lift, height / 3)
  return Math.max(0, y - Math.min(up, Math.max(0, height - y)))
}

/** "A", "A and B", "A, B and C". */
export function listed(names: readonly string[]): string {
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}`
}
