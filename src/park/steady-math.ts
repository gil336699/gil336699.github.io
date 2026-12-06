// Sine, cosine and atan2 that give the same bits on every computer, for the park generator.
//
// The browser's Math.sin, Math.cos and Math.atan2 are compiled C, and the C compiler may fuse a multiply and an add
// into one step on one chip but not on another. So an Apple silicon Mac and the Linux x64 machine that builds the
// site disagree in the last bit for about 1 in 200 inputs, and a last-bit change can tip one of the park's choices,
// such as which path the red walk takes. These versions are ports of musl's (from FreeBSD's msun and Sun's fdlibm) in
// plain JavaScript, where every + and × rounds the same way on every chip, so the parks come out the same anywhere.
// They are as accurate as the originals: under 1 unit in the last place.
//
// The engines the park borrows (Voronoi Studio, Route Map Studio) and its geometry libraries (clipper2-ts,
// d3-delaunay) call Math directly, so withSteadyMath swaps these in for the length of one call and puts the
// browser's own back afterwards. Arguments past 2^20 · π/2 (about 1.6 million) fall back to Math's own; the park's
// largest is 25.
//
// The fdlibm code these come from carries this notice:
//   Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//   Developed at SunPro, a Sun Microsystems, Inc. business.
//   Permission to use, copy, modify, and distribute this software is freely granted, provided that this notice
//   is preserved.

const bits = new DataView(new ArrayBuffer(8))

/** The top 32 bits of a double: sign, exponent and the first 20 bits of the fraction. */
function highWord(x: number): number {
  bits.setFloat64(0, x, true)
  return bits.getUint32(4, true)
}
function lowWord(x: number): number {
  bits.setFloat64(0, x, true)
  return bits.getUint32(0, true)
}

// ---- sine and cosine on [-π/4, π/4]; y is the tail of a reduced argument (musl __sin.c and __cos.c) ----

const S1 = -1.66666666666666324348e-1
const S2 = 8.33333333332248946124e-3
const S3 = -1.98412698298579493134e-4
const S4 = 2.75573137070700676789e-6
const S5 = -2.50507602534068634195e-8
const S6 = 1.58969099521155010221e-10

function kernelSin(x: number, y: number, hasTail: boolean): number {
  const z = x * x
  const w = z * z
  const r = S2 + z * (S3 + z * S4) + z * w * (S5 + z * S6)
  const v = z * x
  if (!hasTail) return x + v * (S1 + z * r)
  return x - ((z * (0.5 * y - v * r) - y) - v * S1)
}

const C1 = 4.16666666666666019037e-2
const C2 = -1.38888888888741095749e-3
const C3 = 2.48015872894767294178e-5
const C4 = -2.75573143513906633035e-7
const C5 = 2.08757232129817482790e-9
const C6 = -1.13596475577881948265e-11

function kernelCos(x: number, y: number): number {
  const z = x * x
  const w = z * z
  const r = z * (C1 + z * (C2 + z * C3)) + w * w * (C4 + z * (C5 + z * C6))
  const hz = 0.5 * z
  const v = 1 - hz
  return v + (((1 - v) - hz) + (z * r - x * y))
}

// ---- x minus the nearest multiple n of π/2, as a head and tail (musl __rem_pio2.c, its medium-size path) ----

const TO_INT = 1.5 / Number.EPSILON
const PIO4 = 7.85398163397448278999e-1
const INV_PIO2 = 6.36619772367581382433e-1
const PIO2_1 = 1.57079632673412561417 // the first 33 bits of π/2
const PIO2_1T = 6.07710050650619224932e-11 // π/2 − PIO2_1
const PIO2_2 = 6.07710050630396597660e-11 // the next 33 bits
const PIO2_2T = 2.02226624879595063154e-21
const PIO2_3 = 2.02226624871116645580e-21 // the next 33 bits
const PIO2_3T = 8.47842766036889956997e-32

const reduced = { n: 0, head: 0, tail: 0 }

