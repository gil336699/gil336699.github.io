// The key plan in the corner of every sheet: the whole site drawn as a small park, one garden for each part of
// the site, with the garden this sheet belongs to hatched in red and a red walk to it from the gate. The gardens
// keep their places and letters in every park, so the map still works for finding your way; the park itself is
// made from a seed at build time (src/park/), and a new one is shown on each reload or visit.
//
// Nothing here imports the park engines, so the browser script can share these helpers.

export type RoomKey = 'home' | 'M' | 'D' | 'F' | 'S' | 'T' | 'R' | 'office'

export interface Room {
  key: RoomKey
  /** Where the garden's letter stands, in plan units. The whole plan is PLAN.width by PLAN.height. */
  at: readonly [number, number]
  href: string
  /** The letter drawn in the garden. Home has none; the gate and the fountain say what it is. */
  letter: string
  /** What the garden is, read out by screen readers. */
  name: string
  tip: string
}

export const PLAN = { width: 44, height: 18 }

/** The gate, a gap in the bottom wall below the fountain, in plan units from the left. */
export const DOOR = { from: 2, to: 6 }

export const ROOMS: readonly Room[] = [
  { key: 'home', at: [4, 7], href: '/', letter: '', name: 'Home', tip: 'Home, A-000' },
  { key: 'M', at: [12, 4.6], href: '/work/medical/', letter: 'M', name: 'Medical', tip: 'Medical, M-100' },
  { key: 'D', at: [21, 4.6], href: '/work/design/', letter: 'D', name: 'Design', tip: 'Design, D-200' },
  { key: 'F', at: [17, 13.6], href: '/work/fun/', letter: 'F', name: 'Fun projects', tip: 'Fun projects, F-400' },
  { key: 'S', at: [30, 4.6], href: '/work/studio/', letter: 'S', name: 'Studio art', tip: 'Studio art, S-500' },
  { key: 'T', at: [30.5, 13.6], href: '/tools/', letter: 'T', name: 'Tools', tip: 'Tools, T-300' },
  { key: 'R', at: [39.6, 4.6], href: '/journal/', letter: 'R', name: 'Journal', tip: 'Journal, R' },
  { key: 'office', at: [39.6, 13.6], href: '/about/', letter: 'A', name: 'About and contact', tip: 'About and contact, A-800 and A-900' },
]

/**
 * The gardens to hatch for a sheet number. The work index covers the four gallery gardens, a draft journal
 * entry (numbered "Draft" until it is published) still sits in the journal, and the not-found sheet is nowhere.
 */
export function currentRooms(sheet: string): RoomKey[] {
  if (sheet === 'A-000') return ['home']
  if (sheet === 'A-100') return ['M', 'D', 'F', 'S']
  if (sheet === 'A-800' || sheet === 'A-900') return ['office']
  if (sheet === 'Draft') return ['R']
  const series = /^([MDFSTR])(-\d+)?$/.exec(sheet)?.[1]
  return series ? [series as RoomKey] : []
}

/** The placeholder for ids inside a park's SVG. Each copy on a page gets its own, so no two share an id. */
export const PARK_ID = 'PARKID'

/** The id prefixes of the footer's plan, which carries the park, and of the corner's copy of it. */
export const FOOTER_ID = 'kpf'
export const CORNER_ID = 'kpc'

/**
 * The corner's copy of the footer's plan, made from the plan's outerHTML by src/client/main.ts: the same gardens,
 * letters and tooltips with ids of its own, its links out of the tab order (the Tab key and screen readers meet the
 * plan once, in the footer), and no park number, so the park swap redraws only the footer's plan and the script
 * copies it again.
 */
export function cornerCopy(plan: string): string {
  const copy = plan.replaceAll(`${FOOTER_ID}-`, `${CORNER_ID}-`).replace(/<a /g, '<a tabindex="-1" ').replace(/ data-park="[^"]*"/, '')
  return `<div class="kp-nav">${copy}</div>`
}

/**
 * Fits one park's SVG to a page: gives its ids this copy's prefix, marks the current gardens (their lawns
 * and walks) with data-on, and their links with aria-current. The same SVG serves every page, so the
 * browser script can swap in another park and mark it the same way.
 */
export function parkForPage(svg: string, prefix: string, here: readonly string[]): string {
  return svg
    .replaceAll(PARK_ID, prefix)
    .replace(/(<a [^>]*?)data-g="(\w+)"/g, (m, start: string, key: string) => (here.includes(key) ? `${start}data-g="${key}" aria-current="true"` : m))
    .replace(/data-g="(\w+)"/g, (m, key: string) => (here.includes(key) ? `${m} data-on=""` : m))
}
