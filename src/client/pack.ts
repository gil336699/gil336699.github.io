// The packed work index (board V-15, Q1, 10 Dec 2026). The page brings every sheet as a hidden round plate
// (PackIndex in src/pages/pages.tsx); this packs them by series above the cards with src/lib/pack.ts.
// - Point at a plate: it grows, its neighbours make room, and a leader names it in the site's title block.
// - On a touch screen a first tap does the same and a second tap opens the sheet.
// - A series filter link slides the plates to where the next page draws them (the layout is the same for the same
//   width), then follows the link. With reduced motion everything jumps to its place at once.
// - Voronoi in the paper between (board V-18, 10 Dec 2026): on the main index, links between neighbouring plates of
//   a series, redrawn on every frame; on a series page, fine cells round the pictures, drawn off the page's thread
//   (src/client/cells.worker.ts), which fade while the plates move and come back round their new places. The
//   lines' code (src/lib/cells.ts, with d3-delaunay) is its own file, fetched only on these pages.
// The cards stay below for reading, the keyboard and screen readers, so the plates are skipped by both.
import { eased, namesFit, PACK, packOptions, packPlates, type PackItem, type PackOptions, type Packed, type Plate, spreadNames } from '../lib/pack'
import type { CellRequest } from './cells.worker'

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
  // the Voronoi lines, under the plates: links on the main index, fine cells on a series page
  const art = root.dataset.art === 'links' || root.dataset.art === 'cells' ? root.dataset.art : null
  const lines = document.createElementNS(svgNs, 'svg')
  lines.classList.add('pack-art')
  if (art) lines.classList.add(`is-${art}`)
  const path = document.createElementNS(svgNs, 'path')
  lines.append(path)
  frame.append(labels, lines, leader, ...all)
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
  // set while the plates move: the fine cells wait for them to stop
  let moving = false
  // set while a filter link's slide runs: nothing may cancel it, or the link is never followed
  let leaving = false
  // where each plate is drawn now, so a move that starts mid-move starts from there
  const drawn = new Map<string, Plate>()
  // the room the inline script held before the plates came (RESERVE_SCRIPT); the frame keeps it if they need less
  const holder = root // the pack's element, for the functions below
  let held = parseFloat(root.style.height) || 0

  const options = (width: number, list: PackItem[]): PackOptions => packOptions(width, list, order)
  // with links, each picture is drawn smaller than its plate, so the links between show
  const scaleFor = (kind: string | null) => (kind === 'links' ? PACK.picture : 1)
  let lib: typeof import('../lib/cells') | null = null
  let scale = scaleFor(art)

  function draw(at: Map<string, Plate>, fade?: Map<string, number>, k = scale) {
    if (art === 'links' && lib) path.setAttribute('d', lib.linkPath({ plates: [...at.values()].map((p) => ({ ...p, r: p.r * (k / PACK.picture) })) }))
    for (const [key, a] of plateOf) {
      const p = at.get(key)
      if (!p) {
        a.hidden = true
        drawn.delete(key)
        continue
      }
      drawn.set(key, p)
      a.hidden = false
      const r = p.r * k
      a.style.left = `${String(p.x - r)}px`
      a.style.top = `${String(p.y - r)}px`
      a.style.width = a.style.height = `${String(2 * r)}px`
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
        const name = document.createElement('span')
        name.textContent = ` ${n?.name ?? ''} `
        el.append(no, name, count)
        return el
      }),
    )
    // a name can be wider than its plates: keep each inside the frame and off the next one in its row
    const els = [...labels.children] as HTMLElement[]
    const rows = [...new Set(p.labels.map((l) => l.y))].map((y) => p.labels.flatMap((l, i) => (l.y === y ? [i] : [])).sort((a, b) => p.labels[a]!.x - p.labels[b]!.x))
    // with large text they may not fit at all: then the counts go, and then the names, which the legend above the
    // plates gives beside the same numbers (QA, 2 Jan 2027: the page ran sideways)
    for (const spare of ['.pack-count', 'span:not(.no)']) {
      if (rows.every((row) => namesFit(row.map((i) => els[i]!.offsetWidth), o.width))) break
      for (const el of els) for (const part of el.querySelectorAll(spare)) part.remove()
    }
    const wide = els.map((el) => el.offsetWidth)
    for (const row of rows) {
      const xs = spreadNames(row.map((i) => p.labels[i]!.x), row.map((i) => wide[i]!), o.width)
      row.forEach((i, k) => { els[i]!.style.left = `${String(xs[k])}px` })
    }
  }

  /**
   * Moves the plates from where they are to `to`, fading out those `to` leaves out. With `toScale`, the pictures
   * also grow or shrink to that share of their plates on the way (a filter link to a page with the other lines).
   */
  function move(to: Packed, ms: number, done?: () => void, toScale = scale) {
    cancelAnimationFrame(anim)
    const from = new Map(drawn)
    const target = new Map(to.plates.map((p) => [p.key, p]))
    const leaving = [...from.keys()].filter((k) => !target.has(k))
    const k0 = scale
    moving = true
    const finish = () => {
      moving = false
      shown = target
      scale = toScale
      draw(shown)
      done?.()
    }
    if (ms <= 0 || reduced.matches) return finish()
    const t0 = performance.now()
    const frameAt = (now: number) => {
      const e = eased(now, t0, ms)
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
      draw(at, fade, k0 + (toScale - k0) * e)
      if (e < 1) anim = requestAnimationFrame(frameAt)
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
    const ex = p.x + (right ? 1 : -1) * p.r * scale * 0.72
    const ey = p.y - p.r * scale * 0.72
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
    if (art === 'cells') {
      lines.classList.add('is-stale')
      wantCells(key ?? '', to)
    }
    move(to, MOVE_MS, () => {
      showCells()
    })
  }

  // The fine cells (series pages): one path per layout, the plain one and each pointed at, made by the worker and
  // kept for this width. Only the newest layout asked for waits, so a pointer sweeping over plates doesn't queue.
  const cellsMade = new Map<string, string>()
  let worker: Worker | null | undefined
  let busy = false
  let wanted: { key: string; p: Packed } | null = null
  let generation = 0
  let requestId = 0
  const waiting = new Map<number, (d: string) => void>()
  function makeCells(p: Packed): Promise<string> {
    const cellOptions = { width: o.width, head: HEAD, stack: o.stack }
    if (worker === undefined) {
      try {
        worker = new Worker(new URL('./cells.worker.ts', import.meta.url), { type: 'module' })
        worker.onmessage = (e: MessageEvent<{ id: number; d: string }>) => {
          waiting.get(e.data.id)?.(e.data.d)
          waiting.delete(e.data.id)
        }
      } catch {
        worker = null
      }
    }
    const made = lib
    if (!worker) return new Promise((done) => setTimeout(() => done(made ? made.cellPath(p, cellOptions) : ''), 0))
    const id = ++requestId
    const request: CellRequest = { id, p: { plates: p.plates, height: p.height, labels: p.labels }, o: cellOptions }
    worker.postMessage(request)
    return new Promise((done) => waiting.set(id, done))
  }
  function wantCells(key: string, p: Packed) {
    wanted = cellsMade.has(key) ? null : { key, p }
    pump()
  }
  function pump() {
    if (busy || !wanted) return
    const { key, p } = wanted
    wanted = null
    busy = true
    const gen = generation
    void makeCells(p).then((d) => {
      busy = false
      if (gen !== generation) return
      cellsMade.set(key, d)
      showCells()
      pump()
    })
  }
  /** Shows the cells for the plates as they now stand, once the move has ended and the worker has made them. */
  function showCells() {
    if (art !== 'cells' || leaving || moving) return
    const d = cellsMade.get(focus ?? '')
    if (d === undefined) return
    path.setAttribute('d', d)
    lines.classList.remove('is-stale')
  }

  function build() {
    const width = frame.clientWidth
    if (!width) return
    o = options(width, items)
    layout = packPlates(items, o)
    focused.clear()
    focus = null
    leaving = false
    // a resize can cancel a move before it finishes; the fine cells wait for moves, so say it has stopped (QA, 11 Dec)
    moving = false
    frame.style.height = `${String(Math.max(layout.height, held))}px`
    holder.style.height = ''
    held = 0 // only for the first drawing, at the width it was measured at
    drawNames(layout)
    showTag(null, layout)
    shown = new Map(layout.plates.map((p) => [p.key, p]))
    scale = scaleFor(art)
    lines.classList.remove('is-leaving')
    draw(shown)
    if (art === 'cells') {
      // a new width: the cells made for the old one no longer fit
      generation++
      busy = false
      cellsMade.clear()
      path.removeAttribute('d')
      lines.classList.add('is-stale')
      wantCells('', layout)
    }
  }

  build()
  if (art)
    void import('../lib/cells').then((m) => {
      lib = m
      if (art === 'links' && !moving) draw(shown)
      if (art === 'cells' && worker === null) build()
    }).catch(() => undefined) // no links or cells: the plates stand on plain paper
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
      const next = itemsFor((a) => !field || a.dataset.key === field)
      if (!next.length || reduced.matches) return
      e.preventDefault()
      if (leaving) return
      leaving = true
      const to = packPlates(next, options(o.width, next))
      focus = null
      showTag(null, to)
      frame.style.height = `${String(Math.max(to.height, layout.height))}px`
      labels.replaceChildren()
      // the lines fade as the plates go; the pictures take the size the next page draws them at
      lines.classList.add('is-leaving')
      move(
        to,
        LEAVE_MS,
        () => {
          location.href = link.href
        },
        scaleFor(field ? 'cells' : 'links'),
      )
    })
  }
  addEventListener('pageshow', (e) => {
    // back from the next page: the browser may show this one as it was left, mid-slide
    if (e.persisted) build()
  })
}
