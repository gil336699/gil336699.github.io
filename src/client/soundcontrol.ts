// The Sound control and the S key (Gil's pick, 17 Dec 2026: an opt-in Sound switch, off by default, so the site really
// plays). A small button beside Flock turns the page's sound on and off; S does the same. Nothing makes a sound, and no
// audio is set up, until it is pressed. The voices (src/client/sound.ts) are fetched on the first press; the rules for
// what plays when are in src/lib/sound.ts.
// - The choice lasts the visit (sessionStorage). Browsers let a page sound only after a press on it, so on the next page
//   the sound starts at once where the browser allows it (Chrome, after a link), or else waits, with dim waves, for
//   the first press anywhere; a press on Sound or the S key then wakes it and leaves it on (src/lib/soundwake.ts).
// - A hidden tab is silent. With forced colours or more contrast the control stays: sound is not decoration there.
import { soundKey } from '../lib/flockkey'
import type { SoundEvent } from '../lib/sound'
import { PRESSES, SoundWake, canSoundNow, type Press } from '../lib/soundwake'
import { sound } from './soundhook'
import { tools } from './tbtools'

const KEY = 'page-sound'
const TIP_OFF = 'Turn the page’s sound on (S). Sweep across a line and it hums; click one and it plucks. Fish shake, the shark hums low, and the flock clicks as it flies and rings as it lands.'
const TIP_ON = 'Turn the sound off (S)'
const TIP_WAIT = 'Sound is on. Click anywhere to hear this page: the browser waits for a click on each new page.'

type Voices = import('./sound').Voices
interface Live { ctx: AudioContext; voices: Voices | null }

/** Kept by a recording (the reel): every sound and when it played, so the soundtrack can be made again offline. */
type Log = { t: number; e: SoundEvent }[]

export function setUpSoundControl(): void {
  const head = document.querySelector<HTMLElement>('.tb-head')
  if (!head || typeof AudioContext === 'undefined') return
  const wrap = document.createElement('span')
  wrap.className = 'has-tip sound-ctl'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'flock-button sound-button'
  button.setAttribute('aria-pressed', 'false')
  button.setAttribute('aria-keyshortcuts', 'S')
  // a speaker, ruled as the flock's arrow is, and two waves that show only while it plays
  button.innerHTML = '<svg viewBox="0 0 16 14" aria-hidden="true" focusable="false"><path class="sp" d="M1.5 5h3l4-3.5v11l-4-3.5h-3z"/><path class="wv" d="M11 4.5q1.6 2.5 0 5M13.2 2.6q3 4.4 0 8.8"/></svg><span class="flock-word">Sound</span>'
  const tip = document.createElement('span')
  tip.className = 'tip'
  tip.id = 'sound-tip'
  tip.setAttribute('role', 'tooltip')
  tip.textContent = TIP_OFF
  button.setAttribute('aria-describedby', tip.id)
  const said = document.createElement('span')
  said.className = 'vh'
  said.setAttribute('role', 'status')
  wrap.append(button, tip, said)
  tools(head).prepend(wrap)

  let live: Live | null = null
  let on = false
  const wake = new SoundWake()
  const show = (v: boolean, quiet = false) => {
    on = v
    button.setAttribute('aria-pressed', String(v))
    button.classList.toggle('is-waiting', v && wake.waiting)
    tip.textContent = v ? (wake.waiting ? TIP_WAIT : TIP_ON) : TIP_OFF
    if (!quiet) said.textContent = v ? 'Sound is on.' : 'Sound is off.'
    try {
      if (v) sessionStorage.setItem(KEY, '1')
      else sessionStorage.removeItem(KEY)
    } catch { /* private mode: it lasts this page */ }
  }

  /** A silent sample, played inside a press: iPhones let a context sound only after one. */
  function blip(ctx: AudioContext) {
    const b = ctx.createBufferSource()
    b.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
    b.connect(ctx.destination)
    b.start()
  }
  /** The context, made inside the press (Safari allows it only there). */
  function context(): Live {
    if (live) return live
    const ctx = new AudioContext({ latencyHint: 'interactive' })
    blip(ctx)
    ctx.addEventListener('statechange', () => { if (ctx.state === 'running') woke() })
    live = { ctx, voices: null }
    return live
  }
  function connect(l: Live) {
    import('./sound')
      .then(({ makeVoices, playCards }) => {
        if (!l.voices) {
          l.voices = makeVoices(l.ctx)
          playCards()
        } else l.voices.wake(l.ctx.currentTime)
        const voices = l.voices
        const log = (window as { __soundLog?: Log }).__soundLog
        // a recording asked for the log: give it the same voices, so its soundtrack can be made offline, exactly
        if (log) Object.assign(window, { __makeVoices: makeVoices })
        sound.play = (e) => {
          voices.play(e, l.ctx.currentTime)
          log?.push({ t: performance.now(), e })
        }
        sound.on = on
      })
      .catch(() => { sound.on = false }) // no voices: the page stays silent
  }
  function turnOn() {
    const had = !!live
    const l = context()
    if (had) blip(l.ctx)
    void l.ctx.resume()
    show(true)
    connect(l)
  }
  function turnOff() {
    show(false)
    sound.on = false
    if (!live) return
    const l = live
    l.voices?.hush(l.ctx.currentTime, 0.3)
    setTimeout(() => { if (!on) void l.ctx.suspend() }, 450)
  }
  const toggle = () => { if (on) turnOff(); else turnOn() }

  button.addEventListener('click', (e) => {
    if (wake.clickToggles(performance.now())) toggle()
    // a mouse click lets go of the focus, so pressing F or S next doesn't pop its tooltip up and leave it (Chrome shows
    // :focus-visible on a focused button once a key is pressed); a press from the keyboard keeps it
    if (e.detail) button.blur()
  })
  addEventListener('keydown', (e) => {
    const t = e.target instanceof Element ? e.target : null
    const typing = !!t?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')
    if (!soundKey(e, typing) || e.defaultPrevented || document.querySelector('dialog[open]')) return
    if (wake.keyToggles(e)) toggle()
  })
  document.addEventListener('visibilitychange', () => {
    if (!live) return
    if (document.hidden) void live.ctx.suspend()
    else if (on) void live.ctx.resume()
  })

  /** A press while waiting: try to start the sound inside it, until the sound really runs. */
  function onPress(e: Event) {
    const t = e.target instanceof Node ? e.target : null
    const el = t instanceof Element ? t : null
    const typing = !!el?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')
    const sKey = e instanceof KeyboardEvent && soundKey(e, typing)
    if (!wake.press(e.type as Press, !!t && wrap.contains(t), sKey, performance.now(), e) || !on) return
    const l = context()
    blip(l.ctx)
    void l.ctx.resume()
    if (l.ctx.state === 'running') woke()
  }
  /** The sound runs after waiting: the page sounds from now on. */
  function woke() {
    if (!wake.waiting) return
    wake.ran()
    for (const k of PRESSES) removeEventListener(k, onPress, true)
    show(on, true)
    if (on && live) connect(live)
  }

  // the next page: on again if it was on, sounding at once where the browser allows, else at the first press
  let kept = false
  try { kept = sessionStorage.getItem(KEY) === '1' } catch { kept = false }
  if (!kept) return
  if (canSoundNow(navigator)) {
    show(true, true)
    const l = context()
    void l.ctx.resume()
    connect(l)
    return
  }
  wake.waiting = true
  show(true, true)
  for (const k of PRESSES) addEventListener(k, onPress, { capture: true, passive: true })
}
