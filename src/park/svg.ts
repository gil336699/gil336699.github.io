// Writes one park as a single small SVG that every page shares: the lawns (each a link), the lake, the fountain,
// all eight walks and the wall. No trees, boat or ripples: at 152 px they were noise (board K-1, Gil's pick C).
// The page marks its own garden (parkForPage in src/lib/keyplan.ts) and site.css draws the rest, so the same file
// serves light mode, the blueprint, print and high contrast. Line weights are set in site.css in plan units.
import { DOOR, PARK_ID, PLAN, ROOMS } from '../lib/keyplan'
import { PLAZA, type Park, type Polygon, type Pt } from './park'

const W = PLAN.width
const H = PLAN.height
/**
 * The wall's thickness in plan units: 2 px in the footer, 0.54 mm on paper. It is drawn wholly outside the park's
 * edge, so the path along it is as wide as the paths between the lawns. Its width lives here, not in site.css,
 * because where the line sits depends on it.
 */
export const WALL = 0.6
/** The drawing reaches to the wall's outer edge. */
export const VIEW = { x: -WALL, y: -WALL, w: W + 2 * WALL, h: H + 2 * WALL }

const r2 = (v: number) => Math.round(v * 100) / 100
/** A number for the SVG, without its leading zero: .25, -.5 */
const short = (v: number) => String(v).replace(/^(-?)0\./, '$1.')
const num = (v: number) => short(r2(v))

/** Ramer–Douglas–Peucker: drops points that lie within eps of the line through their neighbours. */
function simplify(p: Pt[], eps: number): Pt[] {
  if (p.length < 3) return p
  const [ax, ay] = p[0] as Pt
  const [bx, by] = p[p.length - 1] as Pt
  let dmax = 0
  let idx = 0
  for (let i = 1; i < p.length - 1; i++) {
    const [x, y] = p[i] as Pt
    const d = Math.abs((by - ay) * x - (bx - ax) * y + bx * ay - by * ax) / (Math.hypot(bx - ax, by - ay) || 1)
    if (d > dmax) {
      dmax = d
      idx = i
    }
  }
  if (dmax <= eps) return [p[0] as Pt, p[p.length - 1] as Pt]
  return [...simplify(p.slice(0, idx + 1), eps).slice(0, -1), ...simplify(p.slice(idx), eps)]
}

/**
 * Two numbers of a path, with a space only where one is needed. A minus always starts a new number, and so does
 * a dot after a number that already has one (.13.07 is .13 then .07), but 0.24 is one number, so 0 .24 keeps its
 * space.
 */
function pair(a: number, b: number): string {
  const [sa, sb] = [short(a), short(b)]
  const joins = sb.startsWith('-') || (sb.startsWith('.') && sa.includes('.'))
  return joins ? sa + sb : `${sa} ${sb}`
}

/** A path in relative moves, rounded to 0.01 units (or 0.1 for the invisible link areas). */
function rel(p: Pt[], close: boolean, step = 100): string {
  const round = (v: number) => Math.round(v * step) / step
  const [x0, y0] = p[0] as Pt
  let px = round(x0)
  let py = round(y0)
  let d = `M${pair(px, py)}`
  for (const [x, y] of p.slice(1)) {
    const nx = round(x)
    const ny = round(y)
    d += `l${pair(round(nx - px), round(ny - py))}`
    px = nx
    py = ny
  }
  return close ? `${d}z` : d
}

/** A closed ring, simplified in two halves split at the point farthest from its start (a closed ring has no chord). */
function ring(r: Pt[], eps = 0.015, step = 100): string {
  const [sx, sy] = r[0] as Pt
  let far = 0
  let fd = -1
  r.forEach(([x, y], i) => {
    const d = Math.hypot(x - sx, y - sy)
    if (d > fd) {
      fd = d
      far = i
    }
  })
  const a = simplify(r.slice(0, far + 1), eps)
  const b = simplify([...r.slice(far), r[0] as Pt], eps)
  return rel([...a.slice(0, -1), ...b.slice(0, -1)], true, step)
}
const rings = (rs: Polygon[]) => rs.map((r) => ring(r as Pt[])).join('')
/** The link areas are never seen, so 0.1 units (a third of a pixel in the footer) is plenty. */
const coarse = (rs: Polygon[]) => rs.map((r) => ring(r as Pt[], 0.05, 10)).join('')

