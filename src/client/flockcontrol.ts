// The Flock control and the F key (storyboard E of the reel boards; Gil's picks, 17 Dec 2026: an easter egg first, and a
// small Flock control in the title block for phones, which have no F key). A small button at the top right of the
// title block lets a flock of simulated cursors out over the page and calls it back; F does the same. The flock
// (src/client/cursorflock.ts) is its own file, fetched on the first press. The choice lasts the visit (sessionStorage):
// on the next page the flock pours out from where you clicked, and a page brought back by Back follows it too. Forced colours or more contrast: no control, as the
// backgrounds there are plain paper.
import { flockKey } from '../lib/flockkey'
import { tools } from './tbtools'

const KEY = 'cursor-flock'
const AT = 'cursor-flock-at'
const TIP_OFF = 'Let a flock of cursors out (F). Each follows its 7 nearest neighbours, you among them. Rest, and they land on the works.'
const TIP_ON = 'Call the flock back (F)'
const TIP_FAIL = 'The flock didn’t load. Reload the page to try again.'

export function setUpFlockControl(): void {
  if (matchMedia('(forced-colors: active), (prefers-contrast: more)').matches) return
  const head = document.querySelector<HTMLElement>('.tb-head')
  if (!head) return
  const wrap = document.createElement('span')
  wrap.className = 'has-tip flock-ctl'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'flock-button'
  button.setAttribute('aria-pressed', 'false')
  button.setAttribute('aria-keyshortcuts', 'F')
  // an arrow pointer, drawn as the flock draws its cursors
  button.innerHTML = '<svg viewBox="0 0 10 15" aria-hidden="true" focusable="false"><path d="M1 1v10.4l2.5-2.1 1.8 4.2 1.6-.7-1.8-4.1H9.4z"/></svg><span class="flock-word">Flock</span>'
  const tip = document.createElement('span')
  tip.className = 'tip'
  tip.id = 'flock-tip'
  tip.setAttribute('role', 'tooltip')
  tip.textContent = TIP_OFF
  button.setAttribute('aria-describedby', tip.id)
  const said = document.createElement('span')
  said.className = 'vh'
  said.setAttribute('role', 'status')
  wrap.append(button, tip, said)
  tools(head).append(wrap)

  // where your pointer last was, in window px: the flock comes out there, and on the next page
  let at: [number, number] | null = null
  addEventListener('pointermove', (e) => { at = [e.clientX, e.clientY] }, { passive: true })
  addEventListener('pointerdown', (e) => { at = [e.clientX, e.clientY] }, { passive: true })
  const buttonAt = (): [number, number] => {
    const r = button.getBoundingClientRect()
    return [r.left + r.width / 2, r.top + r.height / 2]
  }

  let out = false
  let busy = false
  let chosen = false // you pressed it on this page: the flock kept from the last page no longer decides
  const show = (on: boolean, n = 0, why = 'The flock is back.') => {
    out = on
    button.setAttribute('aria-pressed', String(on))
    tip.textContent = on ? TIP_ON : TIP_OFF
    said.textContent = on ? `A flock of ${String(n)} cursors is out.` : why
    try {
      if (on) sessionStorage.setItem(KEY, '1')
      else sessionStorage.removeItem(KEY)
    } catch { /* private mode: the flock stays on this page */ }
  }
  const toggle = (from: [number, number], first = true) => {
    if (busy) return
    busy = true
    import('./cursorflock')
      .then(({ flockApi }) => {
        const flock = flockApi()
        if (out) { flock.off(...buttonAt()); show(false) }
        else show(true, flock.on(from[0], from[1], first))
      })
      .catch(() => { tip.textContent = said.textContent = TIP_FAIL }) // no flock: the page is as it was
      .finally(() => { busy = false })
  }
  // the shark ate the last of them (src/client/cursorflock.ts)
  addEventListener('flock-eaten', () => { if (out) show(false, 0, 'The shark ate the flock.') })
  button.addEventListener('click', (e) => {
    chosen = true
    // a click from the keyboard has no place: out from the button itself
    toggle(e.detail ? [e.clientX, e.clientY] : buttonAt())
    if (e.detail) button.blur() // as the Sound control: no tooltip left up by the next key
  })
  addEventListener('keydown', (e) => {
    const t = e.target instanceof Element ? e.target : null
    const typing = !!t?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')
    if (!flockKey(e, typing) || e.defaultPrevented || document.querySelector('dialog[open]')) return
    chosen = true
    toggle(at ?? buttonAt())
  })
  // the next page: where you clicked to leave this one
  addEventListener('pagehide', () => {
    if (!out) return
    try { sessionStorage.setItem(AT, JSON.stringify(at ?? buttonAt())) } catch { /* nothing kept */ }
  })
  const kept = () => {
    try { return sessionStorage.getItem(KEY) === '1' } catch { return out } // no storage: as this page was
  }
  const lastAt = (): [number, number] => {
    try {
      const v: unknown = JSON.parse(sessionStorage.getItem(AT) ?? 'null')
      if (Array.isArray(v) && typeof v[0] === 'number' && typeof v[1] === 'number') return [Math.min(innerWidth, Math.max(0, v[0])), Math.min(innerHeight, Math.max(0, v[1]))]
    } catch { /* from the button */ }
    return buttonAt()
  }
  if (kept()) {
    const from = lastAt()
    // not if you pressed Flock or F while the page was still loading: that press decides (QA, 26 Dec 2026: on a slow
    // page the flock came out for the press, and the page's own turn then called it back)
    const go = () => setTimeout(() => { if (!chosen && !out) toggle(from, false) }, 150)
    if (document.readyState === 'complete') go()
    else addEventListener('load', go, { once: true })
  }
  // a page the browser kept and brings back (Back and Forward) has its flock as it was left; follow the choice made since
  addEventListener('pageshow', (e) => { if (e.persisted && kept() !== out) toggle(lastAt(), false) })
}