/** Fills `reduced` for |x| below 2^20 · π/2, where n · PIO2_1 is exact. */
function reduce(x: number, ix: number): void {
  let fn = x * INV_PIO2 + TO_INT - TO_INT
  let n = fn | 0
  let r = x - fn * PIO2_1
  let w = fn * PIO2_1T
  if (r - w < -PIO4) {
    n--
    fn--
    r = x - fn * PIO2_1
    w = fn * PIO2_1T
  } else if (r - w > PIO4) {
    n++
    fn++
    r = x - fn * PIO2_1
    w = fn * PIO2_1T
  }
  let head = r - w
  const ex = ix >>> 20
  if (ex - ((highWord(head) >>> 20) & 0x7ff) > 16) {
    // a lot cancelled: use 33 more bits of π/2
    let t = r
    w = fn * PIO2_2
    r = t - w
    w = fn * PIO2_2T - ((t - r) - w)
    head = r - w
    if (ex - ((highWord(head) >>> 20) & 0x7ff) > 49) {
      t = r
      w = fn * PIO2_3
      r = t - w
      w = fn * PIO2_3T - ((t - r) - w)
      head = r - w
    }
  }
  reduced.n = n
  reduced.head = head
  reduced.tail = r - head - w
}

const nativeSin = Math.sin
const nativeCos = Math.cos
const nativeAtan2 = Math.atan2

/** |x| from which reduce() is no longer exact (high word 0x413921fb, 2^20 · π/2). */
const MEDIUM_LIMIT = 0x413921fb

export function steadySin(x: number): number {
  const ix = highWord(x) & 0x7fffffff
  if (ix <= 0x3fe921fb) {
    // |x| up to about π/4
    if (ix < 0x3e500000) return x // |x| < 2^-26
    return kernelSin(x, 0, false)
  }
  if (ix >= 0x7ff00000) return x - x // NaN or ±Infinity
  if (ix >= MEDIUM_LIMIT) return nativeSin(x)
  reduce(x, ix)
  const { n, head, tail } = reduced
  switch (n & 3) {
    case 0:
      return kernelSin(head, tail, true)
    case 1:
      return kernelCos(head, tail)
    case 2:
      return -kernelSin(head, tail, true)
    default:
      return -kernelCos(head, tail)
  }
}

export function steadyCos(x: number): number {
  const ix = highWord(x) & 0x7fffffff
  if (ix <= 0x3fe921fb) {
    if (ix < 0x3e46a09e) return 1 // |x| < 2^-27 · √2
    return kernelCos(x, 0)
  }
  if (ix >= 0x7ff00000) return x - x
  if (ix >= MEDIUM_LIMIT) return nativeCos(x)
  reduce(x, ix)
  const { n, head, tail } = reduced
  switch (n & 3) {
    case 0:
      return kernelCos(head, tail)
    case 1:
      return -kernelSin(head, tail, true)
    case 2:
      return -kernelCos(head, tail)
    default:
      return kernelSin(head, tail, true)
  }
}

// ---- arctangent (musl atan.c and atan2.c) ----

const AT0 = 3.33333333333329318027e-1
const AT1 = -1.99999999998764832476e-1
const AT2 = 1.42857142725034663711e-1
const AT3 = -1.11111104054623557880e-1
const AT4 = 9.09088713343650656196e-2
const AT5 = -7.69187620504482999495e-2
const AT6 = 6.66107313738753120669e-2
const AT7 = -5.83357013379057348645e-2
const AT8 = 4.97687799461593236017e-2
const AT9 = -3.65315727442169155270e-2
const AT10 = 1.62858201153657823623e-2
// atan(0.5), atan(1), atan(1.5) and atan(∞), each as a head and a tail
const ATAN_HALF = [4.63647609000806093515e-1, 2.26987774529616870924e-17] as const
const ATAN_ONE = [7.85398163397448278999e-1, 3.06161699786838301793e-17] as const
const ATAN_ONE_HALF = [9.82793723247329054082e-1, 1.39033110312309984516e-17] as const
const ATAN_INF = [1.57079632679489655800, 6.12323399573676603587e-17] as const

