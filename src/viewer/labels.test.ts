import { describe, expect, it } from 'vitest'
import { balloonNumbers, BALLOON, crosses, findAnchors, LEADER, modelLabels, partNames, placeBalloons, placeLabels, showLabels, wantsBalloons, type Anchor } from './labels'

/** A picture of part numbers from rows of digits, row 0 at the top. */
function picture(rows: string[]): [Uint8Array, number, number] {
  const w = rows[0]?.length ?? 0
  return [Uint8Array.from(rows.join('').split('').map(Number)), w, rows.length]
}

describe('labels with leader lines', () => {
  it('shows labels only in the Colour look, and only while the model stands still', () => {
    expect(showLabels('colour', false)).toBe(true)
    expect(showLabels('colour', true)).toBe(false)
    expect(showLabels('lines', false)).toBe(false)
    expect(showLabels('clay', false)).toBe(false)
  })

  it('reads the model’s labels, numbering parts from 1 as the viewer does, and drops broken ones', () => {
    const extras = { labels: [{ text: ' Frontal lobe ', parts: [0, 2] }, { text: '', parts: [1] }, { text: 'No parts', parts: [] }, { text: 'Bad', parts: ['x', -1, 1.5] }, null] }
    expect(modelLabels(extras)).toEqual([{ text: 'Frontal lobe', parts: [1, 3] }])
    expect(modelLabels({})).toEqual([])
    expect(modelLabels(null)).toEqual([])
  })

  it('puts each dot at the point deepest inside its parts, and drops a label whose parts show only as a sliver', () => {
    const [ids, w, h] = picture([
      '000000000',
      '011111110',
      '011111110',
      '011111110',
      '011111110',
      '011111110',
      '000000002',
      '000000002',
    ])
    const found = findAnchors(ids, w, h, [{ text: 'One', parts: [1] }, { text: 'Two', parts: [2] }], 2)
    // the block is 7 wide and 5 high: its middle row (y 3) is 3 from the edge along three columns; the dot takes
    // the one nearest the block's middle (x 4)
    expect(found).toEqual([{ text: 'One', x: 4.5, y: 3.5, area: 35 }])
    // with a lower bar the sliver shows too, at its own pixels
    const two = findAnchors(ids, w, h, [{ text: 'Two', parts: [2] }], 1)
    expect(two.map((a) => [a.x, a.area])).toEqual([[8.5, 2]])
    // a label can name several parts, and parts that don't show give no label
    expect(findAnchors(ids, w, h, [{ text: 'Both', parts: [1, 2] }, { text: 'Gone', parts: [9] }], 1).map((a) => a.text)).toEqual(['Both'])
  })

  it('sets the names out in a column each side, in their dots’ order, a row apart, with no leaders crossing', () => {
    const a = (text: string, x: number, y: number): Anchor => ({ text, x, y, area: 100 })
    const anchors = [a('Low left', 120, 380), a('High left', 150, 120), a('Right', 330, 200), a('Near', 140, 125)]
    const placed = placeLabels(anchors, 100, 400, 100, 400, 500, 18)
    const left = placed.filter((p) => p.side === 'left')
    expect(left.map((p) => p.text)).toEqual(['High left', 'Near', 'Low left'])
    // spread evenly down the model's height, so the leaders slant
    expect(left.map((p) => p.ey)).toEqual([150, 250, 350])
    expect(left.every((p) => p.ex === 100 - LEADER.gap && p.tx === p.ex - LEADER.shoulder)).toBe(true)
    const right = placed.find((p) => p.side === 'right')
    expect(right).toMatchObject({ text: 'Right', ex: 400 + LEADER.gap, ey: 250 })
    for (const p of placed)
      for (const q of placed) if (p !== q && p.side === q.side) expect(crosses(p.ax, p.ay, p.ex, p.ey, q.ax, q.ay, q.ex, q.ey)).toBe(false)
  })

  it('swaps two names whose leaders would cross, when one dot lies deeper in the model', () => {
    // the upper dot is far inside, the lower one at the outline: in plain top-to-bottom order the deep dot's leader
    // runs across the short one's
    const anchors = [{ text: 'Deep', x: 250, y: 50, area: 1 }, { text: 'Edge', x: 400, y: 60, area: 1 }]
    const ex = 0 + 400 + LEADER.gap
    expect(crosses(250, 50, ex, 100, 400, 60, ex, 300)).toBe(true)
    const placed = placeLabels(anchors, 0, 400, 0, 400, 400, 18)
    expect(placed.map((p) => p.text)).toEqual(['Edge', 'Deep'])
    const [p, q] = placed
    expect(p && q && crosses(p.ax, p.ay, p.ex, p.ey, q.ax, q.ay, q.ex, q.ey)).toBe(false)
  })

  it('keeps every name a row apart and inside the sheet, even when the model reaches its edges', () => {
    const anchors = [1, 2, 3, 4, 5].map((i) => ({ text: String(i), x: 300, y: 10 * i, area: 1 }))
    const ys = placeLabels(anchors, 0, 200, 0, 60, 80, 18).map((p) => p.ey)
    for (let i = 1; i < ys.length; i++) expect((ys[i] ?? 0) - (ys[i - 1] ?? 0)).toBeGreaterThanOrEqual(18)
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(9)
    // a model reaching past the bottom of the sheet: the lowest name is pulled back up, half a row from the edge
    const low = placeLabels([1, 2, 3].map((i) => ({ text: String(i), x: 300, y: 300 + i, area: 1 })), 0, 200, 300, 400, 380, 18).map((p) => p.ey)
    expect(Math.max(...low)).toBe(371)
    expect(low.map((y) => Math.round(y))).toEqual([317, 350, 371])
  })

  it('tells crossing segments from ones that only touch or run apart', () => {
    expect(crosses(0, 0, 10, 10, 0, 10, 10, 0)).toBe(true)
    expect(crosses(0, 0, 10, 0, 0, 5, 10, 5)).toBe(false)
    expect(crosses(0, 0, 10, 10, 10, 10, 20, 0)).toBe(false)
  })
})

