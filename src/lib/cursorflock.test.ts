import { describe, expect, it } from 'vitest'
import { ARROW_H, ARROW_W, CURSORS, CursorFlock, REST, St, cursorCount, paperSpots, type FlightInput, type Rect } from './cursorflock'
import { flockKey } from './flockkey'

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
const view: Rect = { x0: 0, y0: 0, x1: 1200, y1: 800 }
const input = (over: Partial<FlightInput> = {}): FlightInput => ({ pointer: null, view, blocks: new Float32Array(0), sharks: new Float32Array(0), ...over })
/** a flock already out and flying, scattered over the middle of the window */
function flying(n = 200, seed = 7) {
  const f = new CursorFlock(n, CURSORS, rng(seed))
  f.release(600, 400, false)
  const r = rng(seed + 1)
  for (let i = 0; i < n; i++) {
    f.st[i] = St.Flying
    f.px[i] = 300 + r() * 600; f.py[i] = 200 + r() * 400
    const a = r() * Math.PI * 2
    f.vx[i] = Math.cos(a) * CURSORS.speed; f.vy[i] = Math.sin(a) * CURSORS.speed
  }
  return f
}
const mean = (a: Float32Array, n: number) => { let s = 0; for (let i = 0; i < n; i++) s += a[i] ?? 0; return s / n }

describe('how long the pointer rests before they land (Gil, 17 Dec 2026)', () => {
  it('waits 30 s, with a mouse or on a touch screen', () => {
    expect(CURSORS.restFor).toBe(30)
    expect(CURSORS.restForTouch).toBe(30)
  })
})

