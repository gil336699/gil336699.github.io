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
// - A click on a line clears it, and the lines round it grow into its place; a click on open paper plants a seed.
// - With a mouse, the folds under the pointer ease out while it rests or moves, and grow back once it moves on.
// - Construction lines, a small easter egg (Gil, 15 Dec 2026): draw a loop on open paper with the mouse, or rest a
//   finger there, and the Voronoi cells of the lines' own nodes show inside it as thin pencil lines. A few rounds of
//   Lloyd relaxation even the nodes out, the cells fade, and the growth carries on. See EGG in src/lib/growth.ts.
// The drawing sits under everything: words, cards and pictures sit over it. It pauses in a hidden tab. With reduced
// motion it is drawn once each time it stops. Without scripts the page is as it was.
import { GrowthClient } from '../../vendor/line-growth/src/worker/client'
import { unpack, type FromRunner } from '../../vendor/line-growth/src/worker/runner'
import type { GrowthParams, Strand } from '../../vendor/line-growth/src/growth/engine'
import { flat, resample } from '../../vendor/line-growth/src/growth/geometry'
import { Delaunay } from 'd3-delaunay'
import { easeAround } from '../lib/relax'
import { relaxAround } from '../lib/relax' // the easter egg's rounds
import { startLens } from './lens'
import { emit, sound } from './soundhook'
import { bowLevel, degreeAt, degreeHz, lineDegree, lineLength, panAt, pluckHz } from '../lib/sound'
import { EGG, FIELD, canPlant, canvasInset, circle, fieldSeeds, fieldTint, hemSeeds, growthParams, lineAt, loopCircle, nodesWithin, PATH_SCALE, pathOf, rectRing, ruleStrand, type Rect } from '../lib/growth'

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
  hint.textContent = fine && !reduced ? ' Rest the pointer to ease the lines. Click a line to clear it.' : fine ? ' Click a line to clear it.' : ' Tap a line to clear it.'
  note.append('Grown by ', tool, '.', hint)
  hero.append(note)

  let canvas: Rect = [0, 0, 0, 0]
  let sections: Section[] = []
  // The page's lines are the one true list. The canvas's worker only ever gets them whole, through `client.load`, and
  // only at a safe point: in a frame's draw before its ack, or while nothing runs, so no frame is on its way that
  // could still hold the old list. Clicks, sections joining and the hover ease all wait in `pending` for that point.
  // (Before 14 Dec 2026 they went straight to the worker, and an ease could load a list from before a section's
  // rule joined: the worker lost the rule and its rings, the page kept drawing them, still and crossed by growth, and
  // the next lines took their numbers.)
  let strands: Strand[] = []
  let paths: (SVGPathElement | undefined)[] = []
  let owner: number[] = [] // the section each line belongs to
  const drawn = new WeakMap<SVGPathElement, Float64Array>() // each line's nodes as last drawn
  const pending = { adds: [] as { sec: number; strand: Strand }[], removes: new Set<number>(), dirty: false }
  let client: GrowthClient | null = null
  let params: GrowthParams | null = null
  let running = false
  let stopSent = false
  let again = false
  let settleFrom: number | null = null
  let full = false // it has grown all it can: only a new line, a cleared one or the hover ease starts it again
  let size = ''
  let frames = 0
  let stale = 0 // frames whose lines did not match the page's: there should be none
  let napping = false // stopped because the tab is hidden, not because it settled
  let step = 0 // the canvas's step in the last frame
  let brush: [number, number] | null = null // the pointer, in the canvas's px, while it rests or moves on the paper
  let lastEase = 0
  let rest: { at: [number, number]; since: number } | null = null // where the pointer has rested, and since when
  let progress: { step: number; nodes: number } | null = null // the start of the window the stop is judged over
  const force = new Set<number>() // lines eased since the last draw: drawn even if their section has settled
  // the cursor's field: lines thicken and change colour where the pointer passes (src/client/lens.ts); not with
  // reduced motion
  const lens = reduced ? null : startLens(main, svg, () => strands, () => frames)
  // Construction lines, the easter egg: the circle it shows, how many relaxation rounds are left, and where it is
  let egg: { x: number; y: number; r: number; left: number; lastRound: number; phase: 'relax' | 'hold' | 'fade'; t0: number; until: number } | null = null
  let drawing: [number, number][] | null = null // the loop being drawn with the mouse, in the canvas's px
  let swallow = 0 // until when (ms) a click is the end of a drawn loop or a long press, and neither plants nor clears

  const seedRing = (x: number, y: number, r: number = FIELD.seedRadius): Strand => ({ closed: true, points: flat(resample(circle(x, y, r), true, FIELD.segment)) })
  const isRule = (i: number): boolean => {
    const sec = sections[owner[i] ?? -1]
    return !!sec?.rule && sec.lines[0] === i
  }
  /** The paper the lines may grow on: the canvas down to the foot of the last section that has joined, so lines from
   * above never reach a section's rule before it joins and is laid down across them. */
  const rings = () => {
    let bottom = sections[0]?.bottom ?? canvas[3]
    for (const sec of sections) if (sec.joined) bottom = Math.max(bottom, sec.bottom)
    return [rectRing([canvas[0], canvas[1], canvas[2], Math.min(bottom, canvas[3])])]
  }
  // the state, for the page's checks (local/qa-2026-12-14): growing or settled, a letter a section, and the lines
  const state = () => {
    main.dataset.growth = napping ? 'paused' : running ? 'growing' : 'settled'
    main.dataset.fields = sections.map((s) => (!s.joined ? '-' : s.group.classList.contains('is-ground') ? 'd' : 'g')).join('')
    main.dataset.lines = `${String(strands.length)}/${String(owner.length)}/${String(stale)}`
  }

  /** Draws the lines that may have changed: those of growing sections, lines that grew or were eased, and every line
   * now and then. */
  function draw(all = false) {
    frames++
    strands.forEach((s, i) => {
      const sec = sections[owner[i] ?? 0]
      if (!sec) return
      let p = paths[i]
      if (!p) {
        p = document.createElementNS(svgNs, 'path')
        p.style.stroke = fieldTint(owner[i] ?? 0, sec.lines.indexOf(i))
        if (isRule(i)) p.classList.add('grow-rule') // the section's divider: a little stronger
        sec.group.append(p)
        paths[i] = p
      } else if (!all && !force.has(i) && !moved(drawn.get(p), s.points)) return
      p.setAttribute('d', pathOf([s]))
      drawn.set(p, s.points.slice())
    })
    force.clear()
  }

  /** Whether a line has changed enough to redraw: a node more or fewer, or one moved past the threshold. Comparing
   *  numbers is far cheaper than writing the path and having the browser parse and paint it. */
  function moved(before: Float64Array | undefined, now: Float64Array): boolean {
    if (!before || before.length !== now.length) return true
    const t = FIELD.redrawShift
    for (let k = 0; k < now.length; k++) if (Math.abs((now[k] ?? 0) - (before[k] ?? 0)) > t) return true
    return false
  }

  /** A cleared line fades away; its place is already empty on the canvas. */
  function fade(p: SVGPathElement | undefined) {
    if (!p) return
    if (reduced) return p.remove()
    p.classList.add('is-gone')
    setTimeout(() => p.remove(), FIELD.fadeMs + 100)
  }

  /** Each section's lines, from who owns each line. */
  function relist() {
    for (const sec of sections) sec.lines = []
    owner.forEach((o, i) => sections[o]?.lines.push(i))
  }

  /** The safe point: what waited goes into the page's lines, the hover ease takes its tick, and if anything changed
   * the canvas gets the whole list. Returns whether it did. */
  function commit(now: number): boolean {
    if (!client || !params) return false
    let changed = pending.dirty
    pending.dirty = false
    if (pending.removes.size) {
      for (const i of [...pending.removes].sort((a, b) => b - a)) {
        if (i >= strands.length || isRule(i)) continue
        strands.splice(i, 1)
        owner.splice(i, 1)
        fade(paths.splice(i, 1)[0])
        for (let k = i; k < strands.length; k++) force.add(k) // the lines after it moved up the list
        changed = true
      }
      pending.removes.clear()
    }
    for (const a of pending.adds) {
      owner.push(a.sec)
      strands.push(a.strand)
      changed = true
    }
    pending.adds = []
    if (changed) relist()
    if (!brush) rest = null
    else if (!rest || Math.hypot(brush[0] - rest.at[0], brush[1] - rest.at[1]) > FIELD.easeStill) rest = { at: brush, since: now }
    // a resting pointer eases until its clearing has formed, then lets the canvas settle (the engine would regrow the
    // folds and the ease smooth them again for as long as it rests, at full speed)
    const resting = !!rest && now - rest.since > FIELD.easeRestMs
    if (brush && !resting && now - lastEase >= 1000 / FIELD.easeHz) {
      lastEase = now
      const r = easeAround(strands, brush[0], brush[1], { radius: FIELD.easeReach, rounds: 1, strength: FIELD.easeStrength, maxMove: FIELD.easeMove, frame: canvas, segment: FIELD.segment })
      if (r.moved || r.dropped) {
        strands = r.lines as Strand[]
        for (const i of r.touched) force.add(i)
        changed = true
      }
    }
    // the egg: one round of Lloyd relaxation inside its circle, at most every EGG.every ms, so it can be watched
    if (egg?.phase === 'relax' && egg.left > 0 && now - egg.lastRound >= EGG.every) {
      egg.lastRound = now
      egg.left--
      const r = relaxAround(strands, egg.x, egg.y, { radius: egg.r, rounds: 1, strength: EGG.strength, maxMove: EGG.maxMove, frame: canvas })
      if (r.moved) {
        strands = r.lines as Strand[]
        changed = true
      }
    }
    if (!changed) return false
    client.load(strands, step, params, rings())
    settleFrom = null // room to grow again
    full = false
    progress = null // and a fresh window to judge the stop over
    return true
  }

  /** Something waits: take it in now if nothing runs, or at the next safe point if something does. */
  function request() {
    if (running) {
      if (stopSent) again = true // the stop's frame is the next safe point; go on after it
      return
    }
    if (commit(performance.now())) {
      draw(true)
      play()
    }
    state()
  }

  // while the canvas is still, nothing sends frames, so the ease keeps its own time
  let idling = false
  function idle(now: number) {
    // no pointer, or one that has rested long enough: the loop ends, and the next move starts it again
    const done = !!brush && !!rest && now - rest.since > FIELD.easeRestMs && Math.hypot(brush[0] - rest.at[0], brush[1] - rest.at[1]) <= FIELD.easeStill
    if (!brush || done) {
      idling = false
      return
    }
    if (!running && commit(now)) {
      draw()
      play()
      state()
    }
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
      if (sec.still >= FIELD.settleFrames || (!running && !napping)) sec.group.classList.add('is-ground')
    }
  }

  function play() {
    if (!client || running || document.hidden) return
    running = true
    again = false
    client.play(null, reduced ? 64 : FIELD.perFrame)
    state()
  }

  /** A frame's lines, if they are the page's lines grown on; a frame with a different count is from before a load. */
  function adopt(m: { frame: Parameters<typeof unpack>[0] & { step: number } }): boolean {
    const next = unpack(m.frame)
    if (next.length !== owner.length) {
      stale++
      return false
    }
    strands = next
    step = m.frame.step
    return true
  }

  function onMessage(m: FromRunner) {
    if (m.kind === 'error') {
      running = stopSent = again = napping = false
      return state()
    }
    const fresh = adopt(m)
    if (m.kind === 'stopped') {
      running = false
      stopSent = false
      if (!fresh) pending.dirty = true // the page's lines go back to the canvas
      if (commit(performance.now())) again = !napping || again
      draw(true)
      client?.ack() // the runner counts this frame as in flight too
      if (again) play()
      else if (!napping) settle()
      return state()
    }
    const fr = m.frame
    // a frame from before a load can't tell whether the page's lines have room: only fresh frames decide the stop
    if (!fresh) settleFrom = null
    else if (!fr.settling && !fr.filled) {
      settleFrom = null
      // the engine calls the canvas filled only after many steps with no new node, and a trickle of a few nodes a
      // minute kept it running for minutes after the drawing looked done: stop once a window of steps adds almost none
      if (!progress || fr.step < progress.step) progress = { step: fr.step, nodes: fr.nodes }
      else if (fr.step - progress.step >= FIELD.stopWindow) {
        if (fr.nodes - progress.nodes < FIELD.stopGain && !stopSent && pending.adds.length === 0 && pending.removes.size === 0) {
          stopSent = full = true
          client?.stop()
        }
        progress = { step: fr.step, nodes: fr.nodes }
      }
    }
    else {
      settleFrom ??= fr.step
      if (!stopSent && (fr.filled || fr.step - settleFrom >= FIELD.settleSteps)) {
        stopSent = full = true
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
    if (!fresh) pending.dirty = true
    if (reduced) {
      if (!stopSent) commit(performance.now())
      return ack() // drawn once, when it stops
    }
    requestAnimationFrame((now) => {
      // before the ack, so no frame is on its way; and not once the stop is sent, whose frame may be on its way
      if (!acked && !stopSent && c === client) commit(now)
      draw()
      settle()
      state()
      ack()
    })
    setTimeout(ack, 120) // a hidden page draws no frames
  }

  /** Lines to join a section, with the nodes they may grow into. */
  function add(sec: Section, lines: Strand[], budget: number) {
    const index = sections.indexOf(sec)
    for (const strand of lines) pending.adds.push({ sec: index, strand })
    sec.group.classList.remove('is-ground')
    sec.still = 0
    params = params && { ...params, maxNodes: Math.min(FIELD.maxNodes, params.maxNodes + budget) }
    pending.dirty = true
    request()
  }

  const waiting = () => pending.adds.map((a) => a.strand)

  /** The first time a section is seen: its rule joins as a line, and its seeds as rings. Sections above it join first,
   * so the paper stays one piece from the top (a jump to the foot of the page joins them all, in order). */
  function join(sec: Section) {
    for (const above of sections) {
      if (above === sec) break
      if (!above.joined) join(above)
    }
    sec.joined = true
    const [x0, , x1] = canvas
    const lines: Strand[] = []
    const clear = (x: number, y: number, d?: number) => canPlant(x, y, canvas, [], [...strands, ...waiting(), ...lines], d)
    if (sec.rule) {
      // the paper ended at this rule until now, so no line has crossed it
      lines.push(ruleStrand(x0 + FIELD.end, x1 - FIELD.end, sec.top, FIELD.segment))
      sec.rule.classList.add('grows') // its ink steps aside for the line
      // small seeds close on both sides hem it in, so it crinkles into a seam, where the paper is clear
      for (const [x, y] of hemSeeds(x0 + FIELD.end, x1 - FIELD.end, sec.top, FIELD.hemOffset, FIELD.hemSpacing))
        if (clear(x, y, FIELD.hemClear)) lines.push(seedRing(x, y, FIELD.hemRadius))
    }
    const band: Rect = [x0, sec.top + (sec.rule ? 2 * FIELD.hemOffset : 0), x1, sec.bottom]
    for (const [x, y] of fieldSeeds(band, FIELD.seedSpacing, FIELD.seedSpacing / 4)) if (clear(x, y)) lines.push(seedRing(x, y))
    const area = (x1 - x0) * Math.max(0, sec.bottom - sec.top)
    add(sec, lines, Math.round(area * FIELD.nodesPerArea))
  }

  /** A click or tap: on a line, it clears the whole loop (the section rules stay) and the others grow into its place;
   * on open paper, it plants a seed. */
  function press(x: number, y: number) {
    const sec = sections.find((s) => y >= s.top && y < s.bottom) ?? sections[sections.length - 1]
    if (!sec) return
    if (!sec.joined) return join(sec)
    const hit = lineAt(x, y, strands, FIELD.pickReach)
    const pan = panAt(x, canvas[2] + canvas[0])
    if (hit >= 0) {
      // with the sound on, the line is a string: a click plucks it, lower the longer it is (a rule too, which stays)
      const s = strands[hit]
      if (sound.on && s && !pending.removes.has(hit)) emit({ k: 'pluck', f: pluckHz(lineLength(s.points, s.closed)), pan, level: isRule(hit) ? 0.9 : 0.75 })
      // the whole loop goes (Gil, 15 Dec 2026: "when click should delete the whole loop"); the section rules stay
      if (isRule(hit) || pending.removes.has(hit)) return
      pending.removes.add(hit)
      paths[hit]?.classList.add('is-gone') // starts fading at once; the canvas lets it go at the next safe point
      return request()
    }
    if (!canPlant(x, y, canvas, [], [...strands, ...waiting()])) return
    add(sec, [seedRing(x, y)], FIELD.seedNodes)
    emit({ k: 'bell', f: degreeHz(degreeAt(x / Math.max(1, canvas[2]), 7, 14)), pan, level: 0.3, bright: true }) // a seed drops in
  }

  // where the paper sits in the page, and the scroll, kept from layout and scroll events, so a pointer move never
  // reads the layout (it made the browser finish the SVG's pending work mid-frame, 15 Dec 2026)
  const paperAt = { left: 0, top: 0 }
  let sx = scrollX, sy = scrollY
  addEventListener('scroll', () => { sx = scrollX; sy = scrollY }, { passive: true })
  function layout() {
    const m = main.getBoundingClientRect()
    sx = scrollX
    sy = scrollY
    paperAt.left = m.left + sx
    paperAt.top = m.top + sy
    const e = canvasInset() // the white margin at the frame is one line gap
    canvas = [e, e, m.width - e, m.height - e]
    // the sections: the hero from the canvas's top, then each section from its rule; the last runs to the foot
    const rules = [...main.querySelectorAll<HTMLElement>(':scope > .sec')]
    const tops = [{ y: Math.max(e, 0), rule: null as HTMLElement | null }, ...rules.map((r) => ({ y: r.getBoundingClientRect().top - m.top, rule: r }))]
    sections = tops.map((t, i): Section => {
      const group = document.createElementNS(svgNs, 'g')
      group.classList.add('grow-section')
      group.setAttribute('transform', `scale(${String(1 / PATH_SCALE)})`) // paths are in tenths of a px
      svg.append(group)
      return { top: t.y, bottom: tops[i + 1]?.y ?? m.height - e, rule: t.rule, joined: false, group, lines: [], nodes: 0, still: 0 }
    })
    const base = growthParams(canvas, 1000, 2 * (canvas[2] - canvas[0] + canvas[3] - canvas[1]), true, FIELD.segment, 0)
    params = { ...base, stepSize: base.stepSize * FIELD.calm }
    // only this worker's messages count: one closed by a resize may still have some on their way
    const me: GrowthClient = new GrowthClient({ onMessage: (msg) => me === client && onMessage(msg) })
    client = me
    client.load([], 0, params, rings())
    size = `${String(Math.round(m.width))}x${String(Math.round(m.height))}`
    look()
  }

  function clear() {
    lens?.reset()
    client?.dispose()
    client = null
    running = stopSent = again = napping = full = false
    settleFrom = null
    for (const s of sections) s.rule?.classList.remove('grows')
    sections = []
    strands = []
    paths = []
    owner = []
    pending.adds = []
    pending.removes.clear()
    pending.dirty = false
    step = 0
    brush = null
    force.clear()
    endEgg()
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
    } else if (!document.hidden && !running && !full) play() // a scroll must not start a finished drawing again
    state()
  }
  const soon = () => {
    if (queued) return
    queued = true
    requestAnimationFrame(look)
  }
  addEventListener('scroll', soon, { passive: true })
  document.addEventListener('visibilitychange', look)

  // a click on the paper clears a line or plants a seed; links, buttons, pictures and selected words keep their clicks
  main.addEventListener('click', (e) => {
    if (performance.now() < swallow) { // the end of a drawn loop or a long press
      swallow = 0
      return
    }
    // words too: a click on them is for reading or selecting (the first click of a double-click selects nothing yet)
    if (e.target instanceof Element && e.target.closest('a, button, input, select, textarea, summary, label, .plate, .card, .model-stage, .video-stage, h1, h2, h3, p, li, td, th, dt, dd, time, figcaption')) return
    if (String(getSelection() ?? '').length > 0) return
    const m = main.getBoundingClientRect()
    press(e.clientX - m.left, e.clientY - m.top)
    lens?.ripple(e.clientX, e.clientY)
    // the pointer still rests where it clicked: hold the ease off there, so the gap can fill, until it moves away
    hush = [e.clientX, e.clientY]
    brush = null
  })

  // with the sound on, a sweep of the mouse across a line bows it: each line its own note, louder the quicker the sweep,
  // gliding from line to line (src/lib/sound.ts)
  let bowAt = { x: 0, y: 0, t: 0 }
  if (fine) {
    main.addEventListener('pointermove', (e) => {
      if (!sound.on || e.pointerType !== 'mouse') return
      const now = performance.now()
      const dt = Math.max(1, now - bowAt.t)
      const speed = (Math.hypot(e.clientX - bowAt.x, e.clientY - bowAt.y) / dt) * 1000
      bowAt = { x: e.clientX, y: e.clientY, t: now }
      if (dt > 200 || (e.target instanceof Element && e.target.closest('a, button, .plate, .card, .model-stage, .video-stage'))) return
      const hit = lineAt(e.clientX - (paperAt.left - sx), e.clientY - (paperAt.top - sy), strands, FIELD.pickReach)
      if (hit < 0) return
      emit({ k: 'bow', f: degreeHz(lineDegree(hit) + (isRule(hit) ? -5 : 0)), pan: panAt(e.clientX, innerWidth), level: bowLevel(speed) })
    }, { passive: true })
  }

  // with a mouse, the folds under the pointer ease out; not over links, cards and pictures, which hide the paper
  let pointer: [number, number] | null = null // where the pointer is in the window
  let hush: [number, number] | null = null // where the last click was, while the pointer stays near it
  function aim() {
    if (!pointer) return
    brush = [pointer[0] - (paperAt.left - sx), pointer[1] - (paperAt.top - sy)]
  }
  if (fine && !reduced) {
    main.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || (e.target instanceof Element && e.target.closest('a, button, input, select, textarea, summary, label, .plate, .card, .model-stage, .video-stage'))) {
        brush = pointer = null
        lens?.point(null)
        return
      }
      pointer = [e.clientX, e.clientY]
      lens?.point(pointer) // the field follows the pointer even while the ease holds off after a click
      if (drawing) { // no ease under a loop being drawn
        brush = null
        return
      }
      if (hush && Math.hypot(e.clientX - hush[0], e.clientY - hush[1]) < FIELD.easeReach) return
      hush = null
      aim()
      if (!idling) {
        idling = true // one loop, however often the pointer comes and goes
        requestAnimationFrame(idle)
      }
    })
    main.addEventListener('pointerleave', () => {
      brush = pointer = null
      lens?.point(null)
    })
    // scrolling moves the paper under a resting pointer
    addEventListener('scroll', () => { if (brush && !hush) aim() }, { passive: true })
  }

  // ---------- Construction lines, the easter egg (EGG in src/lib/growth.ts) ----------
  // over the lines and the cursor's field, under the words
  const eggSvg = document.createElementNS(svgNs, 'svg')
  eggSvg.classList.add('grow-egg')
  eggSvg.setAttribute('aria-hidden', 'true')
  ;(main.querySelector(':scope > .grow-lens') ?? svg).after(eggSvg)
  eggSvg.innerHTML = '<defs><clipPath id="grow-egg-clip"><circle r="0"/></clipPath></defs>' +
    '<g class="grow-egg-cells"><path clip-path="url(#grow-egg-clip)"/><circle class="grow-egg-ring"/><path class="grow-egg-cross"/></g>' +
    '<path class="grow-egg-trace"/>'
  const eggCells = eggSvg.querySelector<SVGGElement>('.grow-egg-cells')
  const eggClip = eggSvg.querySelector<SVGCircleElement>('#grow-egg-clip circle')
  const eggPath = eggCells?.querySelector<SVGPathElement>('path')
  const eggRing = eggSvg.querySelector<SVGCircleElement>('.grow-egg-ring')
  const eggCross = eggSvg.querySelector<SVGPathElement>('.grow-egg-cross')
  const eggTrace = eggSvg.querySelector<SVGPathElement>('.grow-egg-trace')
  let traced = 0 // how far the mouse has moved since its button went down
  let traceD = ''

  /** The Voronoi cells of every node near the circle, as one path; the circle's clip trims them. */
  function cellsAround(x: number, y: number, r: number): string {
    const reach = r + 14
    const near = nodesWithin(strands, x, y, reach)
    if (near.length < 6) return ''
    return new Delaunay(near).voronoi([x - reach, y - reach, x + reach, y + reach]).render()
  }

  function startEgg(x: number, y: number, r: number) {
    endEgg()
    // with reduced motion the cells only show and fade: no rounds move the lines
    egg = { x, y, r, left: reduced ? 0 : EGG.rounds, lastRound: 0, phase: 'relax', t0: performance.now(), until: 0 }
    for (const c of [eggClip, eggRing]) {
      c?.setAttribute('cx', String(x))
      c?.setAttribute('cy', String(y))
      c?.setAttribute('r', String(r))
    }
    eggCross?.setAttribute('d', `M${String(x - 5)} ${String(y)}h10M${String(x)} ${String(y - 5)}v10`)
    main.dataset.egg = 'relax'
    requestAnimationFrame(eggFrame)
  }

  function endEgg() {
    egg = null
    eggPath?.removeAttribute('d')
    if (eggCells) eggCells.style.opacity = '0'
    delete main.dataset.egg
  }

  function eggFrame(now: number) {
    if (!egg) return
    if (egg.phase === 'relax') {
      if (!running) request() // a still canvas has no safe points of its own: make one
      if (egg.left <= 0) {
        egg.phase = 'hold'
        egg.until = now + EGG.hold
      }
    } else if (egg.phase === 'hold' && now > egg.until) {
      egg.phase = 'fade'
      egg.until = now + EGG.fade
    } else if (egg.phase === 'fade' && now > egg.until) {
      endEgg()
      return
    }
    main.dataset.egg = egg.phase
    const shown = egg.phase === 'fade' ? Math.max(0, (egg.until - now) / EGG.fade) : Math.min(1, (now - egg.t0) / EGG.appear)
    if (eggCells) eggCells.style.opacity = String(shown * shown * (3 - 2 * shown))
    // the cells follow the nodes as they even out (still lines: drawn once)
    if (!reduced || !eggPath?.hasAttribute('d')) eggPath?.setAttribute('d', cellsAround(egg.x, egg.y, egg.r))
    requestAnimationFrame(eggFrame)
  }

  // the egg starts only on open paper: the same things keep their own presses as keep their clicks above
  const ownClicks = 'a, button, input, select, textarea, summary, label, .plate, .card, .model-stage, .video-stage, h1, h2, h3, p, li, td, th, dt, dd, time, figcaption'
  const paperXY = (e: PointerEvent): [number, number] => [e.clientX - (paperAt.left - sx), e.clientY - (paperAt.top - sy)]
  main.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || (e.target instanceof Element && e.target.closest(ownClicks))) return
    if (e.pointerType === 'mouse') {
      // a loop drawn on open paper with the button held
      e.preventDefault() // no words get selected while it is drawn
      getSelection()?.removeAllRanges() // which also keeps the browser from clearing words selected before (QA, 26 Dec 2026)
      try {
        main.setPointerCapture(e.pointerId)
      } catch { /* a pointer the browser no longer knows */ }
      const at = paperXY(e)
      drawing = [at]
      traced = 0
      traceD = `M${at[0].toFixed(1)} ${at[1].toFixed(1)}`
      eggTrace?.setAttribute('d', traceD)
      eggTrace?.classList.remove('is-gone')
    } else if (e.pointerType === 'touch') {
      // a finger: a long press that stays put draws the circle round it; a finger that moves is scrolling
      const at = paperXY(e), x0 = e.clientX, y0 = e.clientY, id = e.pointerId
      let fired = false
      const timer = window.setTimeout(() => {
        fired = true
        swallow = Infinity // until the finger lifts
        startEgg(at[0], at[1], EGG.radius)
      }, EGG.holdMs)
      const end = (ev: PointerEvent) => {
        if (ev.pointerId !== id) return
        if (ev.type === 'pointermove' && (fired || Math.hypot(ev.clientX - x0, ev.clientY - y0) < EGG.still)) return
        clearTimeout(timer)
        if (fired) swallow = performance.now() + EGG.swallowMs
        main.removeEventListener('pointermove', end)
        main.removeEventListener('pointerup', end)
        main.removeEventListener('pointercancel', end)
      }
      main.addEventListener('pointermove', end)
      main.addEventListener('pointerup', end)
      main.addEventListener('pointercancel', end)
    }
  })
  main.addEventListener('pointermove', (e) => {
    if (!drawing || e.pointerType !== 'mouse') return
    const p = paperXY(e), q = drawing[drawing.length - 1] ?? p
    const d = Math.hypot(p[0] - q[0], p[1] - q[1])
    if (d < 2) return
    traced += d
    drawing.push(p)
    traceD += `L${p[0].toFixed(1)} ${p[1].toFixed(1)}`
    eggTrace?.setAttribute('d', traceD)
  })
  const finish = (e: PointerEvent) => {
    if (!drawing || e.pointerType !== 'mouse') return
    const pts = drawing
    drawing = null
    if (traced > 6) swallow = performance.now() + EGG.swallowMs // a drag, not a click
    eggTrace?.classList.add('is-gone') // the pencil line fades; the compass circle takes its place if it was a loop
    const c = loopCircle(pts)
    if (c) startEgg(...c)
  }
  main.addEventListener('pointerup', finish)
  main.addEventListener('pointercancel', finish)
  main.addEventListener('contextmenu', (e) => { if (performance.now() < swallow) e.preventDefault() }) // a long press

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
