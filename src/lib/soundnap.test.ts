import { describe, expect, it } from 'vitest'
import { NAP_AFTER_MS, SoundNap } from './soundnap'

describe('the sound sleeps between sounds (QA, 26 Dec 2026)', () => {
  it('waits the full time after the last sound, then may sleep', () => {
    const n = new SoundNap()
    n.heard(1000)
    expect(n.wait(1000)).toBe(NAP_AFTER_MS)
    expect(n.wait(1000 + NAP_AFTER_MS - 1)).toBe(1)
    expect(n.wait(1000 + NAP_AFTER_MS)).toBe(0)
  })
  it('a later sound starts the wait again, so a held hum is never cut off', () => {
    const n = new SoundNap()
    n.heard(0)
    n.heard(NAP_AFTER_MS - 10)
    expect(n.wait(NAP_AFTER_MS)).toBe(NAP_AFTER_MS - 10)
  })
  it('sleeps only after the longest note has died away', () => {
    expect(NAP_AFTER_MS).toBeGreaterThanOrEqual(6000)
  })
})
