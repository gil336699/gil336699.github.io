// The steady sine, cosine and atan2: as accurate as the browser's, the same bits on every chip, and swapped in only
// while a park is made.
import { describe, expect, it } from 'vitest'
import { steadyAtan2, steadyCos, steadySin, withSteadyMath } from './steady-math'

/** How many doubles apart two numbers are (units in the last place). */
function ulps(a: number, b: number): number {
  if (Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b))) return 0
  const v = new DataView(new ArrayBuffer(16))
  v.setFloat64(0, a)
  v.setFloat64(8, b)
  const d = v.getBigInt64(0) - v.getBigInt64(8)
  return Number(d < 0n ? -d : d)
}

/** A small fixed random sequence, so every run checks the same numbers. */
function numbers<T>(count: number, spread: (u: number, w: number) => T): T[] {
  let r = 12345
  const next = () => (r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 2 ** 32
  return Array.from({ length: count }, () => spread(next(), next()))
}

const SPECIAL = [0, -0, Infinity, -Infinity, NaN, 1e-300, -1e-30, 1, -1, Math.PI / 4, Math.PI / 2, Math.PI, 2 * Math.PI, 1e300]

describe('the steady functions', () => {
  it('stay within one unit in the last place of the browser’s own', () => {
    for (const x of [...numbers(20_000, (u) => (u - 0.5) * 200), ...numbers(2000, (u) => (u - 0.5) * 3e6)]) {
      expect(ulps(steadySin(x), Math.sin(x)), `sin ${String(x)}`).toBeLessThanOrEqual(1)
      expect(ulps(steadyCos(x), Math.cos(x)), `cos ${String(x)}`).toBeLessThanOrEqual(1)
    }
    for (const [y, x] of numbers(20_000, (u, w): [number, number] => [(u - 0.5) * 10 ** (w * 8 - 4), (w - 0.5) * 10 ** (u * 8 - 4)])) {
      expect(ulps(steadyAtan2(y, x), Math.atan2(y, x)), `atan2 ${String(y)} ${String(x)}`).toBeLessThanOrEqual(1)
    }
  })

  it('give the browser’s answers for zeros, infinities and NaN, signs included', () => {
    for (const x of SPECIAL) {
      expect(ulps(steadySin(x), Math.sin(x)), `sin ${String(x)}`).toBeLessThanOrEqual(1)
      expect(ulps(steadyCos(x), Math.cos(x)), `cos ${String(x)}`).toBeLessThanOrEqual(1)
      for (const y of SPECIAL) expect(ulps(steadyAtan2(y, x), Math.atan2(y, x)), `atan2 ${String(y)} ${String(x)}`).toBe(0)
    }
    expect(Object.is(steadySin(-0), -0)).toBe(true)
    expect(Object.is(steadyAtan2(-0, 1), -0)).toBe(true)
  })

  it('give these exact bits on every chip', () => {
    // inputs from the park pool where the browser's own answers differ between an Apple silicon Mac and an x64 machine
    expect(steadySin(0.755022926764062)).toBe(0.6853053653871908) // Mac …907
    expect(steadySin(0.6048383201609415)).toBe(0.5686290868188832) // Mac …834
    expect(steadyCos(4.0372188327922585)).toBe(-0.6250301430897365) // Mac …364
    expect(steadyCos(4.223206530737844)).toBe(-0.4699043794308831) // Mac …8315
    expect(steadyAtan2(-0.13206847935292743, 0.9912405947908939)).toBe(-0.1324554493190785) // Mac …7846
  })
})

describe('withSteadyMath', () => {
  it('swaps the functions in while it runs and puts the browser’s back afterwards, even after an error', () => {
    const sin = Math.sin
    expect(withSteadyMath(() => Math.sin === steadySin && Math.cos === steadyCos && Math.atan2 === steadyAtan2)).toBe(true)
    expect(Math.sin).toBe(sin)
    expect(() =>
      withSteadyMath(() => {
        throw new Error('stop')
      }),
    ).toThrow('stop')
    expect(Math.sin).toBe(sin)
    expect(Math.cos).not.toBe(steadyCos)
    expect(Math.atan2).not.toBe(steadyAtan2)
  })
})