describe('the cursor flock (storyboard E, Gil’s picks 17 Dec 2026)', () => {
  it('keeps 7 nearest neighbours and sizes the flock to the window', () => {
    expect(CURSORS).toMatchObject({ nearest: 7, first: 7, fewest: 60, most: 380 })
    expect(cursorCount(1440, 900)).toBe(360)
    expect(cursorCount(390, 844)).toBe(91)
    expect(cursorCount(200, 200)).toBe(60)
    expect(cursorCount(4000, 3000)).toBe(380)
  })

  it('lets seven out first, round your pointer, and the rest only after', () => {
    const f = new CursorFlock(120, CURSORS, rng())
    f.release(600, 400, true)
    const bornAt = new Float32Array(f.n).fill(-1)
    for (let k = 0; k < 240; k++) {
      f.step(1 / 60, input({ pointer: { x: 600, y: 400, vx: 0, vy: 0 } }))
      for (let i = 0; i < f.n; i++) if ((bornAt[i] ?? 0) < 0 && f.st[i] !== St.Waiting) bornAt[i] = f.t
    }
    const firsts = [...bornAt.slice(0, 7)], rest = [...bornAt.slice(7)].filter((t) => t >= 0)
    expect(Math.max(...firsts)).toBeLessThanOrEqual(CURSORS.firstFor + 0.02)
    expect(rest.length).toBe(f.n - 7) // all out by 4 s
    expect(Math.min(...rest)).toBeGreaterThanOrEqual(CURSORS.restAt)
    // arriving on a new page they all pour out at once, no seven first
    const g = new CursorFlock(120, CURSORS, rng())
    g.release(600, 400, false)
    expect(Math.max(...g.born)).toBeLessThan(CURSORS.restAt)
  })

  it('tracks a count of neighbours, the nearest it can see, not everyone in reach', () => {
    const f = flying(300)
    const X = Float32Array.from(f.px), Y = Float32Array.from(f.py) // where they were when they looked
    f.step(1 / 60, input())
    const K = f.nb.length / f.n
    let checked = 0
    for (let i = 0; i < f.n; i += 17) {
      const cnt = f.nbc[i] ?? 0
      expect(cnt).toBeLessThanOrEqual(7)
      // the brute-force nearest, among the ones in sight
      const d = [...Array(f.n).keys()].filter((j) => j !== i).map((j) => Math.hypot((X[j] ?? 0) - (X[i] ?? 0), (Y[j] ?? 0) - (Y[i] ?? 0))).sort((a, b) => a - b)
      const inSight = d.filter((v) => v <= CURSORS.sight).length
      expect(cnt).toBe(Math.min(7, inSight))
      if (cnt) {
        const far = Math.max(...[...f.nb.slice(i * K, i * K + cnt)].map((j) => Math.hypot((X[j] ?? 0) - (X[i] ?? 0), (Y[j] ?? 0) - (Y[i] ?? 0))))
        expect(far).toBeCloseTo(d[cnt - 1] ?? 0, 0)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(10)
  })

  it('takes you for a neighbour: the cursors near your pointer turn the way you move', () => {
    const run = (withYou: boolean) => {
      const f = flying(200, 3)
      let x = 350
      for (let k = 0; k < 120; k++) {
        x += 3 // 180 px/s to the right, through the flock
        f.step(1 / 60, input({ pointer: withYou ? { x, y: 400, vx: 180, vy: 0 } : null }))
      }
      // the cursors round the pointer
      let vx = 0, c = 0
      for (let i = 0; i < f.n; i++) if (Math.hypot((f.px[i] ?? 0) - x, (f.py[i] ?? 0) - 400) < 120) { vx += f.vx[i] ?? 0; c++ }
      return c ? vx / c : 0
    }
    expect(run(true)).toBeGreaterThan(CURSORS.speed * 0.5)
    expect(run(true) - run(false)).toBeGreaterThan(CURSORS.speed * 0.4)
  })

  it('flies round a card rather than over it', () => {
    const f = flying(200, 5)
    const card = new Float32Array([520, 300, 680, 500])
    let inside = 0, seen = 0
    for (let k = 0; k < 600; k++) {
      // you sweep across the card and back, so the flock is led straight at it
      const x = 300 + 600 * Math.abs(((k / 200) % 2) - 1)
      f.step(1 / 60, input({ pointer: { x, y: 400, vx: k % 400 < 200 ? 180 : -180, vy: 0 }, blocks: card }))
      if (k < 120) continue
      for (let i = 0; i < f.n; i++) {
        seen++
        const px = f.px[i] ?? 0, py = f.py[i] ?? 0
        if (px > 530 && px < 670 && py > 310 && py < 490) inside++
      }
    }
    expect(inside / seen).toBeLessThan(0.01)
  })

  it('scatters from the shark', () => {
    const run = (shark: boolean) => {
      const f = flying(200, 9)
      for (let k = 0; k < 40; k++) f.step(1 / 60, input({ sharks: shark ? new Float32Array([600, 400]) : new Float32Array(0) }))
      let near = 0
      for (let i = 0; i < f.n; i++) if (Math.hypot((f.px[i] ?? 0) - 600, (f.py[i] ?? 0) - 400) < 60) near++
      return near
    }
    expect(run(true)).toBeLessThan(run(false) * 0.4)
  })

  it('stays in the window', () => {
    const f = flying(200, 11)
    let out = 0
    for (let k = 0; k < 900; k++) {
      // you drag them hard at each edge in turn
      const at = [[-60, 400], [600, -60], [1260, 400], [600, 860]][Math.floor(k / 225)] ?? [600, 400]
      f.step(1 / 60, input({ pointer: { x: at[0] ?? 0, y: at[1] ?? 0, vx: 0, vy: 0 } }))
      for (let i = 0; i < f.n; i++) if ((f.px[i] ?? 0) < -30 || (f.px[i] ?? 0) > 1230 || (f.py[i] ?? 0) < -30 || (f.py[i] ?? 0) > 830) out++
    }
    expect(out).toBe(0)
  })

  it('lands one on each work, the rest on free paper, then clicks once together', () => {
    const f = flying(150, 13)
    const works = new Float32Array([400, 300, 700, 320, 900, 600])
    const paper = paperSpots({ x0: 100, y0: 100, x1: 1100, y1: 700 }, new Float32Array(0), 24, 13)
    f.land(works, paper)
    const onWork = [...f.onWork].filter((v) => v === 1).length
    expect(onWork).toBe(3)
    // each work has exactly one, and no two cursors share a spot
    for (let w = 0; w < 3; w++) {
      const there = [...Array(f.n).keys()].filter((i) => f.onWork[i] === 1 && f.tx[i] === works[2 * w] && f.ty[i] === works[2 * w + 1])
      expect(there.length).toBe(1)
    }
    const keys = new Set([...Array(f.n).keys()].map((i) => `${String(f.tx[i])},${String(f.ty[i])}`))
    expect(keys.size).toBe(f.n)
    let clicks = 0
    for (let k = 0; k < 400; k++) {
      const before = f.clickedAt
      f.step(1 / 60, input())
      if (before < 0 && f.clickedAt >= 0) clicks++
    }
    expect([...f.st].every((s) => s === St.Down)).toBe(true)
    for (let i = 0; i < f.n; i++) {
      expect(f.px[i]).toBeCloseTo(f.tx[i] ?? 0, 3)
      expect(f.hx[i]).toBeCloseTo(REST[0], 3) // down, each points as a resting pointer does
    }
    expect(clicks).toBe(1)
    // off again: flying, and ready to click once more next time
    f.takeOff()
    expect([...f.st].every((s) => s === St.Flying)).toBe(true)
    expect(f.clickedAt).toBe(-1)
  })

  it('lands where an arrow covers no word', () => {
    const words = new Float32Array([200, 200, 420, 224, 500, 400, 760, 430])
    const size = 13, spots = paperSpots({ x0: 100, y0: 100, x1: 900, y1: 600 }, words, 20, size)
    expect(spots.length / 2).toBeGreaterThan(400)
    for (let s = 0; s < spots.length; s += 2) {
      const x = spots[s] ?? 0, y = spots[s + 1] ?? 0
      for (let b = 0; b < words.length; b += 4) {
        const hits = x + ARROW_W * size >= (words[b] ?? 0) && x <= (words[b + 2] ?? 0) && y + ARROW_H * size >= (words[b + 1] ?? 0) && y <= (words[b + 3] ?? 0)
        expect(hits).toBe(false)
      }
    }
  })

  it('loses the cursors the shark’s mouth touches, out for good, and none still waiting to come out', () => {
    const f = flying(40, 5)
    for (let i = 0; i < f.n; i++) { f.px[i] = 2000; f.py[i] = 2000 }
    f.px[0] = 500; f.py[0] = 400 // in its mouth
    f.px[1] = 509; f.py[1] = 400 // just inside the reach
    f.px[2] = 515; f.py[2] = 400 // outside it, at 1.5 × the reach
    f.st[3] = St.Waiting; f.px[3] = 500; f.py[3] = 400 // not out yet: not there to bite
    expect(f.eat(500, 400, 10)).toBe(2)
    expect([f.st[0], f.st[1], f.st[2], f.st[3]]).toEqual([St.Gone, St.Gone, St.Flying, St.Waiting])
    for (let k = 0; k < 30; k++) f.step(1 / 60, input())
    expect(f.st[0]).toBe(St.Gone) // gone for good
    for (let i = 0; i < f.n; i++) if (f.st[i] !== St.Gone) { f.px[i] = 100; f.py[i] = 100; f.st[i] = St.Flying }
    f.eat(100, 100, 5)
    expect(f.out).toBe(false) // all eaten: the page stops and the control turns off
  })

  it('flies back into your pointer when called back, and is gone', () => {
    const f = flying(120, 17)
    f.recall(50, 50)
    expect(f.out).toBe(true)
    for (let k = 0; k < 300; k++) f.step(1 / 60, input({ pointer: { x: 1000, y: 700, vx: 0, vy: 0 } }))
    expect(f.out).toBe(false)
    expect([...f.px].every((x) => Math.abs(x - 1000) < 12)).toBe(true)
  })

  it('answers F alone, not Cmd-F or F held down or typed into a box', () => {
    const k = (over: Partial<{ key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; repeat: boolean }> = {}) => ({ key: 'f', metaKey: false, ctrlKey: false, altKey: false, repeat: false, ...over })
    expect(flockKey(k(), false)).toBe(true)
    expect(flockKey(k({ key: 'F' }), false)).toBe(true)
    expect(flockKey(k({ metaKey: true }), false)).toBe(false)
    expect(flockKey(k({ ctrlKey: true }), false)).toBe(false)
    expect(flockKey(k({ repeat: true }), false)).toBe(false)
    expect(flockKey(k(), true)).toBe(false)
    expect(flockKey(k({ key: 'g' }), false)).toBe(false)
  })

  it('keeps the cursors near the pointer moving at about the cruising speed', () => {
    const f = flying(200, 19)
    for (let k = 0; k < 240; k++) f.step(1 / 60, input({ pointer: { x: 600, y: 400, vx: 0, vy: 0 } }))
    let s = 0
    for (let i = 0; i < f.n; i++) s += Math.hypot(f.vx[i] ?? 0, f.vy[i] ?? 0)
    expect(s / f.n).toBeGreaterThan(CURSORS.speed * 0.7)
    expect(s / f.n).toBeLessThan(CURSORS.speed * 1.5)
    expect(Math.abs(mean(f.px, f.n) - 600)).toBeLessThan(300) // they keep you in sight
  })
})
