// The cursor flock, an easter egg (storyboard E of the reel boards; Gil's picks, 17 Dec 2026: an easter egg first, with a
// small Flock control in the title block). Press F, or the Flock control at the top right of the title block, and a
// flock of cursors flies over the page; the same again calls them back. They are simulated: nobody else's cursor and no
// data. This file is the plain arithmetic; the page's canvas is src/client/cursorflock.ts.
// - Each cursor follows Reynolds's three rules (1987) with its 7 nearest neighbours, a count, not a distance, as
//   starlings do (Ballerini et al. 2008): the rules of the fish on About and Contact (src/lib/boids.ts).
// - You are one of them: to the cursors near it, your pointer is a neighbour like the others, with its own speed and
//   heading, only heavier. Nobody leads: the ones near you turn with you, their neighbours with them, and so on. They
//   also keep you in sight, so a flock left behind comes back.
// - They fly round pictures and cards, as the fish swim round words, and keep to the window.
// - The shark on About and Contact scatters them as it scatters the fish.
// - Rest, and they land: one on each work in view, the rest on open paper; once they are all down they click once,
//   together. Move, scroll or touch, and they take off.
// - Released, seven come first, round your pointer, then the rest pour out; called back, they fly into your pointer.
// Positions are in page px (from the page's top left), so a cursor that has landed stays on its work as the page scrolls.

export interface CursorLook {
  /** px/s a cursor cruises at; px it can see; how many neighbours it keeps track of; px of personal space */
  speed: number
  sight: number
  nearest: number
  space: number
  /** the three rules' weights, and a little randomness */
  separate: number
  align: number
  cohere: number
  jitter: number
  /** how many neighbours your pointer counts as; how strongly a cursor far from you comes back, and from how far (px) */
  you: number
  pull: number
  pullFrom: number
  /** px: how close the shark comes before they scatter; the band at the window's edge they turn back in */
  fear: number
  margin: number
  /** the release: how many come first, over how long (s); when the rest start (s) and how long they take to pour out */
  first: number
  firstFor: number
  restAt: number
  pour: number
  /** px/s: the fastest a cursor flies in to land, or back to you */
  landing: number
  /** s all down before they click together */
  clickAfter: number
  /** s the pointer rests before they land, with a mouse and on a touch screen (Gil, 17 Dec 2026: 6 s, then 30 s) */
  restFor: number
  restForTouch: number
  /** px² of window per cursor, and the fewest and most a window gets */
  area: number
  fewest: number
  most: number
}

export const CURSORS: CursorLook = {
  speed: 150, sight: 90, nearest: 7, space: 18, separate: 1, align: 1.3, cohere: 0.7, jitter: 0.06,
  you: 5, pull: 0.5, pullFrom: 260,
  fear: 120, margin: 40,
  first: 7, firstFor: 0.6, restAt: 1.6, pour: 1.8,
  landing: 420, clickAfter: 0.45, restFor: 30, restForTouch: 30,
  area: 3600, fewest: 60, most: 380,
}

/** How many cursors a window gets: one per CURSORS.area px², between the fewest and the most. */
export function cursorCount(width: number, height: number, look: CursorLook = CURSORS): number {
  return Math.round(Math.min(look.most, Math.max(look.fewest, (Math.max(0, width) * Math.max(0, height)) / look.area)))
}

/** The way a resting cursor points, from its tail to its tip: an arrow pointer's axis, about 22.5° left of straight up. */
export const REST: readonly [number, number] = [-Math.sin(Math.PI / 8), -Math.cos(Math.PI / 8)]

/** An arrow pointer, tip at 0, 0, one unit tall, as the flock draws it: it points along REST and hangs down and right
 *  of its tip, ARROW_W wide and ARROW_H tall. */
export const ARROW: readonly (readonly [number, number])[] = [[0, 0], [0, 0.8], [0.19, 0.64], [0.32, 0.94], [0.44, 0.89], [0.31, 0.6], [0.56, 0.6]]
export const ARROW_W = 0.56
export const ARROW_H = 0.94

/** 0–1 from a whole number, the same every time (the paper spots' jitter). */
export const hash = (k: number): number => { const v = Math.sin(k * 12.9898) * 43758.5453; return v - Math.floor(v) }

