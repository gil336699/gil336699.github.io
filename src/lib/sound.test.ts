import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BASE, FlockScore, Pulse, SCALE, SCHOOL, SCORE, SchoolScore, bowLevel, degreeAt, degreeHz, lineDegree, lineLength, nearestDegree, order, padChord, panAt, pluckHz, stringHz, tickRate, type FlockFrame, type SoundEvent } from './sound'
import { flockKey, soundKey } from './flockkey'

const semitones = (f: number) => 12 * Math.log2(f / BASE)
/** Is f a note of the five-note scale on D, in any octave? */
const inScale = (f: number) => {
  const s = ((Math.round(semitones(f)) % 12) + 12) % 12
  return Math.abs(semitones(f) - Math.round(semitones(f))) < 1e-6 && (SCALE as readonly number[]).includes(s)
}

describe('one five-note scale for everything (五聲, the gong mode on D)', () => {
  it('gives D E F♯ A B, octave after octave', () => {
    expect(degreeHz(0)).toBeCloseTo(146.83, 2) // D3
    expect(degreeHz(1)).toBeCloseTo(164.81, 1) // E3
    expect(degreeHz(2)).toBeCloseTo(185.0, 1) // F♯3
    expect(degreeHz(3)).toBeCloseTo(220.0, 1) // A3
    expect(degreeHz(4)).toBeCloseTo(246.94, 1) // B3
    expect(degreeHz(5)).toBeCloseTo(293.66, 1) // D4
    expect(degreeHz(-5)).toBeCloseTo(73.42, 1) // D2
    for (let d = -10; d < 20; d++) expect(inScale(degreeHz(d))).toBe(true)
  })
  it('finds the nearest note of the scale, and gives back a note of the scale unchanged', () => {
    for (let d = -5; d < 15; d++) expect(nearestDegree(degreeHz(d))).toBe(d)
    expect(nearestDegree(196)).toBe(2) // G3 is between F♯ and A; F♯ is a semitone away, A two
    expect(nearestDegree(150)).toBe(0)
  })
})

describe('the window is a keyboard', () => {
  it('goes up from left to right and stays in range', () => {
    let last = -Infinity
    for (let u = 0; u <= 1.0001; u += 0.05) {
      const d = degreeAt(u, 0, 9)
      expect(d).toBeGreaterThanOrEqual(last)
      expect(d).toBeGreaterThanOrEqual(0)
      expect(d).toBeLessThanOrEqual(9)
      last = d
    }
    expect(degreeAt(-3, 0, 9)).toBe(0)
    expect(degreeAt(4, 0, 9)).toBe(9)
  })
  it('is heard where it is: left on the left, right on the right, never quite at the edge', () => {
    expect(panAt(0, 1000)).toBeCloseTo(-0.8, 6)
    expect(panAt(500, 1000)).toBeCloseTo(0, 6)
    expect(panAt(1000, 1000)).toBeCloseTo(0.8, 6)
    expect(panAt(5000, 1000)).toBe(0.8)
    expect(panAt(10, 0)).toBe(0)
  })
})

