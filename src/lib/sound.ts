// The page's sound (Gil's pick, 17 Dec 2026: an opt-in Sound switch, off by default, so the site really plays; "use the
// flock algo to make the music like parametric music"). The plain rules: which note each moment on the page plays, and
// how loud. No Web Audio here; the voices are in src/client/sound.ts, and every moment reaches them as a SoundEvent.
// - Every note is from one five-note scale (五聲, the gong mode: do re mi sol la), on D, so whatever plays together
//   sounds well together.
// - The window is a keyboard: further right is higher, and further right is heard further right.
// - A line is a string: a click plucks it, and a longer loop sounds lower, as a longer string does (f = c / 2L).
// - The cursor flock is a score: the first seven come out on seven rising notes, the flock clicks like mice as it flies,
//   a held chord follows how in step it flies (in step: a major triad; scattered: a close, beating cluster), each cursor
//   rings its place's note as it lands, and the click together strums every note that landed.

/** The gong mode's steps in semitones: D E F♯ A B. */
export const SCALE = [0, 2, 4, 7, 9] as const
/** Hz of degree 0, D3. */
export const BASE = 146.83

/** Hz of scale degree d: 0 is D3, 5 is D4, negative goes down. */
export function degreeHz(d: number, base: number = BASE): number {
  const octave = Math.floor(d / 5)
  const step = SCALE[d - octave * 5] ?? 0
  return base * 2 ** (octave + step / 12)
}

/** The scale degree nearest to f Hz. */
export function nearestDegree(f: number, base: number = BASE): number {
  const semis = 12 * Math.log2(Math.max(1e-6, f) / base)
  const octave = Math.floor(semis / 12)
  let best = 0
  let gap = Infinity
  for (let o = octave - 1; o <= octave + 1; o++) {
    SCALE.forEach((s, k) => {
      const d = Math.abs(o * 12 + s - semis)
      if (d < gap) { gap = d; best = o * 5 + k }
    })
  }
  return best
}

const clamp = (lo: number, hi: number, v: number) => Math.min(hi, Math.max(lo, v))

/** The window as a keyboard: u from 0 (left) to 1 (right) as a degree from lo to hi. */
export function degreeAt(u: number, lo: number, hi: number): number {
  return lo + Math.round(clamp(0, 1, u) * (hi - lo))
}

/** Where a sound is heard, from x across a width: -0.8 at the left edge to 0.8 at the right. */
export function panAt(x: number, width: number): number {
  return width > 0 ? clamp(-0.8, 0.8, (x / width) * 1.6 - 0.8) : 0
}

/** A line as a string: c in px·Hz, and the lowest and highest note it may sound (D2 to D6). */
export const STRING = { c: 120000, lo: 73.42, hi: 1174.66 } as const

/** A string's pitch from its length in px, as a real string's: f = c / 2L, so twice as long is an octave lower. */
export function stringHz(length: number): number {
  return clamp(STRING.lo, STRING.hi, STRING.c / (2 * Math.max(1, length)))
}

/** The note a plucked line sounds: its string pitch, moved to the nearest note of the scale. */
export function pluckHz(length: number): number {
  return degreeHz(nearestDegree(stringHz(length)))
}

/** A polyline's length in px, closed or open (x0, y0, x1, y1, …). */
export function lineLength(points: ArrayLike<number>, closed: boolean): number {
  let L = 0
  const n = Math.floor(points.length / 2)
  for (let i = 1; i < n; i++) L += Math.hypot((points[2 * i] ?? 0) - (points[2 * i - 2] ?? 0), (points[2 * i + 1] ?? 0) - (points[2 * i - 1] ?? 0))
  if (closed && n > 2) L += Math.hypot((points[0] ?? 0) - (points[2 * n - 2] ?? 0), (points[1] ?? 0) - (points[2 * n - 1] ?? 0))
  return L
}

/** Each line has its own note, as it has its own red: degrees 0 to 9 (D3 to B4), from its number. */
export function lineDegree(k: number): number {
  let h = Math.imul(k + 1, 2654435761) >>> 0
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0
  return ((h ^ (h >>> 13)) >>> 0) % 10 // >>> 0: the xor gives a signed number
}

/** How hard a sweep bows a string, from the pointer's speed in px/s: 0 at rest, 1 for a quick sweep. */
export function bowLevel(speed: number): number {
  const u = clamp(0, 1, (speed - 20) / 900)
  return u * u * (3 - 2 * u)
}