/** Open paper to land on: a grid gap px apart over area (page px), each spot jittered by almost a cell so they settle
 *  like birds on a field, not in rows, and kept only where an arrow size px tall at it clears every solid box
 *  (x0, y0, x1, y1). The arrow hangs down and right of its tip, so a tip just above or left of a word would cover it. */
export function paperSpots(area: Rect, solid: ArrayLike<number>, gap: number, size: number): Float32Array {
  const out: number[] = [], w = ARROW_W * size, h = ARROW_H * size
  let k = 0
  for (let y = area.y0; y <= area.y1; y += gap) {
    for (let x = area.x0; x <= area.x1; x += gap) {
      k++
      const px = Math.min(area.x1, Math.max(area.x0, x + (hash(k) - 0.5) * gap * 0.9))
      const py = Math.min(area.y1, Math.max(area.y0, y + (hash(k + 7919) - 0.5) * gap * 0.9))
      let open = true
      for (let b = 0; b + 3 < solid.length; b += 4) {
        if (px + w >= (solid[b] ?? 0) && px <= (solid[b + 2] ?? 0) && py + h >= (solid[b + 1] ?? 0) && py <= (solid[b + 3] ?? 0)) { open = false; break }
      }
      if (open) out.push(px, py)
    }
  }
  return new Float32Array(out)
}

/** A cursor's state: waiting to come out, flying, landing, down, on its way back to you, gone. */
export const St = { Waiting: 0, Flying: 1, Landing: 2, Down: 3, Leaving: 4, Gone: 5 } as const

/** A box in page px. */
export interface Rect { x0: number; y0: number; x1: number; y1: number }

export interface FlightInput {
  /** your pointer in page px with its speed (px/s), or null (none on a touch screen unless a finger is down) */
  pointer: { x: number; y: number; vx: number; vy: number } | null
  /** the window, in page px */
  view: Rect
  /** pictures and cards to fly round, x0, y0, x1, y1 in page px */
  blocks: Float32Array
  /** the sharks, x, y in page px */
  sharks: Float32Array
}

export interface StepResult {
  /** px/s: the fastest cursor, so the page knows when all is still */
  fastest: number
  waiting: number
  flying: number
  down: number
  gone: number
}

const KMAX = 12

/** The flock. All of it lives in typed arrays; nothing is made per step. */
export class CursorFlock {
  readonly n: number
  readonly px: Float32Array
  readonly py: Float32Array
  readonly vx: Float32Array
  readonly vy: Float32Array
  /** the way each cursor points (a unit vector), eased so the arrows don't flicker */
  readonly hx: Float32Array
  readonly hy: Float32Array
  readonly st: Uint8Array
  /** s after the release that each one comes out */
  readonly born: Float32Array
  /** where each lands, and whether that is a work (1) or open paper (0) */
  readonly tx: Float32Array
  readonly ty: Float32Array
  readonly onWork: Uint8Array
  /** each cursor's neighbours, KMAX slots each, nbc[i] of them used, and whether your pointer was one */
  readonly nb: Int32Array
  readonly nbc: Uint8Array
  readonly withYou: Uint8Array
  /** s since the release */
  t = 0
  /** where they came out */
  from: [number, number] = [0, 0]
  /** s every cursor has been down; the time (t) they clicked together, or -1 */
  downFor = 0
  clickedAt = -1
  private cs = 90
  private gx0 = 0
  private gy0 = 0
  private cols = 1
  private rows = 1
  private cellStart = new Int32Array(0)
  private cellFill = new Int32Array(0)
  private readonly cellItems: Int32Array
  private readonly cellOf: Int32Array
  private readonly bd = new Float32Array(KMAX)
  private readonly bj = new Int32Array(KMAX)
  /** each step's new speeds, kept until every cursor has looked, so none sees a neighbour that has already moved */
  private readonly nvxA: Float32Array
  private readonly nvyA: Float32Array
  private readonly moves: Uint8Array

