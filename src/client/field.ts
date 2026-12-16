// The field behind the pages without art (agreed with Gil 15 Dec 2026; the rules and arithmetic are in
// src/lib/field.ts). Loaded by main.ts on About, Journal, Tools and Contact once the page has drawn.
// - A canvas fixed to the window, under the words like the home page's growth, draws the seeds near the window:
//   streamlets on the reading pages, wing hairs on Tools and Contact. Thin red lines swell under the cursor with the
//   home page's curve (swell, src/lib/lens.ts), each seed in its own slightly different red.
// - The current drifts: 60 frames a second while the cursor stirs it, 20 once only the current moves, and none in a
//   hidden tab. On a touch screen there is no cursor: it only drifts, at 10 frames a second.
// - Nobody using the page, it goes still: 5 s after the last mouse move, scroll or resize the current has eased to a
//   stop (STILL in src/lib/field.ts), and once the lines settle no more frames are asked for. A move or scroll wakes it.
// - With reduced motion it is drawn once, still, and the cursor leaves it alone. Without scripts the page is plain,
//   and so it is with forced colours or more contrast.
import { LOOKS, STILL, SeedField, driftSpeed, type Look } from '../lib/field'
import { bucket, swell } from '../lib/lens'
import { houseRed } from './lens'

const TINTS = 8
const WIDTHS = 24 // swell steps a frame strokes
// the home page's line tints (fieldTint in src/lib/growth.ts): the house red turned a few degrees, lighter or darker
const HUES = [0, 10, -8, 16, -14, 5, -4, 13]
const LIGHTS = [0, 4, -3, 6, -5, 2, 7, -2]
const BAND = 300 // px above and below the window whose seeds are worked