describe('a line is a string', () => {
  it('sounds an octave lower when twice as long, as a real string does (f = c / 2L)', () => {
    expect(stringHz(200) / stringHz(400)).toBeCloseTo(2, 6)
    expect(stringHz(300) / stringHz(600)).toBeCloseTo(2, 6)
    expect(stringHz(1e9)).toBeCloseTo(73.42, 2) // no lower than D2
    expect(stringHz(1)).toBeCloseTo(1174.66, 2) // no higher than D6
  })
  it('plucks the scale note nearest its string pitch', () => {
    for (const L of [60, 140, 333, 520, 999, 2400]) {
      const f = pluckHz(L)
      expect(inScale(f)).toBe(true)
      expect(Math.abs(semitones(f) - semitones(stringHz(L)))).toBeLessThanOrEqual(1.5)
    }
    expect(pluckHz(200)).toBeGreaterThan(pluckHz(800))
  })
  it('measures a line, closed or open', () => {
    const square = new Float64Array([0, 0, 10, 0, 10, 10, 0, 10])
    expect(lineLength(square, false)).toBeCloseTo(30, 9)
    expect(lineLength(square, true)).toBeCloseTo(40, 9)
  })
  it('gives each line its own note, the same each time, within D3 to B4', () => {
    const seen = new Set<number>()
    for (let k = 0; k < 200; k++) {
      const d = lineDegree(k)
      expect(d).toBe(lineDegree(k))
      expect(d).toBeGreaterThanOrEqual(0)
      expect(d).toBeLessThanOrEqual(9)
      seen.add(d)
    }
    expect(seen.size).toBe(10)
  })
  it('is bowed harder by a quicker sweep, and not at all by a hand at rest', () => {
    expect(bowLevel(0)).toBe(0)
    expect(bowLevel(20)).toBe(0)
    let last = 0
    for (let v = 40; v < 2000; v += 40) {
      expect(bowLevel(v)).toBeGreaterThanOrEqual(last)
      last = bowLevel(v)
    }
    expect(bowLevel(5000)).toBe(1)
  })
})

