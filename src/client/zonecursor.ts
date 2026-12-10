// The zone under the cursor (board V-13, A3, Gil's pick C, 9 Dec 2026). As the mouse moves over a sheet, its column
// and row light up red in the zone marks on every edge, and a small tag beside the cursor names the zone, "C4", the
// way a drawing's zones are read aloud; two faint hairlines run from it to the marks. Over a picture or a model the
// hairlines step aside, so they never cross the work. Only for a mouse or a pen; a touch screen has no cursor.
import { fieldAt, zoneName } from '../lib/zones'

export function setUpZoneCursor(): void {
  const sheet = document.querySelector<HTMLElement>('[data-sheet]')
  if (!sheet || !matchMedia('(hover: hover) and (pointer: fine)').matches) return
  const tag = document.createElement('span')
  tag.className = 'zone-tag'
  const across = document.createElement('i')
  across.className = 'zone-hair zone-hair-x'
  const down = document.createElement('i')
  down.className = 'zone-hair zone-hair-y'
  for (const e of [tag, across, down]) {
    e.setAttribute('aria-hidden', 'true')
    e.hidden = true
  }
  document.body.append(across, down, tag)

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
    tag.hidden = across.hidden = down.hidden = true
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
    tag.textContent = zoneName(row, col)
    tag.hidden = false
    // the tag sits below and right of the cursor, flipped near the window's right and bottom edges
    const flipX = at.x + 90 > innerWidth
    const flipY = at.y + 40 > innerHeight
    tag.style.left = `${String(at.x + (flipX ? -14 : 14))}px`
    tag.style.top = `${String(at.y + (flipY ? -14 : 16))}px`
    tag.classList.toggle('flip-x', flipX)
    tag.classList.toggle('flip-y', flipY)
    // no hairlines across the work: pictures, models, videos and the key plan
    const onWork = !!at.over?.closest('.plate, .model-stage, .video-stage, .keyplan, .tb-dock')
    across.hidden = down.hidden = onWork
    across.style.top = `${String(at.y)}px`
    down.style.left = `${String(at.x)}px`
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
