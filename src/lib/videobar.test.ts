import { describe, expect, it } from 'vitest'
import { gaveUp, holdAt, stepTime, timeAt, timeBlocks, videoPlan } from './videobar'

describe('the time bar', () => {
  it('has one block a second, filled and open in turn, with a short last block', () => {
    const blocks = timeBlocks(13.2)
    expect(blocks).toHaveLength(14)
    expect(blocks.slice(0, 3).map((b) => b.filled)).toEqual([true, false, true])
    expect(blocks[13]).toEqual({ at: 13, width: expect.closeTo(0.2, 6) as number, filled: false })
    expect(blocks.reduce((sum, b) => sum + b.width, 0)).toBeCloseTo(13.2, 6)
  })

  it('writes the last block’s width without rounding noise', () => {
    expect(timeBlocks(16.65).at(-1)?.width).toBe(0.65)
  })

  it('ends on a whole second without an empty block', () => {
    expect(timeBlocks(8)).toHaveLength(8)
    expect(timeBlocks(8).at(-1)).toEqual({ at: 7, width: 1, filled: false })
  })

  it('turns a point on the bar into a moment, kept inside the video', () => {
    expect(timeAt(0.25, 13.2)).toBeCloseTo(3.3, 6)
    expect(timeAt(-0.4, 13.2)).toBe(0)
    expect(timeAt(1.7, 13.2)).toBe(13.2)
  })

  it('steps with the keys a slider uses, and ignores the rest', () => {
    expect(stepTime(3, 'ArrowRight', 13.2)).toBe(3.5)
    expect(stepTime(3, 'ArrowLeft', 13.2, true)).toBe(1)
    expect(stepTime(12.9, 'PageUp', 13.2)).toBe(13.2)
    expect(stepTime(0.2, 'ArrowDown', 13.2)).toBe(0)
    expect(stepTime(6, 'Home', 13.2)).toBe(0)
    expect(stepTime(6, 'End', 13.2)).toBe(13.2)
    expect(stepTime(6, 'a', 13.2)).toBeUndefined()
  })
})

describe('how a video starts', () => {
  it('still wants to play after a pause broke off its start, and not after the browser refused', () => {
    expect(gaveUp(new DOMException('interrupted by a call to pause()', 'AbortError'))).toBe(false)
    expect(gaveUp(new DOMException('no gesture', 'NotAllowedError'))).toBe(true)
    expect(gaveUp(new DOMException('no source', 'NotSupportedError'))).toBe(true)
  })
  it('holds the end a moment before it, so a loop does not start over', () => {
    expect(holdAt(13.2, 13.2)).toBeCloseTo(13.15, 6)
    expect(holdAt(6, 13.2)).toBe(6)
    expect(holdAt(0, 0.02)).toBe(0)
  })
  it('plays by itself on screen, waits for Play with reduced motion, and waits for a button with Save-Data', () => {
    expect(videoPlan({ saveData: false, reducedMotion: false })).toEqual({ load: 'in-view', autoplay: true })
    expect(videoPlan({ saveData: false, reducedMotion: true })).toEqual({ load: 'in-view', autoplay: false })
    expect(videoPlan({ saveData: true, reducedMotion: false })).toEqual({ load: 'button', autoplay: false })
  })
})