describe('the flock as a score', () => {
  it('measures how in step arrows fly: 1 all one way, 0 every way', () => {
    const all = (i: number) => i >= 0
    expect(order([3, 1, 5], [0, 0, 0], all)).toBeCloseTo(1, 9)
    expect(order([1, -1, 0, 0], [0, 0, 1, -1], all)).toBeCloseTo(0, 9)
    expect(order([1, -1], [0, 0], (i) => i === 0)).toBeCloseTo(1, 9) // only the ones picked count
  })
  it('holds a major triad while the flock flies in step and a close, beating cluster while it scatters', () => {
    expect(padChord(1)).toEqual({ degrees: [0, 2, 3], cents: 0 }) // D F♯ A
    expect(padChord(0.5).degrees).toEqual([0, 3, 4])
    const scattered = padChord(0)
    expect(scattered.degrees).toEqual([0, 1, 2]) // D E F♯
    expect(scattered.cents).toBeGreaterThan(padChord(0.3).cents) // the less in step, the more it beats
  })
  it('clicks faster with more cursors flying faster, up to 36 a second', () => {
    expect(tickRate(0, 150)).toBe(0)
    expect(tickRate(100, 150)).toBeGreaterThan(tickRate(50, 150))
    expect(tickRate(100, 200)).toBeGreaterThan(tickRate(100, 100))
    expect(tickRate(380, 300)).toBe(36)
  })
  it('turns a rate into whole clicks with nothing random: 10 a second for a second is 10', () => {
    const p = new Pulse()
    let n = 0
    for (let k = 0; k < 60; k++) n += p.take(10, 1 / 60)
    expect(n).toBe(10)
  })

  const frame = (n: number, st: number[], px: number[], extra: Partial<FlockFrame> = {}): FlockFrame => ({
    n, st, px, vx: new Array<number>(n).fill(100), vy: new Array<number>(n).fill(0), onWork: new Array<number>(n).fill(0), clickedAt: -1, left: 0, width: 1000, ...extra,
  })
  const bells = (es: SoundEvent[]) => es.filter((e): e is Extract<SoundEvent, { k: 'bell' }> => e.k === 'bell')

  it('brings the first seven out on seven rising notes, then only soft clicks', () => {
    const n = 12
    const s = new FlockScore()
    const st = new Array<number>(n).fill(0)
    const px = new Array<number>(n).fill(500)
    s.frame(frame(n, st, px), 1 / 60)
    const notes: number[] = []
    for (let i = 0; i < n; i++) {
      st[i] = 1
      notes.push(...bells(s.frame(frame(n, [...st], px), 1 / 60)).map((b) => b.f))
    }
    expect(notes).toHaveLength(SCORE.first)
    expect(notes).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => degreeHz(d)))
  })
  it('plays the seven rising notes every time the flock is let out, not only the first (QA, 26 Dec 2026)', () => {
    const n = 12
    const s = new FlockScore()
    const px = new Array<number>(n).fill(500)
    const out = () => {
      s.reset()
      s.frame(frame(n, new Array<number>(n).fill(0), px), 1 / 60)
      return bells(s.frame(frame(n, new Array<number>(n).fill(1), px), 1 / 60)).map((b) => b.f)
    }
    const seven = [0, 1, 2, 3, 4, 5, 6].map((d) => degreeHz(d))
    expect(out()).toEqual(seven)
    s.frame(frame(n, new Array<number>(n).fill(3), px), 1 / 60) // they land, and are called back
    s.frame(frame(n, new Array<number>(n).fill(4), px), 1 / 60)
    expect(out()).toEqual(seven)
    // and nothing that landed last time is strummed this time
    const chord = s.frame(frame(n, new Array<number>(n).fill(1), px, { clickedAt: 1 }), 1 / 60).find((e) => e.k === 'chord')
    expect(chord && chord.k === 'chord' ? chord.fs : null).toEqual([])
  })
  it('rings each cursor’s place as it lands, higher further right and an octave up on a work, and strums every landed note when they click together', () => {
    const n = 3
    const s = new FlockScore()
    const px = [0, 500, 1000]
    s.frame(frame(n, [2, 2, 2], px), 1 / 60)
    const landing = bells(s.frame(frame(n, [3, 3, 3], px, { onWork: [0, 0, 1] }), 1 / 60))
    expect(landing.map((b) => b.f)).toEqual([degreeHz(degreeAt(0, 0, 9)), degreeHz(degreeAt(0.5, 0, 9)), degreeHz(degreeAt(1, 5, 14))])
    expect(landing[0]?.pan).toBeLessThan(landing[2]?.pan ?? 0)
    expect(landing[2]?.bright).toBe(true)
    const click = s.frame(frame(n, [3, 3, 3], px, { onWork: [0, 0, 1], clickedAt: 2 }), 1 / 60)
    const chord = click.find((e) => e.k === 'chord')
    expect(chord && chord.k === 'chord' ? chord.fs : []).toEqual([degreeAt(0, 0, 9), degreeAt(0.5, 0, 9), degreeAt(1, 5, 14)].sort((a, b) => a - b).map((d) => degreeHz(d)))
    // once, not every frame after
    expect(s.frame(frame(n, [3, 3, 3], px, { onWork: [0, 0, 1], clickedAt: 2 }), 1 / 60).some((e) => e.k === 'chord')).toBe(false)
  })
  it('keeps a crowd landing in one frame to a few bells; the rest only click', () => {
    const n = 100
    const s = new FlockScore()
    const px = Array.from({ length: n }, (_, i) => i * 10)
    s.frame(frame(n, new Array<number>(n).fill(2), px), 1 / 60)
    const out = s.frame(frame(n, new Array<number>(n).fill(3), px), 1 / 60)
    expect(bells(out)).toHaveLength(SCORE.bellsPerFrame)
    expect(out.filter((e) => e.k === 'tick').length).toBeLessThanOrEqual(SCORE.ticksPerFrame)
  })
  it('follows the flock in flight with the held chord: in step when they fly one way', () => {
    const n = 50
    const s = new FlockScore()
    const st = new Array<number>(n).fill(1)
    const px = new Array<number>(n).fill(300)
    s.frame(frame(n, st, px), 1 / 60)
    const pad = s.frame(frame(n, st, px), 1 / 60).find((e) => e.k === 'pad')
    expect(pad && pad.k === 'pad' ? pad.inStep : 0).toBeCloseTo(1, 6)
    const vx = Array.from({ length: n }, (_, i) => Math.cos(i * 2.4)), vy = Array.from({ length: n }, (_, i) => Math.sin(i * 2.4))
    const scattered = s.frame(frame(n, st, px, { vx, vy }), 1 / 60).find((e) => e.k === 'pad')
    expect(scattered && scattered.k === 'pad' ? scattered.inStep : 1).toBeLessThan(0.2)
  })
})

