// The flock behind About and Contact (agreed with Gil 16 Dec 2026; the board, the four-reviewer QA and its notes are
// in local/qa-2026-12-16/boids). The home page grows a line, Journal and Tools show a field on seeds; these two pages
// show a school of fish. This file is the plain arithmetic; the page's canvas is src/client/boids.ts.
// - Each fish follows Reynolds's three rules (1987): keep apart from the nearest, swim the way they swim, stay with
//   them. It keeps track of its 7 nearest neighbours: a count, not a distance, as starlings do (Ballerini et al. 2008).
// - The cursor pulls them round a quiet middle, turning the way each already turns; a click switches it to a push.
// - One shark hunts: it stalks the fish with the most open water round it, often on the edge (Quinn and Cresswell
//   2006), keeps its mark once close (switching is what the confusion effect punishes), and bursts over the last
//   stretch, faster than the fish but turning slower. Fish flee away and to the side they already go, so the school
//   splits round it and joins up behind (the fountain effect, Hall et al. 1986). Its tail beats faster as it speeds up
//   (Bainbridge 1958).
// - Now and then it lunges: a sudden dash at its mark, about three times its cruising speed for half a second, then a
//   while before the next. What its mouth touches is gone (Gil, 17 Dec 2026: "kill mean when touch the dots or cursor
//   dissapear"); a new fish joins from just outside the sheet, unseen, so the school keeps its size.
// - With nothing to do they drift with the field pages' calm current (current in src/lib/field.ts), swim round the
//   words like water round stones, and stay inside the sheet's drawing space.
// - Gil's pick from the board ("Gil's dots": fine red dots by kind, the shark in ink), made calmer by the QA.
import { current } from './current'

export interface BoidsLook {
  /** px/s a fish cruises at; px it can see; how many neighbours it keeps track of; px of personal space */
  speed: number
  sight: number
  nearest: number
  space: number
  /** the three rules' weights, and a little randomness */
  separate: number
  align: number
  cohere: number
  jitter: number
  /** the cursor: strength, reach (px), the quiet middle it leaves (px), how much it turns them round it */
  pull: number
  reach: number
  ring: number
  swirl: number
  /** sharks: how many, their top speed as a share of the fish's, their length (px), how close the fish let them come */
  hunters: number
  hunterSpeed: number
  hunterSize: number
  fear: number
  /** the lunge: its top speed as a multiple of the shark's cruise, how long it lasts (s), the mean wait between two (s),
   *  and how close the mark must be to start one (px); the bite: its radius as a share of the shark's length; how near
   *  its mouth a fish darts away at full speed, as a share of its length */
  lunge: number
  lungeFor: number
  lungeEvery: number
  lungeFrom: number
  bite: number
  startle: number
  /** the calm current: strength and feature size (px); how much of a scroll carries the school with the page */
  flow: number
  scale: number
  carry: number
  /** the marks: dot size (px), streak length (s); line width at rest and hot (px), strength at rest and hot (0–1) */
  dot: number
  tail: number
  base: number
  peak: number
  rest: number
  strength: number
  /** px round the cursor that warms the fish; s a warm fish takes to cool; how soft the swell is (lens.ts swell) */
  heatReach: number
  trail: number
  soft: number
}

export const BOIDS: BoidsLook = {
  speed: 60, sight: 80, nearest: 7, space: 14, separate: 1, align: 1.2, cohere: 0.8, jitter: 0.05,
  pull: 0.8, reach: 260, ring: 60, swirl: 0.8,
  hunters: 1, hunterSpeed: 1.25, hunterSize: 40, fear: 100,
  lunge: 3.6, lungeFor: 0.6, lungeEvery: 7, lungeFrom: 140, bite: 0.16, startle: 0.6,
  flow: 0.2, scale: 900, carry: 0.4,
  dot: 0.8, tail: 0.05, base: 0.2, peak: 1.8, rest: 0.59, strength: 0.9,
  heatReach: 60, trail: 1, soft: 0.5,
}

/** How many fish each page gets on a big screen: about one per 550 px² of sheet. */
export const COUNTS = { about: 900, contact: 800 } as const
export type BoidsPage = keyof typeof COUNTS

