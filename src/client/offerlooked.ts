// The quiet way in to "Where you look" (src/client/looked.ts): the size in a sheet picture's title block, as the
// size under a 3D model opens it at its real size. The view itself is fetched on the first press.
export function setUpLooked(): void {
  for (const img of document.querySelectorAll<HTMLImageElement>('.big-plate > .plate:not(.print-plate) > img, .media-row .picture .plate > img')) {
    const cell = img.closest('figure')?.querySelector<HTMLElement>('.plate-tb .plate-size')
    if (!cell) continue
    const words = cell.textContent ?? ''
    const wrap = document.createElement('span')
    wrap.className = 'has-tip'
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'size-button'
    button.textContent = words
    button.setAttribute('aria-label', `${words}. See where you look`)
    const tip = document.createElement('span')
    tip.className = 'tip'
    tip.setAttribute('role', 'tooltip')
    tip.textContent = 'Where do you look?'
    wrap.append(button, tip)
    cell.replaceChildren(wrap)
    button.addEventListener('click', (e) => {
      if (e.detail) button.blur() // no tooltip left up
      const open = () => import('./looked').then((m) => m.openLooked(img, button))
      // the picture itself may still be on its way
      void img.decode().then(open).catch(() => {
        // in the block itself: a touch screen shows no tooltip
        button.textContent = 'This didn’t load. Reload the page to try again.'
        button.removeAttribute('aria-label')
      })
    })
  }
}
