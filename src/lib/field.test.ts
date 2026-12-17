import { describe, expect, it } from 'vitest'
import { current, driftSpeed, LOOKS, neighbours, perlin, perlinSlope, SeedField, seedPaper, STILL, stillAfter } from './field'
import { lookFor } from './fieldpages'

const look = { ...LOOKS.stream, spacing: 12 } // a coarser paper keeps the tests quick

describe('the field behind the pages without art (agreed with Gil 15 Dec 2026)', () => {
  it('gives Journal streamlets, Tools hairs, About and Contact the school of fish (16 Dec 2026), and no other page any', () => {
    for (const p of ['/journal/', '/journal', '/journal/index.html']) expect(lookFor(p)).toBe('stream')
    for (const p of ['/tools/', '/tools/index.html']) expect(lookFor(p)).toBe('hair')
    for (const p of ['/about/', '/about', '/about/index.html', '/contact/', '/contact/index.html']) expect(lookFor(p)).toBe('boids')
    for (const p of ['/', '/index.html', '/work/', '/journal/2026-12-05-starting-this-site/', '/work/m-101/', '/404.html']) expect(lookFor(p)).toBeNull()
  })

  it('keeps Gil’s two picks as he copied them from the board', () => {
    expect(LOOKS.stream).toMatchObject({ cursor: 'flow', spacing: 8, memory: 15, scale: 1400, breathe: 2, base: 0.2, peak: 1, rest: 0.1 })
    expect(LOOKS.hair).toMatchObject({ cursor: 'toward', spacing: 11, size: 0.75, memory: 3.5, scale: 420, base: 0.5, peak: 1.8, rest: 0.18 })
  })

  it('works out the noise’s slope exactly, as finite differences find it', () => {
    let worst = 0
    for (let k = 0; k < 2000; k++) {
      const x = hashish(k) * 300 - 20, y = hashish(k + 7777) * 300 - 20, e = 1e-5
      const out = new Float64Array(2)
      perlinSlope(x, y, out)
      worst = Math.max(worst, Math.abs((perlin(x + e, y) - perlin(x - e, y)) / (2 * e) - (out[0] ?? 0)), Math.abs((perlin(x, y + e) - perlin(x, y - e)) / (2 * e) - (out[1] ?? 0)))
    }
    expect(worst).toBeLessThan(1e-6)
  })

  it('runs the calm current along the noise’s contour lines, at unit length', () => {
    const psi = (x: number, y: number) => perlin(x / 600, y / 600) + 0.35 * perlin((x / 600) * 2.7 + 17.3, (y / 600) * 2.7 + 5.1)
    for (let k = 0; k < 200; k++) {
      const x = hashish(k) * 2000, y = hashish(k + 99) * 2000, e = 0.01
      const [vx, vy] = current(x, y, 0, 600)
      expect(Math.hypot(vx, vy)).toBeCloseTo(1, 6)
      const gx = (psi(x + e, y) - psi(x - e, y)) / (2 * e), gy = (psi(x, y + e) - psi(x, y - e)) / (2 * e)
      const g = Math.hypot(gx, gy)
      if (g > 1e-6) expect(Math.abs(vx * gx + vy * gy) / g).toBeLessThan(1e-3) // across the slope, never down it
    }
  })

  it('spreads seeds evenly over the paper, in rows, the same on every visit', () => {
    const { pts, n, rowY } = seedPaper(400, 300, 12)
    expect(n).toBeGreaterThan(0.95 * (400 * 300) / (12 * 12 * 0.866))
    expect(n).toBeLessThan(1.05 * (400 * 300) / (12 * 12 * 0.866))
    let closest = Infinity
    for (let i = 0; i < n; i++) {
      const x = pts[2 * i] ?? 0, y = pts[2 * i + 1] ?? 0
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(400)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(300)
      if (i > 0) expect(rowY[i] ?? 0).toBeGreaterThanOrEqual(rowY[i - 1] ?? 0)
      for (let j = i + 1; j < Math.min(n, i + 80); j++) closest = Math.min(closest, Math.hypot(x - (pts[2 * j] ?? 0), y - (pts[2 * j + 1] ?? 0)))
    }
    expect(closest).toBeGreaterThan(12 * 0.35)
    expect(seedPaper(400, 300, 12).pts).toEqual(pts)
  })

  it('knows each seed’s neighbours both ways, about six each', () => {
    const { del, n } = seedPaper(400, 300, 12)
    const { start, list } = neighbours(del, n)
    const of = (i: number) => [...list.subarray(start[i] ?? 0, start[i + 1] ?? 0)]
    let total = 0
    for (let i = 0; i < n; i++) {
      total += of(i).length
      for (const j of of(i)) expect(of(j)).toContain(i)
    }
    expect(total / n).toBeGreaterThan(5)
    expect(total / n).toBeLessThan(6.2)
  })

  it('starts calm: every seed carries the current at its strength', () => {
    const f = new SeedField(400, 300, look)
    f.band(0, 300)
    for (let i = 0; i < f.n; i += 17) {
      expect(f.q[2 * i]).toBeCloseTo(f.qb[2 * i] ?? 0, 6)
      expect(Math.hypot(f.q[2 * i] ?? 0, f.q[2 * i + 1] ?? 0)).toBeCloseTo(look.flow, 4)
    }
  })

  it('lines the seeds up along the cursor’s path and warms them, and only near it', () => {
    const f = new SeedField(400, 300, look)
    f.band(0, 300)
    let last: [number, number] = [100, 150]
    for (let k = 1; k <= 12; k++) {
      const p: [number, number] = [100 + 12 * k, 150]
      f.step(1 / 60, p, last, 0)
      last = p
    }
    const near = nearest(f, 180, 150), far = nearest(f, 380, 20)
    expect((f.q[2 * near] ?? 0) / Math.hypot(f.q[2 * near] ?? 0, f.q[2 * near + 1] ?? 0)).toBeGreaterThan(0.9) // along +x
    expect(f.heat[near]).toBeGreaterThan(0.5)
    expect(f.heat[far]).toBe(0)
  })

  it('turns the hairs toward a resting cursor', () => {
    const f = new SeedField(400, 300, { ...LOOKS.hair, spacing: 12 })
    f.band(0, 300)
    for (let k = 0; k < 60; k++) f.step(1 / 60, [200, 150], [200, 150], 0)
    const i = nearest(f, 240, 150)
    const vx = f.q[2 * i] ?? 0, vy = f.q[2 * i + 1] ?? 0
    expect(-vx / Math.hypot(vx, vy)).toBeGreaterThan(0.9) // pointing back left, at the cursor
  })

  it('goes back to the calm current once the cursor has gone, and says when its trail has faded', () => {
    const f = new SeedField(400, 300, { ...look, memory: 1 })
    f.band(0, 300)
    f.step(1 / 60, [200, 150], [150, 150], 0)
    let r = { busy: 0, stirred: 0 }
    for (let k = 0; k < 60 * 8; k++) r = f.step(1 / 60, null, null, 0)
    const i = nearest(f, 190, 150)
    expect(f.q[2 * i]).toBeCloseTo(f.qb[2 * i] ?? 0, 2)
    expect(f.heat[i]).toBe(0)
    expect(r.stirred).toBeLessThan(1)
    expect(r.busy).toBeLessThan(1)
  })

  it('works only the band near the window, and a seed coming into it starts calm', () => {
    const f = new SeedField(400, 600, look)
    f.band(0, 200)
    const below = nearest(f, 200, 500)
    expect(f.q[2 * below]).toBe(0) // never worked yet
    f.step(1 / 60, [200, 520], [150, 520], 0) // a cursor out of the band does nothing there
    expect(f.heat[below]).toBe(0)
    f.band(380, 600)
    expect(Math.hypot(f.q[2 * below] ?? 0, f.q[2 * below + 1] ?? 0)).toBeCloseTo(look.flow, 4)
  })
})

