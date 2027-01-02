// Where you look (2 Jan 2027, the second idea from the QA rotation). An eye is sharpest in a small spot, yet it feels
// as if the whole picture had been seen. Here the picture works as the eye does: soft, with one clear spot that
// follows the pointer, a finger or the arrow keys. When the reader has looked enough, the page shows what the spot
// rested on, and up to three places it passed by, lettered as a sheet's details are. It gives no score: the first build
// did, and it read as a test failed.
// The rules are in src/lib/looked.ts. Nothing is kept or sent. The size in the picture's title block opens it, as the
// size of a 3D model opens its real size. Its own file and stylesheet, fetched on the first press.
import '../styles/looked.css'
import { DETAIL_LETTERS } from '../lib/detail'
import { aboveFinger, clearness, detailOf, found, gridFor, leftAt, listed, missed, rest, type Looked, type Place } from '../lib/looked'
import { focusQuietly, reopen, stepNow } from './steps'

const STEP = 'looked'
const K = 6 // pixels to a cell in the small copy the detail is measured on
let current: (() => void) | null = null // closes the open one
addEventListener('popstate', () => {
  if (stepNow() !== STEP) current?.()
  else if (!current) reopen.looked?.()
})

export function openLooked(img: HTMLImageElement, button: HTMLElement): void {
  if (current) return
  reopen.looked = () => show(img, button)
  show(img, button)
  history.pushState({ [STEP]: true }, '')
}

function measure(img: HTMLImageElement): Looked {
  const { cols, rows } = gridFor(img.naturalWidth, img.naturalHeight)
  const small = document.createElement('canvas')
  small.width = cols * K
  small.height = rows * K
  const ctx = small.getContext('2d', { willReadFrequently: true })
  let detail = new Float32Array(cols * rows).fill(1)
  if (ctx) {
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, small.width, small.height)
    detail = detailOf(ctx.getImageData(0, 0, small.width, small.height).data, cols, rows, K) as Float32Array<ArrayBuffer>
  }
  return { cols, rows, detail, time: new Float32Array(cols * rows) }
}