export function startField(main: HTMLElement, name: Look): void {
  // high contrast asks for plain paper, and no halo round the letters (QA, 15 Dec 2026)
  if (matchMedia('(forced-colors: active), (prefers-contrast: more)').matches) return
  const look = LOOKS[name]
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches
  const drift = !reduced && look.breathe > 0
  const restMs = fine ? 50 : 100 // the frame gap while only the current moves

  const canvas = document.createElement('canvas')
  canvas.className = 'field-bg'
  canvas.setAttribute('aria-hidden', 'true')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  main.classList.add('has-field')
  main.prepend(canvas) // first, and under everything
  let red = houseRed(main)

  // where the paper sits in the page, kept from layout and scroll events so a frame never reads the layout
  const geo = { left: 0, top: 0, w: 0, h: 0 }
  let sx = scrollX, sy = scrollY
  let field: SeedField | null = null
  let win: [number, number] | null = null // the pointer, in window px
  let last: [number, number] | null = null // the pointer, in paper px, at the last step
  let size = ''

  function layout() {
    const r = main.getBoundingClientRect()
    sx = scrollX
    sy = scrollY
    Object.assign(geo, { left: r.left + sx, top: r.top + sy, w: r.width, h: r.height })
    size = `${String(Math.round(r.width))}x${String(Math.round(r.height))}`
    field = geo.w > 0 && geo.h > 0 ? new SeedField(geo.w, geo.h, look) : null
    last = null
    fit()
  }
  function fit() {
    const dpr = Math.min(2, devicePixelRatio || 1)
    canvas.width = Math.round(innerWidth * dpr)
    canvas.height = Math.round(innerHeight * dpr)
    canvas.style.width = `${String(innerWidth)}px`
    canvas.style.height = `${String(innerHeight)}px`
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
    dirty = true
  }
  /** Works the seeds near the window. */
  const band = () => field?.band(sy - geo.top - BAND, sy - geo.top + innerHeight + BAND)

  // an arrowhead: two short strokes back from the tip, about 28 degrees either side
  const C = Math.cos(0.5), S = Math.sin(0.5)
  function head(p: Path2D, tx: number, ty: number, ux: number, uy: number, L: number) {
    p.moveTo(tx - L * (ux * C - uy * S), ty - L * (uy * C + ux * S))
    p.lineTo(tx, ty)
    p.lineTo(tx - L * (ux * C + uy * S), ty - L * (uy * C - ux * S))
  }

  function draw() {
    if (!ctx) return
    ctx.clearRect(0, 0, innerWidth, innerHeight)
    if (!field) return
    const { pts, q, heat, tint, n, del } = field
    const ox = geo.left - sx, oy = geo.top - sy // the paper's corner in the window
    const x0 = -ox - 40, x1 = -ox + innerWidth + 40
    const [lo, hi] = field.range(-oy - 40, -oy + innerHeight + 40)
    const paths = new Map<number, Path2D>()
    const pathFor = (h: number, t: number) => {
      const key = bucket(swell(h, look.soft), WIDTHS) * TINTS + t
      let p = paths.get(key)
      if (!p) paths.set(key, (p = new Path2D()))
      return p
    }
    const sp = look.spacing
    if (name === 'hair') {
      // a wing hair: from the cell's middle out along its polarity, longer where it is stronger or warmer
      for (let i = lo; i < hi; i++) {
        const x = pts[2 * i] ?? 0
        if (x < x0 || x > x1) continue
        const vx = q[2 * i] ?? 0, vy = q[2 * i + 1] ?? 0, l = Math.hypot(vx, vy)
        if (l < 0.02) continue
        const h = heat[i] ?? 0, st = Math.min(1, l), ux = vx / l, uy = vy / l
        const L = sp * look.size * (0.45 + 0.55 * st) * (1 + 0.35 * swell(h, look.soft))
        const px = x + ox, py = (pts[2 * i + 1] ?? 0) + oy
        const p = pathFor(h, tint[i] ?? 0)
        p.moveTo(px - ux * L * 0.15, py - uy * L * 0.15)
        p.lineTo(px + ux * L * 0.85, py + uy * L * 0.85)
      }
    } else {
      // short streamlines through the field from every other seed, each ending in an arrowhead
      const stepLen = sp * 0.3, steps = Math.max(2, Math.round((look.size * sp) / stepLen))
      let hint = lo
      for (let i = lo - (lo % 2); i < hi; i += 2) {
        let x = pts[2 * i] ?? 0, y = pts[2 * i + 1] ?? 0
        if (x < x0 || x > x1) continue
        let vx = q[2 * i] ?? 0, vy = q[2 * i + 1] ?? 0, l = Math.hypot(vx, vy)
        if (l < 0.02) continue
        let ux = vx / l, uy = vy / l
        const h = heat[i] ?? 0, st = Math.min(1, l)
        const len = stepLen * (0.5 + 0.5 * st) * (1 + 0.35 * swell(h, look.soft))
        const p = pathFor(h, tint[i] ?? 0)
        p.moveTo(x + ox, y + oy)
        hint = i
        for (let k = 0; k < steps; k++) {
          const j = del.find(x, y, hint)
          hint = j
          if (j < n) {
            vx = q[2 * j] ?? 0
            vy = q[2 * j + 1] ?? 0
            l = Math.hypot(vx, vy) || 1
            ux = 0.5 * ux + 0.5 * (vx / l)
            uy = 0.5 * uy + 0.5 * (vy / l)
            const m = Math.hypot(ux, uy) || 1
            ux /= m
            uy /= m
          }
          x += ux * len
          y += uy * len
          p.lineTo(x + ox, y + oy)
        }
        head(p, x + ox, y + oy, ux, uy, Math.min(sp * 0.35, len * 1.4))
      }
    }
    const [hue, sat, light] = red
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    for (const [key, p] of paths) {
      const h = Math.floor(key / TINTS) / (WIDTHS - 1), t = key % TINTS
      ctx.lineWidth = look.base + (look.peak - look.base) * h
      const alpha = look.rest + (look.strength - look.rest) * h
      ctx.strokeStyle = `hsl(${(hue + (HUES[t] ?? 0)).toFixed(0)} ${sat.toFixed(0)}% ${(light + (LIGHTS[t] ?? 0)).toFixed(0)}% / ${alpha.toFixed(3)})`
      ctx.stroke(p)
    }
  }

  // the loop: a step when the field moves, a draw when anything changed (a scroll draws every frame, so the lines
  // never lag the words)
  let running = false
  let lastStep = 0
  let lastInput = 0
  let stirred = 0
  let calmFor = 0
  let dirty = true
  function frame(now: number) {
    running = false
    if (reduced) {
      band()
      draw()
      return
    }
    const idle = now - lastInput
    const speed = drift ? driftSpeed(idle) : 0
    const quiet = stirred < 1 && idle > 1500
    if (field && (!quiet || now - lastStep >= restMs)) {
      const dt = Math.min(0.06, (now - lastStep) / 1000)
      lastStep = now
      band()
      const at: [number, number] | null = win ? [win[0] - (geo.left - sx), win[1] - (geo.top - sy)] : null
      const r = field.step(dt, at, last, speed)
      last = at
      stirred = r.stirred
      calmFor = r.busy < 1 ? calmFor + dt : 0
      dirty = true
    }
    if (dirty) {
      draw()
      dirty = false
    }
    // on while the current moves or the lines still turn toward it; a second after it stops, still whatever is left
    if (speed > 0 || (calmFor < 1.5 && idle < STILL.after + 1000)) wake()
  }
  function wake() {
    if (running) return
    running = true
    requestAnimationFrame(frame)
  }
  const stir = () => {
    lastInput = performance.now()
    calmFor = 0
    wake()
  }

  // a scroll or a resize is someone using the page: the current wakes, as for a mouse move
  addEventListener('scroll', () => {
    sx = scrollX
    sy = scrollY
    dirty = true
    stir()
  }, { passive: true })
  addEventListener('resize', () => {
    fit()
    stir()
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      lastStep = performance.now() // no jump after a nap
      wake()
    }
  })
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    red = houseRed(main)
    dirty = true
    wake()
  })
  if (fine && !reduced) {
    // the paper slides under a resting pointer as the page scrolls, so a scroll stirs it too
    main.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return
      win = [e.clientX, e.clientY]
      stir()
    })
    main.addEventListener('pointerleave', () => {
      win = null
      stir()
    })
  }

  // a new size moves the paper, so the seeds start again
  let timer = 0
  new ResizeObserver(() => {
    const r = main.getBoundingClientRect()
    if (`${String(Math.round(r.width))}x${String(Math.round(r.height))}` === size) return
    clearTimeout(timer)
    timer = window.setTimeout(() => {
      layout()
      stir()
    }, 300)
  }).observe(main)

  layout()
  lastStep = performance.now()
  stir()
}
