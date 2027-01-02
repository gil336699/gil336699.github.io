// The only script on the site. It draws the zone marks round the screen sheet in the browser's millimetres,
// picks the scale bar's length, shows a new park in the key plan on each reload or visit, and pins the title strip
// to the top of the window once the header has scrolled away, with a copy of the key plan in the window's
// bottom-right corner on wide screens until the foot of the sheet comes into view. On a sheet with a 3D
// model it also loads the viewer (with three.js) as its own file, only when the model comes into view, and on a
// sheet with videos it plays them (src/client/videos.ts). On the work index it packs the plates (src/client/pack.ts),
// and on the home page it loads the growth line (src/client/growth.ts) as its own file once the page has drawn; on
// Journal and Tools it loads their field background (src/client/field.ts) the same way, and on About and Contact
// their school of fish (src/client/boids.ts).
// It also slides any tooltip that would run off the window back in (src/client/tips.ts), and adds the Flock control:
// a small button in the title block (and the F key) that lets a flock of simulated cursors out over any page
// (src/client/flockcontrol.ts; the flock itself, src/client/cursorflock.ts, is its own file).
// Everything else is plain HTML.
import { cornerCopy, parkForPage } from '../lib/keyplan'
import { loadPlan, megabytes } from '../viewer/drawing'
import { NOMINAL_PX_PER_MM, barFor, fieldEdges, zoneLetter } from '../lib/zones'
import { setUpVideos } from './videos'
import { setUpCardVideos } from './cardvideos'
import { setUpDetails } from './detail'
import { setUpZoneCursor } from './zonecursor'
import { setUpFullView } from './fullview'
import { setUpLooked } from './offerlooked'
import { setUpPack } from './pack'
import { setUpTips } from './tips'
import { setUpFlockControl } from './flockcontrol'
import { setUpSoundControl } from './soundcontrol'
import { lookFor } from '../lib/fieldpages'

document.documentElement.classList.add('js')

function drawZones() {
  const sheet = document.querySelector<HTMLElement>('[data-sheet]')
  if (!sheet) return
  const pxPerMm = NOMINAL_PX_PER_MM
  for (const strip of sheet.querySelectorAll<HTMLElement>('.zone-strip')) {
    if (strip.offsetParent === null) {
      strip.replaceChildren()
      continue
    }
    const across = strip.dataset.edge === 'top' || strip.dataset.edge === 'bottom'
    const lengthPx = across ? sheet.offsetWidth : sheet.offsetHeight
    const edges = fieldEdges(lengthPx / pxPerMm).map((v) => v * pxPerMm)
    const parts: HTMLElement[] = []
    edges.slice(0, -1).forEach((start, i) => {
      const field = document.createElement('span')
      field.textContent = across ? String(i + 1) : zoneLetter(i)
      field.style.setProperty(across ? 'left' : 'top', `${String(start)}px`)
      field.style.setProperty(across ? 'width' : 'height', `${String((edges[i + 1] ?? start) - start)}px`)
      parts.push(field)
    })
    const centre = document.createElement('i')
    centre.className = 'centre'
    centre.style.setProperty(across ? 'left' : 'top', `${String(lengthPx / 2)}px`)
    parts.push(centre)
    strip.replaceChildren(...parts)
  }
  drawScaleBars()
}

/** Gives each footer scale bar the longest length (50, 20 or 10 mm) that fits its cell, with room for "mm". */
function drawScaleBars() {
  for (const bar of document.querySelectorAll<HTMLElement>('[data-scale-bar]')) {
    const cell = bar.parentElement
    if (!cell || bar.offsetParent === null) continue
    const pad = getComputedStyle(cell)
    const room = cell.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight) - 24
    const { length, block } = barFor(room)
    bar.style.setProperty('--len', String(length))
    bar.style.setProperty('--seg', String(block))
    const labels = bar.querySelectorAll('.sb-n')
    // a 10 mm bar is too short for a middle label: "5" ran into "10 mm" on a 320 px phone (QA, 17 Dec 2026)
    if (labels[1]) labels[1].textContent = length <= 10 ? '' : String(length / 2)
    if (labels[2]) labels[2].textContent = `${String(length)} mm`
  }
}

let queued = false
function redraw() {
  if (queued) return
  queued = true
  requestAnimationFrame(() => {
    queued = false
    drawZones()
    liftPlanTips()
  })
}

// The footer plan's tooltips hang above the "Sheet" label and number, not over them (QA, 12 Dec 2026): site.css lifts
// them by the distance from the label's top to the plan's top, measured here so it follows the text size.
function liftPlanTips() {
  const cell = document.querySelector<HTMLElement>('.tb-num')
  const plan = cell?.querySelector('.keyplan')
  const label = cell?.querySelector('.label')
  if (!cell || !plan || !label) return
  const lift = plan.getBoundingClientRect().top - label.getBoundingClientRect().top
  if (lift > 0) cell.style.setProperty('--kp-lift', `${String(Math.round(lift))}px`)
}

