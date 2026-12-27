// The cursor flock over the page (the rules are src/lib/cursorflock.ts; storyboard E, Gil's picks 17 Dec 2026). Its own
// file, fetched the first time the Flock control or the F key lets the flock out (src/client/flockcontrol.ts).
// - A canvas fixed over the window, above the page and under the pinned title strip, that never takes a click. The
//   cursors are small arrow pointers drawn as the shark is, ink round paper; the first seven are red while they gather
//   round yours, with fine lines to it (your 7 neighbours), and a cursor that lands on a work turns red: seen.
// - Rest for 30 s and they land: one on each work in view, the rest on open paper, off the
//   words. All down, they click once together, a dashed ring round each, and nothing more is drawn until you move.
// - With reduced motion they don't fly: they are drawn already down, once, and land again where you scroll to.
import { ARROW, CURSORS, CursorFlock, REST, St, cursorCount, paperSpots, type Rect } from '../lib/cursorflock'
import { lineBoxes } from './lines'
import { sharkSpots } from './sharks'
import { emit, sound } from './soundhook'
import { FlockScore, panAt } from '../lib/sound'

/** What the control asks of the flock. */
export interface FlockApi {
  /** lets the flock out at x, y (window px): seven first if first, all at once if arriving from another page */
  on(x: number, y: number, first: boolean): number
  /** calls them back into your pointer, or to x, y (window px) when there is none (a touch screen) */
  off(x: number, y: number): void
  readonly out: boolean
}

// pictures and cards they fly round; the work index's round plates are left open, so the flock pours over them
const PICTURES = '.card, .plate, figure, img, video, canvas.model-canvas, .model-stage, .video-stage, .hero-plate'
// the works a cursor can land on: one per work in view
const WORKS = 'a.pack-plate:not([hidden]), .card, .hero-plate, .big-plate'
const LINKS_FOR = 2.6 // s the first seven are red and linked to you

let api: FlockApi | null = null
/** The flock, made on first use. */
export function flockApi(): FlockApi {
  api ??= make()
  return api
}

