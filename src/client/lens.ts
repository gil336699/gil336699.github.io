// The cursor's field on the home page's growth: lines thicken and change colour where the pointer passes, then cool
// back to thin (rules and arithmetic in src/lib/lens.ts). A canvas fixed to the window, under the words like the
// growth's SVG, redraws only the line pieces in warm cells, so each frame costs what the warm patch holds.
import type { Strand } from '../../vendor/line-growth/src/growth/engine'
import { CELL, HeatField, LENS, bucket, lensHue, segmentGrid, swell, type LensSettings } from '../lib/lens'

const WIDTHS = 32 // swell steps a frame strokes: fine enough that no step shows (12 showed half-pixel steps)
const TONES = 24 // hue steps, in the looks whose hue follows the tone

export interface Lens {
  /** The pointer, in window px, or null when it leaves the paper. */
  point(at: [number, number] | null): void
  /** A ring of heat from a click, in window px. */
  ripple(x: number, y: number): void
  /** The canvas's paper changed size (a new layout). */
  reset(): void
}

/** The house red as hue, saturation and lightness, read from the page so dark mode gets its own red. */
export function houseRed(main: HTMLElement): [number, number, number] {
  return houseColour(main, '--red')
}
/** A house colour (--red, --ink, --ink-2, --paper) as hue, saturation and lightness, read from the page. */
export function houseColour(main: HTMLElement, name: string): [number, number, number] {
  const probe = document.createElement('span')
  probe.style.color = `var(${name})`
  main.append(probe)
  const m = getComputedStyle(probe).color.match(/[\d.]+/g)?.map(Number) ?? [179, 38, 30]
  probe.remove()
  const [r = 179, g = 38, b = 30] = m.map((v) => v / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min
  if (d === 0) return [0, 0, l * 100]
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [(h * 60 + 360) % 360, s * 100, l * 100]
}

export function startLens(main: HTMLElement, svg: SVGSVGElement, strands: () => readonly Strand[], version: () => number): Lens {
  const settings: LensSettings = { ...LENS }
  const canvas = document.createElement('canvas')
  canvas.className = 'grow-lens'
  canvas.setAttribute('aria-hidden', 'true')
  svg.after(canvas) // over the thin lines, under everything else
  const ctx = canvas.getContext('2d')
  let field: HeatField | null = null
  let grid: ReturnType<typeof segmentGrid> | null = null
  let built = -1
  let builtAt = 0
  let builtLens = new Int32Array() // each line's node count when the grid was built: a changed one is scanned whole
  // where the paper sits in the page, measured only now and then: reading the layout every frame made the browser
  // finish the SVG's pending work early, mid-frame (15 Dec 2026, a stutter while hovering)
  const geo = { left: 0, top: 0, width: 0, height: 0, at: -1e9 }
  let sx = scrollX, sy = scrollY
  addEventListener('scroll', () => { sx = scrollX; sy = scrollY }, { passive: true })
  function measure(now: number) {
    const r = main.getBoundingClientRect()
    sx = scrollX
    sy = scrollY
    Object.assign(geo, { left: r.left + sx, top: r.top + sy, width: r.width, height: r.height, at: now })
  }
  let box: [number, number, number, number] | null = null // the patch drawn last frame, in window px
  let sig = '' // what the last drawn frame was made from: an unchanged one is not drawn again
  let stamp = 0 // bumped when the settings change
  let pointer: [number, number] | null = null
  let last: { x: number; y: number; t: number } | null = null
  let speed = 0
  const rings: { x: number; y: number; t0: number }[] = []
  let running = false
  let then = 0
  let red = houseRed(main)
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { red = houseRed(main) })

  const apply = () => main.style.setProperty('--grow-w', String(settings.base))
  apply()
  // a board can try other settings by writing them, as JSON, to the page's data-fx (local/qa-2026-12-15/fx)
  new MutationObserver(() => {
    try {
      Object.assign(settings, JSON.parse(main.dataset.fx ?? '{}') as Partial<LensSettings>)
    } catch { /* not JSON: keep the settings */ }
    apply()
    stamp++
    wake()
  }).observe(main, { attributes: true, attributeFilter: ['data-fx'] })

  function size() {
    const dpr = Math.min(2, devicePixelRatio || 1)
    canvas.width = Math.round(innerWidth * dpr)
    canvas.height = Math.round(innerHeight * dpr)
    canvas.style.width = `${String(innerWidth)}px`
    canvas.style.height = `${String(innerHeight)}px`
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  size()
  addEventListener('resize', () => {
    size()
    box = null
    sig = ''
    geo.at = -1e9
  })

  function paper(): HeatField {
    const cols = Math.ceil(geo.width / CELL), rows = Math.ceil(geo.height / CELL)
    if (!field || field.cols !== cols || field.rows !== rows) {
      field = new HeatField(cols, rows)
      grid = null
    }
    return field
  }

  let sameFor = 0 // frames in a row that drew nothing new
  let resting = 0
  function wake() {
    sameFor = 0
    if (resting) {
      clearTimeout(resting)
      resting = 0
      requestAnimationFrame(frame)
      return
    }
    if (running) return
    running = true
    then = performance.now()
    requestAnimationFrame(frame)
  }

  function frame(now: number) {
    const dt = Math.min(0.1, (now - then) / 1000)
    then = now
    if (now - geo.at > 1000) measure(now) // once a second at most
    const f = paper()
    const ox = geo.left - sx, oy = geo.top - sy // the paper's corner in the window
    f.cool(dt, settings.trail)
    if (settings.on && pointer) {
      const x = pointer[0] - ox, y = pointer[1] - oy
      if (last) speed = speed * 0.8 + 0.2 * (Math.hypot(x - last.x, y - last.y) / Math.max(dt, 1 / 240))
      const moved = !last || Math.hypot(x - last.x, y - last.y) > 0.5
      last = { x, y, t: now }
      if (moved || settings.rest) {
        const tone = settings.colour === 'rainbow' ? (now / 4000) % 1 : settings.colour === 'speed' ? Math.min(1, speed / 2000) : 0
        f.deposit(x, y, settings.reach, tone)
      }
    } else {
      last = null
      speed = 0
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const ring = rings[i]
      if (!ring) continue
      const r = ((now - ring.t0) / 1000) * 520
      if (r > 720) rings.splice(i, 1)
      else f.ring(ring.x, ring.y, r, 22, 1 - r / 720, settings.colour === 'rainbow' ? (r / 720) % 1 : 0.5)
    }
    // the line pieces by cell, rebuilt when the lines change, at most every 150 ms (they move a few px in that time)
    const v = version()
    const lines = strands()
    if (f.active.length && (!grid || builtLens.length !== lines.length || (v !== built && now - builtAt > 150))) {
      grid = segmentGrid(lines, f.cols, f.rows)
      builtLens = Int32Array.from(lines, (l) => l.points.length)
      built = v
      builtAt = now
    }
    // draw only if something changed: the heat, the lines, the scroll or the settings
    let heat = 0
    for (const k of f.active) heat += f.heat[k] ?? 0
    const next = `${heat.toFixed(2)} ${String(v)} ${ox.toFixed(1)} ${oy.toFixed(1)} ${String(stamp)} ${String(rings.length)}`
    if (next !== sig) {
      sig = next
      sameFor = 0
      draw(f, ox, oy, lines)
    } else sameFor++
    if (!f.active.length && !pointer && !rings.length) running = false
    // a mouse left resting on the paper: once the picture has stopped changing, look a few times a second, not sixty;
    // the next move looks at once (QA, 26 Dec 2026)
    else if (sameFor > 30) resting = window.setTimeout(() => { resting = 0; requestAnimationFrame(frame) }, 200)
    else requestAnimationFrame(frame)
  }

  function draw(f: HeatField, ox: number, oy: number, lines: readonly Strand[]) {
    if (!ctx) return
    // clear only last frame's patch, not the whole window
    if (box) ctx.clearRect(box[0], box[1], box[2] - box[0], box[3] - box[1])
    box = null
    if (!grid || !f.active.length) return
    const r0 = Math.floor(-oy / CELL) - 1, r1 = Math.ceil((innerHeight - oy) / CELL) + 1
    const hueSteps = settings.colour === 'rainbow' || settings.colour === 'speed'
    const paths = new Map<number, Path2D>()
    let x0 = Infinity, y0 = Infinity, x9 = -Infinity, y9 = -Infinity
    const piece = (s: Strand, i: number, n: number, tb: number) => {
      const j = (i + 1) % n
      const x1 = s.points[2 * i] ?? 0, y1 = s.points[2 * i + 1] ?? 0, x2 = s.points[2 * j] ?? 0, y2 = s.points[2 * j + 1] ?? 0
      const h = swell(f.sample((x1 + x2) / 2, (y1 + y2) / 2), settings.soft)
      if (h < 0.5 / (WIDTHS - 1)) return // would draw at the thin lines' own width: the SVG already does
      const key = bucket(h, WIDTHS) * TONES + tb
      let p = paths.get(key)
      if (!p) paths.set(key, (p = new Path2D()))
      p.moveTo(x1 + ox, y1 + oy)
      p.lineTo(x2 + ox, y2 + oy)
      x0 = Math.min(x0, x1, x2); x9 = Math.max(x9, x1, x2); y0 = Math.min(y0, y1, y2); y9 = Math.max(y9, y1, y2)
    }
    // a line that gained or lost nodes since the grid was built has new node numbers: its filed pieces would land in
    // the wrong places for a few frames, so it is scanned whole instead (it is near the pointer, where lines regrow)
    const whole = new Set<number>()
    for (const k of f.active) {
      const row = Math.floor(k / f.cols)
      if (row < r0 || row > r1) continue
      const tb = hueSteps ? bucket(f.tone[k] ?? 0, TONES) : 0
      for (let e = grid.start[k] ?? 0; e < (grid.start[k + 1] ?? 0); e++) {
        const si = grid.segs[2 * e] ?? -1
        const s = lines[si]
        if (!s) continue
        if (s.points.length !== builtLens[si]) {
          whole.add(si)
          continue
        }
        piece(s, grid.segs[2 * e + 1] ?? 0, s.points.length / 2, tb)
      }
    }
    for (const si of whole) {
      const s = lines[si]
      if (!s) continue
      const n = s.points.length / 2
      for (let i = 0; i < (s.closed ? n : n - 1); i++) {
        const k = Math.floor((s.points[2 * i + 1] ?? 0) / CELL) * f.cols + Math.floor((s.points[2 * i] ?? 0) / CELL)
        if (k < 0 || k >= f.heat.length || !(f.heat[k] ?? 0)) continue
        piece(s, i, n, hueSteps ? bucket(f.tone[k] ?? 0, TONES) : 0)
      }
    }
    if (x0 === Infinity) return
    const pad = settings.peak * (settings.glow ? 4 : 1) + 2
    box = [Math.max(0, x0 + ox - pad), Math.max(0, y0 + oy - pad), Math.min(innerWidth, x9 + ox + pad), Math.min(innerHeight, y9 + oy + pad)]
    ctx.lineCap = 'round'
    const [hue, sat, light] = red
    const pass = (glow: boolean) => {
      for (const [key, p] of paths) {
        const heat = Math.floor(key / TONES) / (WIDTHS - 1)
        const tone = (key % TONES) / (TONES - 1)
        const width = settings.base + (settings.peak - settings.base) * heat
        const alpha = 0.12 + (settings.strength - 0.12) * heat
        const h = lensHue(settings.colour, heat, tone, hue)
        const l = settings.colour === 'warm' ? light + 10 * heat : light
        // the glow is widest and strongest in the middle and gone at the rim, so it reads as a soft halo, not a band
        ctx.lineWidth = glow ? width * (1 + 3 * heat) : width
        ctx.strokeStyle = `hsl(${h.toFixed(0)} ${sat.toFixed(0)}% ${l.toFixed(0)}% / ${(glow ? alpha * 0.22 * heat : alpha).toFixed(3)})`
        ctx.stroke(p)
      }
    }
    if (settings.glow) pass(true)
    pass(false)
  }

  return {
    point(at) {
      pointer = at
      if (at) wake()
    },
    ripple(x, y) {
      if (!settings.on || !settings.ripple) return
      if (geo.at < 0) measure(performance.now())
      rings.push({ x: x - (geo.left - sx), y: y - (geo.top - sy), t0: performance.now() })
      wake()
    },
    reset() {
      field = null
      grid = null
      built = -1
      geo.at = -1e9 // measure the paper again
      ctx?.clearRect(0, 0, innerWidth, innerHeight)
      box = null
      sig = ''
    },
  }
}
