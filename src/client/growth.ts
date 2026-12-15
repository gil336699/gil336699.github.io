// The growth on the home page (board V-15, 10 Dec 2026; reworked with Gil 14 Dec 2026 into the page's background).
// Loaded by main.ts only on the home page, after it has drawn. Line Growth's own engine runs in Line Growth's own
// worker (vendor/line-growth, unchanged), so scrolling stays smooth.
// - Every line grows on one canvas: the whole of the sheet's main area, with a white margin at the frame one line gap
//   wide, so the edge reads as the next gap in the pattern.
// - The page joins it a section at a time. The hero's seeds start at once; the first time a section comes into view
//   its rule joins as a straight red line, and seeds spread evenly over the section join as rings. The corals from
//   above and below press each rule into a wavy seam, as two plates of bone make a suture where they meet.
// - Each line has its own slightly different red. A section's corals show a little while they grow, then settle
//   into a faint ground. The rules stay as the sections' dividers.
// - A click on the paper plants a seed, a ring that grows with the rest while there is room.
// - With a mouse, the folds under the pointer ease out while it rests or moves, and grow back once it moves on.
// The drawing sits under everything: words, cards and pictures sit over it. It pauses in a hidden tab. With reduced
// motion it is drawn once each time it stops. Without scripts the page is as it was.
import { GrowthClient } from '../../vendor/line-growth/src/worker/client'
import { unpack, type FromRunner } from '../../vendor/line-growth/src/worker/runner'
import type { GrowthParams, Strand } from '../../vendor/line-growth/src/growth/engine'
import { flat, resample } from '../../vendor/line-growth/src/growth/geometry'
import { easeAround } from '../lib/relax'
import { FIELD, canPlant, canvasInset, circle, fieldSeeds, fieldTint, hemSeeds, growthParams, pathOf, rectRing, ruleStrand, type Rect } from '../lib/growth'

const svgNs = 'http://www.w3.org/2000/svg'
const TOOL = 'https://gil336699.github.io/line-growth/'

/** A section of the page: the band of the canvas it seeds, its rule, and its lines once it has joined. */
interface Section {
  top: number
  bottom: number
  rule: HTMLElement | null
  joined: boolean
  group: SVGGElement
  /** the canvas's strand numbers that are this section's, and how many nodes they had when last counted */
  lines: number[]
  nodes: number
  still: number
}

