// The key plan: the whole site as a small park, with this sheet's garden hatched in red and a red walk to it from
// the gate. In the footer each garden is a link with a tooltip; the printed sheet shows the same drawing by
// reference. Every page inlines the pool's first park; src/client/main.ts swaps in another on a reload or visit.
import type { CSSProperties } from 'react'
import { FOOTER_ID, ROOMS, currentRooms, parkForPage } from '../lib/keyplan'
import { parkPool, poolId } from '../park/pool'
import { VIEW, parkCopySvg } from '../park/svg'

/** The footer copy's id prefix. */
const FOOTER = FOOTER_ID

/**
 * `interactive` is the footer's plan, with links and tooltips. Without it the plan is a copy of the footer's park
 * by reference, with its own hatch: `copy` names its id prefix (kpp for the printed sheet, kps for the pinned strip)
 * and `letters` leaves out the garden letters, which a plan the strip's size has no room for.
 */
export function KeyPlan({ sheet, interactive, copy = 'kpp', letters = true }: { sheet: string; interactive?: boolean; copy?: string; letters?: boolean }) {
  const here = currentRooms(sheet)
  const pool = parkPool()
  const first = pool[0]
  // the footer carries the park (and the script swaps it); the printed sheet points at the footer's
  const svg = interactive ? (first ? parkForPage(first.svg, FOOTER, here) : '') : parkCopySvg(copy, FOOTER)
  const swap = interactive ? { 'data-park': '0', 'data-pool': pool.length, 'data-prefix': FOOTER, 'data-pool-id': poolId(), 'data-here': here.join(' ') } : {}
  const plan = (
    // a copy is a picture: inert keeps the garden links its <use> clones out of the tab order and the clicks
    <span className="keyplan" {...swap} inert={!interactive} style={{ '--pw': String(VIEW.w), '--ph': String(VIEW.h) } as CSSProperties}>
      <span className="kp-art" dangerouslySetInnerHTML={{ __html: svg }} />
      {ROOMS.filter((r) => letters && r.letter).map((r) => (
        <span
          key={r.key}
          className={here.includes(r.key) ? 'kp-letter is-here' : 'kp-letter'}
          aria-hidden="true"
          style={{ '--x': String(r.at[0] - VIEW.x), '--y': String(r.at[1] - VIEW.y) } as CSSProperties}
        >
          {r.letter}
        </span>
      ))}
      {interactive
        ? ROOMS.map((r) => (
            <span key={r.key} role="tooltip" id={`${FOOTER}-tip-${r.key}`} className="tip" data-g={r.key}>
              {r.tip}
            </span>
          ))
        : null}
    </span>
  )
  return interactive ? (
    <nav className="kp-nav" aria-label="Key plan">
      {plan}
    </nav>
  ) : (
    plan
  )
}