/** How in step some arrows fly, from 0 (every way) to 1 (all one way): the length of their mean heading. */
export function order(vx: ArrayLike<number>, vy: ArrayLike<number>, pick: (i: number) => boolean): number {
  let sx = 0
  let sy = 0
  let n = 0
  for (let i = 0; i < vx.length; i++) {
    if (!pick(i)) continue
    const x = vx[i] ?? 0
    const y = vy[i] ?? 0
    const s = Math.hypot(x, y)
    if (s < 1e-6) continue
    sx += x / s
    sy += y / s
    n++
  }
  return n ? Math.hypot(sx, sy) / n : 0
}

/** The held chord for how in step the flock flies: degrees and a detune in cents. In step, D F♯ A; scattered, D E F♯
 * beating against itself. */
export function padChord(inStep: number): { degrees: [number, number, number]; cents: number } {
  if (inStep >= 0.75) return { degrees: [0, 2, 3], cents: 0 }
  if (inStep >= 0.4) return { degrees: [0, 3, 4], cents: 6 }
  return { degrees: [0, 1, 2], cents: Math.round(8 + 22 * (1 - inStep / 0.4)) }
}

/** Ticks a second for a flock in flight: more cursors, flying faster, click faster, up to 36 a second. */
export function tickRate(flying: number, meanSpeed: number): number {
  return Math.min(36, (Math.max(0, flying) * Math.max(0, meanSpeed)) / 900)
}

/** Turns a rate into whole events, frame by frame, with nothing random, so the same run makes the same sound. */
export class Pulse {
  private acc = 0
  take(rate: number, dt: number): number {
    this.acc += Math.max(0, rate) * Math.max(0, dt)
    const n = Math.floor(this.acc + 1e-9) // sixty sixtieths make one, not 0.999…
    this.acc -= n
    return n
  }
}

export type SoundEvent =
  /** a struck note: a marimba bar, or a brighter bell */
  | { k: 'bell'; f: number; pan: number; level: number; bright?: boolean }
  /** a plucked string */
  | { k: 'pluck'; f: number; pan: number; level: number }
  /** a mouse click */
  | { k: 'tick'; pan: number; level: number }
  /** notes strummed upward */
  | { k: 'chord'; fs: number[]; pan: number; level: number }
  /** a grain of the shaker */
  | { k: 'shake'; pan: number; level: number }
  /** held voices: each holds its level a moment, then fades unless told again */
  | { k: 'bow'; f: number; pan: number; level: number }
  | { k: 'pad'; inStep: number; pan: number; level: number }
  | { k: 'bass'; pan: number; level: number }
  | { k: 'wind'; level: number }
  /** the shark's bite */
  | { k: 'chomp'; pan: number; level: number }

/** The flock's states, as src/lib/cursorflock.ts numbers them. */
const WAITING = 0, FLYING = 1, LANDING = 2, DOWN = 3, LEAVING = 4

/** What the score reads from the flock each frame. */
export interface FlockFrame {
  n: number
  st: ArrayLike<number>
  px: ArrayLike<number>
  vx: ArrayLike<number>
  vy: ArrayLike<number>
  onWork: ArrayLike<number>
  clickedAt: number
  /** the window's left edge and width in page px, for the keyboard and the panning */
  left: number
  width: number
}

export const SCORE = {
  /** how many come first, each on the next note up */
  first: 7,
  /** bells a frame at most as they land; the rest only click */
  bellsPerFrame: 3,
  ticksPerFrame: 4,
  /** degrees on open paper, and an octave up on a work */
  paper: [0, 9] as const,
  work: [5, 14] as const,
  /** notes in the chord at most */
  chord: 10,
} as const

/** The cursor flock as a score: give it each frame, and it says what to play. */
export class FlockScore {
  private prev: Uint8Array = new Uint8Array(0)
  private born = 0
  private landed: number[] = []
  private clicked = false
  private readonly pulse = new Pulse()

