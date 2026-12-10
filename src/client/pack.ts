// The packed work index (board V-15, Q1, 10 Dec 2026). The page brings every sheet as a hidden round plate
// (PackIndex in src/pages/pages.tsx); this packs them by series above the cards with src/lib/pack.ts.
// - Point at a plate: it grows, its neighbours make room, and a leader names it in the site's title block.
// - On a touch screen a first tap does the same and a second tap opens the sheet.
// - A series filter link slides the plates to where the next page draws them (the layout is the same for the same
//   width), then follows the link. With reduced motion everything jumps to its place at once.
// The cards stay below for reading, the keyboard and screen readers, so the plates are skipped by both.
import { PACK, packOptions, packPlates, type PackItem, type PackOptions, type Packed, type Plate } from '../lib/pack'

const HEAD = PACK.head
const MOVE_MS = 260
const LEAVE_MS = 360
const svgNs = 'http://www.w3.org/2000/svg'

export function setUpPack() {
  const root = document.querySelector<HTMLElement>('[data-pack]')
  if (!root) return
  const all = [...root.querySelectorAll<HTMLAnchorElement>('a.pack-plate')]
  // the plates' addresses wait in data-src, so a page without scripts never fetches them; they stay lazy here
  for (const img of root.querySelectorAll<HTMLImageElement>('img[data-src]')) img.src = img.dataset.src ?? ''
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')

  // the series names, from the legend above (M-100 Medical, …), in its order
  const names = new Map<string, { no: string; name: string }>()
  for (const row of document.querySelectorAll('.legend > div')) {
    const no = row.querySelector('dt')?.textContent.trim() ?? ''
    names.set(no.charAt(0), { no, name: row.querySelector('dd')?.textContent.trim() ?? '' })
  }
  const order = [...names.keys()]
  const plateOf = new Map(all.map((a) => [a.dataset.no ?? '', a]))
  const itemsFor = (show: (a: HTMLAnchorElement) => boolean): PackItem[] =>
    all.filter(show).map((a) => ({ key: a.dataset.no ?? '', group: a.dataset.group ?? '' }))
  const items = itemsFor((a) => !a.hidden) // this page's series; the others' plates stay hidden

  const frame = document.createElement('div')
  frame.className = 'pack-frame'
  const leader = document.createElementNS(svgNs, 'svg')
  leader.classList.add('pack-leader')
  const tag = document.createElement('div')
  tag.className = 'tag pack-tag'
  tag.hidden = true
  const labels = document.createElement('div')
  labels.className = 'pack-names'
  frame.append(labels, leader, ...all)
  root.replaceChildren(frame, tag)
  root.hidden = false
  // the inline script after the pack (RESERVE_SCRIPT) held the frame's room from the height table; the frame takes over
  root.classList.remove('is-held')

  let o: PackOptions
  let layout: Packed
  let shown = new Map<string, Plate>()
  let focus: string | null = null
  const focused = new Map<string, Packed>()
  let anim = 0
  // set while a filter link's slide runs: nothing may cancel it, or the link is never followed
  let leaving = false
  // where each plate is drawn now, so a move that starts mid-move starts from there
  const drawn = new Map<string, Plate>()
  // the room the inline script held before the plates came (RESERVE_SCRIPT); the frame keeps it if they need less
  const holder = root // the pack's element, for the functions below
  let held = parseFloat(root.style.height) || 0

  const options = (width: number, list: PackItem[]): PackOptions => packOptions(width, list, order)

  function draw(at: Map<string, Plate>, fade?: Map<string, number>) {
    for (const [key, a] of plateOf) {
      const p = at.get(key)
      if (!p) {
        a.hidden = true
        drawn.delete(key)
        continue
      }
      drawn.set(key, p)
      a.hidden = false
      a.style.left = `${String(p.x - p.r)}px`
      a.style.top = `${String(p.y - p.r)}px`
      a.style.width = a.style.height = `${String(2 * p.r)}px`
      a.style.opacity = fade?.has(key) ? String(fade.get(key)) : ''
      a.classList.toggle('is-focus', key === focus)
    }
  }

  function drawNames(p: Packed) {
    labels.replaceChildren(
      ...p.labels.map((l) => {
        const n = names.get(l.group)
        const el = document.createElement('span')
        el.className = 'pack-name'
        el.style.left = `${String(l.x)}px`
        el.style.top = `${String(l.y)}px`
        const no = document.createElement('span')
        no.className = 'no'
        no.textContent = n?.no ?? l.group
        const count = document.createElement('span')
        count.className = 'pack-count'
        count.textContent = `(${String(l.count)})`
        el.append(no, ` ${n?.name ?? ''} `, count)
        return el
      }),
    )
  }

  /** Moves the plates from where they are to `to`, fading out those `to` leaves out. */
  function move(to: Packed, ms: number, done?: () => void) {
    cancelAnimationFrame(anim)
    const from = new Map(drawn)
    const target = new Map(to.plates.map((p) => [p.key, p]))
    const leaving = [...from.keys()].filter((k) => !target.has(k))
    const finish = () => {
      shown = target
      draw(shown)
      done?.()
    }
    if (ms <= 0 || reduced.matches) return finish()
    const t0 = performance.now()
    const frameAt = (now: number) => {
      const t = Math.min(1, (now - t0) / ms)
      const e = 1 - (1 - t) ** 3
      const at = new Map<string, Plate>()
      const fade = new Map<string, number>()
      for (const [k, p] of target) {
        const a = from.get(k)
        if (a) at.set(k, { ...p, x: a.x + (p.x - a.x) * e, y: a.y + (p.y - a.y) * e, r: a.r + (p.r - a.r) * e })
        else {
          at.set(k, { ...p, r: p.r * e })
          fade.set(k, e)
        }
      }
      for (const k of leaving) {
        const a = from.get(k)
        if (!a) continue
        at.set(k, { ...a, r: a.r * (1 - e) })
        fade.set(k, 1 - e)
      }
      draw(at, fade)
      if (t < 1) anim = requestAnimationFrame(frameAt)
      else finish()
    }
    anim = requestAnimationFrame(frameAt)
  }

  function showTag(key: string | null, at: Packed) {
    leader.replaceChildren()
    const a = key ? plateOf.get(key) : undefined
    const p = at.plates.find((q) => q.key === key)
    if (!a || !p) {
      tag.hidden = true
      return
    }
    const cells: [string, string][] = [
      ['no', a.dataset.no ?? ''],
      ['title', a.dataset.title ?? ''],
    ]
    tag.replaceChildren(
      ...cells.map(([cls, text]) => {
        const s = document.createElement('span')
        s.className = cls
        s.textContent = text
        return s
      }),
    )
    const end = document.createElement(o.stack ? 'a' : 'span')
    end.className = 'end'
    if (end instanceof HTMLAnchorElement) {
      end.href = a.href
      end.tabIndex = -1
      end.textContent = 'Open'
    } else end.textContent = a.dataset.field ?? ''
    tag.append(end)
    tag.hidden = false
    tag.classList.toggle('is-below', o.stack)
    if (o.stack) {
      tag.style.left = tag.style.top = tag.style.width = ''
      return
    }
    // a leader from the plate's edge, up and out to the side with more room, then the title block
    const right = p.x < o.width * 0.6
    const ex = p.x + (right ? 1 : -1) * p.r * 0.72
    const ey = p.y - p.r * 0.72
    const kx = ex + (right ? 40 : -40)
    const w = Math.min(420, o.width * 0.45)
    tag.style.width = `${String(w)}px`
    // the title block is centred on the leader's end, and kept below the row of series names
    const ky = Math.max(HEAD + 4 + tag.offsetHeight / 2, ey - 34)
    const tx = right ? Math.min(kx + 24, o.width - w) : Math.max(kx - 24 - w, 0)
    const line = document.createElementNS(svgNs, 'polyline')
    line.setAttribute('points', `${String(ex)},${String(ey)} ${String(kx)},${String(ky)} ${String(right ? tx : tx + w)},${String(ky)}`)
    const dot = document.createElementNS(svgNs, 'circle')
    dot.setAttribute('cx', String(ex))
    dot.setAttribute('cy', String(ey))
    dot.setAttribute('r', '2.5')
    leader.append(line, dot)
    tag.style.left = `${String(tx)}px`
    tag.style.top = `${String(ky)}px`
  }

  function setFocus(key: string | null) {
    if (key === focus || leaving) return
    focus = key
    let to = layout
    if (key) {
      to = focused.get(key) ?? packPlates(items, { ...o, focus: key }, layout)
      focused.set(key, to)
    }
    showTag(key, to)
    move(to, MOVE_MS)
  }

  function build() {
    const width = frame.clientWidth
    if (!width) return
    o = options(width, items)
    layout = packPlates(items, o)
    focused.clear()
    focus = null
    leaving = false
    frame.style.height = `${String(Math.max(layout.height, held))}px`
    holder.style.height = ''
    held = 0 // only for the first drawing, at the width it was measured at
    drawNames(layout)
    showTag(null, layout)
    shown = new Map(layout.plates.map((p) => [p.key, p]))
    draw(shown)
  }

  build()
  let lastWidth = frame.clientWidth
  new ResizeObserver(() => {
    if (frame.clientWidth === lastWidth || leaving) return
    lastWidth = frame.clientWidth
    cancelAnimationFrame(anim)
    build()
  }).observe(frame)

  // The pointer: a mouse grows the plate it is over; a touch grows it on the first tap and opens on the second.
  let touch = false
  frame.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return
    const a = (e.target as Element).closest<HTMLAnchorElement>('a.pack-plate')
    if (a) setFocus(a.dataset.no ?? null)
  })
  root.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') setFocus(null)
  })
  frame.addEventListener('pointerdown', (e) => {
    touch = e.pointerType === 'touch'
  })
  frame.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a.pack-plate')
    if (!touch) return
    if (!a) return setFocus(null)
    const key = a.dataset.no ?? null
    if (key !== focus) {
      e.preventDefault()
      setFocus(key)
    }
  })

  // A filter link: the plates slide to the next page's layout, then the link is followed.
  for (const link of document.querySelectorAll<HTMLAnchorElement>('nav.filters a')) {
    link.addEventListener('click', (e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || link.getAttribute('aria-current')) return
      const path = new URL(link.href).pathname
      const field = /^\/work\/([a-z]+)\/$/.exec(path)?.[1]
      const next = itemsFor((a) => !field || a.dataset.field?.toLowerCase() === field)
      if (!next.length || reduced.matches) return
      e.preventDefault()
      if (leaving) return
      leaving = true
      const to = packPlates(next, options(o.width, next))
      focus = null
      showTag(null, to)
      frame.style.height = `${String(Math.max(to.height, layout.height))}px`
      labels.replaceChildren()
      move(to, LEAVE_MS, () => {
        location.href = link.href
      })
    })
  }
  addEventListener('pageshow', (e) => {
    // back from the next page: the browser may show this one as it was left, mid-slide
    if (e.persisted) build()
  })
}