describe('names for the hover and the tap', () => {
  it('names each part by the first standing label that holds it, then by the names kept for the cursor', () => {
    const names = partNames(
      [
        { text: 'Visual areas', parts: [1, 2] },
        { text: 'Primary visual', parts: [2] },
      ],
      [
        { text: 'Frontal pole', parts: [3] },
        { text: 'Also visual', parts: [1] },
      ],
    )
    expect(names[1]).toBe('Visual areas')
    expect(names[2]).toBe('Visual areas')
    expect(names[3]).toBe('Frontal pole')
    // a part no label holds has no name, and the paper (0) never has one
    expect(names[4]).toBeUndefined()
    expect(names[0]).toBeUndefined()
    expect(partNames([])).toEqual([])
  })
})

describe('balloons when the names don’t fit (board V-13, 9 Dec 2026)', () => {
  it('numbers the parts when fewer than half the names fit, and keeps names while half or more do', () => {
    expect(wantsBalloons(7, 0)).toBe(true)
    expect(wantsBalloons(7, 3)).toBe(true)
    expect(wantsBalloons(7, 4)).toBe(false)
    expect(wantsBalloons(6, 3)).toBe(false)
    expect(wantsBalloons(1, 0)).toBe(true)
    expect(wantsBalloons(0, 0)).toBe(false)
  })
  it('gives each label its number from the model’s own order, once, so it stays as the model turns', () => {
    const n = balloonNumbers([{ text: 'Cortex', parts: [1] }, { text: 'Thalamus', parts: [2] }, { text: 'Cortex', parts: [3] }])
    expect([...n]).toEqual([['Cortex', 1], ['Thalamus', 2]])
  })
  it('leaves out a balloon that would touch a bigger area’s balloon or cross the edge', () => {
    const a = (text: string, x: number, y: number, area: number): Anchor => ({ text, x, y, area })
    const r = BALLOON.r
    const shown = placeBalloons([a('small', 50 + 2 * r, 50, 10), a('big', 50, 50, 100), a('far', 200, 50, 5), a('edge', r - 1, 80, 50)], 300, 300)
    expect(shown.map((s) => s.text)).toEqual(['big', 'far'])
    // just clear of each other: both stay
    expect(placeBalloons([a('one', 50, 50, 2), a('two', 50 + 2 * r + BALLOON.gap, 50, 1)], 300, 300)).toHaveLength(2)
  })
})