describe('the school of fish', () => {
  const school = (pointer: readonly [number, number] | null, shark: { x: number; y: number; vx: number; vy: number } | null) => ({
    n: 4, px: [100, 110, 900, 905], py: [100, 100, 100, 100], vx: [60, 60, 60, 60], vy: [0, 0, 0, 0], shark, speed: 60, sharkSpeed: 75, pointer, width: 1000,
  })
  it('shakes only for the fish near the pointer', () => {
    const near = new SchoolScore()
    let grains = 0
    for (let k = 0; k < 120; k++) grains += near.frame(school([100, 100], null), 1 / 60).filter((e) => e.k === 'shake').length
    expect(grains).toBeGreaterThan(0)
    const far = new SchoolScore()
    let none = 0
    for (let k = 0; k < 120; k++) none += far.frame(school([500, 600], null), 1 / 60).filter((e) => e.k === 'shake').length
    expect(none).toBe(0)
    expect(SCHOOL.reach).toBeLessThan(400)
  })
  it('chomps once a frame when the shark bites, however many it caught, panned where it bit', () => {
    const s = new SchoolScore()
    const chomps = (bites: number[]) => s.frame({ ...school(null, null), bites }, 1 / 60).filter((e) => e.k === 'chomp')
    expect(chomps([])).toHaveLength(0)
    const one = chomps([900, 300, 902, 301])
    expect(one).toHaveLength(1)
    expect(one[0] && one[0].k === 'chomp' ? one[0].pan : 0).toBeGreaterThan(0.5) // to the right
  })
  it('hums the shark’s bass louder as it comes near the pointer, and not while it lies still', () => {
    const s = new SchoolScore()
    const bass = (p: readonly [number, number], sh: { x: number; y: number; vx: number; vy: number }) => {
      const e = s.frame(school(p, sh), 1 / 60).find((x) => x.k === 'bass')
      return e && e.k === 'bass' ? e.level : -1
    }
    expect(bass([500, 500], { x: 500, y: 520, vx: 75, vy: 0 })).toBeGreaterThan(bass([500, 500], { x: 900, y: 900, vx: 75, vy: 0 }))
    expect(bass([500, 500], { x: 500, y: 520, vx: 0, vy: 0 })).toBe(0)
  })
})

describe('the title block’s controls', () => {
  it('let go of the focus after a mouse click, so pressing F or S next leaves no tooltip up; a key press keeps it', () => {
    for (const f of ['soundcontrol.ts', 'flockcontrol.ts']) {
      const src = readFileSync(join(__dirname, '../client', f), 'utf8')
      expect(src).toContain('if (e.detail) button.blur()')
    }
  })
})

describe('the S key', () => {
  it('turns the sound on and off, but not while typing or with a modifier, and leaves F to the flock', () => {
    const k = (key: string, more: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean; repeat: boolean }> = {}) => ({ key, metaKey: false, ctrlKey: false, altKey: false, repeat: false, ...more })
    expect(soundKey(k('s'), false)).toBe(true)
    expect(soundKey(k('S'), false)).toBe(true)
    expect(soundKey(k('s'), true)).toBe(false)
    expect(soundKey(k('s', { metaKey: true }), false)).toBe(false) // Cmd-S saves
    expect(soundKey(k('s', { ctrlKey: true }), false)).toBe(false)
    expect(soundKey(k('s', { repeat: true }), false)).toBe(false)
    expect(soundKey(k('f'), false)).toBe(false)
    expect(flockKey(k('s'), false)).toBe(false)
  })
})
