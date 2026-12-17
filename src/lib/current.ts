// The calm current and the stillness clock that the backgrounds of the pages without art share: the field
// (src/lib/field.ts) and the school of fish (src/lib/boids.ts). Kept apart from the field's seeds, so a page that
// only needs the current doesn't load the Delaunay library.

/**
 * The field goes still when nobody is using the page (Gil, 16 Dec 2026, after QA: it drifted forever, cost 9 to 14 %
 * of the main thread at rest and up to 43 % while scrolling). From the last mouse move, scroll or resize, the current
 * drifts at full speed, then eases to a stop over `ease` ms. The next move or scroll wakes it where it stopped.
 * - Once someone has used the page (a real move, tap, wheel or key), it is still `after` ms on: 60 s, so it keeps
 *   moving through a pause to read (Gil, 17 Dec 2026: 5 s, then 15 s, were too short).
 * - Before that, moving content that starts by itself on arrival must stop within 5 s (WCAG 2.2.2), so it is still
 *   `first` ms after the page opens.
 */
export const STILL = { after: 60000, first: 5000, ease: 1500 } as const
/** How long a page stays alive after its last input: `after` once someone has used it, else `first`. */
export function stillAfter(used: boolean): number {
  return used ? STILL.after : STILL.first
}
/** How fast the calm current drifts `idle` ms after the last input, from 1 (full speed) to 0 (still at `after`). */
export function driftSpeed(idle: number, after: number = STILL.after): number {
  const u = Math.min(1, Math.max(0, (after - idle) / STILL.ease))
  return u * u * (3 - 2 * u)
}

export function hash(i: number, j: number, seed: number): number {
  let h = (i * 374761393 + j * 668265263 + seed * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// Perlin gradient noise with a permutation table and 16 unit gradients, so a sample needs no trigonometry
const PERM = new Uint8Array(512)
{
  const p = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(hash(i, 91, 7) * (i + 1))
    ;[p[i], p[j]] = [p[j] ?? 0, p[i] ?? 0]
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255] ?? 0
}
const GX = Float32Array.from({ length: 16 }, (_, k) => Math.cos((2 * Math.PI * k) / 16))
const GY = Float32Array.from({ length: 16 }, (_, k) => Math.sin((2 * Math.PI * k) / 16))
const corner = (i: number, j: number) => (PERM[(i & 255) + (PERM[j & 255] ?? 0)] ?? 0) & 15

/** Perlin noise at (x, y), about −0.7 to 0.7. */
export function perlin(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j
  const g = (h: number, dx: number, dy: number) => (GX[h] ?? 0) * dx + (GY[h] ?? 0) * dy
  const a = g(corner(i, j), fx, fy), b = g(corner(i + 1, j), fx - 1, fy), c = g(corner(i, j + 1), fx, fy - 1), d = g(corner(i + 1, j + 1), fx - 1, fy - 1)
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  return a + u * (b - a) + v * (c - a) + u * v * (a - b - c + d)
}

/** Adds w times the slope (d/dx, d/dy) of Perlin noise at (x, y) to `out`, worked out exactly from the formula, so
 *  the curl needs one sample per octave instead of four. */
export function perlinSlope(x: number, y: number, out: Float64Array, w = 1): void {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j
  const h00 = corner(i, j), h10 = corner(i + 1, j), h01 = corner(i, j + 1), h11 = corner(i + 1, j + 1)
  const ax = GX[h00] ?? 0, ay = GY[h00] ?? 0, bx = GX[h10] ?? 0, by = GY[h10] ?? 0
  const cx = GX[h01] ?? 0, cy = GY[h01] ?? 0, dx = GX[h11] ?? 0, dy = GY[h11] ?? 0
  const a = ax * fx + ay * fy, b = bx * (fx - 1) + by * fy, c = cx * fx + cy * (fy - 1), d = dx * (fx - 1) + dy * (fy - 1)
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const du = 30 * fx * fx * (fx - 1) * (fx - 1), dv = 30 * fy * fy * (fy - 1) * (fy - 1)
  const k = a - b - c + d
  out[0] = (out[0] ?? 0) + w * (ax + u * (bx - ax) + v * (cx - ax) + u * v * (ax - bx - cx + dx) + du * (b - a + v * k))
  out[1] = (out[1] ?? 0) + w * (ay + u * (by - ay) + v * (cy - ay) + u * v * (ay - by - cy + dy) + dv * (c - a + u * k))
}

const slope = new Float64Array(2)
/** The calm current at (x, y) at time t: the curl of two octaves of Perlin noise, as a unit vector. It runs along the
 *  noise's contour lines, so its streams swirl round and never pool at a sink. `scale` is its feature size in px. */
export function current(x: number, y: number, t: number, scale: number): [number, number] {
  const X = x / scale + t, Y = y / scale
  slope[0] = 0
  slope[1] = 0
  perlinSlope(X, Y, slope, 1)
  perlinSlope(X * 2.7 + 17.3, Y * 2.7 + 5.1, slope, 0.35 * 2.7)
  const vx = slope[1] ?? 0, vy = -(slope[0] ?? 0)
  const l = Math.hypot(vx, vy) || 1
  return [vx / l, vy / l]
}
