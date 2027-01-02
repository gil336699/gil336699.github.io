import { describe, expect, it } from 'vitest'
import { eased, heightAt, heightTable, namesFit, PACK, packFaults, packOptions, packPlates, plateRadius, RESERVE_SCRIPT, spreadNames, tableWidths, type PackItem, type PackOptions } from './pack'

// the site's sheets on 10 Dec 2026: 20 medical, 8 design and 9 fun projects
const items: PackItem[] = [
  ...Array.from({ length: 20 }, (_, i) => ({ key: `M-${String(101 + i)}`, group: 'M' })),
  ...Array.from({ length: 8 }, (_, i) => ({ key: `D-${String(201 + i)}`, group: 'D' })),
  ...Array.from({ length: 9 }, (_, i) => ({ key: `F-${String(401 + i)}`, group: 'F' })),
]
const wide: PackOptions = { width: 1272, groups: ['M', 'D', 'F'], base: plateRadius(1272, false), stack: false, head: 34 }
const phone: PackOptions = { width: 336, groups: ['M', 'D', 'F'], base: plateRadius(336, false), stack: true, head: 34 }

describe('the packed work index (board V-15, 10 Dec 2026)', () => {
  it('packs every plate without overlaps, inside the frame, on a wide screen and a phone', () => {
    for (const o of [wide, phone]) {
      const p = packPlates(items, o)
      expect(p.plates).toHaveLength(37)
      const f = packFaults(p, o.width)
      expect(f.closest).toBeGreaterThan(PACK.gap - 0.5)
      expect(f.outside).toBeLessThanOrEqual(0)
    }
  })

  it('keeps each series together: a plate is nearer its own series than any other', () => {
    const p = packPlates(items, wide)
    const mid = (g: string) => {
      const m = p.plates.filter((q) => q.group === g)
      return [m.reduce((a, q) => a + q.x, 0) / m.length, m.reduce((a, q) => a + q.y, 0) / m.length] as const
    }
    const mids = Object.fromEntries(['M', 'D', 'F'].map((g) => [g, mid(g)]))
    for (const q of p.plates) {
      const d = (g: string) => Math.hypot(q.x - (mids[g]?.[0] ?? 0), q.y - (mids[g]?.[1] ?? 0))
      for (const g of ['M', 'D', 'F']) if (g !== q.group) expect(d(q.group)).toBeLessThan(d(g))
    }
    // and the series go left to right in the order given
    expect(mids.M?.[0]).toBeLessThan(mids.D?.[0] ?? 0)
    expect(mids.D?.[0]).toBeLessThan(mids.F?.[0] ?? 0)
  })

  it('lands the same plates in the same places every time, so the next page picks them up where they stopped', () => {
    expect(packPlates(items, wide)).toEqual(packPlates(items, wide))
  })

  it('grows the plate pointed at and makes room round it, without moving the frame or the other series', () => {
    const before = packPlates(items, wide)
    const after = packPlates(items, { ...wide, focus: 'M-110' }, before)
    expect(after.height).toBe(before.height)
    expect(after.plates.find((q) => q.key === 'M-110')?.r).toBeCloseTo(wide.base * PACK.grow)
    const f = packFaults(after, wide.width)
    expect(f.closest).toBeGreaterThan(PACK.gap - 0.5)
    expect(f.outside).toBeLessThanOrEqual(0.5)
    // the fun projects, at the other end of the frame, stay put
    for (const q of after.plates.filter((x) => x.group === 'F')) {
      const was = before.plates.find((x) => x.key === q.key)
      expect(Math.hypot(q.x - (was?.x ?? 0), q.y - (was?.y ?? 0))).toBeLessThan(1)
    }
  })

  it('keeps every series clear of the names on a phone when a plate is tapped (board V-18, 10 Dec 2026)', () => {
    // four series, as on 10 Dec 2026: a tapped plate pushed its series up over its own name, or down into the next
    const four: PackItem[] = [...items, ...Array.from({ length: 12 }, (_, i) => ({ key: `S-${String(501 + i)}`, group: 'S' }))]
    for (const width of [278, 388, 600]) {
      const o = packOptions(width, four, ['M', 'D', 'T', 'F', 'S'])
      const before = packPlates(four, o)
      for (const it of four) {
        const p = packPlates(four, { ...o, focus: it.key }, before)
        p.labels.forEach((l) => {
          // the next row's names (at 600 px the series stand two to a row, so the next name may be beside this one)
          const next = p.labels.find((m) => m.y > l.y + 1)
          for (const q of p.plates.filter((x) => x.group === l.group)) {
            expect(q.y - q.r).toBeGreaterThan(l.y + o.head - 0.5)
            if (next) expect(q.y + q.r).toBeLessThan(next.y + 0.5)
          }
        })
        expect(packFaults(p, width).closest).toBeGreaterThan(4)
      }
    }
    // packs every plate tapped at three widths: about 4 s here, up to 10 s on GitHub's machines
  }, 60_000)

  it('lets the neighbours give way when a plate grows on a wide screen, so no two plates overlap (10 Dec 2026)', () => {
    // the site's four series on 10 Dec 2026: with the other series held still, a grown plate overlapped them by up to
    // 37 px at 760 px wide, and by 10 px at 1024
    const mk = (g: string, n: number, s: number) => Array.from({ length: n }, (_, i) => ({ key: `${g}-${String(s + i)}`, group: g }))
    const site: PackItem[] = [...mk('M', 31, 101), ...mk('D', 12, 201), ...mk('F', 19, 401), ...mk('S', 12, 501)]
    for (const width of [760, 1024]) {
      const o = packOptions(width, site, ['M', 'D', 'T', 'F', 'S'])
      const before = packPlates(site, o)
      let lost = 0
      let small = 0
      for (const it of site) {
        const p = packPlates(site, { ...o, focus: it.key }, before)
        // the plate grows where it is, so the pointer, anywhere on the small plate, is still on the grown one
        const was = before.plates.find((q) => q.key === it.key)
        const now = p.plates.find((q) => q.key === it.key)
        if (was && now && Math.hypot(now.x - was.x, now.y - was.y) + was.r > now.r + 0.5) lost++
        for (let i = 0; i < p.plates.length; i++) {
          for (let j = i + 1; j < p.plates.length; j++) {
            const a = p.plates[i]
            const b = p.plates[j]
            if (!a || !b) continue
            const gap = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r
            // plates never touch, and the series stay well apart
            expect(gap).toBeGreaterThan(a.group === b.group ? 1 : 30)
          }
        }
        expect(packFaults(p, width).outside).toBeLessThanOrEqual(0.5)
        // there is room on the main index: the neighbours make it, and the plate grows in full
        if ((now?.r ?? 0) < o.base * PACK.grow - 0.01) small++
        // held at home, the other series give way without being shoved across the frame (110 px if let go)
        for (const q of p.plates.filter((x) => x.group !== it.group)) {
          const was = before.plates.find((x) => x.key === q.key)
          expect(Math.hypot(q.x - (was?.x ?? 0), q.y - (was?.y ?? 0))).toBeLessThan(100)
        }
      }
      // it moved off the pointer for 45 of the 74 plates, and the plate the pointer was then over grew instead
      expect(lost).toBeLessThanOrEqual(10)
      expect(small).toBeLessThanOrEqual(2)
    }
    // packs every plate pointed at, at two widths: about 9 s here, up to about 25 s on GitHub's machines
  }, 60_000)

  it('grows a plate less on a series page with no room, so it covers no plate and no name (10 Dec 2026)', () => {
    // a series page's frame is about as tall as a grown plate: medical at 1150 px overlapped by 22 px, design at 600
    // by 13 px and over its name by 9 px
    const mk = (g: string, n: number, s: number) => Array.from({ length: n }, (_, i) => ({ key: `${g}-${String(s + i)}`, group: g }))
    for (const [series, width] of [[mk('M', 31, 101), 1150], [mk('D', 12, 201), 600]] as const) {
      const o = packOptions(width, series, ['M', 'D', 'T', 'F', 'S'])
      const before = packPlates(series, o)
      const label = before.labels[0]
      for (const it of series) {
        const p = packPlates(series, { ...o, focus: it.key }, before)
        expect(packFaults(p, width).closest).toBeGreaterThan(1)
        for (const q of p.plates) expect(q.y - q.r).toBeGreaterThan((label?.y ?? 0) + o.head - 0.5)
        // and it still grows well beyond the others
        expect(p.plates.find((q) => q.key === it.key)?.r).toBeGreaterThan(o.base * 1.5)
      }
    }
  }, 30_000)

  it('never lets a grown plate reach over a series name, however small the series (code review, 11 Dec 2026)', () => {
    // a frame holds its height on a hover, so a short series' plate grows only as far as the room under its name:
    // without the cap, a first tools sheet stacked at 390 px poked 57 px over the names, one plate at 1440 px 116 px
    const mk = (g: string, n: number, s: number) => Array.from({ length: n }, (_, i) => ({ key: `${g}-${String(s + i)}`, group: g }))
    const cases: [PackItem[], number][] = [[[...items, ...mk('T', 1, 301)], 390], [mk('T', 1, 301), 1440], [mk('D', 3, 201), 390]]
    for (const [list, width] of cases) {
      const o = packOptions(width, list, ['M', 'D', 'T', 'F', 'S'])
      const before = packPlates(list, o)
      for (const it of list) {
        const p = packPlates(list, { ...o, focus: it.key }, before)
        p.labels.forEach((l, i) => {
          const next = o.stack ? p.labels[i + 1] : undefined
          for (const q of p.plates.filter((x) => x.group === l.group)) {
            expect(q.y - q.r, `${it.key} at ${String(width)}`).toBeGreaterThan(l.y + o.head - 0.5)
            if (next) expect(q.y + q.r).toBeLessThan(next.y + 0.5)
          }
        })
      }
    }
  }, 30_000)

  it('copes with odd settings: no gap, a plate drawn smaller, two plates with one key (code review, 11 Dec 2026)', () => {
    const medical = items.filter((i) => i.group === 'M')
    const o = packOptions(1440, medical, ['M', 'D', 'T', 'F', 'S'])
    // with no gap between plates the hover still finds room at once and grows in full (it gave up at 1.59 times)
    const tight = { ...o, gap: 0 }
    const before = packPlates(medical, tight)
    expect(packPlates(medical, { ...tight, focus: 'M-110' }, before).plates.find((q) => q.key === 'M-110')?.r).toBeCloseTo(o.base * PACK.grow)
    // a grow under 1 is kept (it was raised to 1)
    const base = packPlates(medical, o)
    expect(packPlates(medical, { ...o, focus: 'M-110', grow: 0.5 }, base).plates.find((q) => q.key === 'M-110')?.r).toBeCloseTo(o.base * 0.5)
    // two plates with the key pointed at: every place stays a number
    const twice = [...medical, { key: 'M-110', group: 'M' }]
    const p = packPlates(twice, { ...o, focus: 'M-110' }, packPlates(twice, o))
    for (const q of p.plates) expect(Number.isFinite(q.x) && Number.isFinite(q.y)).toBe(true)
  })

  it("never grows a plate taller than its series' room, on a series page as short as a grown plate (code review, 12 Dec 2026)", () => {
    // six and three design sheets: the page is 127 to 132 px under the name, and a plate grown 2.4 times is 240 px
    for (const n of [3, 6, 12]) {
      const series: PackItem[] = Array.from({ length: n }, (_, i) => ({ key: `D-${String(201 + i)}`, group: 'D' }))
      const o = packOptions(1440, series, ['D'])
      const before = packPlates(series, o)
      const room = before.height - ((before.labels[0]?.y ?? 0) + o.head)
      for (const it of series) {
        const q = packPlates(series, { ...o, focus: it.key }, before).plates.find((x) => x.key === it.key)
        expect(2 * (q?.r ?? Infinity)).toBeLessThanOrEqual(room - 2 + 1e-6)
        // it still grows as far as the room allows
        expect(q?.r ?? 0).toBeGreaterThan(o.base)
      }
    }
  })

  it('never runs a move backwards when its first frame is timed before the move began (10 Dec 2026)', () => {
    // packing a pointed-at layout takes about 50 ms on the main index, and the first frame's time came from before it
    expect(eased(950, 1000, 260)).toBe(0)
    expect(eased(1000, 1000, 260)).toBe(0)
    expect(eased(1130, 1000, 260)).toBeCloseTo(0.875)
    expect(eased(1260, 1000, 260)).toBe(1)
    expect(eased(5000, 1000, 260)).toBe(1)
  })

  it('stands the series two to a row on a frame as wide as a tablet, each in its own half (QA, 11 Dec 2026)', () => {
    // the site's four series on 11 Dec 2026; at 768 px the frame is 643 px wide, and stood them in one column, 1,605 px tall
    const site: PackItem[] = [
      ...Array.from({ length: 30 }, (_, i) => ({ key: `M-${String(101 + i)}`, group: 'M' })),
      ...Array.from({ length: 12 }, (_, i) => ({ key: `D-${String(201 + i)}`, group: 'D' })),
      ...Array.from({ length: 20 }, (_, i) => ({ key: `F-${String(401 + i)}`, group: 'F' })),
      ...Array.from({ length: 12 }, (_, i) => ({ key: `S-${String(501 + i)}`, group: 'S' })),
    ]
    const groups = ['M', 'D', 'T', 'F', 'S']
    for (const width of [PACK.gridFrom, 643, PACK.stackBelow - 1]) {
      const o = packOptions(width, site, groups)
      const p = packPlates(site, o)
      // two rows of names, two names to a row, one over each half
      expect(new Set(p.labels.map((l) => Math.round(l.y))).size).toBe(2)
      for (const l of p.labels) expect(Math.abs(l.x - (['M', 'F'].includes(l.group) ? width / 4 : (3 * width) / 4))).toBeLessThan(width / 8)
      // each series keeps to its half, and the frame is far shorter than one series under another
      for (const q of p.plates) {
        const left = ['M', 'F'].includes(q.group)
        expect(left ? q.x + q.r : width - (q.x - q.r)).toBeLessThan(width / 2)
      }
      expect(p.height).toBeLessThan(packPlates(site, { ...o, cols: 1 }).height * 0.7)
      expect(packFaults(p, width).closest).toBeGreaterThan(PACK.gap - 0.5)
      // a plate pointed at leaves its neighbours apart (at 2.4 times they were left 1 px apart)
      for (const it of site) {
        expect(packFaults(packPlates(site, { ...o, focus: it.key }, p), width).closest).toBeGreaterThan(5)
      }
    }
    // a phone keeps one series to a row
    expect(packOptions(PACK.gridFrom - 1, site, groups).cols).toBe(1)
  }, 60_000)

  it('draws one series as a band across the frame', () => {
    const medical = items.filter((i) => i.group === 'M')
    const p = packPlates(medical, { ...wide, base: plateRadius(1272, true) })
    const xs = p.plates.map((q) => q.x)
    const ys = p.plates.map((q) => q.y)
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(2 * (Math.max(...ys) - Math.min(...ys)))
    expect(packFaults(p, 1272).closest).toBeGreaterThan(PACK.gap - 0.5)
  })

  it('sizes plates for the frame: 40 px wide, smaller on a phone, a quarter larger for one series', () => {
    expect(plateRadius(1272, false)).toBe(40)
    expect(plateRadius(336, false)).toBe(22)
    expect(plateRadius(1272, true)).toBe(50)
  })

  it('holds the room the plates will take: the height table gives the packed height at its widths', () => {
    const few = items.filter((i) => i.group === 'D' || i.key === 'F-401' || i.key === 'F-402')
    const groups = ['M', 'D', 'T', 'F']
    const table = heightTable(few, groups)
    expect(table).toHaveLength(2 * tableWidths().length)
    for (const w of [280, 336, 699, 700, 1270, 1680]) {
      const exact = packPlates(few, packOptions(w, few, groups)).height
      if (tableWidths().includes(w)) expect(heightAt(table, w)).toBe(Math.round(exact))
      // between table widths the guess is near, so the cards below hardly move when the plates arrive
      expect(Math.abs(heightAt(table, w) - exact)).toBeLessThan(40)
    }
    // the higher of the two table widths either side, and the ends held beyond the table
    expect(heightAt([100, 10, 200, 30], 150)).toBe(30)
    expect(heightAt([100, 30, 200, 10], 150)).toBe(30)
    expect(heightAt([100, 10, 200, 30], 50)).toBe(10)
    expect(heightAt([100, 10, 200, 30], 900)).toBe(30)
    // the phone layout starts below 700 px, and the table doesn't blend the two layouts
    expect(packOptions(699, few, groups).stack).toBe(true)
    expect(packOptions(700, few, groups).stack).toBe(false)
    expect(heightAt(table, 699)).toBe(table[table.indexOf(699) + 1])
    expect(heightAt(table, 700)).toBe(table[table.indexOf(700) + 1])
  })

  it('the inline script reads the table the same way as heightAt, and leaves a page without a table alone', () => {
    const table = [280, 500, 300, 520, 699, 900, 700, 300, 2400, 280]
    const run = (width: number, heights: string | null) => {
      const el = { hidden: true, clientWidth: width, style: { height: '' }, classes: [] as string[], getAttribute: () => heights }
      const root = Object.assign(el, { classList: { add: (c: string) => el.classes.push(c) } })
      const timers: (() => void)[] = []
      new Function('document', 'window', RESERVE_SCRIPT)({ currentScript: { previousElementSibling: root } }, { setTimeout: (f: () => void) => timers.push(f) })
      return Object.assign(root, { timers })
    }
    for (const w of [200, 280, 290, 300, 450, 698, 699, 700, 701, 1500, 2400, 3000]) {
      const r = run(w, JSON.stringify(table))
      expect(r.hidden).toBe(false)
      expect(r.classes).toEqual(['is-held'])
      expect(parseFloat(r.style.height)).toBeCloseTo(heightAt(table, w), 6)
    }
    // the site's script never came: the empty frame goes again
    const lost = run(400, JSON.stringify(table))
    Object.assign(lost.classList, { contains: (c: string) => lost.classes.includes(c), remove: (c: string) => (lost.classes = lost.classes.filter((x) => x !== c)) })
    for (const f of lost.timers) f()
    expect(lost.hidden).toBe(true)
    expect(lost.style.height).toBe('')
    const none = run(400, null)
    expect(none.hidden).toBe(true)
    expect(none.style.height).toBe('')
  })
})

