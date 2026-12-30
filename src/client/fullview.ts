// The full-size view (board V-13, A, Gil's pick C, 9 Dec 2026): the Full size link under a sheet's picture opens it
// over the whole window, fitted at first; "1 : 1" shows the file's own pixels, and a double-click or double-tap
// switches between them, keeping the point under it in place. 1 : 1 is a file pixel to a CSS pixel, as when a browser
// opens a picture on its own; Fit never enlarges past it. A drag, the arrow keys or a finger move round a
// picture bigger than the window, and a phone can pinch as usual. Esc, Close or the browser's Back goes back, to the
// button: opening it adds a step to the history, and closing it takes the step away (QA, 26 Dec 2026: on a phone, Back
// is how people close a picture, and it left the page). This is the
// way in for a keyboard and a screen reader, so the detail callout is never the only way to see a detail.

let dialog: HTMLDialogElement | null = null
/** The history step the open picture stands on. */
const STEP = 'fullView'
const onStep = () => !!(history.state as Record<string, unknown> | null)?.[STEP]

function build(): HTMLDialogElement {
  const d = document.createElement('dialog')
  d.className = 'full-view'
  d.innerHTML = `<div class="fv-bar"><span class="fv-title"></span><span class="seg" role="group" aria-label="Size"><button type="button" data-zoom="fit" aria-pressed="true">Fit</button><button type="button" data-zoom="full" aria-pressed="false">1 : 1</button></span><button type="button" class="fv-close">Close</button></div><div class="fv-pan" tabindex="0"><img alt=""></div>`
  document.body.append(d)
  const pan = d.querySelector<HTMLElement>('.fv-pan')!
  const img = pan.querySelector('img')!
  img.draggable = false // the browser's own image drag would take the pointer away from the pan
  let full = false

  /** Switches between Fit and 1 : 1, keeping the picture's point under (cx, cy) on the screen where it was. */
  function zoom(toFull: boolean, cx = pan.clientWidth / 2, cy = pan.clientHeight / 2) {
    const r = img.getBoundingClientRect()
    const p = pan.getBoundingClientRect()
    const fx = (cx + p.left - r.left) / r.width
    const fy = (cy + p.top - r.top) / r.height
    full = toFull
    pan.classList.toggle('is-full', full)
    img.style.width = full ? `${String(img.naturalWidth)}px` : ''
    for (const b of d.querySelectorAll<HTMLButtonElement>('[data-zoom]')) b.setAttribute('aria-pressed', String((b.dataset.zoom === 'full') === full))
    if (full) {
      // where the point is now (a picture narrower than the window sits centred), then scroll it back under (cx, cy)
      const n = img.getBoundingClientRect()
      pan.scrollLeft += n.left - p.left + fx * n.width - cx
      pan.scrollTop += n.top - p.top + fy * n.height - cy
    }
  }
  /** 1 : 1 is the browser's own: a file pixel to a CSS pixel. When Fit already shows that much, there is nothing more. */
  function check() {
    const one = d.querySelector<HTMLButtonElement>('[data-zoom="full"]')!
    const pad = parseFloat(getComputedStyle(img).paddingLeft) + parseFloat(getComputedStyle(img).paddingRight)
    const more = img.naturalWidth > img.getBoundingClientRect().width - pad + 1
    one.disabled = !more && !full
    one.title = one.disabled ? 'The picture is already at full size' : ''
  }
  img.addEventListener('load', check)
  d.addEventListener('zoom-check', check)
  // a turned phone or a resized window changes what Fit shows (QA, 30 Dec 2026)
  addEventListener('resize', () => { if (d.open) check() })
  d.addEventListener('zoom-reset', () => zoom(false))
  for (const b of d.querySelectorAll<HTMLButtonElement>('[data-zoom]')) b.addEventListener('click', () => zoom(b.dataset.zoom === 'full'))
  d.querySelector('.fv-close')!.addEventListener('click', () => d.close())
  pan.addEventListener('dblclick', (e) => {
    if (!full && d.querySelector<HTMLButtonElement>('[data-zoom="full"]')!.disabled) return
    const p = pan.getBoundingClientRect()
    zoom(!full, e.clientX - p.left, e.clientY - p.top)
  })
  pan.addEventListener('keydown', (e) => {
    if ((e.key === '+' || e.key === '=') && !d.querySelector<HTMLButtonElement>('[data-zoom="full"]')!.disabled) zoom(true)
    else if (e.key === '-') zoom(false)
  })
  // a mouse drags the picture round; a finger scrolls it natively
  let drag: { x: number; y: number; left: number; top: number } | null = null
  pan.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || !full) return
    drag = { x: e.clientX, y: e.clientY, left: pan.scrollLeft, top: pan.scrollTop }
    pan.setPointerCapture(e.pointerId)
    pan.classList.add('is-dragging')
  })
  pan.addEventListener('pointermove', (e) => {
    if (!drag) return
    pan.scrollLeft = drag.left - (e.clientX - drag.x)
    pan.scrollTop = drag.top - (e.clientY - drag.y)
  })
  const stop = () => {
    drag = null
    pan.classList.remove('is-dragging')
  }
  pan.addEventListener('pointerup', stop)
  pan.addEventListener('lostpointercapture', stop)
  pan.addEventListener('pointercancel', stop)
  d.addEventListener('close', () => {
    document.documentElement.classList.remove('fv-open')
    if (onStep()) history.back() // closed by Esc or Close: its step goes too, so the next Back leaves the page
  })
  return d
}

export function setUpFullView(): void {
  let reopen: (() => void) | null = null
  // a reload keeps the step but not the open picture, so the step is taken back too: left there, it was one press of
  // Back that seemed to do nothing (QA, 30 Dec 2026)
  if (onStep()) history.back()
  addEventListener('popstate', () => {
    if (!onStep()) dialog?.close()
    else if (!dialog?.open) reopen?.() // Forward again
  })
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a.full-button')) {
    const img = link.closest('figure')?.querySelector<HTMLImageElement>('.plate > img, .post-pic > img')
    if (!img) continue
    link.addEventListener('click', (e) => {
      // a new tab or window, or a download, opens the file itself, as the link says
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      e.preventDefault()
      show()
      history.pushState({ [STEP]: true }, '')
      reopen = show
    })
    const show = () => {
      dialog ??= build()
      const big = dialog.querySelector<HTMLImageElement>('.fv-pan img')!
      big.src = img.currentSrc || img.src
      big.alt = img.alt
      dialog.querySelector('.fv-title')!.textContent = document.querySelector('main h1')?.textContent ?? ''
      dialog.setAttribute('aria-label', `${img.alt}, full size`)
      dialog.dispatchEvent(new Event('zoom-reset'))
      document.documentElement.classList.add('fv-open')
      dialog.showModal()
      dialog.querySelector<HTMLElement>('.fv-pan')!.focus()
      dialog.dispatchEvent(new Event('zoom-check'))
    }
  }
  // In a row beside the 3D model, the picture's title block is as tall as the model's, so their top rules are level
  // whether the model's buttons take one line or three.
  for (const row of document.querySelectorAll<HTMLElement>('.media-row')) {
    const mine = row.querySelector<HTMLElement>('.picture .plate-tb')
    const theirs = row.querySelector<HTMLElement>('.model-tb')
    if (!mine || !theirs) continue
    const level = () => {
      mine.style.minHeight = ''
      if (getComputedStyle(row).display === 'flex') mine.style.minHeight = `${String(theirs.offsetHeight)}px`
    }
    new ResizeObserver(level).observe(theirs)
  }
}
