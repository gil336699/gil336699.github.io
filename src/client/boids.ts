// The school behind About and Contact (agreed with Gil 16 Dec 2026; the arithmetic is src/lib/boids.ts, the board,
// four-reviewer QA and notes in local/qa-2026-12-16/boids). Loaded by main.ts once the page has drawn.
// - A canvas fixed to the window (the field's .field-bg, so print, forced colours and more contrast hide it alike)
//   draws the school inside the sheet's drawing space: fine red dots with short streaks that swell where the cursor
//   or the shark warms them (swell, src/lib/lens.ts), and one shark drawn as an ink outline with a dash-dot centre line.
// - The cursor pulls them round a quiet middle. A plain click on open paper, not on words, links or pictures, switches
//   it to a push and back: a dashed ring where you clicked shows which, and the note line's verb turns red for 2 s.
// - Nobody using the page, it goes still: the school eases down over STILL.ease and lands 60 s after the last input
//   (5 s after arriving if nobody has touched the page yet, WCAG 2.2.2), then no more frames. A mouse move, a scroll
//   or a resize wakes it.
// - The easter egg, as on the home page: a loop drawn on open paper (or a finger held still) opens a dashed compass
//   circle that calls the school in and shows each fish inside it and the 7 neighbours it keeps track of.
// - On a touch screen there is no cursor: a tap scatters them, the school is sized to the sheet, at most 30 steps a
//   second. With reduced motion it is drawn once, still. Forced colours or more contrast: plain paper.
import { BOIDS, FIN, Flock, PAD, SHARK, T, boidCount, mouth, sharkSize, type BoidsPage } from '../lib/boids'
import { STILL, stillAfter } from '../lib/current'
import { used } from './used'
import { EGG, loopCircle } from '../lib/egg'
import { bucket, swell } from '../lib/lens'
import { houseColour } from './lens'
import { lineBoxes } from './lines'
import { sharkSpots } from './sharks'
import { emit, sound } from './soundhook'
import { SchoolScore, degreeHz, panAt } from '../lib/sound'

const HB = 10 // heat steps a frame strokes
const AB = 6 // streak age steps
const L = BOIDS
// what a click on the page means already (the same list the home page's growth leaves alone): those keep their click
const OWN = 'a, button, input, select, textarea, summary, label, .plate, .card, .model-stage, .video-stage'
const TEXT = 'h1, h2, h3, p, li, dt, dd, td, th, time, figcaption' // judged line by line
const BLOCKS = 'figure, img, video, pre, .tblock, .card, .plate, .model-stage, .video-stage' // judged by their boxes