// Redraw when the sheet changes size, and when the window moves to a screen with another pixel density.
const sheet = document.querySelector('[data-sheet]')
if (sheet) new ResizeObserver(redraw).observe(sheet)
function watchDensity() {
  matchMedia(`(resolution: ${String(devicePixelRatio)}dppx)`).addEventListener(
    'change',
    () => {
      redraw()
      watchDensity()
    },
    { once: true },
  )
}
watchDensity()
drawZones()

// ---- the key plan's park: new on each reload or visit, the same while browsing ----
// Every page inlines park 0. The park picked for this tab is kept in sessionStorage, so going from page to page
// keeps it, while a reload or a new tab picks another from /park/<n>.svg (never the one just shown). The saved
// park carries the pool's fingerprint, so after a new build an open tab drops the old drawing for a new one.
const PARK_KEY = 'gil-park'
interface PickedPark {
  n: number
  svg: string
  id: string
}

function showPark(picked: PickedPark) {
  for (const plan of document.querySelectorAll<HTMLElement>('.keyplan[data-park]')) {
    const art = plan.querySelector('.kp-art')
    if (!art || plan.dataset.park === String(picked.n)) continue
    const here = (plan.dataset.here ?? '').split(' ').filter(Boolean)
    art.innerHTML = parkForPage(picked.svg, plan.dataset.prefix ?? 'kpf', here) // the printed copy follows by reference
    plan.dataset.park = String(picked.n)
  }
  fillCorner() // the corner's copy is drawn again from the footer's
}

function readPark(id: string): PickedPark | null {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(PARK_KEY) ?? 'null')
    if (saved && typeof saved === 'object' && 'n' in saved && 'svg' in saved && 'id' in saved && typeof saved.n === 'number' && typeof saved.svg === 'string' && saved.id === id)
      return { n: saved.n, svg: saved.svg, id }
  } catch {
    // storage blocked or the entry spoiled: pick afresh
  }
  return null
}

async function pickPark() {
  const plan = document.querySelector<HTMLElement>('.keyplan[data-park]')
  if (!plan) return
  const size = Number(plan.dataset.pool)
  const id = plan.dataset.poolId ?? ''
  const saved = readPark(id)
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  if (saved && saved.n < size && nav?.type !== 'reload') {
    showPark(saved)
    return
  }
  if (!(size > 1)) return
  const last = saved?.n ?? Number(plan.dataset.park)
  let n = Math.floor(Math.random() * (size - 1))
  if (n >= last) n++
  try {
    const res = await fetch(`/park/${String(n)}.svg?v=${id}`) // a new build gets past the browser's cache
    if (!res.ok) return
    const picked = { n, svg: await res.text(), id }
    showPark(picked)
    try {
      sessionStorage.setItem(PARK_KEY, JSON.stringify(picked))
    } catch {
      // storage full or blocked: this page still shows the new park
    }
  } catch {
    // offline: keep the park the page came with
  }
}
void pickPark()

// ---- the 3D model on a work sheet ----
function setUpModels() {
  const figures = document.querySelectorAll<HTMLElement>('figure[data-model]')
  if (!figures.length) return
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  const plan = loadPlan({
    saveData: connection?.saveData === true,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  })
  for (const fig of figures) {
    const note = fig.querySelector<HTMLElement>('.model-note')
    const start = (focus = false) => {
      import('../viewer/viewer')
        .then((m) => {
          m.startViewer(fig, plan.turn)
          // the button that had the focus is gone: the model takes it, so the keyboard carries on from there
          if (focus) fig.querySelector<HTMLCanvasElement>('.model-canvas')?.focus()
        })
        .catch(() => {
          if (note) note.textContent = 'The 3D viewer didn’t load. Reload the page to try again.'
        })
    }
    if (plan.load === 'button') {
      const button = fig.querySelector<HTMLButtonElement>('.model-load')
      if (!button) continue
      button.textContent = `View in 3D, ${megabytes(Number(fig.dataset.bytes))}`
      button.hidden = false
      if (note) note.hidden = true
      button.addEventListener('click', () => {
        const had = document.activeElement === button
        button.hidden = true
        start(had)
      }, { once: true })
      continue
    }
    if (note) note.textContent = 'The 3D model loads as it comes into view.'
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      seen.disconnect()
      start()
    }, { rootMargin: '200px' })
    seen.observe(fig)
  }
}
setUpModels()
setUpVideos()
setUpDetails()
setUpCardVideos()
setUpFullView()
setUpLooked()
setUpZoneCursor()
setUpPack()
setUpTips()
setUpSoundControl()
setUpFlockControl()

