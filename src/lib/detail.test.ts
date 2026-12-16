import { describe, expect, it } from 'vitest'
import { DETAIL_PINS, addPin, detailScale, detailsOn, letterPins, nextLetter, type Circle, pinsFromHash, pinsToHash, placeDetail, scaleText } from './detail'

describe('the detail callout (board V-13, A)', () => {
  it('enlarges up to 4 : 1 in half steps, never past the file’s own pixels', () => {
    expect(detailScale(1400, 320)).toBe(4) // Voronoi variations: 4.4 times its shown width, capped at 4
    expect(detailScale(2000, 1206)).toBe(1.5) // the pathway figure: 1.66, down to the half step
    expect(detailScale(2400, 1000)).toBe(2)
    expect(detailScale(1440, 1206)).toBeNull() // 1.19: too little to show
    expect(detailScale(0, 100)).toBeNull()
    expect(scaleText(4)).toBe('×4')
    expect(scaleText(1.5)).toBe('×1.5')
  })

  it('puts the detail beside its circle, away from the middle, and above or below where the sides are short', () => {
    // a wide plate: a circle left of the middle sends the detail right, and right of it sends it left
    const right = placeDetail(300, 300, 40, 150, 1200, 700)
    expect(right.x).toBe(300 + 40 + 24 + 150)
    const left = placeDetail(900, 300, 40, 150, 1200, 700)
    expect(left.x).toBe(900 - 40 - 24 - 150)
    // near the right edge with no room on the left either (a narrow plate): above or below, never on the circle
    const phone = placeDetail(170, 400, 30, 100, 340, 600)
    expect(phone.x - 100).toBeGreaterThanOrEqual(0)
    expect(phone.x + 100).toBeLessThanOrEqual(340)
    expect(Math.abs(phone.y - 400)).toBeGreaterThanOrEqual(30 + 24 + 100)
    // a second detail keeps clear of the first and of its ring
    const first: Circle[] = [{ x: right.x, y: right.y, r: 150 }, { x: 300, y: 300, r: 40 }]
    const second = placeDetail(330, 330, 40, 150, 1200, 700, 24, 26, first)
    for (const o of first) expect(Math.hypot(second.x - o.x, second.y - o.y)).toBeGreaterThanOrEqual(o.r + 150)
    expect(Math.hypot(second.x - 330, second.y - 330)).toBeGreaterThanOrEqual(40 + 150)
    // the detail and its label stay inside the plate
    const low = placeDetail(300, 690, 40, 150, 1200, 700)
    expect(low.y + 150 + 26).toBeLessThanOrEqual(700)
  })

  it('writes pins into the address and reads them back, skipping anything malformed', () => {
    const pins = [
      { picture: 0, fx: 0.3, fy: 0.36 },
      { picture: 1, fx: 0.5125, fy: 0.25 },
    ]
    expect(pinsToHash(pins)).toBe('#details=0:0.300,0.360;1:0.512,0.250')
    expect(pinsFromHash(pinsToHash(pins))).toEqual([
      { picture: 0, fx: 0.3, fy: 0.36 },
      { picture: 1, fx: 0.512, fy: 0.25 },
    ])
    expect(pinsToHash([])).toBe('')
    expect(pinsFromHash('#main')).toEqual([])
    expect(pinsFromHash('#details=0:2,0.5;x:0.1,0.1;0:0.1,0.2')).toEqual([{ picture: 0, fx: 0.1, fy: 0.2 }])
    const many = pinsFromHash(`#details=${Array.from({ length: 5 }, () => '0:0.5,0.5').join(';')}`)
    expect(many).toHaveLength(DETAIL_PINS)
  })

  it("keeps every detail, label and mat ring off the plate's edges, and below the pinned strip where there is room", () => {
    // a point near the bottom left corner of a 900 × 600 plate, with a 110 px label
    for (const [x, y] of [[20, 580], [880, 580], [20, 20], [880, 20], [450, 590]] as const) {
      const at = placeDetail(x, y, 30, 120, 900, 600, 24, 26, [], { edge: 8, labelHalf: 55 })
      expect(at.x - 120).toBeGreaterThanOrEqual(8)
      expect(at.x + 120).toBeLessThanOrEqual(900 - 8)
      expect(at.y - 120).toBeGreaterThanOrEqual(8)
      expect(at.y + 120 + 26).toBeLessThanOrEqual(600 - 8)
    }
    // a label wider than the detail keeps inside too
    const wide = placeDetail(10, 300, 20, 64, 900, 600, 24, 26, [], { edge: 8, labelHalf: 90 })
    expect(wide.x - 90).toBeGreaterThanOrEqual(8)
    // the pinned strip covers the plate's top 200 px: the detail goes under it
    const under = placeDetail(450, 150, 30, 120, 900, 700, 24, 26, [], { edge: 8, top: 200 })
    expect(under.y - 120).toBeGreaterThanOrEqual(200)
    // with no room under the strip, it is ignored rather than pushing the detail off the plate
    const short = placeDetail(450, 150, 30, 120, 900, 320, 24, 26, [], { edge: 8, top: 200 })
    expect(short.y + 120 + 26).toBeLessThanOrEqual(320 - 8)
  })

  it('finds a clear place for each of three details pinned close together, over the whole plate if it must', () => {
    // three points in the upper left of a 900 × 700 plate: the places beside them run out, and before the details
    // were drawn on top of each other
    const R = 150
    const rc = R / 4
    const points = [[300, 300], [330, 340], [280, 360]] as const
    const rings: Circle[] = points.map(([x, y]) => ({ x, y, r: rc }))
    const lenses: Circle[] = []
    for (const [i, [x, y]] of points.entries()) {
      const at = placeDetail(x, y, rc, R, 900, 700, 24, 26, [...rings.filter((_, j) => j !== i), ...lenses], { edge: 8 })
      lenses.push({ x: at.x, y: at.y, r: R + 4 })
    }
    for (let a = 0; a < 3; a++)
      for (let b = a + 1; b < 3; b++) expect(Math.hypot(lenses[a]!.x - lenses[b]!.x, lenses[a]!.y - lenses[b]!.y)).toBeGreaterThanOrEqual(2 * R + 8)
  })

  it("lets pins keep their letters: a fourth takes the oldest's place and letter, and a freed letter is reused", () => {
    let pins = addPin([], { fx: 0.1, fy: 0.1 })
    pins = addPin(pins, { fx: 0.2, fy: 0.2 })
    pins = addPin(pins, { fx: 0.3, fy: 0.3 })
    expect(pins.map((p) => p.letter).join('')).toBe('ABC')
    expect(nextLetter(pins)).toBe('A')
    pins = addPin(pins, { fx: 0.4, fy: 0.4 })
    expect(pins.map((p) => `${p.letter}${String(p.fx)}`)).toEqual(['B0.2', 'C0.3', 'A0.4'])
    // the next fourth replaces B, the oldest now, and C and A keep theirs
    pins = addPin(pins, { fx: 0.5, fy: 0.5 })
    expect(pins.map((p) => `${p.letter}${String(p.fx)}`)).toEqual(['C0.3', 'A0.4', 'B0.5'])
    // taking C away frees its letter for the next pin
    pins = pins.filter((p) => p.letter !== 'C')
    expect(nextLetter(pins)).toBe('C')
    expect(addPin(pins, { fx: 0.6, fy: 0.6 }).map((p) => p.letter)).toEqual(['A', 'B', 'C'])
  })

  it("writes each pin's letter into the address, and reads old addresses without letters", () => {
    const hash = pinsToHash([{ picture: 0, fx: 0.3, fy: 0.36, letter: 'B' }, { picture: 0, fx: 0.5, fy: 0.5, letter: 'C' }])
    expect(hash).toBe('#details=0:0.300,0.360,B;0:0.500,0.500,C')
    expect(letterPins(pinsFromHash(hash)).map((p) => p.letter)).toEqual(['B', 'C'])
    expect(letterPins(pinsFromHash('#details=0:0.1,0.1;0:0.2,0.2')).map((p) => p.letter)).toEqual(['A', 'B'])
    // a lettered pin keeps its letter, and an unlettered one takes a free letter, not one already taken
    expect(letterPins(pinsFromHash('#details=0:0.1,0.1;0:0.2,0.2,A')).map((p) => p.letter)).toEqual(['B', 'A'])
    // a letter twice: the second gets a free one
    expect(letterPins(pinsFromHash('#details=0:0.1,0.1,A;0:0.2,0.2,A')).map((p) => p.letter)).toEqual(['A', 'B'])
  })
})

describe('Magnify (Gil, 15 Dec 2026: off by default)', () => {
  it('starts off, unless the visitor turned it on or the address carries pins', () => {
    expect(detailsOn(null, '')).toBe(false)
    expect(detailsOn('off', '')).toBe(false)
    expect(detailsOn('on', '')).toBe(true)
    expect(detailsOn(null, pinsToHash([{ picture: 0, fx: 0.5, fy: 0.5 }]))).toBe(true)
    expect(detailsOn(null, '#details=')).toBe(false)
  })
})
