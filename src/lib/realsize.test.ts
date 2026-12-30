import { describe, expect, it } from 'vitest'
import { between, CARD, cardLies, cardWidth, firstOutline, firstJaws, jaw, keep, kept, mostPx, onCard, onTheWay, slide } from './realsize'

const laptop = { width: 1512, height: 982, ratio: 2, zoom: 1 }

describe('a model at its real size (30 Dec 2026)', () => {
  it('uses the ID-1 card of ISO/IEC 7810', () => expect(CARD).toEqual({ long: 85.6, short: 53.98, radius: 3.18 }))
  it('stands the card up on a phone, where it still fits, and lays it down where there is room', () => {
    expect(cardLies(390)).toBe(false)
    expect(cardWidth(390)).toBe(53.98)
    expect(cardWidth(844)).toBe(85.6)
    // an iPhone SE has 163 px to the inch: 6.42 px a mm, and 375 px to hold the card's short side
    expect(mostPx(375)).toBeGreaterThan(163 / 25.4)
    expect(mostPx(320)).toBeGreaterThan(firstOutline(true))
    for (const w of [320, 390, 600, 1440]) expect(cardWidth(w) * mostPx(w)).toBeLessThanOrEqual(w - 20 + 0.001)
  })
  it('keeps the size through a page zoom, and asks again on another screen', () => {
    const saved = keep(5, laptop)
    expect(kept(saved, laptop)).toBeCloseTo(5, 3)
    expect(kept(saved, { ...laptop, ratio: 3 })).toBeCloseTo(10 / 3, 3) // zoomed to 150 %: a mm takes fewer CSS px
    expect(kept(saved, { width: 982, height: 1512, ratio: 2, zoom: 1 })).toBeCloseTo(5, 3) // turned
    expect(kept(saved, { ...laptop, ratio: 4 })).toBeCloseTo(2.5, 3) // pinched to twice the size
    expect(kept(saved, { ...laptop, zoom: 1.25 })).toBeNull() // Safari on a Mac, zoomed in: set it again
    expect(kept(saved, { width: 1920, height: 1080, ratio: 2, zoom: 1 })).toBeNull()
  })
  it('asks again when nothing, or nonsense, was kept', () => {
    for (const t of [null, '', '{', '7', '{"d":"x"}', JSON.stringify({ d: 1e9, on: '982 1512 1' }), JSON.stringify({ d: -4, on: '982 1512 1' })]) expect(kept(t, laptop)).toBeNull()
  })
  it('stands the jaws 20 mm apart, on a big model and under the mouse brain, never below the window', () => {
    expect(firstJaws([145, 164])).toEqual([[-10, 0], [10, 0]])
    expect(firstJaws([10.3, 13.2])[0][1]).toBeCloseTo(23.6)
    expect(firstJaws([10.3, 13.2], 12)[1]).toEqual([10, 12])
  })
  it('shows the card under a model that fits on it, and under no other', () => {
    expect(onCard([10.3, 13.2], true)).toBe(true)
    expect(onCard([103.1, 47.4], true)).toBe(false)
    expect(onCard([60, 40], false)).toBe(false)
  })
  it('never lets the model slide out of the window', () => {
    expect(slide(9999, 390, 900)).toBe(390 / 2 + 450 - 44)
    expect(slide(-9999, 390, 60)).toBe(-(195 + 30 - 44))
    expect(slide(12, 390, 60)).toBe(12)
  })
  it('sets a jaw square to what it measures', () => {
    const [a, b] = jaw([10, 10], [40, 50], 20)
    expect((b[0] - a[0]) * 30 + (b[1] - a[1]) * 40).toBeCloseTo(0)
    expect(between(a, b)).toBeCloseTo(40)
    expect(jaw([5, 5], [5, 5], 20).flat().every(Number.isFinite)).toBe(true)
  })
  it('starts at the fitted size and ends exactly at the real one', () => {
    expect(onTheWay(40, 5, 0)).toBe(40)
    expect(onTheWay(40, 5, 1)).toBeCloseTo(5, 10)
    expect(onTheWay(40, 5, 0.5)).toBeLessThan(40)
  })
})
