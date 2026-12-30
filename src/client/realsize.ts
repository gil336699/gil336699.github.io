// A 3D model at its real size (30 Dec 2026). The size in a model's title block opens it: hold a bank card against the
// glass and make the outline fit, so the page learns how many pixels a millimetre takes on this screen (nothing but
// your eye sees the card), and the model lies there as big as the real thing, on your card's outline. Hold your hand
// or a pencil to it; two fingers, or a mouse, are the calipers. The rules are in src/lib/realsize.ts; the model is
// drawn by the viewer it came from (the 'real-size' event), whose figure moves into this dialog and back. Esc, Close
// or Back leaves, and the figure is as it was. Its own file and stylesheet, fetched on the first press.
import '../styles/realsize.css'
import { mm, viewExtents, type SizeMm, type View } from '../viewer/drawing'
import { reopen, stepNow } from './steps'
import { between, CARD, cardLies, cardWidth, firstOutline, firstJaws, jaw, keep, kept, mostPx, onCard, onTheWay, PX_RANGE, slide, type Point } from '../lib/realsize'

const KEY = 'gil-real-size'
/** The history step it stands on (src/client/steps.ts). */
const STEP = 'realSize'
const SVG = 'http://www.w3.org/2000/svg'
const onStep = () => stepNow() === STEP
/** Safari on a Mac keeps devicePixelRatio when the page is zoomed; its window's width over the page's tells instead. */
const safariMac = 'GestureEvent' in window && !matchMedia('(pointer: coarse)').matches
const here = () => ({
  width: screen.width,
  height: screen.height,
  ratio: devicePixelRatio * (visualViewport?.scale ?? 1),
  zoom: safariMac && innerWidth ? Math.round((outerWidth / innerWidth) * 20) / 20 : 1,
})

let session: string | null = null // for a browser that keeps nothing
const saved = () => {
  try { return localStorage.getItem(KEY) ?? session } catch { return session }
}
const save = (px: number) => {
  session = keep(px, here())
  try { localStorage.setItem(KEY, session) } catch { /* blocked or full: it lasts this page */ }
}

let current: (() => void) | null = null // closes the open one
addEventListener('popstate', () => {
  if (!onStep()) current?.()
  else if (!current) reopen.realSize?.()
})

export function openRealSize(fig: HTMLElement): void {
  if (current) return
  reopen.realSize = () => show(fig)
  show(fig)
  history.pushState({ [STEP]: true }, '')
}