/** A small screen gets a school sized to its sheet: one fish per 950 px², 250 to 900, never more than the page's. */
export function boidCount(page: BoidsPage, area: number, small: boolean): number {
  const most = COUNTS[page]
  return small ? Math.round(Math.min(most, Math.max(250, Math.min(900, area / 950)))) : most
}
/** The shark's length on a small screen: a 40 px shark was 14 % of a phone's sheet. */
export const sharkSize = (small: boolean): number => (small ? Math.min(BOIDS.hunterSize, 32) : BOIDS.hunterSize)

/** Where a shark's mouth is: a little behind the nose, along the way it faces; and how far round it a bite reaches. */
export function mouth(x: number, y: number, hx: number, hy: number, size: number, look: BoidsLook = BOIDS): [number, number, number] {
  return [x + hx * size * 0.42, y + hy * size * 0.42, size * look.bite]
}

/** A shark seen from above, nose to tail along u (0.5 to -0.5), half-width along v, in a requiem shark's proportions
 *  (checked by the content reviewer, 16 Dec 2026): pectorals a fifth of the way back, pelvics at mid-length, a tail a
 *  quarter of the length, seen edge-on. */
export const SHARK: readonly (readonly [number, number])[] = [
  [0.5, 0], [0.47, 0.04], [0.41, 0.066], [0.34, 0.08], // the snout and head
  [0.28, 0.088], [0.22, 0.14], [0.15, 0.2], [0.11, 0.232], [0.13, 0.2], [0.17, 0.13], [0.19, 0.092], [0.1, 0.088], // a pectoral fin
  [0.02, 0.072], [-0.03, 0.094], [-0.06, 0.09], [-0.05, 0.056], // a pelvic fin
  [-0.12, 0.042], [-0.23, 0.02], [-0.3, 0.014], [-0.42, 0.008], [-0.5, 0], // the tail stock and the tail, edge-on
]
/** The first dorsal fin, edge-on: a thin lens on the centre line. */
export const FIN: readonly (readonly [number, number])[] = [[0.2, 0], [0.14, 0.012], [0.05, 0], [0.14, -0.012]]

/** Streak samples kept per fish. */
export const T = 14
/** px: the white margin kept inside the sheet's drawing space. */
export const PAD = 10
const KMAX = 16 // the most neighbours a list holds
const HMAX = 4

/** The sheet's drawing space, in window px. */
export interface Box { x0: number; y0: number; x1: number; y1: number }

export interface StepInput {
  /** the pointer in window px, or null */
  pointer: [number, number] | null
  /** whether the cursor pulls or pushes */
  push: boolean
  /** 0–1: how far the school has eased toward still (STILL in src/lib/field.ts) */
  land: number
  /** easing down: nothing takes off again */
  settling: boolean
  /** the words and pictures, as x0, y0, x1, y1 in page px with a margin, and the scroll that turns them into window px */
  blocks: Float32Array
  scroll: [number, number]
  /** s: the calm current's clock */
  t: number
}

