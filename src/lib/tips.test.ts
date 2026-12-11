import { describe, expect, it } from 'vitest'
import { tipShift } from './tips'

describe('tooltips stay inside the window (QA, 11 Dec 2026)', () => {
  it('leaves a tip that fits where it is', () => {
    expect(tipShift(40, 200, 390)).toBe(0)
  })
  it('slides a tip that runs off the left back in', () => {
    // the header's Work tip on a 320 px phone: from -176 to 58
    expect(tipShift(-176, 58, 320)).toBe(184)
  })
  it('slides a tip that runs off the right back in', () => {
    expect(tipShift(300, 420, 390)).toBe(-38)
  })
  it('lines a tip wider than the window up with the left margin', () => {
    expect(tipShift(-50, 400, 320)).toBe(58)
  })
})
