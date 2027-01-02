// The detail callout on a sheet's picture (board V-13, A1 and A2, Gil's pick C, 9 Dec 2026). Over a picture the
// mouse shows a red circle, a leader and the area under it redrawn round beside it at its scale, "Detail A ×4",
// as a drawing set's details are. A click pins it (up to three, A to C; a fourth takes the oldest's place and letter,
// and the others keep theirs), a click on a pinned circle takes it away,
// and Esc puts the live one away, then the pins. A tap does on a touch screen what a click does. Pins go into the
// address, so a detail can be shared. The detail is drawn from the picture's own file, which the page has already
// downloaded, and never enlarges past the file's pixels. The rules are in src/lib/detail.ts.
// It is off until the visitor presses Magnify in the picture's title block (Gil, 15 Dec 2026), which stays on for
// their next sheets; a shared address with pins turns it on for that visit.
import { type Box, DETAILS_KEY, detailsOn, DETAIL_EDGE, DETAIL_PINS, addPin, labelBox, detailScale, letterPins, type Circle, type LetteredPin, nextLetter, pinsFromHash, pinsToHash, placeDetail, scaleText, type Pin } from '../lib/detail'

const SVG = 'http://www.w3.org/2000/svg'

interface Picture {
  img: HTMLImageElement
  plate: HTMLElement
  layer: HTMLElement
  /** Magnify, in the picture's title block (none for a picture without one) */
  button: HTMLButtonElement | null
  live: { fx: number; fy: number } | null
  pins: LetteredPin[]
}