/** The school and its shark. Positions are in window px; a scroll shifts them (carry). */
export class Flock {
  readonly n: number
  readonly px: Float32Array
  readonly py: Float32Array
  readonly vx: Float32Array
  readonly vy: Float32Array
  /** the way each fish faces, eased so a dot's streak and the egg's links don't flicker */
  readonly hx: Float32Array
  readonly hy: Float32Array
  /** 0–1: warmth from the cursor or the shark, cooling over trail seconds */
  readonly heat: Float32Array
  /** px: the mean distance to its neighbours (the loners are the shark's pick) */
  readonly iso: Float32Array
  /** the streaks: T samples per fish, the newest at trW */
  readonly trX: Float32Array
  readonly trY: Float32Array
  trW = 0
  /** s since the last streak sample */
  clock = 0
  /** each fish's neighbours, KMAX slots each, nbc[i] of them used */
  readonly nb: Int32Array
  readonly nbc: Uint8Array
  readonly hunt = {
    n: 0,
    x: new Float32Array(HMAX), y: new Float32Array(HMAX), vx: new Float32Array(HMAX), vy: new Float32Array(HMAX),
    hx: new Float32Array(HMAX), hy: new Float32Array(HMAX),
    target: new Int32Array(HMAX).fill(-1), retarget: new Float32Array(HMAX),
    /** the tail beat */
    phase: new Float32Array(HMAX),
    /** 1, or 0.3 while it lies on words */
    fade: new Float32Array(HMAX).fill(1),
    /** s left in a lunge (0: none), and s before the next may start */
    lunge: new Float32Array(HMAX),
    wait: new Float32Array(HMAX),
    /** px: its length as drawn (the page sets a shorter one on a small screen), for the bite */
    size: 40,
  }
  /** where the shark bit this step, x, y pairs in window px (the page plays a chomp) */
  readonly bites: number[] = []
  box: Box
  private steps = 0
  private cs = 80
  private cols = 1
  private rows = 1
  private cellStart = new Int32Array(0)
  private cellFill = new Int32Array(0)
  private readonly cellItems: Int32Array
  private readonly cellOf: Int32Array
  private readonly bd = new Float32Array(KMAX)
  private readonly bj = new Int32Array(KMAX)

  constructor(n: number, box: Box, readonly look: BoidsLook = BOIDS, private readonly rng: () => number = Math.random, t = 0) {
    this.n = Math.max(1, Math.round(n))
    this.box = { ...box }
    const m = this.n
    this.px = new Float32Array(m); this.py = new Float32Array(m); this.vx = new Float32Array(m); this.vy = new Float32Array(m)
    this.hx = new Float32Array(m); this.hy = new Float32Array(m); this.heat = new Float32Array(m); this.iso = new Float32Array(m)
    this.trX = new Float32Array(m * T); this.trY = new Float32Array(m * T)
    this.nb = new Int32Array(m * KMAX); this.nbc = new Uint8Array(m)
    this.cellItems = new Int32Array(m); this.cellOf = new Int32Array(m)
    for (let i = 0; i < m; i++) {
      const x = box.x0 + rng() * (box.x1 - box.x0), y = box.y0 + rng() * (box.y1 - box.y0)
      const [cx, cy] = current(x, y, t, look.scale)
      this.px[i] = x; this.py[i] = y; this.vx[i] = cx * look.speed; this.vy[i] = cy * look.speed; this.hx[i] = cx; this.hy[i] = cy
      for (let k = 0; k < T; k++) { this.trX[k * m + i] = x; this.trY[k * m + i] = y }
    }
    const H = this.hunt
    H.n = Math.min(HMAX, Math.round(look.hunters))
    for (let h = 0; h < H.n; h++) {
      const left = rng() < 0.5, x = left ? box.x0 - 20 : box.x1 + 20
      H.x[h] = x; H.y[h] = box.y0 + rng() * (box.y1 - box.y0)
      H.vx[h] = (left ? 1 : -1) * look.speed; H.hx[h] = left ? 1 : -1
      H.wait[h] = look.lungeEvery * 0.5 // the first one comes soon, so a visitor sees it
    }
    H.size = look.hunterSize
  }

  /** The page scrolled by dy: the school is carried a little with it. */
  shift(dy: number): void {
    const d = -dy * this.look.carry
    if (!d) return
    for (let i = 0; i < this.n; i++) this.py[i] = (this.py[i] ?? 0) + d
    for (let i = 0; i < this.n * T; i++) this.trY[i] = (this.trY[i] ?? 0) + d
  }