export function steadyAtan(x: number): number {
  const hx = highWord(x)
  const negative = hx >>> 31 === 1
  const ix = hx & 0x7fffffff
  if (ix >= 0x44100000) {
    // |x| ≥ 2^66
    if (Number.isNaN(x)) return x
    return negative ? -ATAN_INF[0] : ATAN_INF[0]
  }
  let base: readonly [number, number] | null = null // the atan(x) is base's angle plus atan of the new x
  if (ix < 0x3fdc0000) {
    // |x| < 0.4375
    if (ix < 0x3e400000) return x // |x| < 2^-27
  } else {
    x = Math.abs(x)
    if (ix < 0x3ff30000) {
      // |x| < 1.1875
      if (ix < 0x3fe60000) {
        base = ATAN_HALF
        x = (2 * x - 1) / (2 + x)
      } else {
        base = ATAN_ONE
        x = (x - 1) / (x + 1)
      }
    } else if (ix < 0x40038000) {
      // |x| < 2.4375
      base = ATAN_ONE_HALF
      x = (x - 1.5) / (1 + 1.5 * x)
    } else {
      base = ATAN_INF
      x = -1 / x
    }
  }
  const z = x * x
  const w = z * z
  const s1 = z * (AT0 + w * (AT2 + w * (AT4 + w * (AT6 + w * (AT8 + w * AT10)))))
  const s2 = w * (AT1 + w * (AT3 + w * (AT5 + w * (AT7 + w * AT9))))
  if (!base) return x - x * (s1 + s2)
  const r = base[0] - (x * (s1 + s2) - base[1] - x)
  return negative ? -r : r
}

const PI = Math.PI
/** π − PI, the part of π a double can't hold */
const PI_LO = 1.2246467991473532e-16

export function steadyAtan2(y: number, x: number): number {
  if (Number.isNaN(x) || Number.isNaN(y)) return x + y
  if (x === 1) return steadyAtan(y)
  const hx = highWord(x)
  const hy = highWord(y)
  const m = (hy >>> 31) | ((hx >>> 30) & 2) // 2 · sign of x + sign of y
  const ix = hx & 0x7fffffff
  const iy = hy & 0x7fffffff
  if ((iy | lowWord(y)) === 0) {
    // y = ±0
    if (m < 2) return y
    return m === 2 ? PI : -PI
  }
  if ((ix | lowWord(x)) === 0) return m & 1 ? -PI / 2 : PI / 2 // x = ±0
  if (ix === 0x7ff00000) {
    // x = ±∞
    if (iy === 0x7ff00000) return [PI / 4, -PI / 4, (3 * PI) / 4, (-3 * PI) / 4][m] ?? 0
    return [0, -0, PI, -PI][m] ?? 0
  }
  if (ix + (64 << 20) < iy || iy === 0x7ff00000) return m & 1 ? -PI / 2 : PI / 2 // |y/x| > 2^64
  const z = m & 2 && iy + (64 << 20) < ix ? 0 : steadyAtan(Math.abs(y / x)) // |y/x| < 2^-64 with x < 0 gives 0
  switch (m) {
    case 0:
      return z
    case 1:
      return -z
    case 2:
      return PI - (z - PI_LO)
    default:
      return z - PI_LO - PI
  }
}

/**
 * Runs `make` with Math.sin, Math.cos and Math.atan2 swapped for the steady versions, and puts the browser's own back
 * afterwards, even if it throws. `make` must not wait on anything: the swap holds only while it runs.
 */
export function withSteadyMath<T>(make: () => T): T {
  const math = Math as { sin: (x: number) => number; cos: (x: number) => number; atan2: (y: number, x: number) => number }
  math.sin = steadySin
  math.cos = steadyCos
  math.atan2 = steadyAtan2
  try {
    return make()
  } finally {
    math.sin = nativeSin
    math.cos = nativeCos
    math.atan2 = nativeAtan2
  }
}
