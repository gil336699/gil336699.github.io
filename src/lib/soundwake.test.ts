import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PRESSES, SoundWake, WAKE_CLICK_MS, canSoundNow } from './soundwake'

describe('waking the sound on the next page (Gil, 17 Dec 2026: it had to be pressed again)', () => {
  it('a press on Sound wakes it and leaves it on: the click it makes doesn’t turn it off, the next click does', () => {
    const w = new SoundWake(true)
    expect(w.press('pointerdown', true, false, 1000)).toBe(true)
    w.ran()
    expect(w.clickToggles(1120)).toBe(false) // the waking press's own click
    expect(w.clickToggles(5000)).toBe(true) // a later click turns it off as usual
  })
  it('a press on Sound from a finger: the pointerdown fails, the touchend wakes it, its click still doesn’t turn it off', () => {
    const w = new SoundWake(true)
    expect(w.press('pointerdown', true, false, 0)).toBe(true)
    expect(w.press('touchend', true, false, 80)).toBe(true)
    w.ran()
    expect(w.press('click', true, false, 90)).toBe(false) // running: no more tries
    expect(w.clickToggles(95)).toBe(false)
  })
  it('the S key wakes it and leaves it on; a later S turns it off', () => {
    const w = new SoundWake(true)
    const first = { key: 's' }
    expect(w.press('keydown', false, true, 0, first)).toBe(true)
    w.ran()
    expect(w.keyToggles(first)).toBe(false)
    expect(w.keyToggles({ key: 's' })).toBe(true)
  })
  it('keeps trying on every kind of press until the sound runs: one failed try doesn’t end the waiting', () => {
    const w = new SoundWake(true)
    for (const k of PRESSES) expect(w.press(k, false, false, 0)).toBe(true)
    expect(w.waiting).toBe(true)
    w.ran()
    for (const k of PRESSES) expect(w.press(k, false, false, 0)).toBe(false)
    expect(PRESSES).toEqual(expect.arrayContaining(['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']))
  })
  it('a press elsewhere wakes it, and a click on Sound after that turns it off as usual', () => {
    const w = new SoundWake(true)
    w.press('pointerdown', false, false, 0)
    w.ran()
    expect(w.clickToggles(300)).toBe(true)
  })
  it('the waking click is skipped once: a quick second click on Sound turns it off', () => {
    const w = new SoundWake(true)
    w.press('pointerdown', true, false, 0)
    w.ran()
    expect(w.clickToggles(100)).toBe(false)
    expect(w.clickToggles(400)).toBe(true) // still inside the second, but it is a new click
  })
  it('a press on Sound covers only its own click: a click on Sound more than a second later toggles', () => {
    const w = new SoundWake(true)
    w.press('pointerdown', true, false, 0)
    w.ran()
    expect(w.clickToggles(WAKE_CLICK_MS + 1)).toBe(true)
  })
  it('a page that never waited toggles on every click and S', () => {
    const w = new SoundWake()
    expect(w.press('pointerdown', true, true, 0)).toBe(false)
    expect(w.clickToggles(10)).toBe(true)
    expect(w.keyToggles({})).toBe(true)
  })
})

describe('can the page sound without a press?', () => {
  it('yes when the browser counts a press (Chrome after a link) or says audio may start (Firefox), else no', () => {
    expect(canSoundNow({ userActivation: { hasBeenActive: true } })).toBe(true)
    expect(canSoundNow({ userActivation: { hasBeenActive: false }, getAutoplayPolicy: () => 'allowed' })).toBe(true)
    expect(canSoundNow({ userActivation: { hasBeenActive: false }, getAutoplayPolicy: () => 'allowed-muted' })).toBe(false)
    expect(canSoundNow({ userActivation: { hasBeenActive: false } })).toBe(false)
    expect(canSoundNow({})).toBe(false)
    expect(canSoundNow({ getAutoplayPolicy: () => { throw new Error('no') } })).toBe(false)
  })
})

describe('the Sound control uses the waking rules', () => {
  const src = readFileSync(join(__dirname, '../client/soundcontrol.ts'), 'utf8')
  const css = readFileSync(join(__dirname, '../styles/site.css'), 'utf8')
  it('asks before toggling on a click or S, stops listening only once the sound runs, and shows the wait', () => {
    expect(src).toContain('if (wake.clickToggles(performance.now())) toggle()')
    expect(src).toContain('if (wake.keyToggles(e)) toggle()')
    expect(src).toMatch(/function woke\(\)[\s\S]*?removeEventListener\(k, onPress, true\)/)
    expect(src).not.toMatch(/function onPress[\s\S]*?removeEventListener[\s\S]*?function woke/)
    expect(src).toContain("button.classList.toggle('is-waiting', v && wake.waiting)")
    expect(css).toContain('.sound-button.is-waiting svg .wv { animation: sound-wait')
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ \.sound-button\.is-waiting svg \.wv \{ animation: none/)
  })
})
