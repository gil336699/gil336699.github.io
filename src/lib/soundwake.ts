// Waking the sound on the next page (Gil's report, 17 Dec 2026: Sound was on, but the next page stayed silent until
// Sound was pressed again). Browsers let a page play sound only after a press on that page. Chrome also counts the
// press that followed a link on the same site; a reload, a new tab and Safari don't. So a page that kept Sound on but
// can't play yet waits, with dim waves on the button, and the first press anywhere wakes it:
// - every kind of press tries until the sound really runs (pointerdown, pointerup, touchend, click, a key): a finger's
//   pointerdown doesn't count as a press to the browser, its touchend does, so one failed try mustn't end the waiting;
// - a press on Sound itself, or the S key, wakes it and leaves it on. The page wasn't sounding, so pressing Sound can
//   only mean "let me hear it"; it used to turn it off, which is why Gil had to press twice.
// The page's wiring is in src/client/soundcontrol.ts.

export type Press = 'pointerdown' | 'pointerup' | 'touchend' | 'click' | 'keydown'
export const PRESSES: readonly Press[] = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']

/** How long a press on Sound that woke the sound covers the click it makes (the click comes when the button is let go). */
export const WAKE_CLICK_MS = 1000

export class SoundWake {
  waiting: boolean
  private skipClickUntil = -Infinity
  private skipKey: unknown = null
  constructor(waiting = false) {
    this.waiting = waiting
  }
  /** A press anywhere, seen before the page sees it. True while waiting: try to start the sound inside this press. */
  press(kind: Press, onSound: boolean, sKey: boolean, now: number, event: unknown = true): boolean {
    if (!this.waiting) return false
    if (onSound) this.skipClickUntil = now + WAKE_CLICK_MS
    if (kind === 'keydown' && sKey) this.skipKey = event
    return true
  }
  /** The sound runs: no more waiting. */
  ran(): void {
    this.waiting = false
  }
  /** Does this click on Sound turn it on or off? Not when it is the press that woke the sound. */
  clickToggles(now: number): boolean {
    const woke = now <= this.skipClickUntil
    this.skipClickUntil = -Infinity
    return !woke
  }
  /** Does this S key turn the sound on or off? Not when it is the key that woke the sound. */
  keyToggles(event: unknown): boolean {
    const woke = this.skipKey !== null && this.skipKey === event
    this.skipKey = null
    return !woke
  }
}

interface Nav {
  userActivation?: { hasBeenActive?: boolean }
  getAutoplayPolicy?: (type: 'audiocontext') => string
}

/** Can this page start its sound without a press? Chrome says so through userActivation after a link from the same
 *  site (measured 17 Dec 2026: running after a press then a link; suspended after a reload or a page opened
 *  directly), Firefox through getAutoplayPolicy. Anywhere else, wait for a press. */
export function canSoundNow(nav: Nav): boolean {
  if (nav.userActivation?.hasBeenActive) return true
  try {
    return nav.getAutoplayPolicy?.('audiocontext') === 'allowed'
  } catch {
    return false
  }
}