export function setUpDetails(): void {
  const imgs = [...document.querySelectorAll<HTMLImageElement>('.big-plate > .plate:not(.print-plate) > img, .media-row .picture .plate > img')]
  if (!imgs.length) return
  const pictures: Picture[] = imgs.map((img) => {
    const plate = img.parentElement!
    plate.classList.add('has-details')
    const layer = document.createElement('div')
    layer.className = 'detail-layer'
    // a picture for the eye only: the full picture, and its alt text, are already on the page
    layer.setAttribute('aria-hidden', 'true')
    plate.append(layer)
    const go = plate.parentElement?.querySelector('.plate-tb .plate-go')
    let button: HTMLButtonElement | null = null
    if (go) {
      button = document.createElement('button')
      button.type = 'button'
      button.className = 'magnify-button'
      button.textContent = 'Magnify'
      go.prepend(button)
    }
    return { img, plate, layer, button, live: null, pins: [] }
  })
  let stored: string | null = null
  try {
    stored = localStorage.getItem(DETAILS_KEY)
  } catch {
    // storage blocked: it starts off each time
  }
  let on = detailsOn(stored, location.hash)
  let hushed = false // Esc put the live detail away until the pointer comes back

  /** Takes the pins from the address. */
  function readPins() {
    const read = pinsFromHash(location.hash)
    pictures.forEach((picture, i) => {
      picture.pins = letterPins(read.filter((p) => p.picture === i))
    })
  }
  const showPinned = () => pictures.find((p) => p.pins.length)?.plate.scrollIntoView({ block: 'center' })
  readPins()

  function share() {
    const pins: Pin[] = pictures.flatMap((p, i) => p.pins.map((q) => ({ picture: i, ...q })))
    const hash = pinsToHash(pins)
    if (hash || location.hash.startsWith('#details=')) history.replaceState(history.state, '', hash || location.pathname + location.search)
  }

  /** The picture's box inside its plate, and how far a detail enlarges it now (null: too little to show). */
  function measure(p: Picture) {
    const plate = p.plate.getBoundingClientRect()
    const r = p.img.getBoundingClientRect()
    // a plate under 260 px (a picture beside the 3D model on a tablet) has no room for a detail beside its circle, let alone
    // three; Full size shows it bigger instead (QA, 12 Dec 2026)
    const k = Math.min(plate.width, plate.height) < 260 ? null : detailScale(p.img.naturalWidth, r.width)
    return { left: r.left - plate.left, top: r.top - plate.top, width: r.width, height: r.height, w: plate.width, h: plate.height, k }
  }

  function draw(p: Picture) {
    p.layer.replaceChildren()
    const m = measure(p)
    if (p.button) {
      p.button.setAttribute('aria-pressed', String(on))
      // left out where it can't work on this screen (a small file, or a plate under 260 px on a phone): a greyed-out
      // button can't say why on a touch screen, and its tooltip blamed the file when the screen was the reason (QA, 15 Dec)
      p.button.hidden = !m.k
    }
    // the zoom cursor only where there is a detail to show: a file too small for ×1.5 gets none (QA, 11 Dec)
    p.plate.classList.toggle('can-zoom', on && Boolean(m.k))
    if (!on || !m.k) return
    const k = m.k
    const svg = document.createElementNS(SVG, 'svg')
    svg.classList.add('detail-marks')
    p.layer.append(svg)
    const live = p.live && !hushed ? { ...p.live, letter: nextLetter(p.pins) } : null
    // the live detail carries the letter a click would give it
    const shown: LetteredPin[] = live ? [...p.pins, live] : p.pins
    const labels = shown.map((d) => {
      const label = document.createElement('span')
      label.className = 'detail-label'
      label.textContent = `Detail ${d.letter}  ${scaleText(k)}`
      p.layer.append(label)
      return label
    })
    const lw = Math.max(...labels.map((l) => l.offsetWidth), 0)
    const lh = labels[0]?.offsetHeight || 20
    const strip = document.documentElement.classList.contains('strip-on') ? (document.querySelector('[data-strip]')?.getBoundingClientRect().bottom ?? 0) : 0
    const top = Math.max(0, strip - p.plate.getBoundingClientRect().top)
    // every detail keeps clear of the ones before it and their labels, of every ring on the picture, and of the
    // pinned title strip when it covers the top of the plate; where three can't all be clear, they all get smaller
    // (to no less than 40 px) until they are (QA, 12 Dec 2026: three pins overlapped and hid a label)
    const layout = (R: number) => {
      const rc = R / k
      const placed: Circle[] = shown.map((d) => ({ x: m.left + d.fx * m.width, y: m.top + d.fy * m.height, r: rc }))
      const boxes: Box[] = []
      let clear = true
      const spots = shown.map((d, i) => {
        const x = m.left + d.fx * m.width
        const y = m.top + d.fy * m.height
        const at = placeDetail(x, y, rc, R, m.w, m.h, 24, lh + 6, placed.filter((_, j) => j !== i), { edge: DETAIL_EDGE, labelHalf: lw / 2, top, labels: boxes })
        if (at.cover > 0) clear = false
        placed.push({ x: at.x, y: at.y, r: R + 4 })
        boxes.push(labelBox(at.x, at.y, R, lw / 2, lh + 6))
        return { x, y, at }
      })
      return { R, rc, spots, clear }
    }
    let fit = layout(radius(m))
    while (!fit.clear && fit.R * 0.85 >= 40) fit = layout(Math.round(fit.R * 0.85))
    const { R, rc } = fit
    fit.spots.forEach(({ x, y, at }, i) => {
      const d = shown[i]!
      const label = labels[i]!
      const lens = document.createElement('div')
      lens.className = d === live ? 'detail-lens is-live' : 'detail-lens'
      Object.assign(lens.style, {
        left: `${String(at.x - R)}px`,
        top: `${String(at.y - R)}px`,
        width: `${String(2 * R)}px`,
        height: `${String(2 * R)}px`,
        backgroundImage: `url("${p.img.currentSrc || p.img.src}")`,
        backgroundSize: `${String(m.width * k)}px ${String(m.height * k)}px`,
        backgroundPosition: `${String(R - d.fx * m.width * k)}px ${String(R - d.fy * m.height * k)}px`,
      })
      // lenses go under every label, so a later detail never covers an earlier one's label
      labels[0]!.before(lens)
      // the leader runs between the two circles' edges
      const a = Math.atan2(at.y - y, at.x - x)
      const mark = (tag: string, attrs: Record<string, number | string>) => {
        const e = document.createElementNS(SVG, tag)
        for (const [key, v] of Object.entries(attrs)) e.setAttribute(key, String(v))
        svg.append(e)
        return e
      }
      mark('circle', { class: 'detail-ring', cx: x, cy: y, r: rc })
      mark('line', { class: 'detail-leader', x1: x + Math.cos(a) * rc, y1: y + Math.sin(a) * rc, x2: at.x - Math.cos(a) * R, y2: at.y - Math.sin(a) * R })
      // the letter in a small circle on the ring, as a drawing set marks a detail
      const tx = x + Math.cos(-Math.PI / 4) * rc
      const ty = y + Math.sin(-Math.PI / 4) * rc
      mark('circle', { class: 'detail-tag', cx: tx, cy: ty, r: 9 })
      mark('text', { class: 'detail-tag-text', x: tx, y: ty + 4, 'text-anchor': 'middle' }).textContent = d.letter
      Object.assign(label.style, { left: `${String(at.x)}px`, top: `${String(at.y + R + 6)}px` })
    })
    if (p.live && !hushed) {
      const hint = document.createElement('span')
      hint.className = 'detail-hint'
      const touching = p.pins.findIndex((q) => near(p, q, p.live!))
      hint.textContent = touching >= 0 ? 'Click takes the detail away' : p.pins.length >= DETAIL_PINS ? `Click pins it in place of ${nextLetter(p.pins)}. Esc puts it away` : 'Click pins the detail. Esc puts it away'
      p.layer.append(hint)
    }
  }

  /** Whether two points are within one circle of each other on the picture. */
  function near(p: Picture, a: { fx: number; fy: number }, b: { fx: number; fy: number }) {
    const m = measure(p)
    if (!m.k) return false
    return Math.hypot((a.fx - b.fx) * m.width, (a.fy - b.fy) * m.height) < radius(m) / m.k
  }

  /** The detail's radius: about a quarter of the plate's shorter side, from 64 to 160 px. */
  function radius(m: { w: number; h: number }) {
    return Math.round(Math.min(160, Math.max(64, Math.min(m.w, m.h) * 0.24)))
  }

  function pointOn(p: Picture, e: PointerEvent) {
    const r = p.img.getBoundingClientRect()
    const fx = (e.clientX - r.left) / r.width
    const fy = (e.clientY - r.top) / r.height
    return fx >= 0 && fy >= 0 && fx <= 1 && fy <= 1 ? { fx, fy } : null
  }

  /** A click or a tap: takes away the pin under it, or pins a new one (a fourth replaces the oldest, letter and all). */
  function press(p: Picture, at: { fx: number; fy: number }) {
    if (!measure(p).k) return
    const hit = p.pins.findIndex((q) => near(p, q, at))
    if (hit >= 0) p.pins.splice(hit, 1)
    else p.pins = addPin(p.pins, at)
    p.live = null
    share()
    draw(p)
  }

  /** Magnify turns the callout on or off for every picture on the sheet; off puts the pins away too. */
  function toggle() {
    on = !on
    try {
      localStorage.setItem(DETAILS_KEY, on ? 'on' : 'off')
    } catch {
      // storage blocked: it holds for this page only
    }
    if (!on) {
      for (const p of pictures) {
        p.pins = []
        p.live = null
      }
      share()
    }
    for (const p of pictures) draw(p)
  }

  for (const p of pictures) {
    p.button?.addEventListener('click', toggle)
    p.img.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || !on) return
      hushed = false
      p.live = pointOn(p, e)
      draw(p)
    })
    p.img.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'touch') return
      p.live = null
      draw(p)
    })
    p.img.addEventListener('click', (e) => {
      if (!on) return
      const at = pointOn(p, e as PointerEvent)
      if (!at) return
      // a picture inside a link still follows it: the detail is for sheets, where pictures aren't links
      if (p.img.closest('a')) return
      press(p, at)
    })
    // the picture's own drag (to the desktop) would fight the detail
    p.img.draggable = false
    if (p.img.complete) draw(p)
    else p.img.addEventListener('load', () => draw(p), { once: true })
    new ResizeObserver(() => draw(p)).observe(p.plate)
  }

  addEventListener('keydown', (e) => {
    // an open dialog (the full-size view) takes its own Esc; the pins stay
    if (e.key !== 'Escape' || !on || document.querySelector('dialog[open]')) return
    const live = pictures.find((p) => p.live && !hushed)
    if (live) {
      hushed = true
      draw(live)
      return
    }
    if (!pictures.some((p) => p.pins.length)) return
    for (const p of pictures) {
      p.pins = []
      draw(p)
    }
    share()
  })

  // a shared link opened while its sheet is already on the screen changes only the address
  // (QA, 2 Jan 2027); Back from it takes the address's pins away again
  addEventListener('hashchange', () => {
    const some = pinsFromHash(location.hash).length > 0
    if (!some && location.hash) return // another place on the page: the pins stay
    if (some) on = true
    readPins()
    for (const p of pictures) draw(p)
    showPinned()
  })
  showPinned()
}