describe('the series names stay in the frame and off each other (QA, 30 Dec 2026)', () => {
  const inside = (xs: number[], widths: number[], frame: number) => {
    xs.forEach((x, i) => {
      expect(x - widths[i]! / 2).toBeGreaterThanOrEqual(8)
      expect(x + widths[i]! / 2).toBeLessThanOrEqual(frame - 8)
      if (i) expect(x - widths[i]! / 2 - (xs[i - 1]! + widths[i - 1]! / 2)).toBeGreaterThanOrEqual(12)
    })
  }
  it('brings back the last name, which ran 26 px past the frame in a 900 px window, and moves the one before it aside', () => {
    const widths = [140, 131, 180, 164]
    const xs = spreadNames([110, 333, 509, 705], widths, 761)
    inside(xs, widths, 761)
    expect(xs[0]).toBe(110) // the first has room, so it stays over its plates
  })
  it('brings a name in from the left edge too', () => inside(spreadNames([20, 100], [120, 80], 400), [120, 80], 400))
  it('leaves names with room where they are', () => expect(spreadNames([200, 600], [100, 100], 900)).toEqual([200, 600]))
  it('knows when names are too wide for the frame, as with a reader’s larger text', () => {
    expect(namesFit([140, 131, 180, 164], 761)).toBe(true)
    expect(namesFit([280, 262, 360, 328], 761)).toBe(false)
    expect(namesFit([100, 100], 228)).toBe(true) // 200, one gap of 12 and a margin of 8 each side
    expect(namesFit([100, 100], 227)).toBe(false)
  })
})
