import { describe, expect, it } from 'vitest'
import { DETAIL_PINS, detailScale, type Circle, pinsFromHash, pinsToHash, placeDetail, scaleText } from './detail'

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
})