/** The hatch for the current garden, drawn in plan units, on a ground that site.css fills only on the blueprint. */
const hatch = (prefix: string) =>
  `<pattern id="${prefix}-hatch" class="pk-hatch" patternUnits="userSpaceOnUse" width="1.2" height="1.2" patternTransform="rotate(45)"><rect width="1.2" height="1.2"/><path d="M0 0V1.2"/></pattern>`

/**
 * The printed sheet's copy: the footer's park again, by reference, with its own hatch (a pattern inside the footer,
 * which paper hides, wouldn't draw). The page carries the park once, and a swapped park reaches the paper too.
 */
export function parkCopySvg(prefix: string, of: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" class="pk" viewBox="${num(VIEW.x)} ${num(VIEW.y)} ${num(VIEW.w)} ${num(VIEW.h)}" aria-hidden="true"><defs>${hatch(prefix)}</defs><use href="#${of}-all"/></svg>`
}

/** The park as SVG markup, with PARK_ID where each copy's id prefix goes. */
export function parkSvg(park: Park): string {
  const [fx, fy, fr] = PLAZA
  const defs =
    `<defs>` +
    hatch(PARK_ID) +
    `</defs>`
  const lawns = ROOMS.map((room, i) => {
    const plaza =
      room.key === 'home'
        ? `<circle class="pk-plaza" cx="${num(fx)}" cy="${num(fy)}" r="${num(fr)}"/><circle class="pk-ring" cx="${num(fx)}" cy="${num(fy)}" r=".75"/><circle class="pk-spout" cx="${num(fx)}" cy="${num(fy)}" r=".35"/>`
        : ''
    // the link covers the garden's whole share of the park (invisible), so its target is bigger than its lawn
    return `<a href="${room.href}" data-g="${room.key}" aria-label="${room.name}" aria-describedby="${PARK_ID}-tip-${room.key}"><path class="pk-hit" d="${coarse(park.areas[i] ?? [])}"/><path class="pk-lawn" d="${rings(park.lawns[i] ?? [])}"/>${plaza}</a>`
  }).join('')
  const water = `<path class="pk-water" d="${rings(park.lake)}"/>`
  const walks = ROOMS.map((room) => {
    const w = park.walks[room.key]
    const end = w[w.length - 1]
    if (!end) return ''
    return `<g class="pk-walk" data-g="${room.key}"><path d="${rel(simplify(w, 0.02), false)}"/><circle cx="${num(end[0])}" cy="${num(end[1])}" r="1"/></g>`
  }).join('')
  // the wall's centre line runs half its width outside the edge; the gate posts stand from its outer edge to half
  // a path in
  const c = WALL / 2
  const wall =
    `<path class="pk-wall" stroke-width="${num(WALL)}" d="M${num(DOOR.from)} ${num(H + c)}H${num(-c)}V${num(-c)}H${num(W + c)}V${num(H + c)}H${num(DOOR.to)}"/>` +
    `<path class="pk-post" d="M${num(DOOR.from)} ${num(H + WALL)}V${num(H - 0.6)}M${num(DOOR.to)} ${num(H + WALL)}V${num(H - 0.6)}"/>`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="pk" viewBox="${num(VIEW.x)} ${num(VIEW.y)} ${num(VIEW.w)} ${num(VIEW.h)}" data-seed="${String(park.seed)}">` +
    defs +
    `<g id="${PARK_ID}-all"><g class="pk-lawns">${lawns}</g>` +
    `<g aria-hidden="true">${water}${walks}${wall}</g></g>` +
    `</svg>`
  )
}