  constructor(n: number, readonly look: CursorLook = CURSORS, private readonly rng: () => number = Math.random) {
    this.n = Math.max(1, Math.round(n))
    const m = this.n
    this.px = new Float32Array(m); this.py = new Float32Array(m); this.vx = new Float32Array(m); this.vy = new Float32Array(m)
    this.hx = new Float32Array(m).fill(REST[0]); this.hy = new Float32Array(m).fill(REST[1])
    this.st = new Uint8Array(m).fill(St.Gone)
    this.born = new Float32Array(m)
    this.tx = new Float32Array(m); this.ty = new Float32Array(m); this.onWork = new Uint8Array(m)
    this.nb = new Int32Array(m * KMAX); this.nbc = new Uint8Array(m); this.withYou = new Uint8Array(m)
    this.cellItems = new Int32Array(m); this.cellOf = new Int32Array(m)
    this.nvxA = new Float32Array(m); this.nvyA = new Float32Array(m); this.moves = new Uint8Array(m)
  }

  /** Lets them out at x, y. With first, seven come out first, round it, and the rest pour out after; without (arriving
   *  on a new page), they all pour out at once. */
  release(x: number, y: number, first: boolean): void {
    const L = this.look, k = Math.min(this.n, Math.max(0, Math.round(L.first)))
    this.t = 0
    this.from = [x, y]
    this.downFor = 0
    this.clickedAt = -1
    for (let i = 0; i < this.n; i++) {
      // out in all directions, spread by the golden angle so no two leave the same way
      const a = i * 2.399963 + this.rng() * 0.3, v = L.speed * (i < k && first ? 1 : 1.4 + this.rng() * 0.6)
      this.px[i] = x; this.py[i] = y
      this.vx[i] = Math.cos(a) * v; this.vy[i] = Math.sin(a) * v
      this.hx[i] = Math.cos(a); this.hy[i] = Math.sin(a)
      this.st[i] = St.Waiting
      this.born[i] = first ? (i < k ? (i * L.firstFor) / Math.max(1, k) : L.restAt + this.rng() * L.pour) : this.rng() * L.pour * 0.6
    }
  }

  /** Calls them back: the ones out fly into your pointer, or to x, y (page px) with no pointer; the ones still waiting
   *  stay in. */
  recall(x: number, y: number): void {
    this.from = [x, y]
    for (let i = 0; i < this.n; i++) {
      const s = this.st[i]
      if (s === St.Waiting) this.st[i] = St.Gone
      else if (s !== St.Gone) this.st[i] = St.Leaving
    }
    this.clickedAt = -1
  }

  /** The shark's bite at x, y (page px), r px round it: the cursors there are gone, and stay gone (Gil, 17 Dec 2026).
   *  Returns how many. */
  eat(x: number, y: number, r: number): number {
    let k = 0
    for (let i = 0; i < this.n; i++) {
      const s = this.st[i]
      if (s === St.Gone || s === St.Waiting) continue
      const dx = (this.px[i] ?? 0) - x, dy = (this.py[i] ?? 0) - y
      if (dx * dx + dy * dy < r * r) { this.st[i] = St.Gone; k++ }
    }
    return k
  }

  /** Whether any are out (waiting, flying, landing, down or on their way back). */
  get out(): boolean {
    for (let i = 0; i < this.n; i++) if (this.st[i] !== St.Gone) return true
    return false
  }