  /** The flock is let out again: its first seven play their rising notes again, and no note is left from last time
   *  (QA, 26 Dec 2026: only the first flock of a page played them). */
  reset(): void {
    this.prev = new Uint8Array(0)
    this.born = 0
    this.landed = []
    this.clicked = false
  }
  frame(f: FlockFrame, dt: number): SoundEvent[] {
    if (this.prev.length !== f.n) { this.reset(); this.prev = new Uint8Array(f.n) }
    const out: SoundEvent[] = []
    const u = (x: number) => (x - f.left) / Math.max(1, f.width)
    const pan = (x: number) => panAt(x - f.left, f.width)
    let flying = 0, speed = 0, sx = 0, bells = 0, ticks = 0
    for (let i = 0; i < f.n; i++) {
      const was = this.prev[i] ?? WAITING
      const now = f.st[i] ?? WAITING
      const x = f.px[i] ?? 0
      if (was === WAITING && now === FLYING) {
        // born: the first seven on seven rising notes, the rest a soft click now and then
        if (this.born < SCORE.first) out.push({ k: 'bell', f: degreeHz(this.born), pan: pan(x), level: 0.55, bright: true })
        else if (this.born % 3 === 0 && ticks < SCORE.ticksPerFrame) { out.push({ k: 'tick', pan: pan(x), level: 0.25 }); ticks++ }
        this.born++
      }
      if (now === DOWN && was !== DOWN) {
        const onWork = (f.onWork[i] ?? 0) === 1
        const [lo, hi] = onWork ? SCORE.work : SCORE.paper
        const d = degreeAt(u(x), lo, hi)
        if (onWork || bells < SCORE.bellsPerFrame) {
          out.push({ k: 'bell', f: degreeHz(d), pan: pan(x), level: onWork ? 0.5 : 0.32, bright: onWork })
          bells++
        } else if (ticks < SCORE.ticksPerFrame) { out.push({ k: 'tick', pan: pan(x), level: 0.3 }); ticks++ }
        if (onWork) this.landed.unshift(d)
        else this.landed.push(d)
      }
      if (was === DOWN && now === FLYING) this.landed = [] // they took off again
      if (now === FLYING || now === LANDING || now === LEAVING) {
        flying++
        speed += Math.hypot(f.vx[i] ?? 0, f.vy[i] ?? 0)
        sx += x
      }
      this.prev[i] = now
    }
    if (flying) {
      const meanX = sx / flying
      const n = this.pulse.take(tickRate(flying, speed / flying), dt)
      for (let k = 0; k < Math.min(n, SCORE.ticksPerFrame); k++) out.push({ k: 'tick', pan: pan(meanX), level: 0.18 })
      const inStep = order(f.vx, f.vy, (i) => f.st[i] === FLYING)
      out.push({ k: 'pad', inStep, pan: pan(meanX) * 0.5, level: Math.min(1, flying / 40) * 0.5 })
    }
    if (!this.clicked && f.clickedAt >= 0) {
      // all down: they click once together, and every note that landed is strummed upward
      const fs = [...new Set(this.landed)].slice(0, SCORE.chord).sort((a, b) => a - b).map((d) => degreeHz(d))
      out.push({ k: 'tick', pan: 0, level: 0.6 }, { k: 'chord', fs, pan: 0, level: 0.45 })
    }
    this.clicked = f.clickedAt >= 0
    return out
  }
}

/** What the school of fish plays each frame: the shaker from the fish near the pointer, the bass from the shark. */
export interface SchoolFrame {
  n: number
  px: ArrayLike<number>
  py: ArrayLike<number>
  vx: ArrayLike<number>
  vy: ArrayLike<number>
  /** the shark, or none */
  shark: { x: number; y: number; vx: number; vy: number } | null
  /** px/s: a fish's cruising speed, and the shark's */
  speed: number
  sharkSpeed: number
  pointer: readonly [number, number] | null
  width: number
  /** where the shark bit this frame, x, y pairs */
  bites?: ArrayLike<number>
}

export const SCHOOL = { reach: 120, grains: 30, near: 600 } as const

export class SchoolScore {
  private readonly pulse = new Pulse()
  frame(f: SchoolFrame, dt: number): SoundEvent[] {
    const out: SoundEvent[] = []
    if (f.pointer) {
      const [x0, y0] = f.pointer
      let stir = 0
      for (let i = 0; i < f.n; i++) {
        const dx = (f.px[i] ?? 0) - x0, dy = (f.py[i] ?? 0) - y0
        if (dx * dx + dy * dy < SCHOOL.reach * SCHOOL.reach) stir += Math.hypot(f.vx[i] ?? 0, f.vy[i] ?? 0) / Math.max(1, f.speed)
      }
      const n = this.pulse.take(Math.min(SCHOOL.grains, stir * 0.6), dt)
      for (let k = 0; k < Math.min(n, 3); k++) out.push({ k: 'shake', pan: panAt(x0, f.width), level: 0.35 })
    }
    if (f.shark) {
      const s = f.shark
      const pace = clamp(0, 1, Math.hypot(s.vx, s.vy) / Math.max(1, f.sharkSpeed))
      const near = f.pointer ? clamp(0, 1, 1 - Math.hypot(s.x - f.pointer[0], s.y - f.pointer[1]) / SCHOOL.near) : 0
      out.push({ k: 'bass', pan: panAt(s.x, f.width) * 0.6, level: pace * (0.25 + 0.75 * near) * 0.7 })
    }
    // a bite: one chomp a frame, however many it caught
    if (f.bites && f.bites.length >= 2) out.push({ k: 'chomp', pan: panAt(f.bites[0] ?? 0, f.width), level: 0.7 })
    return out
  }
}

/** The field pages' wind, from how much the lines were stirred this frame. */
export function windLevel(stirred: number): number {
  return clamp(0, 0.6, stirred / 400)
}
