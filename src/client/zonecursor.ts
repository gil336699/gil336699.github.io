// The zone under the cursor (board V-13, A3, Gil's pick C, 9 Dec 2026; quieter since 14 Dec 2026, pick A). As the
// mouse moves over a sheet, its column and row light up red in the zone marks on every edge, and a small red tick in
// each of the four strips marks the cursor's exact place, as the rulers of a drawing program do. Nothing crosses the
// sheet and nothing rides with the cursor: the lines and the tag that did were too busy. Only for a mouse or a pen;
// a touch screen has no cursor.
import { fieldAt } from '../lib/zones'

export function setUpZoneCursor(): void {
  const sheet = document.querySelector<HTMLElement>('[data-sheet]')
  if (!sheet || !matchMedia('(hover: hover) and (pointer: fine)').matches) return
  /** The strip's tick, pointing in from the sheet's edge. main.ts redraws the strips on a resize, which drops it,
   * so it is found or made again each time. */
  function tickOf(strip: HTMLElement): HTMLElement {
    let tick = strip.querySelector<HTMLElement>(':scope > .zone-tick')
    if (!tick) {
      tick = document.createElement('i')
      tick.className = 'zone-tick'
      tick.setAttribute('aria-hidden', 'true')
      strip.append(tick)
    }
    return tick
  }

  let lit: HTMLElement[] = []
  let at: { x: number; y: number; over: Element | null } | null = null
  let frame = 0

  /** The fields of a strip, as edges in px from the strip's own start (its spans are placed in px). */
  function edgesOf(strip: HTMLElement, side: 'left' | 'top'): { edges: number[]; spans: HTMLElement[] } {
    const spans = [...strip.querySelectorAll<HTMLElement>(':scope > span')]
    const size = side === 'left' ? 'width' : 'height'
    const edges = spans.map((s) => parseFloat(s.style[side]))
    const lastSpan = spans[spans.length - 1]
    if (lastSpan) edges.push(parseFloat(lastSpan.style[side]) + parseFloat(lastSpan.style[size]))
    return { edges, spans }
  }

  function hide() {
    for (const e of lit) e.classList.remove('is-here')
    lit = []
    for (const t of sheet!.querySelectorAll<HTMLElement>('.zone-tick')) t.hidden = true
  }

  function show() {
    frame = 0
    // the packed work index has its own callout, so the zone readout steps aside there (board V-15)
    if (!at || at.over?.closest('.pack')) return hide()
    const top = sheet!.querySelector<HTMLElement>('.zone-strip[data-edge="top"]')
    const left = sheet!.querySelector<HTMLElement>('.zone-strip[data-edge="left"]')
    if (!top || !left || top.offsetParent === null) return hide()
    const cols = edgesOf(top, 'left')
    const rows = edgesOf(left, 'top')
    const col = fieldAt(cols.edges, at.x - top.getBoundingClientRect().left)
    const row = fieldAt(rows.edges, at.y - left.getBoundingClientRect().top)
    if (col < 0 || row < 0) return hide()
    const next: HTMLElement[] = []
    for (const strip of sheet!.querySelectorAll<HTMLElement>('.zone-strip')) {
      const edge = strip.dataset.edge
      const i = edge === 'top' || edge === 'bottom' ? col : row
      const span = strip.querySelectorAll<HTMLElement>(':scope > span')[i]
      if (span) next.push(span)
    }
    for (const e of lit) if (!next.includes(e)) e.classList.remove('is-here')
    for (const e of next) e.classList.add('is-here')
    lit = next
    // the ticks: across the top and bottom strips at the cursor's x, down the side strips at its y
    for (const strip of sheet!.querySelectorAll<HTMLElement>('.zone-strip')) {
      const tick = tickOf(strip)
      const r = strip.getBoundingClientRect()
      const across = strip.dataset.edge === 'top' || strip.dataset.edge === 'bottom'
      tick.style.left = across ? `${String(at.x - r.left)}px` : ''
      tick.style.top = across ? '' : `${String(at.y - r.top)}px`
      tick.hidden = false
    }
  }

  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return
      at = { x: e.clientX, y: e.clientY, over: e.target instanceof Element ? e.target : null }
      if (!frame) frame = requestAnimationFrame(show)
    },
    { passive: true },
  )
  const away = () => {
    at = null
    hide()
  }
  document.addEventListener('pointerout', (e) => {
    if (!e.relatedTarget) away()
  })
  addEventListener('blur', away)
  // a scroll under a still cursor moves the sheet's rows beneath it
  addEventListener('scroll', () => at && !frame && (frame = requestAnimationFrame(show)), { passive: true })
}
