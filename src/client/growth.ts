// The growth line on the home page (board V-15, picked 10 Dec 2026: Seeds, the rule on phones, red ink). Loaded by
// main.ts only on the home page, after it has drawn. Line Growth's own engine runs in Line Growth's own worker
// (vendor/line-growth, unchanged), so scrolling stays smooth:
// - Seeds: one seed grows on the hero's roomiest empty paper. A click on empty paper plants another, up to
//   GROW.maxSeeds. Each grows into a coral and stops when it reaches its length; the lines keep off each other,
//   the headline, the lede and the plate. While a coral grows the pointer is a hole too, drawn as a dashed ring.
// - The rule: where the hero has no empty paper (a phone), the rule under it grows from both ends instead.
// It pauses off screen. With reduced motion the finished line is drawn at once. Without scripts the page is as it was.
import { GrowthClient } from '../../vendor/line-growth/src/worker/client'
import { unpack, type FromRunner } from '../../vendor/line-growth/src/worker/runner'
import type { GrowthParams, Strand } from '../../vendor/line-growth/src/growth/engine'
import { flat, pathLength, resample, type Polygon } from '../../vendor/line-growth/src/growth/geometry'
import { GROW, canPlant, circle, clearance, growthParams, pad, pathOf, pointerHole, rectRing, ruleLine, seedSpot, type Rect } from '../lib/growth'

const svgNs = 'http://www.w3.org/2000/svg'
const TOOL = 'https://gil336699.github.io/line-growth/'