  /** A click at x, y: a push scatters the fish round it like a stone dropped in a school; a pull turns the ones in
   *  reach toward it, so the closing ring has a school to gather. */
  nudge(x: number, y: number, push: boolean): void {
    const L = this.look
    for (let i = 0; i < this.n; i++) {
      const dx = (this.px[i] ?? 0) - x, dy = (this.py[i] ?? 0) - y, d = Math.hypot(dx, dy) || 0.001
      if (push && d < L.reach * 0.6) {
        const f = 1 - d / (L.reach * 0.6)
        this.vx[i] = (this.vx[i] ?? 0) + (dx / d) * L.speed * 1.5 * f
        this.vy[i] = (this.vy[i] ?? 0) + (dy / d) * L.speed * 1.5 * f
        this.heat[i] = Math.max(this.heat[i] ?? 0, f)
      } else if (!push && d < L.reach) {
        const f = 1 - d / L.reach
        this.vx[i] = (this.vx[i] ?? 0) - (dx / d) * L.speed * 0.6 * f
        this.vy[i] = (this.vy[i] ?? 0) - (dy / d) * L.speed * 0.6 * f
      }
    }
  }

  /** A grid as wide as a fish can see, so its nearest neighbours are in the 3 × 3 cells round it. */
  private grid() {
    const { px, py, n } = this
    this.cs = Math.max(20, this.look.sight)
    this.cols = Math.max(1, Math.ceil((this.box.x1 + 2 * PAD) / this.cs))
    this.rows = Math.max(1, Math.ceil((this.box.y1 + 2 * PAD) / this.cs))
    const m = this.cols * this.rows
    if (this.cellStart.length < m + 1) { this.cellStart = new Int32Array(m + 1); this.cellFill = new Int32Array(m) }
    const start = this.cellStart, fill = this.cellFill
    start.fill(0, 0, m + 1)
    for (let i = 0; i < n; i++) {
      const c = Math.min(this.cols - 1, Math.max(0, Math.floor((px[i] ?? 0) / this.cs))) + Math.min(this.rows - 1, Math.max(0, Math.floor((py[i] ?? 0) / this.cs))) * this.cols
      this.cellOf[i] = c
      start[c + 1] = (start[c + 1] ?? 0) + 1
    }
    for (let c = 0; c < m; c++) start[c + 1] = (start[c + 1] ?? 0) + (start[c] ?? 0)
    fill.set(start.subarray(0, m))
    for (let i = 0; i < n; i++) { const c = this.cellOf[i] ?? 0; this.cellItems[fill[c] ?? 0] = i; fill[c] = (fill[c] ?? 0) + 1 }
  }