function show(fig: HTMLElement): void {
  const size = (fig.dataset.size ?? '').split(' ').map(Number) as unknown as SizeMm
  const title = fig.dataset.title ?? 'The model'
  const stage = fig.querySelector<HTMLElement>('.model-stage')!
  const touch = matchMedia('(pointer: coarse)').matches
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const press = (selector: string) => fig.querySelector<HTMLButtonElement>(selector)?.click()
  const viewNow = () => (fig.querySelector<HTMLElement>('[data-view][aria-pressed="true"]')?.dataset.view ?? 'free') as View | 'free'

  const d = document.createElement('dialog')
  d.className = 'real-size'
  d.setAttribute('aria-label', `${title}, at its real size`)
  d.innerHTML = `<div class="fv-bar"><span class="fv-title"></span><button type="button" class="rs-again">Set again</button><button type="button" class="fv-close">Close</button></div>
<div class="rs-set">
  <p class="rs-say"><b>See it at its real size.</b> Lay a bank card flat on the screen, its corner on the red corner. Then slide until the outline is as wide as the card.</p>
  <div class="rs-room"><div class="rs-card"></div></div>
  <div class="rs-dial"><button type="button" data-by="-1" aria-label="Narrower">−</button><input type="range" step="0.005" aria-label="Width of the outline"><button type="button" data-by="1" aria-label="Wider">+</button><button type="button" class="rs-fits">It fits</button></div>
  <p class="rs-note">Most plastic driving licences and ID cards are the same size. Only you see the card: nothing is sent.</p>
</div>
<div class="rs-bench-room"></div>`
  const q = <T extends Element>(s: string) => d.querySelector<T>(s)!
  const setRoom = q<HTMLElement>('.rs-set')
  const card = q<HTMLElement>('.rs-card')
  const dial = q<HTMLInputElement>('input')
  const benchRoom = q<HTMLElement>('.rs-bench-room')
  q('.fv-title').textContent = `${title}, real size`

  // ---- the bench: your card's outline under the model, and the jaws and their reading over it
  const under = document.createElementNS(SVG, 'svg')
  under.setAttribute('class', 'model-marks rs-under')
  const over = document.createElementNS(SVG, 'svg')
  over.setAttribute('class', 'model-marks rs-over')
  const bench = document.createElement('div')
  bench.className = 'rs-bench'
  bench.tabIndex = 0
  bench.setAttribute('role', 'group')
  bench.setAttribute('aria-label', `${title} at its real size. The arrow keys slide it.`)
  const hint = document.createElement('p')
  hint.className = 'rs-hint'
  const said = document.createElement('p')
  said.className = 'vh'
  said.setAttribute('role', 'status')
  const knobs = ['First jaw', 'Second jaw'].map((name) => {
    const k = document.createElement('div')
    k.className = 'rs-knob'
    k.tabIndex = 0
    k.setAttribute('role', 'slider')
    k.setAttribute('aria-label', name)
    k.setAttribute('aria-valuemin', '0')
    k.setAttribute('aria-valuemax', String(Math.ceil(Math.hypot(...size) * 2)))
    bench.append(k)
    return k
  })
  for (const e of [under, over]) e.setAttribute('aria-hidden', 'true')

  let px = 0 // CSS px per mm on this screen
  let shownPx = 0 // the scale drawn now, while the model is on its way to its real size
  let at: [number, number] = [0, 0] // how far the model has been slid, in px
  let jaws: [Point, Point] = [[0, 0], [0, 0]] // in mm from the model's middle
  let used = false // the jaws show once someone measures, so the first look is the model alone
  let anim = 0
  const flat = () => {
    const v = viewNow()
    return v === 'axo' || v === 'free' ? null : viewExtents(v, size)
  }

  function mark(svg: SVGSVGElement, tag: string, attrs: Record<string, string | number>, text?: string) {
    const e = document.createElementNS(SVG, tag)
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v))
    if (text) e.textContent = text
    svg.append(e)
    return e
  }
  const toScreen = ([x, y]: Point): Point => [stage.clientWidth / 2 + at[0] + x * shownPx, stage.clientHeight / 2 + at[1] + y * shownPx]
  const toModel = (x: number, y: number): Point => {
    const r = stage.getBoundingClientRect()
    return [(x - r.left - r.width / 2 - at[0]) / shownPx, (y - r.top - r.height / 2 - at[1]) / shownPx]
  }

  const reading = () => mm(Math.round(between(...jaws) * 10) / 10)

  /** Draws everything over and under the model; `model` also has the viewer draw it at this scale and place. */
  function draw(model = true) {
    if (!px) return
    const w = stage.clientWidth
    const h = stage.clientHeight
    if (model) fig.dispatchEvent(new CustomEvent('real-size', { detail: { px: shownPx, x: at[0], y: at[1] } }))
    for (const s of [under, over]) {
      s.setAttribute('viewBox', `0 0 ${String(w)} ${String(h)}`)
      s.replaceChildren()
    }
    const [cw, ch] = cardLies(w) ? [CARD.long * px, CARD.short * px] : [CARD.short * px, CARD.long * px]
    if (onCard(flat() ?? [Math.hypot(size[0], size[1]), size[2]], cardLies(w))) {
      mark(under, 'rect', { class: 'rs-outline', x: (w - cw) / 2, y: (h - ch) / 2, width: cw, height: ch, rx: CARD.radius * px })
      mark(under, 'text', { class: 'rs-yours', x: (w - cw) / 2 + CARD.radius * px, y: (h + ch) / 2 - 8 }, 'Your card')
    }
    const on = flat() !== null && shownPx === px
    bench.classList.toggle('is-off', !on)
    const [across, up] = flat() ?? [0, 0]
    const big = across * px > w || up * px > h
    hint.textContent = shownPx !== px ? '' : !on
      ? touch ? 'Swipe sideways to turn' : 'Drag to turn'
      : `${big ? 'Bigger than your screen. ' : ''}${touch ? 'One finger slides it, two measure across' : `${big ? 'Scroll to slide it. ' : 'Hold something up to it. '}Drag to measure across`}`
    bench.classList.toggle('is-unused', !used)
    fig.classList.toggle('is-measuring', on && used) // the jaws' reading, not the drawing's own dimensions
    if (!on) return
    const [a, b] = jaws.map(toScreen) as [Point, Point]
    knobs.forEach((k, i) => {
      const p = i ? b : a
      k.style.translate = `${String(p[0])}px ${String(p[1])}px`
      k.setAttribute('aria-valuenow', between(...jaws).toFixed(1))
      k.setAttribute('aria-valuetext', `${reading()} between the jaws`)
    })
    if (!used) return
    for (const [p, o] of [[a, b], [b, a]] as const) {
      const [s, e] = jaw(p, o, 26)
      mark(over, 'line', { class: 'rs-jaw-halo', x1: s[0], y1: s[1], x2: e[0], y2: e[1] })
      mark(over, 'line', { class: 'rs-jaw', x1: s[0], y1: s[1], x2: e[0], y2: e[1] })
    }
    mark(over, 'line', { class: 'rs-jaw-halo', x1: a[0], y1: a[1], x2: b[0], y2: b[1] })
    mark(over, 'line', { class: 'dim-line', x1: a[0], y1: a[1], x2: b[0], y2: b[1] })
    const [mx, my] = [(a[0] + b[0]) / 2, Math.min(a[1], b[1])]
    // above the higher jaw, clear of the fingers, and never off the stage
    const t = mark(over, 'text', { class: 'rs-reading', x: Math.min(w - 48, Math.max(48, mx)), y: Math.max(48, my - 38), 'text-anchor': 'middle' }, reading())
    t.setAttribute('data-mm', String(between(...jaws)))
  }
  const tell = () => { if (used) said.textContent = `${reading()} between the jaws` }

  const slideBy = (x: number, y: number) => {
    const [across, up] = flat() ?? [size[0], size[2]]
    at = [slide(at[0] + x, stage.clientWidth, across * px), slide(at[1] + y, stage.clientHeight, up * px)]
    draw()
  }
  const newJaws = () => firstJaws(flat() ?? [size[0], size[2]], (stage.clientHeight / 2 - 40) / px)
  const freshView = () => {
    jaws = newJaws()
    used = false
    at = [0, 0]
    draw()
  }

  // Fingers: one slides the model, or a jaw it starts on; two are the calipers. A mouse or pen measures from where it
  // is pressed, or moves the jaw it starts on, and its wheel slides the model.
  const down = new Map<number, Point>()
  let held: number | null = null // the jaw being moved
  const knobAt = (x: number, y: number) => {
    if (!used) return null
    const r = stage.getBoundingClientRect()
    const near = jaws.map((j) => between(toScreen(j), [x - r.left, y - r.top]))
    const i = near[0]! <= near[1]! ? 0 : 1
    return near[i]! < (touch ? 28 : 14) ? i : null
  }
  const setJaw = (i: number, p: Point) => { jaws = i ? [jaws[0], p] : [p, jaws[1]] }
  bench.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || down.size > 1) return
    down.set(e.pointerId, [e.clientX, e.clientY])
    bench.setPointerCapture(e.pointerId)
    if (down.size === 2) {
      held = null
      used = true
      jaws = [...down.values()].map((p) => toModel(...p)) as [Point, Point]
    } else {
      held = knobAt(e.clientX, e.clientY)
      if (held === null && e.pointerType !== 'touch') {
        const p = toModel(e.clientX, e.clientY)
        jaws = [p, p]
        held = 1
        used = true
      }
    }
    draw(false)
  })
  bench.addEventListener('pointermove', (e) => {
    const was = down.get(e.pointerId)
    if (!was) return
    down.set(e.pointerId, [e.clientX, e.clientY])
    if (down.size === 2) jaws = [...down.values()].map((p) => toModel(...p)) as [Point, Point]
    else if (held !== null) setJaw(held, toModel(e.clientX, e.clientY))
    else return slideBy(e.clientX - was[0], e.clientY - was[1])
    draw(false)
  })
  const lift = (e: PointerEvent) => {
    if (!down.delete(e.pointerId)) return
    if (down.size) {
      // the finger still down after measuring holds nothing until it is lifted too: the reading stays
      down.clear()
    } else if (held !== null && between(...jaws) * px < 3) { // a click measures nothing, and puts the jaws away
      jaws = newJaws()
      used = false
    }
    held = null
    draw(false)
    tell()
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) bench.addEventListener(type, lift)
  bench.addEventListener('wheel', (e) => {
    e.preventDefault()
    if (!e.ctrlKey) slideBy(-e.deltaX, -e.deltaY)
  }, { passive: false })
  const STEPS: Record<string, Point> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
  // from the keyboard, the jaws come out when one has the focus
  for (const k of knobs) k.addEventListener('focus', () => { used = true; draw(false) })
  bench.addEventListener('keydown', (e) => {
    const s = STEPS[e.key]
    if (!s) return
    e.preventDefault()
    const i = knobs.indexOf(e.target as HTMLDivElement)
    if (i < 0) return slideBy(s[0] * 5 * px, s[1] * 5 * px)
    const by = e.shiftKey ? 0.1 : 1
    setJaw(i, [jaws[i]![0] + s[0] * by, jaws[i]![1] + s[1] * by])
    draw(false)
  })

  // ---- setting the size with a card
  function drawCard() {
    const v = Number(dial.value)
    const w = d.clientWidth || innerWidth
    card.style.width = `${String(cardWidth(w) * v)}px`
    card.style.height = `${String((cardLies(w) ? CARD.short : CARD.long) * v)}px`
    card.style.borderRadius = `${String(CARD.radius * v)}px`
    dial.setAttribute('aria-valuetext', `${String(Math.round(cardWidth(w) * v))} pixels wide`)
  }
  function limits() {
    dial.min = String(PX_RANGE.low)
    const w = d.clientWidth || innerWidth
    dial.max = String(mostPx(w))
    // room for the card on any screen of this kind, so the slider doesn't ride up and down under the finger
    q<HTMLElement>('.rs-room').style.height = `${String((cardLies(w) ? CARD.short : CARD.long) * Math.min(mostPx(w), 6.5) + 8)}px`
  }
  function toSet() {
    cancelAnimationFrame(anim)
    d.classList.add('is-setting')
    setRoom.hidden = false
    benchRoom.hidden = true
    limits()
    const was = kept(saved(), here())
    dial.value = String(was ?? firstOutline(touch))
    fits.disabled = was === null // nothing is fitted yet
    drawCard()
    dial.focus()
  }
  const fits = q<HTMLButtonElement>('.rs-fits')
  dial.addEventListener('input', () => { fits.disabled = false; drawCard() })
  for (const b of d.querySelectorAll<HTMLButtonElement>('[data-by]')) b.addEventListener('click', () => {
    dial.value = String(Number(dial.value) + (Number(b.dataset.by) * 0.5) / cardWidth(d.clientWidth)) // half a pixel of the outline
    fits.disabled = false
    drawCard()
  })
  fits.addEventListener('click', () => {
    save(Number(dial.value))
    toBench(Number(dial.value))
  })
  q('.rs-again').addEventListener('click', toSet)

  // ---- the model on the bench
  let lead: Element | null = null
  /** At its real size the bench shows, so only now can it take the focus. */
  const arrived = () => {
    if (document.activeElement === lead || document.activeElement === document.body) bench.focus({ preventScroll: true })
  }
  function toBench(scale: number) {
    px = scale
    d.classList.remove('is-setting')
    setRoom.hidden = true
    benchRoom.hidden = false
    if (!flat()) press('[data-view="plan"]')
    // from the size it had on the sheet to its own: the mouse brain ends as small as it is
    const [across, up] = flat() ?? [size[0], size[1]]
    const from = Math.min((stage.clientWidth * 0.8) / across, (stage.clientHeight * 0.7) / up)
    shownPx = from
    freshView()
    lead = document.activeElement // the button that brought us here, unless the reader moves on meanwhile
    const t0 = performance.now()
    const step = (now: number) => {
      const t = still ? 1 : (now - t0) / 1100
      shownPx = t >= 1 ? px : onTheWay(from, px, t)
      draw()
      if (t < 1) anim = requestAnimationFrame(step)
      else arrived()
    }
    cancelAnimationFrame(anim)
    step(t0)
  }
  const onView = () => { if (px && !benchRoom.hidden) { cancelAnimationFrame(anim); shownPx = px; freshView(); if (lead) arrived() } }
  const onResize = () => {
    if (!setRoom.hidden) {
      const v = dial.value
      limits()
      dial.value = v
      drawCard()
      return
    }
    // a zoomed page or another screen: the kept size says what a millimetre is now, or it is set again
    const now = kept(saved(), here())
    if (now === null) return toSet()
    cancelAnimationFrame(anim)
    px = shownPx = now
    slideBy(0, 0)
    arrived()
  }

  // the figure moves in, and a figure of its height holds its place on the sheet
  fig.dispatchEvent(new Event('real-size-open'))
  const holder = document.createElement('div')
  holder.className = fig.className
  holder.style.height = `${String(fig.offsetHeight)}px`
  fig.before(holder)
  benchRoom.append(fig)
  stage.prepend(under)
  stage.append(over, bench, hint, said)
  document.body.append(d)
  document.documentElement.classList.add('fv-open')
  d.showModal()
  fig.addEventListener('view-change', onView)
  addEventListener('resize', onResize)
  visualViewport?.addEventListener('resize', onResize)
  // a window carried to another screen need not change its size: the pointer coming back asks
  let screenNow = JSON.stringify([screen.width, screen.height])
  d.addEventListener('pointerenter', () => {
    const s = JSON.stringify([screen.width, screen.height])
    if (s !== screenNow) onResize()
    screenNow = s
  })
  const scale = kept(saved(), here())
  if (scale === null) toSet()
  else toBench(scale)

  q('.fv-close').addEventListener('click', () => d.close())
  current = () => d.close()
  d.addEventListener('close', () => {
    current = null
    cancelAnimationFrame(anim)
    removeEventListener('resize', onResize)
    visualViewport?.removeEventListener('resize', onResize)
    fig.classList.remove('is-measuring')
    fig.removeEventListener('view-change', onView)
    for (const e of [under, over, bench, hint, said]) e.remove()
    holder.replaceWith(fig)
    fig.dispatchEvent(new Event('real-size-close')) // the viewer has the model stand as it did
    d.remove()
    document.documentElement.classList.remove('fv-open')
    fig.querySelector<HTMLElement>('.model-real')?.focus({ preventScroll: true })
    if (onStep()) history.back()
  })
}