function show(img: HTMLImageElement, button: HTMLElement): void {
  const touch = matchMedia('(pointer: coarse)').matches
  const src = img.currentSrc || img.src
  const title = document.querySelector('main h1')?.textContent ?? 'The picture'
  const d = document.createElement('dialog')
  d.className = 'looked'
  d.setAttribute('aria-label', `${title}: where you look`)
  d.innerHTML = `<div class="fv-bar"><span class="fv-title"></span><button type="button" class="lk-done">Show where I looked</button><button type="button" class="fv-close">Close</button></div>
<p class="lk-say" role="status"></p>
<div class="lk-stage" tabindex="0" role="group"><div class="lk-pic"><img class="lk-soft" alt=""><canvas class="lk-seen" hidden></canvas><div class="lk-spot" hidden></div></div></div>`
  const q = <T extends Element>(s: string) => d.querySelector<T>(s)!
  const stage = q<HTMLElement>('.lk-stage')
  const pic = q<HTMLElement>('.lk-pic')
  const soft = q<HTMLImageElement>('.lk-soft')
  const seen = q<HTMLCanvasElement>('.lk-seen')
  const spot = q<HTMLElement>('.lk-spot')
  const say = q<HTMLElement>('.lk-say')
  const done = q<HTMLButtonElement>('.lk-done')
  q('.fv-title').textContent = title
  stage.classList.toggle('mat-black', !!img.closest('.mat-black'))
  stage.setAttribute('aria-label', `${img.alt} The arrow keys move the clear spot, and Enter shows where you looked.`)
  soft.src = src
  soft.draggable = false
  spot.style.backgroundImage = `url("${src}")`

  const g = measure(img)
  let w = 0 // the picture's size on the screen
  let h = 0
  let r = 0 // the clear spot's radius
  let at: [number, number] | null = null // the spot, in px on the picture
  let phase: 'look' | 'missed' | 'all' = 'look'
  let places: { place: Place; box: HTMLElement; found: boolean }[] = []
  let reach = 0 // a place's radius in cells: the spot's, which a turned phone can change
  let frame = 0
  let then = 0
  const cell = () => w / g.cols

  say.textContent = `Your eye is sharpest in one small spot, and here the picture is too. ${touch ? 'Drag a finger: the clear spot is just above it.' : 'Move it over the picture.'} Then press Show where I looked.`

  function layout() {
    const pad = 12
    const k = Math.min((stage.clientWidth - 2 * pad) / img.naturalWidth, (stage.clientHeight - 2 * pad) / img.naturalHeight)
    const was = w
    w = Math.max(40, img.naturalWidth * k)
    h = Math.max(40, img.naturalHeight * k)
    // the clear spot is a 12th of the shorter side: on a laptop a little wider than an eye's sharpest area
    r = Math.max(26, Math.min(w, h) / 12)
    pic.style.width = `${String(w)}px`
    pic.style.height = `${String(h)}px`
    d.style.setProperty('--soft', `${String(Math.max(3, Math.min(w, h) / 90))}px`)
    d.style.setProperty('--r', `${String(r)}px`)
    spot.style.backgroundSize = `${String(w)}px ${String(h)}px`
    if (at && was) at = [(at[0] * w) / was, (at[1] * w) / was]
    if (places.length && reach !== r / cell()) {
      reach = r / cell()
      for (const p of places) if (!p.found) p.place.left = Math.max(leftAt(g, p.place.x, p.place.y, reach), 1e-6)
    }
    for (const p of places) put(p.box, p.place)
    draw()
    if (phase !== 'look') paint()
  }

  /** Moves the spot's window over the clear picture. */
  function draw() {
    spot.hidden = !at || phase === 'all'
    if (!at) return
    const R = spot.offsetWidth / 2
    spot.style.translate = `${String(at[0] - R)}px ${String(at[1] - R)}px`
    spot.style.backgroundPosition = `${String(R - at[0])}px ${String(R - at[1])}px`
  }

  /** The parts looked at, clear over the soft picture. */
  function paint() {
    const dpr = Math.min(2, devicePixelRatio || 1)
    seen.width = Math.round(w * dpr)
    seen.height = Math.round(h * dpr)
    const mask = document.createElement('canvas')
    mask.width = g.cols
    mask.height = g.rows
    const m = mask.getContext('2d')
    const ctx = seen.getContext('2d')
    if (!m || !ctx) return
    const px = m.createImageData(g.cols, g.rows)
    clearness(g).forEach((v, i) => { px.data[4 * i + 3] = 255 * v })
    m.putImageData(px, 0, 0)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(mask, 0, 0, seen.width, seen.height)
    ctx.globalCompositeOperation = 'source-in'
    ctx.drawImage(img, 0, 0, seen.width, seen.height)
  }

  function move(x: number, y: number) {
    at = [Math.min(w, Math.max(0, x)), Math.min(h, Math.max(0, y))]
    draw()
    if (!frame) {
      then = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }

  function tick(now: number) {
    frame = 0
    if (!at || phase === 'all') return
    const dt = Math.min(0.1, Math.max(0, now - then) / 1000)
    then = now
    if (rest(g, at[0] / cell(), at[1] / cell(), r / cell(), dt)) {
      if (phase === 'missed') {
        paint()
        check()
      }
    }
    frame = requestAnimationFrame(tick)
  }

  /** A place passed by: a ring, and its letter on the ring's side nearest the middle, so it stays on the picture. */
  function put(box: HTMLElement, p: Place) {
    const x = p.x * cell()
    const y = p.y * cell()
    const a = Math.atan2(h / 2 - y, w / 2 - x)
    box.style.translate = `${String(x - r)}px ${String(y - r)}px`
    const tag = box.querySelector('button')!
    tag.style.left = `${String(r + Math.cos(a) * r)}px`
    tag.style.top = `${String(r + Math.sin(a) * r)}px`
  }

  function check() {
    let fresh = false
    for (const p of places) {
      if (p.found || !found(g, p.place, reach)) continue
      p.found = fresh = true
      p.box.classList.add('is-found')
    }
    if (!fresh) return
    const left = places.filter((p) => !p.found).map((p) => p.box.textContent)
    say.textContent = left.length
      ? `${listed(left)} ${left.length > 1 ? 'are' : 'is'} left.`
      : 'You have been to all of them. Show it all clears the rest.'
  }

  function reveal() {
    phase = 'missed'
    at = null
    draw()
    d.classList.add('is-missed')
    seen.hidden = false
    paint()
    reach = r / cell()
    places = missed(g, reach).map((place, i) => {
      const box = document.createElement('div')
      box.className = 'lk-place'
      const tag = document.createElement('button')
      tag.type = 'button'
      tag.textContent = DETAIL_LETTERS[i] ?? ''
      tag.setAttribute('aria-label', `${tag.textContent}, a place you passed by`)
      const go = () => move(place.x * cell(), place.y * cell())
      tag.addEventListener('click', go)
      tag.addEventListener('focus', () => { if (tag.matches(':focus-visible')) go() })
      box.append(tag)
      pic.append(box)
      put(box, place)
      return { place, box, found: false }
    })
    const names = places.map((p) => p.box.textContent)
    say.textContent = names.length
      ? `Clear is where you stopped. Pale is where you didn’t. Now look at ${listed(names)}.`
      : 'You stopped nearly everywhere. Show it all clears the rest.'
    done.textContent = 'Show it all'
    stage.focus({ preventScroll: true })
  }

  function all() {
    phase = 'all'
    d.classList.add('is-all')
    draw()
    say.textContent = 'The whole picture. Close goes back to the sheet.'
    q<HTMLElement>('.fv-close').focus()
    done.hidden = true
  }
  // a key held down would run on through the steps, Close included
  d.addEventListener('keydown', (e) => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault() }, true)
  done.addEventListener('click', () => (phase === 'look' ? reveal() : all()))

  const point = (e: PointerEvent) => {
    if (e.pointerType === 'touch' && !e.isPrimary) return
    // over a letter the spot goes to its place, which the letter sits at the edge of
    const over = places.find((p) => p.box.contains(e.target as Node))
    if (over) return move(over.place.x * cell(), over.place.y * cell())
    const s = stage.getBoundingClientRect()
    const p = pic.getBoundingClientRect()
    const y = e.pointerType === 'touch' ? aboveFinger(e.clientY - s.top, s.height, r + 30) : e.clientY - s.top
    move(e.clientX - p.left, y + s.top - p.top)
  }
  const onTag = (e: Event) => e.target instanceof Element && !!e.target.closest('button')
  stage.addEventListener('pointermove', (e) => { if (!(e.pointerType === 'touch' && onTag(e))) point(e) })
  stage.addEventListener('pointerdown', (e) => { if (!onTag(e)) point(e) })
  // a mouse that leaves looks at nothing; after a finger the spot stays, so it can be looked at
  stage.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'touch') return
    at = null
    draw()
  })
  stage.addEventListener('keydown', (e) => {
    // Enter on the picture does what the button does: in Safari, Tab passes buttons by unless it is set otherwise
    if (e.key === 'Enter' && e.target === stage && !done.hidden) {
      e.preventDefault()
      if (!e.repeat) done.click()
      return
    }
    if (e.altKey || e.metaKey || e.ctrlKey) return // the browser's own, such as Alt and Left for Back
    const step = e.shiftKey ? 8 : r / 2
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (!by || phase === 'all') return
    e.preventDefault()
    const from = at ?? [w / 2, h / 2]
    move(from[0] + by[0]!, from[1] + by[1]!)
  })

  document.body.append(d)
  document.documentElement.classList.add('fv-open')
  d.showModal()
  layout()
  move(w / 2, h / 2) // the clear spot is there from the start, so the soft picture doesn't look like one still loading
  stage.focus({ preventScroll: true })
  const sizes = new ResizeObserver(layout)
  sizes.observe(stage)
  q('.fv-close').addEventListener('click', () => d.close())
  current = () => d.close()
  d.addEventListener('close', () => {
    current = null
    cancelAnimationFrame(frame)
    at = null
    sizes.disconnect()
    d.remove()
    document.documentElement.classList.remove('fv-open')
    focusQuietly(button)
    if (stepNow() === STEP) history.back()
  })
}