  /** The k nearest fish i can see, nearest first, into bj and bd (squared distances); returns how many. Looked up
   *  afresh every other step, the list kept in between: half the cost (the developer review: 75 % of the time). */
  private neighbours(i: number, fresh: boolean): number {
    const { px, py, nb, bd, bj } = this, x = px[i] ?? 0, y = py[i] ?? 0
    if (!fresh && (this.nbc[i] ?? 0) > 0) {
      const cnt = this.nbc[i] ?? 0
      for (let m = 0; m < cnt; m++) {
        const j = nb[i * KMAX + m] ?? 0, dx = (px[j] ?? 0) - x, dy = (py[j] ?? 0) - y
        bj[m] = j; bd[m] = dx * dx + dy * dy
      }
      return cnt
    }
    const k = Math.min(KMAX, Math.max(1, Math.round(this.look.nearest))), sight2 = this.look.sight ** 2
    const ci = Math.min(this.cols - 1, Math.max(0, Math.floor(x / this.cs))), cj = Math.min(this.rows - 1, Math.max(0, Math.floor(y / this.cs)))
    let cnt = 0
    for (let gj = Math.max(0, cj - 1); gj <= Math.min(this.rows - 1, cj + 1); gj++) {
      for (let gi = Math.max(0, ci - 1); gi <= Math.min(this.cols - 1, ci + 1); gi++) {
        const c = gi + gj * this.cols
        for (let m = this.cellStart[c] ?? 0, e = this.cellStart[c + 1] ?? 0; m < e; m++) {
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
    for (let m = 0; m < cnt; m++) nb[i * KMAX + m] = bj[m] ?? 0
    return cnt
  }

  /** One step of dt seconds. Returns the fastest speed (px/s), so the page knows when the school is still. */
  step(dt: number, input: StepInput): number {
    const L = this.look, S = L.speed, awake = 1 - input.land, M = 50 // the edge band they turn back in
    const { px, py, vx, vy, hx, hy, heat, iso, n, box, bd, bj } = this
    const decay = Math.exp(-dt / Math.max(0.05, L.trail))
    const damp = input.land > 0 ? Math.exp(-dt * 5 * input.land * input.land) : 1
    const [sx, sy] = input.scroll, blocks = input.blocks
    this.grid()
    this.steps++
    this.bites.length = 0
    let fastest = 0
    for (let i = 0; i < n; i++) {
      const x = px[i] ?? 0, y = py[i] ?? 0
      const cnt = this.neighbours(i, ((i + this.steps) & 1) === 0)
      // Reynolds's three rules
      let sepx = 0, sepy = 0, alx = 0, aly = 0, cox = 0, coy = 0, far = 0
      for (let m = 0; m < cnt; m++) {
        const j = bj[m] ?? 0, dx = (px[j] ?? 0) - x, dy = (py[j] ?? 0) - y, d = Math.sqrt(bd[m] ?? 0) || 0.001
        far += d
        if (d < L.space) { const f = 1 - d / L.space; sepx -= (dx / d) * f; sepy -= (dy / d) * f }
        alx += vx[j] ?? 0; aly += vy[j] ?? 0; cox += dx; coy += dy
      }
      this.nbc[i] = cnt
      iso[i] = cnt ? far / cnt : L.sight * 2
      const vxi = vx[i] ?? 0, vyi = vy[i] ?? 0
      let fx = L.separate * sepx * S * 6, fy = L.separate * sepy * S * 6
      if (cnt) {
        fx += L.align * (alx / cnt - vxi) * 2 + L.cohere * (cox / cnt) * 2
        fy += L.align * (aly / cnt - vyi) * 2 + L.cohere * (coy / cnt) * 2
      }
      // the cursor
      let hot = 0
      const p = input.pointer
      if (p) {
        const dx = p[0] - x, dy = p[1] - y, d = Math.hypot(dx, dy) || 0.001, ux = dx / d, uy = dy / d
        if (input.push) {
          if (d < L.reach) { const f = (1 - d / L.reach) ** 2; fx -= ux * S * 10 * L.pull * f; fy -= uy * S * 10 * L.pull * f }
        } else {
          const fall = 1 / (1 + (d / L.reach) ** 2), e = Math.max(-1, Math.min(1, (d - L.ring) / 60))
          fx += ux * S * 4 * L.pull * fall * e; fy += uy * S * 4 * L.pull * fall * e
          // round it the way it already turns, so the mill picks its own direction
          const side = vxi * -uy + vyi * ux >= 0 ? 1 : -1
          fx += -uy * side * S * 3 * L.swirl * fall; fy += ux * side * S * 3 * L.swirl * fall
        }
        if (d < L.heatReach) hot = 1 - d / L.heatReach
      }
      // the shark: away, and to the side it already goes, so the school splits round it (the fountain)
      const H = this.hunt
      let dartX = 0, dartY = 0
      for (let h = 0; h < H.n; h++) {
        const dx = (H.x[h] ?? 0) - x, dy = (H.y[h] ?? 0) - y, d = Math.hypot(dx, dy) || 0.001
        if (d >= L.fear) continue
        const f = (1 - d / L.fear) ** 2, ax = -dx / d, ay = -dy / d, side = vxi * -ay + vyi * ax >= 0 ? 1 : -1
        const ex = ax * 0.75 - ay * side * 0.66, ey = ay * 0.75 + ax * side * 0.66, el = Math.hypot(ex, ey) || 1
        fx += (ex / el) * S * 12 * f; fy += (ey / el) * S * 12 * f
        hot = Math.max(hot, 1 - d / L.fear)
        // right at its mouth, a fast start: a dart away at full speed (the C-start, Domenici and Blake 1997). A
        // cruising shark misses; a lunge is faster, so the catches come in the lunges, as they do at sea
        const mx = (H.x[h] ?? 0) + (H.hx[h] ?? 1) * H.size * 0.42 - x, my = (H.y[h] ?? 0) + (H.hy[h] ?? 0) * H.size * 0.42 - y
        if (mx * mx + my * my < (H.size * L.startle) ** 2) { dartX = ex / el; dartY = ey / el }
      }
      // round the words like water round stones
      const [ox, oy] = this.offWords(x, y, blocks, sx, sy, S)
      fx += ox; fy += oy
      // the calm current
      const [cx, cy] = current(x, y, input.t, L.scale)
      fx += L.flow * (cx * S - vxi); fy += L.flow * (cy * S - vyi)
      fx += (this.rng() * 2 - 1) * L.jitter * S * 8; fy += (this.rng() * 2 - 1) * L.jitter * S * 8
      // turn back at the sheet's edges; past them (after a scroll), come straight back in
      if (x < box.x0 + M) fx += S * 8 * Math.min(4, ((box.x0 + M - x) / M) ** 2)
      else if (x > box.x1 - M) fx -= S * 8 * Math.min(4, ((x - box.x1 + M) / M) ** 2)
      if (y < box.y0 + M) fy += S * 8 * Math.min(4, ((box.y0 + M - y) / M) ** 2)
      else if (y > box.y1 - M) fy -= S * 8 * Math.min(4, ((y - box.y1 + M) / M) ** 2)
      // keep to the cruising speed (none once landed)
      let sp = Math.hypot(vxi, vyi)
      if (sp > 0.01) { const g = ((S * awake - sp) * 1.5) / sp; fx += vxi * g; fy += vyi * g }
      let nvx = (vxi + fx * dt * awake) * damp, nvy = (vyi + fy * dt * awake) * damp
      sp = Math.hypot(nvx, nvy)
      if (sp < 1 && awake > 0.05 && !input.settling) { nvx = (hx[i] ?? 1) * S * 0.25 * awake; nvy = (hy[i] ?? 0) * S * 0.25 * awake; sp = Math.hypot(nvx, nvy) } // take off
      const top = S * 2.5
      if (sp > top) { nvx *= top / sp; nvy *= top / sp; sp = top }
      if ((dartX || dartY) && awake > 0.5) { nvx = dartX * top; nvy = dartY * top; sp = top }
      vx[i] = nvx; vy[i] = nvy
      px[i] = x + nvx * dt; py[i] = y + nvy * dt
      if (sp > 2) {
        const a = 1 - Math.exp(-dt * 10)
        let ux = (hx[i] ?? 1) + (nvx / sp - (hx[i] ?? 1)) * a, uy = (hy[i] ?? 0) + (nvy / sp - (hy[i] ?? 0)) * a
        const l = Math.hypot(ux, uy) || 1
        ux /= l; uy /= l
        hx[i] = ux; hy[i] = uy
      }
      heat[i] = Math.max(hot, (heat[i] ?? 0) * decay)
      if (sp > fastest) fastest = sp
    }
    fastest = Math.max(fastest, this.stepHunters(dt, input, awake, damp))
    // the streaks: a sample every tail / T seconds
    this.clock += dt
    const every = Math.max(0.005, L.tail / T)
    if (this.clock >= every) {
      this.clock = this.clock > every * 2 ? 0 : this.clock - every
      this.trW = (this.trW + 1) % T
      this.trX.set(px.subarray(0, n), this.trW * n)
      this.trY.set(py.subarray(0, n), this.trW * n)
    }
    return fastest
  }

  /** The push out of a word or picture block, by its nearest side; zero outside every block. */
  private offWords(x: number, y: number, blocks: Float32Array, sx: number, sy: number, S: number): [number, number] {
    let fx = 0, fy = 0
    for (let b = 0; b < blocks.length; b += 4) {
      const x0 = (blocks[b] ?? 0) - sx, y0 = (blocks[b + 1] ?? 0) - sy, x1 = (blocks[b + 2] ?? 0) - sx, y1 = (blocks[b + 3] ?? 0) - sy
      if (x < x0 || x > x1 || y < y0 || y > y1) continue
      const l = x - x0, r = x1 - x, t = y - y0, bo = y1 - y, m = Math.min(l, r, t, bo), f = S * 10 * Math.min(1, (m + 4) / 14)
      if (m === l) fx -= f
      else if (m === r) fx += f
      else if (m === t) fy -= f
      else fy += f
    }
    return [fx, fy]
  }

  private stepHunters(dt: number, input: StepInput, awake: number, damp: number): number {
    const L = this.look, S = L.speed, top = S * L.hunterSpeed, H = this.hunt, { px, py, vx, vy, iso, n, box } = this
    let fastest = 0
    for (let h = 0; h < H.n; h++) {
      const x = H.x[h] ?? 0, y = H.y[h] ?? 0
      // every second and a half, a new mark: near, and a loner; but a close mark is kept
      H.retarget[h] = (H.retarget[h] ?? 0) - dt
      let t = H.target[h] ?? -1
      const near = t >= 0 && t < n && Math.hypot((px[t] ?? 0) - x, (py[t] ?? 0) - y) < 160
      if (t < 0 || t >= n || ((H.retarget[h] ?? 0) <= 0 && !near)) {
        let best = Infinity
        t = -1
        for (let i = 0; i < n; i += 3) {
          const xi = px[i] ?? 0, yi = py[i] ?? 0
          if (xi < box.x0 || xi > box.x1 || yi < box.y0 || yi > box.y1) continue // only in the sheet: not one swimming in
          const d = Math.hypot(xi - x, yi - y)
          if (d > 600) continue
          const score = d - 4 * (iso[i] ?? 0)
          if (score < best) { best = score; t = i }
        }
        H.target[h] = t
        H.retarget[h] = 1.5
      }
      let fx = 0, fy = 0
      const vxh = H.vx[h] ?? 0, vyh = H.vy[h] ?? 0
      // now and then a lunge at a close mark, then a while before the next (Gil, 17 Dec 2026)
      H.wait[h] = (H.wait[h] ?? 0) - dt
      let lunging = (H.lunge[h] ?? 0) > 0
      if (lunging) H.lunge[h] = Math.max(0, (H.lunge[h] ?? 0) - dt)
      if (t >= 0) {
        // aim a little ahead of the mark; stalk, then burst over the last stretch
        const tx = (px[t] ?? 0) + (vx[t] ?? 0) * 0.3, ty = (py[t] ?? 0) + (vy[t] ?? 0) * 0.3
        const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy) || 0.001
        if (!lunging && (H.wait[h] ?? 0) <= 0 && d < L.lungeFrom && awake > 0.5 && !input.settling) {
          H.lunge[h] = L.lungeFor
          H.wait[h] = L.lungeEvery * (0.5 + this.rng())
          lunging = true
        }
        const pace = lunging ? L.lunge : d < 160 ? 1.9 : 1, grip = lunging ? 9 : 1.4 // a lunge starts hard
        fx += ((dx / d) * top * pace - vxh) * grip; fy += ((dy / d) * top * pace - vyh) * grip
      } else {
        const [cx, cy] = current(x, y, input.t, L.scale)
        fx += (cx * S - vxh) * 0.8; fy += (cy * S - vyh) * 0.8
      }
      for (let o = 0; o < H.n; o++) {
        if (o === h) continue
        const dx = (H.x[o] ?? 0) - x, dy = (H.y[o] ?? 0) - y, d = Math.hypot(dx, dy) || 0.001
        if (d < 120) { const f = 1 - d / 120; fx -= (dx / d) * S * 4 * f; fy -= (dy / d) * S * 4 * f }
      }
      // round the words too; one that lands on a word fades (the UX review: it parked on a sentence)
      const [ox, oy] = this.offWords(x, y, input.blocks, input.scroll[0], input.scroll[1], S)
      fx += ox; fy += oy
      H.fade[h] = (H.fade[h] ?? 1) + ((ox || oy ? 0.3 : 1) - (H.fade[h] ?? 1)) * (1 - Math.exp(-dt * 4))
      const M = 40
      if (x < box.x0 + M) fx += S * 6 * Math.min(4, ((box.x0 + M - x) / M) ** 2)
      else if (x > box.x1 - M) fx -= S * 6 * Math.min(4, ((x - box.x1 + M) / M) ** 2)
      if (y < box.y0 + M) fy += S * 6 * Math.min(4, ((box.y0 + M - y) / M) ** 2)
      else if (y > box.y1 - M) fy -= S * 6 * Math.min(4, ((y - box.y1 + M) / M) ** 2)
      let nvx = (vxh + fx * dt * awake) * damp, nvy = (vyh + fy * dt * awake) * damp
      let sp = Math.hypot(nvx, nvy)
      if (sp < 1 && awake > 0.05 && !input.settling) { nvx = (H.hx[h] ?? 1) * S * 0.25; nvy = (H.hy[h] ?? 0) * S * 0.25; sp = Math.hypot(nvx, nvy) }
      // after a lunge it glides back down to its burst over about a third of a second, rather than stopping dead
      const cap = (H.lunge[h] ?? 0) > 0 ? top * L.lunge : Math.max(top * 1.9, Math.hypot(vxh, vyh) * Math.exp(-dt * 2.5))
      if (sp > cap) { nvx *= cap / sp; nvy *= cap / sp; sp = cap }
      H.vx[h] = nvx; H.vy[h] = nvy
      // the tail beats faster the faster it swims: about 1 to 4 beats a second, and thrashes in a lunge
      H.phase[h] = ((H.phase[h] ?? 0) + dt * 2 * Math.PI * (1 + 3 * Math.min(1.6, sp / (top * 1.9)))) % (2 * Math.PI * 64)
      H.x[h] = x + nvx * dt; H.y[h] = y + nvy * dt
      if (sp > 2) {
        const a = 1 - Math.exp(-dt * 6)
        let ux = (H.hx[h] ?? 1) + (nvx / sp - (H.hx[h] ?? 1)) * a, uy = (H.hy[h] ?? 0) + (nvy / sp - (H.hy[h] ?? 0)) * a
        const l = Math.hypot(ux, uy) || 1
        ux /= l; uy /= l
        H.hx[h] = ux; H.hy[h] = uy
      }
      this.bite(h)
      fastest = Math.max(fastest, sp)
    }
    return fastest
  }

  /** Shark h's bite: each fish its mouth touches is gone, and a new one joins the school from outside the sheet. */
  private bite(h: number): void {
    const H = this.hunt, { px, py, n } = this
    const [mx, my, r] = mouth(H.x[h] ?? 0, H.y[h] ?? 0, H.hx[h] ?? 1, H.hy[h] ?? 0, H.size, this.look)
    const r2 = r * r
    for (let i = 0; i < n; i++) {
      const dx = (px[i] ?? 0) - mx, dy = (py[i] ?? 0) - my
      if (dx * dx + dy * dy >= r2) continue
      this.bites.push(mx, my)
      this.rejoin(i)
    }
  }

  /** Fish i joins again just outside a side of the sheet, swimming in. The canvas stops at the sheet, so it comes in
   *  unseen; its streak and warmth start afresh, and a shark that had it as its mark looks for another. */
  private rejoin(i: number): void {
    const { box, look: L, n } = this, side = Math.floor(this.rng() * 4), u = this.rng(), out = 24
    const x = side === 0 ? box.x0 - out : side === 1 ? box.x1 + out : box.x0 + u * (box.x1 - box.x0)
    const y = side === 2 ? box.y0 - out : side === 3 ? box.y1 + out : box.y0 + u * (box.y1 - box.y0)
    const ix = side === 0 ? 1 : side === 1 ? -1 : 0, iy = side === 2 ? 1 : side === 3 ? -1 : 0
    this.px[i] = x; this.py[i] = y; this.vx[i] = ix * L.speed; this.vy[i] = iy * L.speed; this.hx[i] = ix; this.hy[i] = iy
    this.heat[i] = 0; this.iso[i] = L.sight * 2; this.nbc[i] = 0
    for (let k = 0; k < T; k++) { this.trX[k * n + i] = x; this.trY[k * n + i] = y }
    const H = this.hunt
    for (let o = 0; o < H.n; o++) if (H.target[o] === i) { H.target[o] = -1; H.retarget[o] = 0 }
  }
}