export function startGrowth(hero: HTMLElement): void {
  const found = hero.closest<HTMLElement>('main')
  if (!found) return
  const main: HTMLElement = found
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches
  main.classList.add('has-growth')

  const svg = document.createElementNS(svgNs, 'svg')
  svg.classList.add('grow-field')
  svg.setAttribute('aria-hidden', 'true')
  main.prepend(svg) // first, and under everything

  // the credit, and what a click does (for the pointer only, so screen readers hear just the credit)
  const note = document.createElement('p')
  note.className = 'grow-note'
  const tool = document.createElement('a')
  tool.href = TOOL
  tool.textContent = 'Line Growth'
  const hint = document.createElement('span')
  hint.setAttribute('aria-hidden', 'true')
  hint.textContent = fine && !reduced ? ' Rest the pointer to ease the lines, or click to plant a seed.' : fine ? ' Click the paper to plant a seed.' : ' Tap the paper to plant a seed.'
  note.append('Grown by ', tool, '.', hint)
  hero.append(note)

  let canvas: Rect = [0, 0, 0, 0]
  let sections: Section[] = []
  let strands: Strand[] = []
  let paths: SVGPathElement[] = []
  let owner: number[] = [] // the section each strand belongs to
  let client: GrowthClient | null = null
  let params: GrowthParams | null = null
  let running = false
  let stopSent = false
  let again = false
  let settleFrom: number | null = null
  let size = ''
  let frames = 0
  let napping = false // stopped because the tab is hidden, not because it settled
  let step = 0 // the canvas's step in the last frame
  let brush: [number, number] | null = null // the pointer, in the canvas's px, while it rests or moves on the paper
  let lastEase = 0
  const force = new Set<number>() // lines eased since the last draw: drawn even if their section has settled

  const seedRing = (x: number, y: number, r: number = FIELD.seedRadius): Strand => ({ closed: true, points: flat(resample(circle(x, y, r), true, FIELD.segment)) })
  // the state, for the page's checks (local/qa-2026-12-14): growing or settled, and a letter a section
  const state = () => {
    main.dataset.growth = running ? 'growing' : 'settled'
    main.dataset.fields = sections.map((s) => (!s.joined ? '-' : s.group.classList.contains('is-ground') ? 'd' : 'g')).join('')
  }

  /** Draws the lines that may have changed: those of growing sections, and every line now and then. */
  function draw(all = false) {
    frames++
    const every = all || frames % FIELD.redrawAll === 0
    strands.forEach((s, i) => {
      const sec = sections[owner[i] ?? 0]
      if (!sec) return
      let p = paths[i]
      if (!p) {
        p = document.createElementNS(svgNs, 'path')
        p.style.stroke = fieldTint(owner[i] ?? 0, sec.lines.indexOf(i))
        if (sec.rule && i === sec.lines[0]) p.classList.add('grow-rule') // the section's divider: a little stronger
        sec.group.append(p)
        paths[i] = p
      } else if (!every && !force.has(i) && sec.group.classList.contains('is-ground')) return
      p.setAttribute('d', pathOf([s]))
    })
    force.clear()
  }

  /** One tick of the hover ease: the page eases its copy of the lines and hands the canvas the result. Called only
   * when no frame is on its way (the runner sends the next only after an ack), so none can undo it. */
  function ease(now: number): boolean {
    if (!brush || !client || !params || now - lastEase < 1000 / FIELD.easeHz) return false
    lastEase = now
    const r = easeAround(strands, brush[0], brush[1], { radius: FIELD.easeReach, rounds: 1, strength: FIELD.easeStrength, maxMove: FIELD.easeMove, frame: canvas, segment: FIELD.segment })
    if (!r.moved && !r.dropped) return false
    strands = r.lines as Strand[]
    for (const i of r.touched) force.add(i)
    client.load(strands, step, params, [rectRing(canvas)])
    settleFrom = null // the dropped points are room to grow again
    if (running) { if (stopSent) again = true }
    else play()
    return true
  }
  // while the canvas is still, nothing sends frames, so the ease keeps its own time
  function idle(now: number) {
    if (!brush) return
    if (!running && ease(now)) { draw(); state() }
    requestAnimationFrame(idle)
  }

  /** A section's corals settle into the ground once its lines have stopped adding nodes for a while. */
  function settle() {
    for (const sec of sections) {
      if (!sec.joined || sec.group.classList.contains('is-ground')) continue
      let n = 0
      for (const i of sec.lines) n += (strands[i]?.points.length ?? 0) / 2
      sec.still = n > sec.nodes ? 0 : sec.still + 1
      sec.nodes = n
      if (sec.still >= FIELD.settleFrames || !running) sec.group.classList.add('is-ground')
    }
  }

  function play() {
    if (!client || running || document.hidden) return
    running = true
    again = false
    client.play(null, reduced ? 64 : FIELD.perFrame)
    state()
  }

  function onMessage(m: FromRunner) {
    if (m.kind === 'error') {
      running = false
      return state()
    }
    strands = unpack(m.frame)
    step = m.frame.step
    if (m.kind === 'stopped') {
      running = false
      stopSent = false
      draw(true)
      client?.ack() // the runner counts this frame as in flight too
      if (again) play()
      else if (!napping) settle()
      return state()
    }
    const fr = m.frame
    if (!fr.settling && !fr.filled) settleFrom = null // a section or seed joined since: room to grow again
    else {
      settleFrom ??= fr.step
      if (!stopSent && (fr.filled || fr.step - settleFrom >= FIELD.settleSteps)) {
        stopSent = true
        client?.stop()
      }
    }
    const c = client
    let acked = false
    const ack = () => {
      if (acked) return
      acked = true
      c?.ack()
    }
    if (reduced) return ack() // drawn once, when it stops
    requestAnimationFrame((now) => {
      if (!acked) ease(now) // before the ack, so no frame is on its way
      draw()
      settle()
      state()
      ack()
    })
    setTimeout(ack, 120) // a hidden page draws no frames
  }

  /** Adds lines to the canvas for a section, with the nodes they may grow into. */
  function add(sec: Section, lines: Strand[], budget: number) {
    const index = sections.indexOf(sec)
    for (const s of lines) {
      sec.lines.push(strands.length)
      owner.push(index)
      strands.push(s)
    }
    sec.group.classList.remove('is-ground')
    sec.still = 0
    params = params && { ...params, maxNodes: Math.min(FIELD.maxNodes, params.maxNodes + budget) }
    if (!client || !params) return
    client.params(params) // the larger budget first, so no frame shows the new lines as already settling
    for (const s of lines) client.add(s)
    settleFrom = null
    if (stopSent) again = true // its stop is on the way: go on when it lands
    draw(true)
    play()
  }

  /** The first time a section is seen: its rule joins as a line, and its seeds as rings. */
  function join(sec: Section) {
    sec.joined = true
    const [x0, , x1] = canvas
    const lines: Strand[] = []
    const clear = (x: number, y: number) => canPlant(x, y, canvas, [], [...strands, ...lines])
    if (sec.rule) {
      const rule = ruleStrand(x0 + FIELD.end, x1 - FIELD.end, sec.top, FIELD.segment)
      lines.push(rule)
      sec.rule.classList.add('grows') // its ink steps aside for the line
      // small seeds close on both sides hem it in, so it crinkles into a seam (where the paper is still clear)
      // (below the rule the section's paper is still empty, so those always go in; above, only where it is clear)
      for (const [x, y] of hemSeeds(x0 + FIELD.end, x1 - FIELD.end, sec.top, FIELD.hemOffset, FIELD.hemSpacing))
        if (y > sec.top || canPlant(x, y, canvas, [], strands, FIELD.hemClear)) lines.push(seedRing(x, y, FIELD.hemRadius))
    }
    const band: Rect = [x0, sec.top + (sec.rule ? 2 * FIELD.hemOffset : 0), x1, sec.bottom]
    for (const [x, y] of fieldSeeds(band, FIELD.seedSpacing, FIELD.seedSpacing / 4)) if (clear(x, y)) lines.push(seedRing(x, y))
    const area = (x1 - x0) * Math.max(0, sec.bottom - sec.top)
    add(sec, lines, Math.round(area * FIELD.nodesPerArea))
    state()
  }

  function plant(x: number, y: number) {
    if (!canPlant(x, y, canvas, [], strands)) return
    const sec = sections.find((s) => y >= s.top && y < s.bottom) ?? sections[sections.length - 1]
    if (!sec) return
    if (!sec.joined) join(sec)
    add(sec, [seedRing(x, y)], FIELD.seedNodes)
  }

  function layout() {
    const m = main.getBoundingClientRect()
    const e = canvasInset() // the white margin at the frame is one line gap
    canvas = [e, e, m.width - e, m.height - e]
    // the sections: the hero from the canvas's top, then each section from its rule; the last runs to the foot
    const rules = [...main.querySelectorAll<HTMLElement>(':scope > .sec')]
    const tops = [{ y: Math.max(e, 0), rule: null as HTMLElement | null }, ...rules.map((r) => ({ y: r.getBoundingClientRect().top - m.top, rule: r }))]
    sections = tops.map((t, i): Section => {
      const group = document.createElementNS(svgNs, 'g')
      group.classList.add('grow-section')
      svg.append(group)
      return { top: t.y, bottom: tops[i + 1]?.y ?? m.height - e, rule: t.rule, joined: false, group, lines: [], nodes: 0, still: 0 }
    })
    const base = growthParams(canvas, 1000, 2 * (canvas[2] - canvas[0] + canvas[3] - canvas[1]), true, FIELD.segment, 0)
    params = { ...base, stepSize: base.stepSize * FIELD.calm }
    // only this worker's messages count: one closed by a resize may still have some on their way
    const me: GrowthClient = new GrowthClient({ onMessage: (msg) => me === client && onMessage(msg) })
    client = me
    client.load([], 0, params, [rectRing(canvas)])
    size = `${String(Math.round(m.width))}x${String(Math.round(m.height))}`
    look()
  }

  function clear() {
    client?.dispose()
    client = null
    running = stopSent = again = false
    settleFrom = null
    for (const s of sections) s.rule?.classList.remove('grows')
    sections = []
    strands = []
    paths = []
    owner = []
    brush = null
    force.clear()
    svg.replaceChildren()
  }

  // a section joins the first time it shows; a hidden tab pauses the canvas
  let queued = false
  function look() {
    queued = false
    const top = main.getBoundingClientRect().top
    for (const sec of sections) if (!sec.joined && top + sec.top < innerHeight - FIELD.reveal && top + sec.bottom > 0) join(sec)
    if (document.hidden && running && !stopSent) {
      stopSent = true
      napping = true
      again = false
      client?.stop()
    } else if (!document.hidden && napping) {
      napping = false
      if (running) again = true // its stop hasn't landed yet: go on when it has
      else play()
    } else if (!document.hidden && !running && settleFrom === null) play()
    state()
  }
  const soon = () => {
    if (queued) return
    queued = true
    requestAnimationFrame(look)
  }
  addEventListener('scroll', soon, { passive: true })
  document.addEventListener('visibilitychange', look)

  // a click on the paper plants a seed; links, buttons, pictures and selected words keep their clicks
  main.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('a, button, input, select, textarea, summary, label, .plate, .card, .model-stage, .video-stage')) return
    if (String(getSelection() ?? '').length > 0) return
    const m = main.getBoundingClientRect()
    plant(e.clientX - m.left, e.clientY - m.top)
  })

  // with a mouse, the folds under the pointer ease out; not over links, cards and pictures, which hide the paper
  let pointer: [number, number] | null = null // where the pointer is in the window
  function aim() {
    if (!pointer) return
    const m = main.getBoundingClientRect()
    brush = [pointer[0] - m.left, pointer[1] - m.top]
  }
  if (fine && !reduced) {
    main.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || (e.target instanceof Element && e.target.closest('a, button, input, select, textarea, summary, label, .plate, .card, .model-stage, .video-stage'))) {
        brush = pointer = null
        return
      }
      pointer = [e.clientX, e.clientY]
      const was = brush
      aim()
      if (!was) requestAnimationFrame(idle)
    })
    main.addEventListener('pointerleave', () => { brush = pointer = null })
    // scrolling moves the paper under a resting pointer
    addEventListener('scroll', () => { if (brush) aim() }, { passive: true })
  }

  // a new size moves the sections, so the canvas starts again
  let timer = 0
  new ResizeObserver(() => {
    const m = main.getBoundingClientRect()
    if (`${String(Math.round(m.width))}x${String(Math.round(m.height))}` === size) return
    clearTimeout(timer)
    timer = window.setTimeout(() => {
      clear()
      layout()
    }, 300)
  }).observe(main)

  layout()
}