// ---- the growth line on the home page (src/client/growth.ts): its own file, loaded after the page has drawn ----
function setUpGrowth() {
  const hero = document.querySelector<HTMLElement>('.hero')
  if (!hero) return
  const go = () =>
    setTimeout(() => {
      import('./growth').then((m) => m.startGrowth(hero)).catch(() => undefined) // no growth line: the page is as it was
    }, 150)
  if (document.readyState === 'complete') go()
  else addEventListener('load', go, { once: true })
}
setUpGrowth()

// ---- the background of the pages without art: the field (src/client/field.ts) or the school of fish
// (src/client/boids.ts), each its own file, loaded after the page has drawn ----
function setUpField() {
  const look = lookFor(location.pathname)
  const main = document.querySelector<HTMLElement>('main')
  if (!look || !main) return
  const go = () =>
    setTimeout(() => {
      if (look === 'boids') import('./boids').then((m) => m.startBoids(main, location.pathname.startsWith('/about') ? 'about' : 'contact')).catch(() => undefined)
      else import('./field').then((m) => m.startField(main, look)).catch(() => undefined) // no background: the page is as it was
    }, 150)
  if (document.readyState === 'complete') go()
  else addEventListener('load', go, { once: true })
}
setUpField()

// ---- the pinned title strip: shown once the header has scrolled up out of the window ----
function setUpStrip() {
  const head = document.querySelector('.tb-head')
  if (!head || !document.querySelector('[data-strip]')) return
  new IntersectionObserver((entries) => {
    const last = entries[entries.length - 1]
    if (last) document.documentElement.classList.toggle('strip-on', !last.isIntersecting && last.boundingClientRect.bottom <= 0)
  }).observe(head)
}
setUpStrip()

// ---- the corner key plan: the footer's plan, shown with the strip until the foot of the sheet comes into view ----
// site.css shows it only on wide screens (html.strip-on, not html.foot-in), where the strip drops its small plan.
// The foot is Previous and Next on a work sheet, or else the footer, so the plan never covers those links and
// there are never two key plans on the screen.
function fillCorner() {
  const corner = document.querySelector('[data-corner]')
  const plan = document.querySelector('.tb-num .keyplan')
  if (corner && plan) corner.innerHTML = cornerCopy(plan.outerHTML)
}
function setUpCorner() {
  const foot = document.querySelector('main .pager') ?? document.querySelector('.tb-foot')
  if (!foot || !document.querySelector('[data-corner]')) return
  fillCorner()
  new IntersectionObserver((entries) => {
    const last = entries[entries.length - 1]
    if (last) document.documentElement.classList.toggle('foot-in', last.isIntersecting || last.boundingClientRect.top < 0)
  }).observe(foot)
  // It also steps aside while a title block with buttons (Full size, the 3D and video controls) passes through the
  // bottom of the window, where it sits; before, it covered Full size on 68 of 74 sheets (QA, 11 Dec 2026).
  const blocks = document.querySelectorAll('main .plate-tb, main .model-tb, main .video-tb')
  const under = new Set<Element>()
  const watch = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) under.add(e.target)
        else under.delete(e.target)
      }
      document.documentElement.classList.toggle('tb-in', under.size > 0)
    },
    { rootMargin: '-70% 0px 0px 0px' },
  )
  for (const b of blocks) watch.observe(b)
  // And it fades while a card or the home page's plate is under it, so it never sits on a card's corner or title
  // block (QA 15 Dec 2026, Gil's pick), or while a paragraph is, as it hid the ends of up to four lines of a sheet's
  // notes (QA, 26 Dec 2026); over open paper it comes back.
  const corner = document.querySelector<HTMLElement>('[data-corner]')
  const cards = document.querySelectorAll('main .card, main .hero-plate')
  const words = [...document.querySelectorAll('main :is(p, li, h1, h2, h3, td, th, dt, dd, figcaption)')].filter((el) => !el.closest('.card, .hero-plate'))
  if (!corner || cards.length + words.length === 0) return
  const line = document.createRange()
  let queued = false
  const check = () => {
    queued = false
    const c = corner.getBoundingClientRect() // the box with its border; nothing while it is hidden
    const over = (r: DOMRect) => r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top
    // a paragraph counts by its words, not its box, which may run wider; the whole paragraph's, so the plan doesn't
    // blink as longer and shorter lines pass under it
    const wordsUnder = (el: Element) => {
      if (!over(el.getBoundingClientRect())) return false
      line.selectNodeContents(el)
      return over(line.getBoundingClientRect())
    }
    const hit = c.width > 0 && ([...cards].some((el) => over(el.getBoundingClientRect())) || words.some(wordsUnder))
    document.documentElement.classList.toggle('kp-over', hit)
  }
  const queue = () => {
    if (queued) return
    queued = true
    requestAnimationFrame(check)
  }
  addEventListener('scroll', queue, { passive: true })
  addEventListener('resize', queue)
  // and again when the plan itself comes or goes (the strip, the foot, a title block), so it never shows for a frame
  // over a card before the next scroll
  new MutationObserver(queue).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  queue()
}
setUpCorner()
