// The easter egg the backgrounds share (agreed with Gil 15 Dec 2026, local/qa-2026-12-15/easter-egg; on the field and
// boids pages from 16 Dec 2026): its timings and the test for a loop drawn by hand. Re-exported by src/lib/growth.ts.

// Construction lines, the home page's egg:
// Draw a loop on open paper with the mouse (or rest a finger there) and the Voronoi cells of the lines' own nodes show
// inside it as thin construction lines. A few rounds of Lloyd relaxation even the nodes out, then the cells fade and
// the growth carries on: the cells the other pages show are hidden in this page's lines.
export const EGG = {
  /** px: the circle a finger's long press draws */
  radius: 110,
  /** Lloyd rounds, and the ms between them so the evening out can be watched */
  rounds: 14,
  every: 110,
  /** the share of the way to its cell's centre a node moves each round, and the most it moves (px) */
  strength: 0.6,
  maxMove: 1.2,
  /** ms the construction lines take to show, stay once the rounds are done, and take to fade */
  appear: 350,
  hold: 1400,
  fade: 1600,
  /** how far from round a drawn loop may be: the spread of its radius, as a share of it */
  tolerance: 0.4,
  /** ms a finger must rest for the long press, and how far (px) it may wander meanwhile */
  holdMs: 550,
  still: 10,
  /** ms after a drawn loop or a long press in which the click it ends in neither plants nor clears */
  swallowMs: 400,
}

/** The circle (x, y, r) a loop drawn by hand meant, or null if it wasn't one: at least 150 px long, back near where it
 *  began (or running past it), going at least 306° (1.7π) round its centre, and round enough. A square or a wobbly
 *  loop counts; an arc, a line or a flat oval does not. The radius is kept to 40–260 px. */
export function loopCircle(pts: readonly (readonly [number, number])[], tolerance: number = EGG.tolerance): [number, number, number] | null {
  if (pts.length < 12) return null
  let len = 0, cx = 0, cy = 0
  for (let k = 0; k < pts.length; k++) {
    const [x, y] = pts[k] ?? [0, 0]
    cx += x
    cy += y
    if (k > 0) len += Math.hypot(x - (pts[k - 1]?.[0] ?? 0), y - (pts[k - 1]?.[1] ?? 0))
  }
  if (len < 150) return null
  cx /= pts.length
  cy /= pts.length
  const rs = pts.map(([x, y]) => Math.hypot(x - cx, y - cy))
  const mean = rs.reduce((a, b) => a + b, 0) / rs.length
  const sd = Math.sqrt(rs.reduce((a, b) => a + (b - mean) ** 2, 0) / rs.length)
  let turn = 0
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1] ?? [0, 0], b = pts[k] ?? [0, 0]
    let d = Math.atan2(b[1] - cy, b[0] - cx) - Math.atan2(a[1] - cy, a[0] - cx)
    if (d > Math.PI) d -= 2 * Math.PI
    if (d < -Math.PI) d += 2 * Math.PI
    turn += d
  }
  if (mean < 25 || sd / mean > tolerance || Math.abs(turn) < 1.7 * Math.PI) return null
  // closed: somewhere in its second half the stroke comes back near where it began (a hand often runs past it)
  const [fx, fy] = pts[0] ?? [0, 0], near = Math.max(30, 0.45 * mean)
  let closed = false
  for (let k = Math.floor(pts.length / 2); k < pts.length && !closed; k++) closed = Math.hypot((pts[k]?.[0] ?? 0) - fx, (pts[k]?.[1] ?? 0) - fy) <= near
  if (!closed) return null
  return [cx, cy, Math.min(260, Math.max(40, mean))]
}
