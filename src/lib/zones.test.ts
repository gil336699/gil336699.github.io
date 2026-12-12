import { describe, expect, it } from 'vitest'
import { A3, BAND, FRAME, PRINT_INSET, PRINT_KEYPLAN, PRINT_SCALE, TITLE_BLOCK, barFor, fieldAt, fieldEdges, zoneLetter, zoneName } from './zones'

const count = (length: number) => fieldEdges(length).length - 1

describe('zone fields', () => {
  it('gives the same number of fields as ISO 5457 table 2 for A0 to A4', () => {
    const sizes: [string, number, number, number, number][] = [
      ['A0', 1189, 841, 24, 16],
      ['A1', 841, 594, 16, 12],
      ['A2', 594, 420, 12, 8],
      ['A3', 420, 297, 8, 6],
      ['A4', 297, 210, 6, 4],
    ]
    for (const [name, long, short, longFields, shortFields] of sizes) {
      expect(count(long), `${name} long side`).toBe(longFields)
      expect(count(short), `${name} short side`).toBe(shortFields)
    }
  })

  it('counts 50 mm fields out from the centre and adds what is left to the corners', () => {
    expect(fieldEdges(420)).toEqual([0, 60, 110, 160, 210, 260, 310, 360, 420])
    const edges = fieldEdges(297)
    expect(edges[3]).toBeCloseTo(148.5)
    expect(edges[1]).toBeCloseTo(48.5)
  })

  it('keeps every corner field between half a field and one and a half', () => {
    for (let length = 30; length <= 3000; length += 7) {
      const e = fieldEdges(length)
      const corner = e[1] ?? 0
      expect(corner, String(length)).toBeLessThanOrEqual(75 + 1e-9)
      if (length >= 50) expect(corner, String(length)).toBeGreaterThanOrEqual(25 - 1e-9)
    }
  })

  it('gives a short edge two fields, split at the centre mark', () => {
    expect(fieldEdges(60)).toEqual([0, 30, 60])
  })

  it('draws nothing for an edge with no length', () => {
    expect(fieldEdges(0)).toEqual([])
    expect(fieldEdges(Number.NaN)).toEqual([])
  })
})

describe('zone letters', () => {
  it('skips I and O, then counts on in two letters, AA, AB … AZ, BA', () => {
    const first = Array.from({ length: 26 }, (_, i) => zoneLetter(i))
    expect(first.slice(0, 9).join('')).toBe('ABCDEFGHJ')
    expect(first).not.toContain('I')
    expect(first).not.toContain('O')
    expect(first[23]).toBe('Z')
    expect(first[24]).toBe('AA')
    expect(first[25]).toBe('AB')
    expect(zoneLetter(47)).toBe('AZ')
    expect(zoneLetter(48)).toBe('BA')
    // a 15 m post still reads in two letters
    expect(zoneLetter(300)).toHaveLength(2)
    expect(Array.from({ length: 600 }, (_, i) => zoneLetter(i)).join(' ')).not.toMatch(/[IO]/)
  })
})

describe('scale bar', () => {
  it('shows one zone (50 mm, 188.98 px) when it fits, and a shorter bar when it does not', () => {
    expect(barFor(230)).toEqual({ length: 50, block: 10 })
    expect(barFor(189)).toEqual({ length: 50, block: 10 })
    expect(barFor(188)).toEqual({ length: 20, block: 5 })
    expect(barFor(150)).toEqual({ length: 20, block: 5 })
    expect(barFor(60)).toEqual({ length: 10, block: 2 })
    expect(barFor(10)).toEqual({ length: 10, block: 2 })
  })

  it('splits every bar into whole blocks', () => {
    for (const r of [230, 150, 60]) {
      const { length, block } = barFor(r)
      expect(length % block).toBe(0)
    }
  })
})

describe('printed scale bar and key plan', () => {
  const contentBottom = A3.height - PRINT_INSET.bottom
  const centringMark = A3.width / 2

  it('sit below the page content and above the frame', () => {
    expect(PRINT_SCALE.top).toBeGreaterThan(contentBottom)
    expect(A3.height - PRINT_KEYPLAN.bottom - PRINT_KEYPLAN.height).toBeGreaterThan(contentBottom)
    expect(PRINT_KEYPLAN.bottom).toBe(FRAME.bottom)
  })

  it('stay inside the frame, clear of each other, the centring mark and the title block', () => {
    expect(PRINT_SCALE.left).toBe(FRAME.left + BAND)
    // the bar plus half of its "100 mm" label
    expect(PRINT_SCALE.left + PRINT_SCALE.length + 8).toBeLessThan(PRINT_KEYPLAN.left)
    expect(PRINT_KEYPLAN.left + PRINT_KEYPLAN.width).toBeLessThan(centringMark - 1)
    expect(PRINT_KEYPLAN.left + PRINT_KEYPLAN.width).toBeLessThan(A3.width - FRAME.right - TITLE_BLOCK.width)
  })
})

describe('the zone under the cursor (board V-13, A3)', () => {
  it('finds the field that holds a point, and names the zone row first', () => {
    const edges = fieldEdges(420) // 0, 60, 110 … 420
    expect(fieldAt(edges, 0)).toBe(0)
    expect(fieldAt(edges, 59.9)).toBe(0)
    expect(fieldAt(edges, 60)).toBe(1)
    expect(fieldAt(edges, 419)).toBe(7)
    expect(fieldAt(edges, 420)).toBe(-1)
    expect(fieldAt(edges, -1)).toBe(-1)
    expect(zoneName(2, 3)).toBe('C4')
    expect(zoneName(7, 0)).toBe('H1')
    expect(zoneName(8, 0)).toBe('J1') // no I or O, as ISO 5457 asks
  })
})
