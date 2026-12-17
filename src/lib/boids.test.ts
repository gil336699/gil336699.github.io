import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BOIDS, Flock, SHARK, boidCount, sharkSize, type Box, type StepInput } from './boids'
import { STILL } from './current'

const box: Box = { x0: 60, y0: 60, x1: 900, y1: 640 }
/** a small seeded random, so every run is the same */
function rng(seed = 7) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const calm = (over: Partial<StepInput> = {}): StepInput => ({ pointer: null, push: false, land: 0, settling: false, blocks: new Float32Array(0), scroll: [0, 0], t: 0, ...over })

describe('the flock behind About and Contact (agreed with Gil 16 Dec 2026)', () => {
  it('keeps Gil’s dots as the QA calmed them', () => {
    expect(BOIDS).toMatchObject({ speed: 60, nearest: 7, space: 14, align: 1.2, cohere: 0.8, swirl: 0.8, ring: 60, hunters: 1, hunterSize: 40, dot: 0.8, tail: 0.05, base: 0.2, peak: 1.8, rest: 0.59 })
  })

  it('gives a big screen the page’s count and a small one a school sized to its sheet', () => {
    expect(boidCount('contact', 1e6, false)).toBe(800)
    expect(boidCount('about', 1e6, false)).toBe(900)
    expect(boidCount('contact', 350 * 700, true)).toBe(258) // a phone: one fish per 950 px²
    expect(boidCount('contact', 100 * 100, true)).toBe(250) // never fewer than 250
    expect(boidCount('about', 2e6, true)).toBe(900) // a big touch screen: never more than the page's
    expect(sharkSize(true)).toBe(32)
    expect(sharkSize(false)).toBe(40)
  })

  it('stays inside the sheet’s drawing space, even pulled hard at each edge in turn', () => {
    const f = new Flock(300, box, BOIDS, rng())
    const pulls: [number, number][] = [[box.x0 - 40, 350], [480, box.y0 - 40], [box.x1 + 40, 350], [480, box.y1 + 40]]
    let out = 0, seen = 0
    for (let k = 0; k < 1200; k++) {
      f.step(1 / 60, calm({ t: k / 60, pointer: pulls[Math.floor(k / 300)] ?? null }))
      if (k % 30) continue
      for (let i = 0; i < f.n; i++, seen++) {
        const x = f.px[i] ?? 0, y = f.py[i] ?? 0
        if (x < box.x0 - 20 || x > box.x1 + 20 || y < box.y0 - 20 || y > box.y1 + 20) out++
      }
    }
    expect(out / seen).toBeLessThan(0.005)
  })

  it('goes still on the field pages’ clock: easing over the last 1.5 s, still by a second after the 15 s', () => {
    const f = new Flock(300, box, BOIDS, rng())
    let land = 0, fastest = Infinity, stillAt = -1
    for (let k = 0; k < 60 * (STILL.after / 1000 + 3); k++) {
      const ms = (k * 1000) / 60, settling = ms > STILL.after - STILL.ease
      if (settling) land = Math.min(1, land + 1 / 60 / (STILL.ease / 1000))
      fastest = f.step(1 / 60, calm({ land, settling, pointer: ms < 1000 ? [400, 300] : null, t: k / 60 }))
      if (stillAt < 0 && land >= 1 && fastest < 2) stillAt = ms
    }
    expect(stillAt).toBeGreaterThan(STILL.after - 1)
    expect(stillAt).toBeLessThan(STILL.after + 1000)
    expect(fastest).toBeLessThan(2)
  })

  it('swims round the words like water round stones', () => {
    // a block of words in the middle of the sheet, in page px, scrolled by 100 px
    const blocks = new Float32Array([300, 350, 660, 470])
    const inside = (withBlocks: boolean) => {
      const f = new Flock(400, box, BOIDS, rng(3))
      let hits = 0
      for (let k = 0; k < 900; k++) {
        f.step(1 / 60, calm({ pointer: [480, 310], blocks: withBlocks ? blocks : new Float32Array(0), scroll: [0, 100], t: k / 60 }))
        if (k < 300 || k % 10) continue
        for (let i = 0; i < f.n; i++) { const x = f.px[i] ?? 0, y = f.py[i] ?? 0; if (x > 310 && x < 650 && y > 260 && y < 360) hits++ }
      }
      return hits
    }
    const open = inside(false), kept = inside(true)
    expect(open).toBeGreaterThan(200) // the cursor's mill does cross that patch without words
    expect(kept).toBeLessThan(open * 0.25)
  })

  it('keeps track of each fish’s 7 nearest neighbours, nearest first', () => {
    const f = new Flock(200, box, BOIDS, rng(11))
    f.step(0, calm()) // no time passes: the lists are found from where they are now
    for (let i = 0; i < f.n; i += 17) {
      const x = f.px[i] ?? 0, y = f.py[i] ?? 0
      const want = [...Array(f.n).keys()].filter((j) => j !== i).map((j) => [j, Math.hypot((f.px[j] ?? 0) - x, (f.py[j] ?? 0) - y)] as const)
        .filter(([, d]) => d <= BOIDS.sight).sort((a, b) => a[1] - b[1]).slice(0, 7).map(([j]) => j)
      const got = [...f.nb.subarray(i * 16, i * 16 + (f.nbc[i] ?? 0))]
      expect(got).toEqual(want)
    }
  })

  it('flees the shark away and to the side it already swims, and warms with fear', () => {
    const f = new Flock(1, box, { ...BOIDS, hunters: 1, jitter: 0, flow: 0 }, rng())
    f.px[0] = 400; f.py[0] = 300; f.vx[0] = 60; f.vy[0] = 0
    f.hunt.x[0] = 460; f.hunt.y[0] = 300 // dead ahead, 60 px
    f.step(1 / 60, calm())
    expect(f.vx[0]).toBeLessThan(60) // braking away from it
    expect(Math.abs(f.vy[0] ?? 0)).toBeGreaterThan(0.5) // and turning aside
    expect(f.heat[0]).toBeGreaterThan(0.3)
  })

  it('scatters the fish round a push and gathers them toward a pull', () => {
    const f = new Flock(1, box, BOIDS, rng())
    f.px[0] = 400; f.py[0] = 300; f.vx[0] = 0; f.vy[0] = 0
    f.nudge(350, 300, true)
    expect(f.vx[0]).toBeGreaterThan(0)
    f.vx[0] = 0
    f.nudge(350, 300, false)
    expect(f.vx[0]).toBeLessThan(0)
  })

  it('draws a shark in proportion: nose and tail on the centre line, the widest at the pectorals', () => {
    expect(SHARK[0]).toEqual([0.5, 0])
    expect(SHARK[SHARK.length - 1]).toEqual([-0.5, 0])
    const widest = SHARK.reduce((a, b) => (b[1] > a[1] ? b : a))
    expect(widest[0]).toBeGreaterThan(0.05) // a fifth to two fifths back from the nose
    expect(widest[0]).toBeLessThan(0.2)
  })

  it('leaves the paper plain with forced colours or more contrast, before any canvas (as the field does)', () => {
    const src = readFileSync(join(__dirname, '../client/boids.ts'), 'utf8')
    const start = src.slice(src.indexOf('export function startBoids'))
    expect(start.indexOf("matchMedia('(forced-colors: active), (prefers-contrast: more)').matches) return")).toBeGreaterThan(-1)
    expect(start.indexOf('(prefers-contrast: more)')).toBeLessThan(start.indexOf("createElement('canvas')"))
    expect(start).toContain("canvas.className = 'field-bg'") // so print, forced colours and more contrast hide it too
  })
})