export function startBoids(main: HTMLElement, page: BoidsPage): void {
  // high contrast asks for plain paper, and no halo round the letters (as the field, QA 15 Dec 2026)
  if (matchMedia('(forced-colors: active), (prefers-contrast: more)').matches) return
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches

  const canvas = document.createElement('canvas')
  canvas.className = 'field-bg'
  canvas.setAttribute('aria-hidden', 'true')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  main.classList.add('has-field') // the field pages' paper halo round the words
  main.prepend(canvas) // first, and under everything

  // the house colours as hue, saturation and lightness, read again when the page turns dark or light
  let red = houseColour(main, '--red'), ink = houseColour(main, '--ink'), ink2 = houseColour(main, '--ink-2'), paper = houseColour(main, '--paper')
  let dark = matchMedia('(prefers-color-scheme: dark)').matches
  const hsl = ([h, s, l]: [number, number, number], a: number) => `hsl(${h.toFixed(0)} ${s.toFixed(0)}% ${l.toFixed(0)}% / ${a.toFixed(3)})`
  const sharkInk = (a: number) => hsl([ink[0], ink[1], dark ? Math.max(ink[2], 80) : Math.min(ink[2], 18)], a)

  // ---------- the paper: main's box and the words, read on resize only, so a frame never reads the layout ----------
  let W = 0, H = 0, dpr = 1
  const sheet = { left: 0, top: 0, right: 0, bottom: 0 } // page px
  let stripH = 0 // the title-block strip pinned at the top once the header scrolls away
  let blocks = new Float32Array(0) // the words and pictures, page px, a margin round each
  const box = { x0: 0, y0: 0, x1: 0, y1: 0 } // the drawing space in window px
  function size() {
    dpr = Math.min(2, devicePixelRatio || 1)
    W = innerWidth
    H = innerHeight
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    canvas.style.width = `${String(W)}px`
    canvas.style.height = `${String(H)}px`
  }
  function measure() {
    const r = main.getBoundingClientRect(), sx = scrollX, sy = scrollY
    Object.assign(sheet, { left: r.left + sx, top: r.top + sy, right: r.right + sx, bottom: r.bottom + sy })
    stripH = 0
    const b: number[] = []
    for (const el of main.querySelectorAll(BLOCKS)) {
      const q = el.getBoundingClientRect()
      if (q.width >= 4 && q.height >= 4) b.push(q.left + sx - 10, q.top + sy - 10, q.right + sx + 10, q.bottom + sy + 10)
    }
    for (const el of main.querySelectorAll(TEXT)) {
      if (el.closest(BLOCKS) || el.parentElement?.closest(TEXT)) continue // the outermost text only
      for (const q of lineBoxes(el)) b.push(q.left + sx - 6, q.top + sy - 6, q.right + sx + 6, q.bottom + sy + 6)
    }
    blocks = new Float32Array(b)
    bounds()
  }
  /** The drawing space in window px, from the cached box and the scroll. */
  function bounds() {
    const sx = scrollX, sy = scrollY, stripOn = document.documentElement.classList.contains('strip-on')
    if (stripOn && !stripH) stripH = document.querySelector<HTMLElement>('.tb-strip')?.offsetHeight ?? 0
    box.x0 = Math.max(0, sheet.left - sx) + PAD
    box.x1 = Math.min(W, sheet.right - sx) - PAD
    box.y0 = Math.max(stripOn ? stripH : 0, sheet.top - sy) + PAD
    box.y1 = Math.min(H, sheet.bottom - sy) - PAD
    if (box.x1 - box.x0 < 40) { box.x0 = 0; box.x1 = W }
    if (box.y1 - box.y0 < 40) { box.y1 = Math.min(H, box.y0 + 40); box.y0 = box.y1 - 40 }
    if (flock) flock.box = { ...box }
  }
  const small = () => !fine || W < 768
  const countNow = () => boidCount(page, (box.x1 - box.x0) * (box.y1 - box.y0), small())
  let flock: Flock | null = null
  const seed = () => { flock = new Flock(countNow(), box, L, Math.random, performance.now() / 1000 * 0.02) }

  // ---------- the note line, as the home page's: what it is, and what a click does ----------
  const note = document.createElement('p')
  note.className = 'field-note'
  const said = document.createTextNode('')
  const hint = document.createElement('span')
  hint.setAttribute('aria-hidden', 'true') // the flock is drawn for the eye only
  const verb = document.createElement('span')
  note.append(said, hint)
  ;(main.querySelector('h1 ~ p, p') ?? main).after(note)
  let flipped = false // each click on open paper switches the cursor between pulling and pushing
  let verbTimer = 0
  function noteSays(flash = false) {
    said.textContent = `Schooling fish: three rules each, 7 nearest neighbours, and ${L.hunters === 1 ? 'a shark' : 'sharks'}. `
    hint.textContent = ''
    if (reduced) return
    if (!fine) { hint.textContent = 'Tap open paper to scatter them.'; return }
    verb.textContent = flipped ? 'pull' : 'push'
    hint.append('Click open paper to ', verb, '.')
    verb.style.color = flash ? 'var(--red)' : ''
    clearTimeout(verbTimer)
    if (flash) verbTimer = window.setTimeout(() => { verb.style.color = '' }, 2000)
  }

  // ---------- drawing ----------
  let egg: { x: number; y: number; r: number; t: number } | null = null
  let trace: [number, number][] = []
  let traceFade = 0
  const rings: { x: number; y: number; t: number; push: boolean }[] = []
  function draw() {
    if (!ctx || !flock) return
    const f = flock, { n, px, py, heat, trX, trY, trW } = f
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    ctx.save()
    ctx.beginPath()
    ctx.rect(box.x0 - PAD + 2, box.y0 - PAD + 2, box.x1 - box.x0 + 2 * PAD - 4, box.y1 - box.y0 + 2 * PAD - 4)
    ctx.clip() // nothing past the sheet's drawing space
    const tails: Path2D[] = [], heads: Path2D[] = []
    const path = (a: Path2D[], k: number) => (a[k] ??= new Path2D())
    const every = Math.max(0.005, L.tail / T)
    for (let i = 0; i < n; i++) {
      const x = px[i] ?? 0, y = py[i] ?? 0
      if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue
      const hs = swell(heat[i] ?? 0, L.soft), hb = bucket(hs, HB)
      // the streak, the newest sample first, in age steps so it thins and fades
      let ax = x, ay = y
      for (let k = 0; k < T - 1; k++) {
        const age = (f.clock + k * every) / L.tail
        if (age >= 1) break
        const idx = ((trW - k + T) % T) * n + i, bx = trX[idx] ?? ax, by = trY[idx] ?? ay
        if (Math.abs(bx - ax) > 80 || Math.abs(by - ay) > 80) break
        const p = path(tails, hb * AB + Math.min(AB - 1, Math.floor(age * AB)))
        p.moveTo(ax, ay)
        p.lineTo(bx, by)
        ax = bx
        ay = by
      }
      const r = (L.dot / 2) * (1 + 0.5 * hs), p = path(heads, hb)
      p.moveTo(x + r, y)
      p.arc(x, y, r, 0, Math.PI * 2)
    }
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    const rest = dark ? Math.min(L.strength, L.rest * 1.19) : L.rest // the school was 35 % fainter on dark paper (UX)
    const alphaOf = (h: number) => rest + (L.strength - rest) * h
    const widthOf = (h: number) => L.base + (L.peak - L.base) * h
    tails.forEach((p, k) => {
      const ab = k % AB, h = (k - ab) / AB / (HB - 1), a = (ab + 0.5) / AB
      ctx.lineWidth = Math.max(widthOf(h), L.dot * 0.7) * (1 - 0.75 * a)
      ctx.strokeStyle = hsl(red, alphaOf(h) * (1 - a) ** 1.3 * 0.85)
      ctx.stroke(p)
    })
    heads.forEach((p, hb) => {
      ctx.fillStyle = hsl(red, Math.min(1, alphaOf(hb / (HB - 1)) * 1.15))
      ctx.fill(p)
    })
    drawShark(f)
    drawRings()
    drawEgg(f)
    ctx.restore()
  }
  function drawShark(f: Flock) {
    if (!ctx) return
    const Hn = f.hunt, Ls = sharkSize(small()), lw = Math.max(1, L.base * 2.5) // the outline: 2.5 × the thin lines
    for (let h = 0; h < Hn.n; h++) {
      const x = Hn.x[h] ?? 0, y = Hn.y[h] ?? 0, ux = Hn.hx[h] ?? 1, uy = Hn.hy[h] ?? 0, ph = Hn.phase[h] ?? 0
      // the body swings more toward the tail, a wave running back along it
      const at = (u: number, v: number): [number, number] => {
        const back = 0.5 - u, b = 0.11 * back * back * Math.sin(ph - 5 * back)
        return [x + ux * Ls * u - uy * Ls * (v + b), y + uy * Ls * u + ux * Ls * (v + b)]
      }
      const line = (pts: readonly (readonly [number, number])[], mirror: boolean) => {
        const p = new Path2D()
        pts.forEach(([u, v], k) => { const [qx, qy] = at(u, v); if (k) p.lineTo(qx, qy); else p.moveTo(qx, qy) })
        if (mirror) for (let k = pts.length - 2; k > 0; k--) { const [u = 0, v = 0] = pts[k] ?? []; const [qx, qy] = at(u, -v); p.lineTo(qx, qy) }
        p.closePath()
        return p
      }
      const body = line(SHARK, true)
      const fa = (Hn.fade[h] ?? 1) * (dark ? 0.75 : 1) // lighter on dark paper, faint over words
      ctx.fillStyle = hsl(paper, 0.94 * Math.min(1, fa + 0.2)) // paper inside, so the school passes under it
      ctx.fill(body)
      ctx.lineJoin = 'round'
      ctx.lineWidth = lw
      ctx.strokeStyle = sharkInk(0.7 * fa)
      ctx.stroke(body)
      // a dash-dot centre line, as a drawing marks an axis
      const spine = new Path2D()
      for (let k = 0; k <= 10; k++) { const [qx, qy] = at(0.44 - k * 0.088, 0); if (k) spine.lineTo(qx, qy); else spine.moveTo(qx, qy) }
      ctx.setLineDash([5, 2, 1, 2])
      ctx.lineWidth = 0.4
      ctx.strokeStyle = sharkInk(0.45 * fa)
      ctx.stroke(spine)
      ctx.setLineDash([])
      ctx.lineWidth = 0.5
      ctx.strokeStyle = sharkInk(0.5 * fa)
      ctx.stroke(line(FIN, false))
    }
  }
  /** The switch, shown once where you clicked: a dashed ring, drawn like the egg's compass circle, that opens out for a
   *  push and closes in for a pull, then fades. */
  function drawRings() {
    if (!ctx) return
    const now = performance.now()
    for (let k = rings.length - 1; k >= 0; k--) {
      const g = rings[k]
      if (!g) continue
      const a = (now - g.t) / 700
      if (a >= 1) { rings.splice(k, 1); continue }
      const e = 1 - (1 - a) ** 2, r = g.push ? 12 + 60 * e : 72 - 60 * e
      ctx.strokeStyle = hsl(ink2, 0.55 * (1 - a))
      ctx.lineWidth = 0.5
      ctx.setLineDash([4, 3])
      ctx.beginPath()
      ctx.arc(g.x, g.y, r, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
      cross(g.x, g.y)
    }
  }
  function cross(x: number, y: number) {
    if (!ctx) return
    ctx.beginPath()
    ctx.moveTo(x - 5, y)
    ctx.lineTo(x + 5, y)
    ctx.moveTo(x, y - 5)
    ctx.lineTo(x, y + 5)
    ctx.stroke()
  }
  /** The egg: the loop's trace, then a dashed compass circle with each fish inside it linked to its 7 neighbours. */
  function drawEgg(f: Flock) {
    if (!ctx) return
    const now = performance.now()
    if (trace.length > 1) {
      const a = traceFade ? Math.max(0, 1 - (now - traceFade) / 400) : 1
      if (a <= 0) trace = []
      else {
        ctx.beginPath()
        trace.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
        ctx.lineWidth = 0.5
        ctx.strokeStyle = hsl(ink2, 0.55 * a)
        ctx.stroke()
      }
    }
    if (!egg) return
    const t = now - egg.t, total = EGG.appear + EGG.hold + EGG.fade
    if (t > total) { egg = null; noteSays(); return }
    const a = t < EGG.appear ? t / EGG.appear : t < EGG.appear + EGG.hold ? 1 : 1 - (t - EGG.appear - EGG.hold) / EGG.fade
    const { x, y, r } = egg
    ctx.strokeStyle = hsl(ink2, 0.36 * a)
    ctx.lineWidth = 0.5
    ctx.setLineDash([4, 3])
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])
    cross(x, y)
    const links = new Path2D(), r2 = r * r, K = f.nb.length / f.n
    for (let i = 0; i < f.n; i++) {
      const ix = f.px[i] ?? 0, iy = f.py[i] ?? 0
      if ((ix - x) ** 2 + (iy - y) ** 2 > r2) continue
      for (let m = 0; m < (f.nbc[i] ?? 0); m++) {
        const j = f.nb[i * K + m] ?? 0
        links.moveTo(ix, iy)
        links.lineTo(f.px[j] ?? ix, f.py[j] ?? iy)
      }
    }
    ctx.save()
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.clip()
    ctx.lineWidth = 0.4
    ctx.strokeStyle = hsl(ink2, 0.34 * a)
    ctx.stroke(links)
    ctx.restore()
  }
  function startEgg(x: number, y: number, r: number) {
    egg = { x, y, r, t: performance.now() }
    flock?.nudge(x, y, false) // the fish in reach turn in at once
    said.textContent = 'Inside the circle: each fish and the 7 neighbours it keeps track of. '
    lastInput = performance.now()
    wake()
  }

  // ---------- the loop: at most about 60 steps a second (30 on touch), none once still ----------
  let running = false
  let then = 0
  let lastInput = performance.now()
  let land = 0
  let stillFor = 0
  let pointer: [number, number] | null = null
  const score = new SchoolScore()
  function frame(now: number) {
    if (!flock) { running = false; return }
    if (now - then < (fine ? 14 : 30)) { requestAnimationFrame(frame); return }
    const dt = Math.min(1 / 30, (now - then) / 1000)
    then = now
    // settle as the field pages do: ease over the last STILL.ease, still 60 s after the last input (5 s on arrival)
    const settling = now - lastInput > stillAfter(used.yes) - STILL.ease
    land = settling ? Math.min(1, land + dt / (STILL.ease / 1000)) : Math.max(0, land - dt / 0.4)
    bounds()
    // while the egg's circle is open it is the pull's middle, so the school swims in and its links fill the circle
    const open = egg && now - egg.t < EGG.appear + EGG.hold
    const at: [number, number] | null = open && egg ? [egg.x, egg.y] : pointer
    flock.hunt.size = sharkSize(small())
    const fastest = flock.step(dt, { pointer: at, push: open ? false : flipped, land, settling, blocks, scroll: [scrollX, scrollY], t: (now / 1000) * 0.02 })
    // where the shark is, for the cursor flock (src/client/cursorflock.ts), which scatters from it too
    sharkSpots.n = Math.min(4, flock.hunt.n)
    for (let h = 0; h < sharkSpots.n; h++) {
      const H = flock.hunt, x = H.x[h] ?? 0, y = H.y[h] ?? 0
      sharkSpots.xy[2 * h] = x; sharkSpots.xy[2 * h + 1] = y
      sharkSpots.mouth.set(mouth(x, y, H.hx[h] ?? 1, H.hy[h] ?? 0, H.size, L), 3 * h)
    }
    if (sound.on) {
      const H = flock.hunt
      const shark = H.n ? { x: H.x[0] ?? 0, y: H.y[0] ?? 0, vx: H.vx[0] ?? 0, vy: H.vy[0] ?? 0 } : null
      for (const e of score.frame({ n: flock.n, px: flock.px, py: flock.py, vx: flock.vx, vy: flock.vy, shark, speed: L.speed, sharkSpeed: L.speed * L.hunterSpeed, pointer: at, width: innerWidth, bites: flock.bites }, dt)) emit(e)
    }
    draw()
    stillFor = land >= 1 && fastest < 2 ? stillFor + dt : 0
    if (stillFor > L.tail + 0.3 && !rings.length && !egg && !trace.length) { running = false; return }
    requestAnimationFrame(frame)
  }
  function wake() {
    stillFor = 0
    if (reduced) { bounds(); draw(); return } // drawn once, still
    if (running) return
    running = true
    then = performance.now()
    requestAnimationFrame(frame)
  }
  const stir = () => { lastInput = performance.now(); wake() }

  // ---------- input ----------
  const inSheet = (x: number, y: number) => x >= box.x0 - PAD && x <= box.x1 + PAD && y >= box.y0 - PAD && y <= box.y1 + PAD
  /** Open paper: in main, not on a control or a picture, and not on a line of text (6 px round it). */
  function paperAt(e: MouseEvent): boolean {
    if (!(e.target instanceof Node) || !main.contains(e.target) || !inSheet(e.clientX, e.clientY)) return false
    const el = e.target instanceof Element ? e.target : e.target.parentElement
    if (el?.closest(OWN)) return false
    const t = el?.closest(TEXT)
    return !t || !lineBoxes(t).some((q) => e.clientX >= q.left - 6 && e.clientX <= q.right + 6 && e.clientY >= q.top - 6 && e.clientY <= q.bottom + 6)
  }
  let downAt: [number, number] = [0, 0]
  let holdTimer = 0
  // the click that ends a drawn loop or a long press is neither a switch nor a scatter (as on the home page)
  let pressed = false
  let swallowUntil = 0
  if (!reduced) {
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) >= EGG.still) clearTimeout(holdTimer)
      if (trace.length && !traceFade && e.buttons & 1) trace.push([e.clientX, e.clientY])
      if (e.pointerType === 'mouse' && fine) pointer = inSheet(e.clientX, e.clientY) ? [e.clientX, e.clientY] : null
      stir()
    })
    addEventListener('pointerdown', (e) => {
      downAt = [e.clientX, e.clientY]
      if (paperAt(e)) {
        if (e.pointerType === 'mouse' && e.button === 0) { trace = [[e.clientX, e.clientY]]; traceFade = 0 }
        else if (e.pointerType !== 'mouse') {
          clearTimeout(holdTimer)
          const [x0, y0] = downAt
          holdTimer = window.setTimeout(() => {
            if (Math.hypot(downAt[0] - x0, downAt[1] - y0) < EGG.still) { startEgg(x0, y0, EGG.radius); pressed = true }
          }, EGG.holdMs)
        }
      }
      if (e.pointerType !== 'mouse' && fine) pointer = inSheet(e.clientX, e.clientY) ? [e.clientX, e.clientY] : null // a pen
      stir()
    })
    const up = (e: PointerEvent) => {
      clearTimeout(holdTimer)
      let drawn = 0
      for (let k = 1; k < trace.length; k++) drawn += Math.hypot((trace[k]?.[0] ?? 0) - (trace[k - 1]?.[0] ?? 0), (trace[k]?.[1] ?? 0) - (trace[k - 1]?.[1] ?? 0))
      if (pressed || (!traceFade && drawn > 8)) swallowUntil = performance.now() + EGG.swallowMs
      pressed = false
      if (trace.length && !traceFade) {
        const c = trace.length > 1 ? loopCircle(trace) : null
        if (c) startEgg(c[0], c[1], c[2])
        traceFade = performance.now()
        if (trace.length < 3) trace = []
      }
      if (e.pointerType !== 'mouse') pointer = null
      stir()
    }
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    document.documentElement.addEventListener('pointerleave', () => { pointer = null; wake() })
    addEventListener('click', (e) => {
      if (performance.now() < swallowUntil) return
      if (!flock || !paperAt(e)) return
      // a drag, a selection or a double click is not a switch
      if (e.detail > 1 || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5 || String(getSelection() ?? '') !== '') return
      if (fine) flipped = !flipped
      const push = !fine || flipped // on a touch screen a tap only scatters them
      rings.push({ x: e.clientX, y: e.clientY, t: performance.now(), push })
      flock.nudge(e.clientX, e.clientY, push)
      // with the sound on: a pull rings low, a push high, and the fish nearby shake as they turn
      const pan = panAt(e.clientX, innerWidth)
      emit({ k: 'pluck', f: degreeHz(push ? 7 : 0), pan, level: 0.6 })
      for (let k = 0; k < 4; k++) emit({ k: 'shake', pan, level: 0.4 - k * 0.06 })
      noteSays(true)
      stir()
    })
  }
  let lastY = scrollY
  addEventListener('scroll', () => {
    if (!reduced) flock?.shift(scrollY - lastY) // the page carries the school a little as it scrolls under it
    lastY = scrollY
    stir()
  }, { passive: true })
  // a new size: the paper and the words are read again; a much bigger or smaller sheet gets a new school
  let timer = 0
  const resized = () => {
    size()
    measure()
    if (flock && Math.abs(countNow() - flock.n) > flock.n * 0.2) seed()
    stir()
  }
  addEventListener('resize', () => { clearTimeout(timer); timer = window.setTimeout(resized, 150) })
  new ResizeObserver(() => { clearTimeout(timer); timer = window.setTimeout(resized, 300) }).observe(main)
  void document.fonts?.ready.then(() => { measure(); wake() }) // the words' lines move once the fonts are in
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    dark = e.matches
    red = houseColour(main, '--red')
    ink = houseColour(main, '--ink')
    ink2 = houseColour(main, '--ink-2')
    paper = houseColour(main, '--paper')
    wake()
  })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake() })

  size()
  measure()
  seed()
  noteSays()
  stir()
}