export function startGrowth(hero: HTMLElement): void {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches
  hero.classList.add('has-growth')

  const svg = document.createElementNS(svgNs, 'svg')
  svg.classList.add('grow-line')
  svg.setAttribute('aria-hidden', 'true')
  const line = document.createElementNS(svgNs, 'path')
  const ring = document.createElementNS(svgNs, 'circle')
  ring.classList.add('grow-hole')
  ring.style.display = 'none'
  svg.append(line, ring)

  // the credit, and what a click does (for the pointer only, so screen readers hear just the credit)
  const note = document.createElement('p')
  note.className = 'grow-note'
  const tool = document.createElement('a')
  tool.href = TOOL
  tool.textContent = 'Line Growth'
  const hint = document.createElement('span')
  hint.setAttribute('aria-hidden', 'true')
  note.append('Grown by ', tool, '.', hint)
  hero.append(svg, note)

  let client: GrowthClient | null = null
  let params: GrowthParams
  let rings: Polygon[] = []
  let paper: Rect = [0, 0, 0, 0]
  let holes: Rect[] = []
  let strands: Strand[] = []
  let seeds = 0
  let mode: 'seeds' | 'rule' = 'seeds'
  let running = false
  let done = false
  let paused = false
  let settleFrom: number | null = null
  // a stop sent because the line had its length, and whether a seed planted since needs the run to go on
  let stopSent = false
  let again = false
  let cursor: { x: number; y: number } | null = null
  let holeR = 0
  let size = ''

  const local = (el: Element): Rect => {
    const h = hero.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    return [r.left - h.left, r.top - h.top, r.right - h.left, r.bottom - h.top]
  }
  const seedRing = (x: number, y: number): Strand => ({
    closed: true,
    points: flat(resample(circle(x, y, GROW.seedRadius), true, GROW.seedSegment)),
  })
  const perimeter = (rs: Polygon[]) => rs.reduce((s, r) => s + pathLength(r, true), 0)

  function draw() {
    line.setAttribute('d', pathOf(strands))
  }
  // the state, for the page's checks (local/…/growth-check.mjs): growing, paused or done, and the seeds planted
  const state = () => {
    hero.dataset.growth = running ? 'growing' : paused && !done ? 'paused' : done ? 'done' : 'waiting'
    hero.dataset.seeds = String(seeds)
  }

  function onMessage(m: FromRunner) {
    if (!client) return
    if (m.kind === 'error') {
      stopAll()
      return state()
    }
    strands = unpack(m.frame)
    if (m.kind === 'stopped') {
      running = false
      stopSent = false
      draw()
      client.ack() // the runner counts this frame as in flight too: without the ack, a run after a pause sends none
      if (paused) return state()
      if (again) {
        again = false
        return play()
      }
      done = true
      setHole(null)
      state()
      return
    }
    // a seed stops growing once it has its length, after a short settle
    const f = m.frame
    hero.dataset.steps = String(f.step)
    if (!f.settling && !f.filled) settleFrom = null // a seed planted since: it has room to grow again
    else {
      settleFrom ??= f.step
      if (!stopSent && (f.filled || f.step - settleFrom >= GROW.settleSteps)) {
        stopSent = true
        client.stop()
      }
    }
    const c = client
    let acked = false
    const ack = () => {
      if (acked) return
      acked = true
      c.ack()
    }
    if (reduced) return ack() // drawn once, when it stops
    requestAnimationFrame(() => {
      draw()
      ack()
    })
    setTimeout(ack, 120) // a hidden page draws no frames
  }

  function play() {
    if (!client || running || done) return
    running = true
    again = false
    client.play(GROW.maxSteps, reduced ? 64 : GROW.perFrame)
    state()
  }

  /** The pointer's hole, sent to the engine as one more ring of the paper's edge. */
  function setHole(at: { x: number; y: number } | null) {
    const r = at && running && !reduced && clearance(at.x, at.y, paper, holes) > 0 ? pointerHole(at.x, at.y, strands) : 0
    if (r === holeR && !r) return
    holeR = r
    ring.style.display = r && at ? '' : 'none'
    if (r && at) {
      ring.setAttribute('cx', String(at.x))
      ring.setAttribute('cy', String(at.y))
      ring.setAttribute('r', String(r))
    }
    client?.boundary(r && at ? [...rings, circle(at.x, at.y, r)] : rings)
  }

  function start() {
    hero.classList.remove('grow-rule') // the credit goes back to its corner, without the hint, before it is measured
    note.style.top = ''
    hint.textContent = ''
    const h = local(hero)
    const w = h[2] - h[0]
    const ht = h[3] - h[1]
    size = `${String(Math.round(w))}x${String(Math.round(ht))}`
    const title = hero.querySelector('h1')
    const lede = hero.querySelector('.hero-text')
    const plate = hero.querySelector('.hero-plate')
    paper = [-2, 8, w + 2, ht - 4]
    holes = [title && pad(local(title), 18), lede && pad(local(lede), 14), plate && pad(local(plate), 22), pad(local(note), 8)].filter(
      (r): r is Rect => r !== null,
    )
    let spot = seedSpot(paper, holes)
    mode = spot.room >= GROW.room ? 'seeds' : 'rule'
    if (mode === 'seeds') {
      // the hint is part of the credit, so its words are a hole too: measure them with it
      hint.textContent = ` ${fine ? 'Click' : 'Tap'} the empty paper to plant a seed.`
      holes[holes.length - 1] = pad(local(note), 8)
      spot = seedSpot(paper, holes)
    }
    hero.classList.toggle('grow-rule', mode === 'rule')
    let first: Strand
    if (mode === 'seeds') {
      rings = [rectRing(paper), ...holes.map(rectRing)]
      first = seedRing(spot.x, spot.y)
      seeds = 1
      params = growthParams(paper, 2 * Math.PI * GROW.seedRadius, perimeter(rings), true, GROW.seedSegment, GROW.seedNodes)
    } else {
      // the band round the rule below the hero (the next section's top border), grown from both ends
      const next = hero.nextElementSibling
      const ruleY = next ? local(next)[1] : ht
      const band: Rect = [0, ruleY - GROW.ruleHalf, w, ruleY + GROW.ruleHalf]
      // the credit sits over the rule's middle, as a label sits on a dimension line. The line keeps off it, and
      // it stays out of the line's reach at first, so the line still ruffles from its ends (board V-15, 2F)
      note.style.top = `${String(ruleY - GROW.ruleHalf + 1)}px`
      const [a, b, c, d] = pad(local(note), 2)
      rings = [rectRing(band), rectRing([a, Math.max(b, band[1] + 1), c, Math.min(d, ruleY - 9)])]
      const narrow = w < 600
      const seg = narrow ? GROW.ruleSegmentNarrow : GROW.ruleSegment
      first = { closed: false, points: ruleLine(GROW.ruleEnd, w - GROW.ruleEnd, ruleY, seg) }
      params = growthParams(band, w - 2 * GROW.ruleEnd, perimeter(rings), false, seg, Math.round(w * (narrow ? 2.6 : 2.05)))
    }
    strands = [first]
    draw()
    running = false
    done = false
    settleFrom = null
    stopSent = again = false
    holeR = 0
    // only the current worker's messages count: one stopped by a resize may still have some on their way
    const me: GrowthClient = new GrowthClient({ onMessage: (m) => me === client && onMessage(m) })
    client = me
    client.load(strands, 0, params, rings)
    if (!paused) play()
  }

  function stopAll() {
    client?.dispose()
    client = null
    running = false
    line.setAttribute('d', '')
    ring.style.display = 'none'
  }

  // a click on empty paper plants a seed, which grows with the others
  hero.addEventListener('click', (e) => {
    if (!client || mode !== 'seeds' || seeds >= GROW.maxSeeds) return
    const h = hero.getBoundingClientRect()
    const x = e.clientX - h.left
    const y = e.clientY - h.top
    if (!canPlant(x, y, paper, holes, strands)) return
    const seed = seedRing(x, y)
    seeds++
    strands = [...strands, seed]
    params = { ...params, maxNodes: params.maxNodes + GROW.seedNodes }
    client.params(params) // the larger budget first, so no frame shows the new seed as already settling
    client.add(seed)
    state()
    settleFrom = null
    done = false
    if (stopSent) again = true // the run is ending: start it again when it has
    if (seeds >= GROW.maxSeeds) hint.textContent = ''
    hero.classList.remove('can-plant')
    draw()
    play()
  })

  // the pointer: a hole while a coral grows, and a crosshair where a click would plant
  let queued = false
  hero.addEventListener('pointermove', (e) => {
    if (!fine || mode !== 'seeds') return
    const h = hero.getBoundingClientRect()
    cursor = { x: e.clientX - h.left, y: e.clientY - h.top }
    if (queued) return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      if (!cursor) return
      hero.classList.toggle('can-plant', seeds < GROW.maxSeeds && canPlant(cursor.x, cursor.y, paper, holes, strands))
      setHole(cursor)
    })
  })
  hero.addEventListener('pointerleave', () => {
    cursor = null
    hero.classList.remove('can-plant')
    setHole(null)
  })

  // pause off screen and in a hidden tab
  let inView = true
  const update = () => {
    const show = inView && !document.hidden
    if (show && paused) {
      paused = false
      if (running) again = true // its stop hasn't landed yet: go on when it has
      else play()
    } else if (!show && !paused) {
      paused = true
      if (running) client?.stop()
    }
  }
  new IntersectionObserver((entries) => {
    const last = entries[entries.length - 1]
    if (last) inView = last.isIntersecting
    update()
  }, { rootMargin: '80px' }).observe(hero)
  document.addEventListener('visibilitychange', update)

  // a new size moves the words, so the line starts again
  let timer = 0
  new ResizeObserver(() => {
    const h = hero.getBoundingClientRect()
    if (`${String(Math.round(h.width))}x${String(Math.round(h.height))}` === size) return
    clearTimeout(timer)
    timer = window.setTimeout(() => {
      stopAll()
      start()
    }, 250)
  }).observe(hero)

  start()
}