// a spread of numbers in [0, 1) for sampling, the same every run
function hashish(k: number): number {
  const x = Math.sin(k * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

function nearest(f: SeedField, x: number, y: number): number {
  let best = 0, bd = Infinity
  for (let i = 0; i < f.n; i++) {
    const d = Math.hypot((f.pts[2 * i] ?? 0) - x, (f.pts[2 * i + 1] ?? 0) - y)
    if (d < bd) {
      bd = d
      best = i
    }
  }
  return best
}

describe('the field goes still when nobody uses the page (Gil, 16 Dec 2026; WCAG 2.2.2)', () => {
  it('stays alive 60 s after someone uses the page, but motion that starts by itself stops within 5 s', () => {
    expect(STILL.first).toBeLessThanOrEqual(5000) // WCAG 2.2.2: moving content that starts by itself stops within 5 s
    expect(stillAfter(false)).toBe(STILL.first)
    expect(STILL.after).toBe(60000) // Gil, 17 Dec 2026: 5 s, then 15 s, were too short
    expect(stillAfter(true)).toBe(STILL.after)
    // on arrival, nobody has touched the page: still by 5 s
    expect(driftSpeed(STILL.first - STILL.ease, stillAfter(false))).toBe(1)
    expect(driftSpeed(STILL.first, stillAfter(false))).toBe(0)
    // once used: still moving at 5 s, 15 s and 50 s, still at 60 s
    expect(driftSpeed(5000, stillAfter(true))).toBe(1)
    expect(driftSpeed(15000, stillAfter(true))).toBe(1)
    expect(driftSpeed(50000, stillAfter(true))).toBe(1)
    expect(driftSpeed(60000, stillAfter(true))).toBe(0)
  })

  it('drifts at full speed, eases to a stop over the last 1.5 s, and is still `after` ms after the last input', () => {
    expect(driftSpeed(0)).toBe(1)
    expect(driftSpeed(STILL.after - STILL.ease)).toBe(1)
    expect(driftSpeed(STILL.after - STILL.ease / 2)).toBeCloseTo(0.5, 5)
    expect(driftSpeed(STILL.after)).toBe(0)
    expect(driftSpeed(60_000)).toBe(0)
    // it only slows down: never a sudden stop or a lurch back
    let before = 1
    for (let t = 0; t <= STILL.after + 500; t += 50) {
      const v = driftSpeed(t)
      expect(v).toBeLessThanOrEqual(before)
      expect(before - v).toBeLessThan(0.06)
      before = v
    }
  })

  it('runs the current’s clock only as fast as it drifts, so a still current stops changing and restarts without a jump', () => {
    const f = new SeedField(400, 300, look)
    f.band(0, 300)
    for (let k = 0; k < 30; k++) f.step(1 / 60, null, null, 1)
    const clock = f.clock, qb = f.qb.slice()
    for (let k = 0; k < 120; k++) f.step(1 / 60, null, null, 0)
    expect(f.clock).toBe(clock)
    expect([...f.qb]).toEqual([...qb])
    f.step(0.05, null, null, 0.5)
    expect(f.clock).toBeCloseTo(clock + 0.025, 9)
  })
})