  /** Lands them: one on each work spot (x, y pairs, page px), nearest first, then the rest on the nearest free spots of
   *  open paper. One with nowhere to go lands where it is. The ones still waiting come out and land too. */
  land(works: Float32Array, paper: Float32Array): void {
    const { px, py, st, tx, ty, onWork, n } = this
    const free: number[] = []
    for (let i = 0; i < n; i++) {
      const s = st[i]
      if (s === St.Waiting) { st[i] = St.Flying; px[i] = this.from[0]; py[i] = this.from[1] }
      if (st[i] === St.Flying || st[i] === St.Landing || st[i] === St.Down) free.push(i)
    }
    const taken = new Uint8Array(n)
    // the works: every pair of a spot and a cursor, nearest first, so each work gets the cursor closest to it
    const pairs: [number, number, number][] = []
    for (let w = 0; w < works.length / 2; w++) {
      const wx = works[2 * w] ?? 0, wy = works[2 * w + 1] ?? 0
      for (const i of free) pairs.push([((px[i] ?? 0) - wx) ** 2 + ((py[i] ?? 0) - wy) ** 2, w, i])
    }
    pairs.sort((a, b) => a[0] - b[0])
    const workDone = new Uint8Array(works.length / 2)
    for (const [, w, i] of pairs) {
      if (workDone[w] || taken[i]) continue
      workDone[w] = 1
      taken[i] = 1
      tx[i] = works[2 * w] ?? 0; ty[i] = works[2 * w + 1] ?? 0; onWork[i] = 1
    }
    // open paper: each remaining cursor takes the nearest free spot, searched in a grid of 64 px cells
    const m = paper.length / 2, used = new Uint8Array(m)
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (let s = 0; s < m; s++) {
      const x = paper[2 * s] ?? 0, y = paper[2 * s + 1] ?? 0
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y)
    }
    const C = 64, cols = m ? Math.floor((x1 - x0) / C) + 1 : 1, rows = m ? Math.floor((y1 - y0) / C) + 1 : 1
    const cells: number[][] = Array.from({ length: cols * rows }, () => [])
    for (let s = 0; s < m; s++) {
      const c = Math.floor(((paper[2 * s] ?? 0) - x0) / C) + Math.floor(((paper[2 * s + 1] ?? 0) - y0) / C) * cols
      cells[c]?.push(s)
    }
    let left = m
    for (const i of free) {
      if (taken[i]) continue
      const x = px[i] ?? 0, y = py[i] ?? 0
      let best = -1
      if (left > 0) {
        const ci = Math.min(cols - 1, Math.max(0, Math.floor((x - x0) / C))), cj = Math.min(rows - 1, Math.max(0, Math.floor((y - y0) / C)))
        let bestD = Infinity
        for (let r = 0; r < Math.max(cols, rows) && (best < 0 || (r - 1) * C < Math.sqrt(bestD)); r++) {
          for (let gj = cj - r; gj <= cj + r; gj++) {
            for (let gi = ci - r; gi <= ci + r; gi++) {
              if (gi < 0 || gj < 0 || gi >= cols || gj >= rows) continue
              if (Math.max(Math.abs(gi - ci), Math.abs(gj - cj)) !== r) continue // the ring's cells only
              for (const s of cells[gi + gj * cols] ?? []) {
                if (used[s]) continue
                const d = ((paper[2 * s] ?? 0) - x) ** 2 + ((paper[2 * s + 1] ?? 0) - y) ** 2
                if (d < bestD) { bestD = d; best = s }
              }
            }
          }
        }
      }
      if (best >= 0) { used[best] = 1; left--; tx[i] = paper[2 * best] ?? x; ty[i] = paper[2 * best + 1] ?? y }
      else { tx[i] = x; ty[i] = y }
      onWork[i] = 0
    }
    for (const i of free) if (st[i] !== St.Down || tx[i] !== px[i] || ty[i] !== py[i]) st[i] = St.Landing
    this.downFor = 0
    this.clickedAt = -1
  }

  /** Off again: every cursor down or landing flies, with a small hop the way it points. */
  takeOff(): void {
    const S = this.look.speed
    for (let i = 0; i < this.n; i++) {
      if (this.st[i] !== St.Down && this.st[i] !== St.Landing) continue
      const a = this.rng() * Math.PI * 2
      this.st[i] = St.Flying
      this.vx[i] = Math.cos(a) * S * 0.6; this.vy[i] = Math.sin(a) * S * 0.6 - S * 0.3
    }
    this.downFor = 0
    this.clickedAt = -1
  }

  /** A grid as wide as a cursor can see, over the window, so its nearest neighbours are in the 3 × 3 cells round it. */
  private grid(view: Rect) {
    const { px, py, st, n } = this
    this.cs = Math.max(20, this.look.sight)
    this.gx0 = view.x0 - 200; this.gy0 = view.y0 - 200
    this.cols = Math.max(1, Math.ceil((view.x1 - view.x0 + 400) / this.cs))
    this.rows = Math.max(1, Math.ceil((view.y1 - view.y0 + 400) / this.cs))
    const m = this.cols * this.rows
    if (this.cellStart.length < m + 1) { this.cellStart = new Int32Array(m + 1); this.cellFill = new Int32Array(m) }
    const start = this.cellStart, fill = this.cellFill
    start.fill(0, 0, m + 1)
    for (let i = 0; i < n; i++) {
      if (st[i] !== St.Flying) { this.cellOf[i] = -1; continue }
      const c = this.cellAt(px[i] ?? 0, py[i] ?? 0)
      this.cellOf[i] = c
      start[c + 1] = (start[c + 1] ?? 0) + 1
    }
    for (let c = 0; c < m; c++) start[c + 1] = (start[c + 1] ?? 0) + (start[c] ?? 0)
    fill.set(start.subarray(0, m))
    for (let i = 0; i < n; i++) { const c = this.cellOf[i] ?? -1; if (c < 0) continue; this.cellItems[fill[c] ?? 0] = i; fill[c] = (fill[c] ?? 0) + 1 }
  }
  private cellAt(x: number, y: number): number {
    const ci = Math.min(this.cols - 1, Math.max(0, Math.floor((x - this.gx0) / this.cs)))
    const cj = Math.min(this.rows - 1, Math.max(0, Math.floor((y - this.gy0) / this.cs)))
    return ci + cj * this.cols
  }

  /** The k nearest flying cursors i can see, nearest first, into bj and bd (squared distances); returns how many. */
  private neighbours(i: number): number {
    const { px, py, bd, bj } = this, x = px[i] ?? 0, y = py[i] ?? 0
    const k = Math.min(KMAX, Math.max(1, Math.round(this.look.nearest))), sight2 = this.look.sight ** 2
    const c = this.cellAt(x, y), ci = c % this.cols, cj = Math.floor(c / this.cols)
    let cnt = 0
    for (let gj = Math.max(0, cj - 1); gj <= Math.min(this.rows - 1, cj + 1); gj++) {
      for (let gi = Math.max(0, ci - 1); gi <= Math.min(this.cols - 1, ci + 1); gi++) {
        const g = gi + gj * this.cols
        for (let m = this.cellStart[g] ?? 0, e = this.cellStart[g + 1] ?? 0; m < e; m++) {
          const j = this.cellItems[m] ?? 0
          if (j === i) continue
          const dx = (px[j] ?? 0) - x, dy = (py[j] ?? 0) - y, d2 = dx * dx + dy * dy
          if (d2 > sight2 || (cnt === k && d2 >= (bd[k - 1] ?? 0))) continue
          let p = cnt < k ? cnt++ : k - 1
          while (p > 0 && (bd[p - 1] ?? 0) > d2) { bd[p] = bd[p - 1] ?? 0; bj[p] = bj[p - 1] ?? 0; p-- }
          bd[p] = d2; bj[p] = j
        }
      }
    }
    for (let m = 0; m < cnt; m++) this.nb[i * KMAX + m] = bj[m] ?? 0
    this.nbc[i] = cnt
    return cnt
  }

  /** One step of dt seconds. */
  step(dt: number, input: FlightInput): StepResult {
    const L = this.look, S = L.speed, { px, py, vx, vy, hx, hy, st, n } = this
    const { view, blocks, sharks, pointer: p } = input
    this.t += dt
    this.grid(view)
    const out: StepResult = { fastest: 0, waiting: 0, flying: 0, down: 0, gone: 0 }
    for (let i = 0; i < n; i++) {
      const s = st[i]
      if (s === St.Gone) { out.gone++; continue }
      if (s === St.Waiting) {
        // out of your pointer, where it is now
        if (this.t >= (this.born[i] ?? 0)) { st[i] = St.Flying; px[i] = p?.x ?? this.from[0]; py[i] = p?.y ?? this.from[1] }
        else { out.waiting++; continue }
      }
      const x = px[i] ?? 0, y = py[i] ?? 0, vxi = vx[i] ?? 0, vyi = vy[i] ?? 0
      let nvx = vxi, nvy = vyi
      if (st[i] === St.Flying) {
        const cnt = this.neighbours(i)
        // Reynolds's three rules over its 7 nearest
        let sepx = 0, sepy = 0, alx = 0, aly = 0, cox = 0, coy = 0, w = 0, alw = 0
        for (let m = 0; m < cnt; m++) {
          const j = this.bj[m] ?? 0, dx = (px[j] ?? 0) - x, dy = (py[j] ?? 0) - y, d = Math.sqrt(this.bd[m] ?? 0) || 0.001
          if (d < L.space) { const f = 1 - d / L.space; sepx -= (dx / d) * f; sepy -= (dy / d) * f }
          alx += vx[j] ?? 0; aly += vy[j] ?? 0; cox += dx; coy += dy; w++; alw++
        }
        // you: a neighbour too, a heavier one, if it is in sight
        this.withYou[i] = 0
        let fx = 0, fy = 0
        if (p) {
          const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 0.001
          if (d < L.sight * 1.5) {
            this.withYou[i] = 1
            if (d < L.space * 1.5) { const f = 1 - d / (L.space * 1.5); sepx -= (dx / d) * f * 2; sepy -= (dy / d) * f * 2 }
            // a still hand gives nothing to fly with, only somewhere to be
            const moving = Math.min(1, Math.hypot(p.vx, p.vy) / S), wa = L.you * moving
            alx += p.vx * wa; aly += p.vy * wa; cox += dx * L.you; coy += dy * L.you; w += L.you
            alw += wa
          } else if (d > L.pullFrom) {
            // left behind: back toward you, gently, harder the further
            const f = Math.min(1, (d - L.pullFrom) / 400)
            fx += (dx / d) * S * 3 * L.pull * f; fy += (dy / d) * S * 3 * L.pull * f
          }
        }
        fx += L.separate * sepx * S * 6; fy += L.separate * sepy * S * 6
        if (alw > 0) { fx += L.align * (alx / alw - vxi) * 2; fy += L.align * (aly / alw - vyi) * 2 }
        if (w) { fx += L.cohere * (cox / w) * 2; fy += L.cohere * (coy / w) * 2 }
        // the shark: away, and to the side it already goes, so the flock splits round it (as the fish)
        for (let h = 0; h + 1 < sharks.length; h += 2) {
          const dx = (sharks[h] ?? 0) - x, dy = (sharks[h + 1] ?? 0) - y, d = Math.hypot(dx, dy) || 0.001
          if (d >= L.fear) continue
          const f = (1 - d / L.fear) ** 2, ax = -dx / d, ay = -dy / d, side = vxi * -ay + vyi * ax >= 0 ? 1 : -1
          const ex = ax * 0.75 - ay * side * 0.66, ey = ay * 0.75 + ax * side * 0.66, el = Math.hypot(ex, ey) || 1
          fx += (ex / el) * S * 14 * f; fy += (ey / el) * S * 14 * f
        }
        // round the pictures and cards: out of one by its nearest side, and round one ahead before reaching it
        const [ox, oy] = this.offBlocks(x, y, vxi, vyi, blocks, S)
        fx += ox; fy += oy
        fx += (this.rng() * 2 - 1) * L.jitter * S * 8; fy += (this.rng() * 2 - 1) * L.jitter * S * 8
        // turn back at the window's edges; well outside (after a scroll), come straight back in
        const M = L.margin
        if (x < view.x0 + M) fx += S * 8 * Math.min(4, ((view.x0 + M - x) / M) ** 2)
        else if (x > view.x1 - M) fx -= S * 8 * Math.min(4, ((x - view.x1 + M) / M) ** 2)
        if (y < view.y0 + M) fy += S * 8 * Math.min(4, ((view.y0 + M - y) / M) ** 2)
        else if (y > view.y1 - M) fy -= S * 8 * Math.min(4, ((y - view.y1 + M) / M) ** 2)
        // keep to the cruising speed
        let sp = Math.hypot(vxi, vyi)
        if (sp > 0.01) { const g = ((S - sp) * 1.5) / sp; fx += vxi * g; fy += vyi * g }
        nvx = vxi + fx * dt; nvy = vyi + fy * dt
        sp = Math.hypot(nvx, nvy)
        if (sp < 1) { nvx = (hx[i] ?? 1) * S * 0.5; nvy = (hy[i] ?? 0) * S * 0.5; sp = S * 0.5 }
        const top = S * 2.5
        if (sp > top) { nvx *= top / sp; nvy *= top / sp }
        out.flying++
      } else if (st[i] === St.Landing || st[i] === St.Leaving) {
        // straight in, slowing on arrival; back to you, faster, and gone once there
        const leaving = st[i] === St.Leaving
        const gx = leaving ? (p?.x ?? this.from[0]) : (this.tx[i] ?? x), gy = leaving ? (p?.y ?? this.from[1]) : (this.ty[i] ?? y)
        const dx = gx - x, dy = gy - y, d = Math.hypot(dx, dy)
        if (d < (leaving ? 10 : 1.5)) {
          px[i] = gx; py[i] = gy; vx[i] = 0; vy[i] = 0
          st[i] = leaving ? St.Gone : St.Down
          if (leaving) out.gone++
          else { out.down++; hx[i] = REST[0]; hy[i] = REST[1] }
          continue
        }
        const top = L.landing * (leaving ? 1.6 : 1), want = Math.min(top, d * 5)
        const a = 1 - Math.exp(-dt * 9)
        nvx = vxi + ((dx / d) * want - vxi) * a; nvy = vyi + ((dy / d) * want - vyi) * a
        out.flying++
      } else if (st[i] === St.Down) {
        out.down++
        continue
      }
      this.nvxA[i] = nvx; this.nvyA[i] = nvy; this.moves[i] = 1
    }
    // everyone has looked: now they all move
    for (let i = 0; i < n; i++) {
      if (!this.moves[i]) continue
      this.moves[i] = 0
      const x = px[i] ?? 0, y = py[i] ?? 0, nvx = this.nvxA[i] ?? 0, nvy = this.nvyA[i] ?? 0
      vx[i] = nvx; vy[i] = nvy
      px[i] = x + nvx * dt; py[i] = y + nvy * dt
      const sp = Math.hypot(nvx, nvy)
      // the arrow points the way it flies; landing, it turns back to the resting pointer's angle as it slows
      let wx = sp > 2 ? nvx / sp : (hx[i] ?? REST[0]), wy = sp > 2 ? nvy / sp : (hy[i] ?? REST[1])
      if (st[i] === St.Landing) {
        const d = Math.hypot((this.tx[i] ?? x) - x, (this.ty[i] ?? y) - y), k = Math.max(0, Math.min(1, 1 - d / 60))
        wx = wx * (1 - k) + REST[0] * k; wy = wy * (1 - k) + REST[1] * k
      }
      const a = 1 - Math.exp(-dt * 10)
      let ux = (hx[i] ?? REST[0]) + (wx - (hx[i] ?? REST[0])) * a, uy = (hy[i] ?? REST[1]) + (wy - (hy[i] ?? REST[1])) * a
      const l = Math.hypot(ux, uy) || 1
      ux /= l; uy /= l
      hx[i] = ux; hy[i] = uy
      if (sp > out.fastest) out.fastest = sp
    }
    // all down: after a beat they click, once, together
    const alive = n - out.gone
    if (alive > 0 && out.down === alive) {
      this.downFor += dt
      if (this.clickedAt < 0 && this.downFor >= L.clickAfter) this.clickedAt = this.t
    } else this.downFor = 0
    return out
  }

  /** Out of a picture or card by its nearest side; and, flying toward one, round it to the side already nearer. */
  private offBlocks(x: number, y: number, vx: number, vy: number, blocks: Float32Array, S: number): [number, number] {
    let fx = 0, fy = 0
    const ax = x + vx * 0.3, ay = y + vy * 0.3 // where it will be in 0.3 s
    for (let b = 0; b < blocks.length; b += 4) {
      const x0 = blocks[b] ?? 0, y0 = blocks[b + 1] ?? 0, x1 = blocks[b + 2] ?? 0, y1 = blocks[b + 3] ?? 0
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
        const l = x - x0, r = x1 - x, t = y - y0, bo = y1 - y, m = Math.min(l, r, t, bo), f = S * 14 * Math.min(1, (m + 6) / 16)
        if (m === l) fx -= f
        else if (m === r) fx += f
        else if (m === t) fy -= f
        else fy += f
      } else if (ax >= x0 && ax <= x1 && ay >= y0 && ay <= y1) {
        // steer across its way, to the side of the box's middle it is already on
        const sp = Math.hypot(vx, vy) || 1, ux = vx / sp, uy = vy / sp
        const cx = (x0 + x1) / 2 - x, cy = (y0 + y1) / 2 - y, side = ux * cy - uy * cx >= 0 ? -1 : 1
        fx += -uy * side * S * 7; fy += ux * side * S * 7
      }
    }
    return [fx, fy]
  }
}
