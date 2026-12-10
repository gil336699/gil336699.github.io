import { describe, expect, it } from 'vitest'
import { heightAt, heightTable, PACK, packFaults, packOptions, packPlates, plateRadius, RESERVE_SCRIPT, tableWidths, type PackItem, type PackOptions } from './pack'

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
        p.labels.forEach((l, i) => {
          const next = p.labels[i + 1]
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
