// Keeps each tooltip inside the window: the stylesheet hangs a tip from its control's left or right edge, which on a
// phone can put it off the screen, so just before it shows, slide it back in (src/lib/tips.ts does the sum).
import { tipShift } from '../lib/tips'

export function setUpTips() {
  const place = (e: Event) => {
    const host = e.target instanceof Element ? e.target.closest('.has-tip') : null
    const tip = host?.querySelector<HTMLElement>('.tip')
    if (!tip) return
    const was = parseFloat(tip.style.getPropertyValue('--tip-x')) || 0
    const r = tip.getBoundingClientRect()
    const dx = tipShift(r.left - was, r.right - was, document.documentElement.clientWidth)
    tip.style.setProperty('--tip-x', `${String(Math.round(dx))}px`)
  }
  document.addEventListener('pointerover', place)
  document.addEventListener('focusin', place)
}