function make(): FlockApi {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches
  const canvas = document.createElement('canvas')
  canvas.className = 'flock-layer'
  canvas.setAttribute('aria-hidden', 'true')
  document.body.append(canvas)
  const ctx = canvas.getContext('2d')
  const flock = new CursorFlock(cursorCount(innerWidth, innerHeight), CURSORS)
  const size = fine ? 13 : 12 // px: an arrow's height

  // the house colours, read again when the page turns dark or light
  const colours = { ink: '', ink2: '', red: '', paper: '' }
  const readColours = () => {
    const cs = getComputedStyle(document.documentElement)
    colours.ink = cs.getPropertyValue('--ink').trim() || '#111'
    colours.ink2 = cs.getPropertyValue('--ink-2').trim() || '#5c5c5c'
    colours.red = cs.getPropertyValue('--red').trim() || '#b3261e'
    colours.paper = cs.getPropertyValue('--paper').trim() || '#fff'
  }
  readColours()

  // ---------- the page: pictures and words in page px, read on release, resize, scroll's end and each landing ----------
  let W = 0, H = 0, dpr = 1
  let blocks = new Float32Array(0) // pictures and cards to fly round
  let solid: number[] = [] // everything not to land on: pictures, plates and the lines of words
  function sizeCanvas() {
    dpr = Math.min(2, devicePixelRatio || 1)
    W = innerWidth
    H = innerHeight
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    canvas.style.width = `${String(W)}px`
    canvas.style.height = `${String(H)}px`
  }
  function measure() {
    const sx = scrollX, sy = scrollY, b: number[] = [], s: number[] = []
    for (const el of document.querySelectorAll(PICTURES)) {
      if (el.closest('[data-pack]')) continue
      const q = el.getBoundingClientRect()
      if (q.width >= 8 && q.height >= 8) b.push(q.left + sx - 8, q.top + sy - 8, q.right + sx + 8, q.bottom + sy + 8)
    }
    blocks = new Float32Array(b)
    for (let k = 0; k < b.length; k++) s.push(b[k] ?? 0)
    for (const el of document.querySelectorAll('a.pack-plate:not([hidden])')) {
      const q = el.getBoundingClientRect()
      if (q.width >= 8) s.push(q.left + sx - 4, q.top + sy - 4, q.right + sx + 4, q.bottom + sy + 4)
    }
    const frame = document.querySelector('.frame') ?? document.body
    for (const q of lineBoxes(frame)) s.push(q.left + sx - 5, q.top + sy - 5, q.right + sx + 5, q.bottom + sy + 5)
    solid = s
  }
  const view = (): Rect => ({ x0: scrollX, y0: scrollY, x1: scrollX + W, y1: scrollY + H })

  /** Where to land: a spot on each work in view (one per sheet, its largest picture), and open paper in the window. */
  function spots(): { works: Float32Array; paper: Float32Array } {
    measure()
    const sx = scrollX, sy = scrollY, best = new Map<string, [number, number, number]>()
    for (const el of document.querySelectorAll<HTMLElement>(WORKS)) {
      const href = el instanceof HTMLAnchorElement ? el.href : (el.querySelector('a[href]')?.getAttribute('href') ?? el.closest('a')?.getAttribute('href') ?? '')
      const pic = el.matches('a.pack-plate') ? el : (el.querySelector('img, video, canvas') ?? el)
      const q = pic.getBoundingClientRect()
      if (q.width < 24 || q.height < 24 || q.right < 10 || q.bottom < 10 || q.left > W - 10 || q.top > H - 10) continue
      const x = Math.min(W - 12, Math.max(12, q.left + q.width * 0.32)), y = Math.min(H - 16, Math.max(12, q.top + q.height * 0.32))
      const key = href || `${String(Math.round(q.left))},${String(Math.round(q.top))}`, area = q.width * q.height
      if ((best.get(key)?.[2] ?? 0) < area) best.set(key, [x + sx, y + sy, area])
    }
    const works = new Float32Array([...best.values()].flatMap(([x, y]) => [x, y]))
    // open paper: a jittered grid over the sheet's frame in the window, off every picture, plate and line of words
    const fr = (document.querySelector('.frame') ?? document.body).getBoundingClientRect()
    const strip = document.documentElement.classList.contains('strip-on') ? (document.querySelector<HTMLElement>('.tb-strip')?.offsetHeight ?? 0) : 0
    const area: Rect = {
      x0: Math.max(fr.left + 14, 14) + sx, x1: Math.min(fr.right - 14, W - 14) + sx,
      y0: Math.max(fr.top + 14, strip + 14, 14) + sy, y1: Math.min(fr.bottom - 18, H - 18) + sy,
    }
    return { works, paper: paperSpots(area, solid, fine ? 24 : 20, size) }
  }

  // ---------- you: the pointer in page px with its speed; on a touch screen, only while a finger is down ----------
  let pointer: { x: number; y: number; vx: number; vy: number } | null = null
  let lastMove = 0, lastActive = performance.now(), moved = 0
  const onMove = (cx: number, cy: number, now: number) => {
    const x = cx + scrollX, y = cy + scrollY
    if (pointer) {
      const dt = Math.max(0.008, (now - lastMove) / 1000), k = Math.min(1, dt * 12)
      const d = Math.hypot(x - pointer.x, y - pointer.y)
      pointer.vx += ((x - pointer.x) / dt - pointer.vx) * k
      pointer.vy += ((y - pointer.y) / dt - pointer.vy) * k
      pointer.x = x
      pointer.y = y
      moved += d
    } else pointer = { x, y, vx: 0, vy: 0 }
    lastMove = now
  }
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' && !(e.buttons & 1)) return
    if (e.pointerType === 'mouse' || e.isPrimary) onMove(e.clientX, e.clientY, performance.now())
    active()
  }, { passive: true })
  addEventListener('pointerdown', (e) => { if (e.isPrimary) onMove(e.clientX, e.clientY, performance.now()); moved += 10; active() }, { passive: true })
  const lift = (e: PointerEvent) => { if (e.pointerType !== 'mouse') pointer = null }
  addEventListener('pointerup', lift, { passive: true })
  addEventListener('pointercancel', lift, { passive: true })
  document.documentElement.addEventListener('pointerleave', () => { pointer = null })
  let scrollTimer = 0
  addEventListener('scroll', () => {
    if (!flock.out) return // no flock to steer round the text: letting it out measures the page again
    moved += 10
    active()
    clearTimeout(scrollTimer)
    scrollTimer = window.setTimeout(() => { measure(); if (reduced && flock.out) landNow() }, 200)
  }, { passive: true })
  let resizeTimer = 0
  addEventListener('resize', () => {
    clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(() => { sizeCanvas(); measure(); if (reduced && flock.out) landNow(); else { moved += 10; active() } }, 150)
  })
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { readColours(); draw(performance.now()) })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake() })

  // ---------- the loop ----------
  let running = false, then = 0, landed = false, ringAt = -1, firstAt = -1
  const score = new FlockScore() // with the sound on, the flock plays (src/lib/sound.ts)
  function active() {
    lastActive = performance.now()
    if (!flock.out || reduced) return
    if (landed && moved > 6) { flock.takeOff(); landed = false; ringAt = -1 }
    wake()
  }
  function wake() {
    if (running || reduced || !flock.out) return
    running = true
    then = performance.now()
    requestAnimationFrame(frame)
  }
  function frame(now: number) {
    const dt = Math.min(1 / 30, (now - then) / 1000)
    then = now
    if (pointer && now - lastMove > 60) { const k = Math.exp(-dt * 6); pointer.vx *= k; pointer.vy *= k } // a still hand
    // rest: they land
    if (!landed && now - lastActive > (fine ? CURSORS.restFor : CURSORS.restForTouch) * 1000) {
      const { works, paper } = spots()
      flock.land(works, paper)
      landed = true
      moved = 0
    }
    const sharks = new Float32Array(sharkSpots.n * 2)
    for (let h = 0; h < sharkSpots.n; h++) { sharks[2 * h] = (sharkSpots.xy[2 * h] ?? 0) + scrollX; sharks[2 * h + 1] = (sharkSpots.xy[2 * h + 1] ?? 0) + scrollY }
    const before = flock.clickedAt
    const r = flock.step(dt, { pointer, view: view(), blocks, sharks })
    // the shark's bite: the cursors at its mouth are gone (a cursor is bigger than a fish's dot: 4 px more)
    let eaten = 0
    for (let h = 0; h < sharkSpots.n; h++) eaten += flock.eat((sharkSpots.mouth[3 * h] ?? 0) + scrollX, (sharkSpots.mouth[3 * h + 1] ?? 0) + scrollY, (sharkSpots.mouth[3 * h + 2] ?? 0) + 4)
    if (eaten && sound.on) emit({ k: 'chomp', pan: panAt((sharkSpots.mouth[0] ?? 0), innerWidth), level: 0.8 })
    if (eaten && !flock.out) dispatchEvent(new CustomEvent('flock-eaten')) // the Flock control turns off
    if (sound.on) for (const e of score.frame({ n: flock.n, st: flock.st, px: flock.px, vx: flock.vx, vy: flock.vy, onWork: flock.onWork, clickedAt: flock.clickedAt, left: scrollX, width: innerWidth }, dt)) emit(e)
    if (before < 0 && flock.clickedAt >= 0) ringAt = now
    draw(now)
    const ringing = ringAt >= 0 && now - ringAt < 800
    if (!flock.out) { running = false; ctx?.clearRect(0, 0, canvas.width, canvas.height); return }
    if (landed && r.flying === 0 && r.waiting === 0 && flock.clickedAt >= 0 && !ringing) { running = false; return } // still
    requestAnimationFrame(frame)
  }

  // ---------- drawing ----------
  const restAngle = Math.atan2(REST[1], REST[0])
  function arrow(p: Path2D, x: number, y: number, hx: number, hy: number, s: number) {
    const a = Math.atan2(hy, hx) - restAngle, c = Math.cos(a) * s, sn = Math.sin(a) * s
    ARROW.forEach(([u, v], k) => {
      const qx = x + u * c - v * sn, qy = y + u * sn + v * c
      if (k) p.lineTo(qx, qy)
      else p.moveTo(qx, qy)
    })
    p.closePath()
  }
  function draw(now: number) {
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    const sx = scrollX, sy = scrollY, { px, py, hx, hy, st, onWork, n } = flock
    const young = firstAt >= 0 ? (now - firstAt) / 1000 : Infinity
    const ring = ringAt >= 0 ? (now - ringAt) / 800 : 1
    const press = ring < 0.18 ? 0.84 : 1 // the click: each arrow dips as it presses
    const inks = new Path2D(), reds = new Path2D()
    for (let i = 0; i < n; i++) {
      const s = st[i]
      if (s === St.Gone || s === St.Waiting) continue
      const x = (px[i] ?? 0) - sx, y = (py[i] ?? 0) - sy
      if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue
      const red = (i < CURSORS.first && young < LINKS_FOR) || (s === St.Down && onWork[i] === 1)
      arrow(red ? reds : inks, x, y, hx[i] ?? REST[0], hy[i] ?? REST[1], size * (s === St.Down ? press : 1))
    }
    ctx.lineJoin = 'round'
    ctx.lineWidth = 1
    ctx.fillStyle = colours.paper
    ctx.fill(inks)
    ctx.fill(reds)
    ctx.strokeStyle = colours.ink
    ctx.stroke(inks)
    ctx.strokeStyle = colours.red
    ctx.lineWidth = 1.2
    ctx.stroke(reds)
    // your seven: fine lines from you to the first seven while they gather
    if (young < LINKS_FOR) {
      const a = Math.min(1, (LINKS_FOR - young) / 0.8)
      const ox = (pointer?.x ?? flock.from[0]) - sx, oy = (pointer?.y ?? flock.from[1]) - sy
      ctx.beginPath()
      for (let i = 0; i < Math.min(n, CURSORS.first); i++) {
        if (st[i] !== St.Flying && st[i] !== St.Landing) continue
        ctx.moveTo(ox, oy)
        ctx.lineTo((px[i] ?? 0) - sx, (py[i] ?? 0) - sy)
      }
      ctx.globalAlpha = 0.55 * a
      ctx.lineWidth = 0.5
      ctx.strokeStyle = colours.ink2
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    // all down: one click together, a dashed ring opening round each tip
    if (ring < 1) {
      const e = 1 - (1 - ring) ** 2
      ctx.beginPath()
      for (let i = 0; i < n; i++) {
        if (st[i] !== St.Down) continue
        const x = (px[i] ?? 0) - sx, y = (py[i] ?? 0) - sy
        if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue
        const r = 3 + 15 * e
        ctx.moveTo(x + r, y)
        ctx.arc(x, y, r, 0, Math.PI * 2)
      }
      ctx.globalAlpha = 0.6 * (1 - ring)
      ctx.setLineDash([3, 2])
      ctx.lineWidth = 0.6
      ctx.strokeStyle = colours.ink2
      ctx.stroke()
      ctx.setLineDash([])
      ctx.globalAlpha = 1
    }
  }

  /** Reduced motion: straight to the landed picture, drawn once. */
  function landNow() {
    const { works, paper } = spots()
    flock.land(works, paper)
    for (let i = 0; i < flock.n; i++) {
      if (flock.st[i] !== St.Landing && flock.st[i] !== St.Down) continue
      flock.px[i] = flock.tx[i] ?? 0; flock.py[i] = flock.ty[i] ?? 0
      flock.hx[i] = REST[0]; flock.hy[i] = REST[1]
      flock.st[i] = St.Down
    }
    landed = true
    draw(performance.now())
  }

  sizeCanvas()
  return {
    on(x, y, first) {
      sizeCanvas()
      measure()
      flock.release(x + scrollX, y + scrollY, first && !reduced)
      score.reset()
      firstAt = first && !reduced ? performance.now() : -1
      landed = false
      ringAt = -1
      lastActive = performance.now()
      if (reduced) landNow()
      else wake()
      return flock.n
    },
    off(x, y) {
      flock.recall(x + scrollX, y + scrollY)
      landed = false
      ringAt = -1
      firstAt = -1
      if (reduced) { for (let i = 0; i < flock.n; i++) flock.st[i] = St.Gone; ctx?.clearRect(0, 0, canvas.width, canvas.height); return }
      wake()
    },
    get out() { return flock.out },
  }
}
