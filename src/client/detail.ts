// The detail callout on a sheet's picture (board V-13, A1 and A2, Gil's pick C, 9 Dec 2026). Over a picture the
// mouse shows a red circle, a leader and the area under it redrawn round beside it at its scale, "Detail A ×4",
// as a drawing set's details are. A click pins it (up to three, A to C), a click on a pinned circle takes it away,
// and Esc puts the live one away, then the pins. A tap does on a touch screen what a click does. Pins go into the
// address, so a detail can be shared. The detail is drawn from the picture's own file, which the page has already
// downloaded, and never enlarges past the file's pixels. The rules are in src/lib/detail.ts.
import { DETAIL_LETTERS, DETAIL_PINS, detailScale, type Circle, pinsFromHash, pinsToHash, placeDetail, scaleText, type Pin } from '../lib/detail'

const SVG = 'http://www.w3.org/2000/svg'

interface Picture {
  img: HTMLImageElement
  plate: HTMLElement
  layer: HTMLElement
  live: { fx: number; fy: number } | null
  pins: { fx: number; fy: number }[]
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
    return { img, plate, layer, live: null, pins: [] }
  })
  let hushed = false // Esc put the live detail away until the pointer comes back

  for (const p of pinsFromHash(location.hash)) {
    const picture = pictures[p.picture]
    if (picture) picture.pins.push({ fx: p.fx, fy: p.fy })
  }

  function share() {
    const pins: Pin[] = pictures.flatMap((p, i) => p.pins.map((q) => ({ picture: i, ...q })))
    const hash = pinsToHash(pins)
    if (hash || location.hash.startsWith('#details=')) history.replaceState(history.state, '', hash || location.pathname + location.search)
  }

  /** The picture's box inside its plate, and how far a detail enlarges it now (null: too little to show). */
  function measure(p: Picture) {
    const plate = p.plate.getBoundingClientRect()
    const r = p.img.getBoundingClientRect()
    const k = detailScale(p.img.naturalWidth, r.width)
    return { left: r.left - plate.left, top: r.top - plate.top, width: r.width, height: r.height, w: plate.width, h: plate.height, k }
  }

  function draw(p: Picture) {
    p.layer.replaceChildren()
    const m = measure(p)
    // the zoom cursor only where there is a detail to show: a file too small for ×1.5 gets none (QA, 11 Dec)
    p.plate.classList.toggle('can-zoom', Boolean(m.k))
    if (!m.k) return
    const k = m.k
    const R = radius(m)
    const rc = R / k
    const svg = document.createElementNS(SVG, 'svg')
    svg.classList.add('detail-marks')
    p.layer.append(svg)
    const shown = p.live && !hushed ? [...p.pins, p.live] : p.pins
    // every detail keeps clear of the ones before it, and of every ring on the picture
    const placed: Circle[] = shown.map((d) => ({ x: m.left + d.fx * m.width, y: m.top + d.fy * m.height, r: rc }))
    shown.forEach((d, i) => {
      const letter = DETAIL_LETTERS[i] ?? DETAIL_LETTERS[DETAIL_LETTERS.length - 1]!
      const x = m.left + d.fx * m.width
      const y = m.top + d.fy * m.height
      const at = placeDetail(x, y, rc, R, m.w, m.h, 24, 26, placed.filter((_, j) => j !== i))
      placed.push({ x: at.x, y: at.y, r: R })
      const lens = document.createElement('div')
      lens.className = d === p.live ? 'detail-lens is-live' : 'detail-lens'
      Object.assign(lens.style, {
        left: `${String(at.x - R)}px`,
        top: `${String(at.y - R)}px`,
        width: `${String(2 * R)}px`,
        height: `${String(2 * R)}px`,
        backgroundImage: `url("${p.img.currentSrc || p.img.src}")`,
        backgroundSize: `${String(m.width * k)}px ${String(m.height * k)}px`,
        backgroundPosition: `${String(R - d.fx * m.width * k)}px ${String(R - d.fy * m.height * k)}px`,
      })
      p.layer.append(lens)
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
      mark('text', { class: 'detail-tag-text', x: tx, y: ty + 4, 'text-anchor': 'middle' }).textContent = letter
      const label = document.createElement('span')
      label.className = 'detail-label'
      label.textContent = `Detail ${letter}  ${scaleText(k)}`
      Object.assign(label.style, { left: `${String(at.x)}px`, top: `${String(at.y + R + 6)}px` })
      p.layer.append(label)
    })
    if (p.live && !hushed) {
      const hint = document.createElement('span')
      hint.className = 'detail-hint'
      const touching = p.pins.findIndex((q) => near(p, q, p.live!))
      hint.textContent = touching >= 0 ? 'Click takes the detail away' : p.pins.length >= DETAIL_PINS ? 'Click pins it in place of A. Esc puts it away' : 'Click pins the detail. Esc puts it away'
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

  /** A click or a tap: takes away the pin under it, or pins a new one (a fourth replaces the oldest). */
  function press(p: Picture, at: { fx: number; fy: number }) {
    if (!measure(p).k) return
    const hit = p.pins.findIndex((q) => near(p, q, at))
    if (hit >= 0) p.pins.splice(hit, 1)
    else {
      if (p.pins.length >= DETAIL_PINS) p.pins.shift()
      p.pins.push(at)
    }
    p.live = null
    share()
    draw(p)
  }

  for (const p of pictures) {
    p.img.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return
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
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return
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

  if (pictures.some((p) => p.pins.length)) pictures.find((p) => p.pins.length)?.plate.scrollIntoView({ block: 'center' })
}
