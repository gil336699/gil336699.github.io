import { describe, expect, it } from 'vitest'
import { DOOR, PARK_ID, PLAN, ROOMS, currentRooms, parkForPage } from './keyplan'

describe('key plan gardens', () => {
  it('stand inside the park wall, each letter well clear of it', () => {
    for (const r of ROOMS) {
      expect(r.at[0], r.key).toBeGreaterThan(3)
      expect(r.at[0], r.key).toBeLessThan(PLAN.width - 3)
      expect(r.at[1], r.key).toBeGreaterThan(3)
      expect(r.at[1], r.key).toBeLessThan(PLAN.height - 3)
    }
  })

  it('put the gate in the bottom wall below home, the only garden without a letter', () => {
    const home = ROOMS.find((r) => r.key === 'home')
    expect(home?.letter).toBe('')
    expect(ROOMS.filter((r) => !r.letter)).toHaveLength(1)
    expect(DOOR.from).toBeGreaterThan(0)
    expect(DOOR.to).toBeLessThan(Math.min(...ROOMS.filter((r) => r.letter).map((r) => r.at[0])))
    expect(Math.abs((DOOR.from + DOOR.to) / 2 - (home?.at[0] ?? -1))).toBeLessThan(0.01)
  })

  it('give every garden a tip and a link', () => {
    for (const r of ROOMS) {
      expect(r.tip.length).toBeGreaterThan(3)
      expect(r.href).toMatch(/^\/[a-z/]*$/)
    }
  })
})

describe('fitting a park to a page', () => {
  const svg =
    `<svg><defs><g id="${PARK_ID}-t"/></defs><a href="/" data-g="home" aria-describedby="${PARK_ID}-tip-home"><path/></a>` +
    `<a href="/tools/" data-g="T" aria-describedby="${PARK_ID}-tip-T"><path/></a><use href="#${PARK_ID}-t" data-g="T"/><g class="pk-walk" data-g="T"/></svg>`

  it('gives every id the copy\'s own prefix', () => {
    const page = parkForPage(svg, 'kpf', ['T'])
    expect(page).not.toContain(PARK_ID)
    expect(page).toContain('id="kpf-t"')
    expect(page).toContain('href="#kpf-t"')
    expect(page).toContain('aria-describedby="kpf-tip-T"')
  })

  it('marks the current garden\'s link and walk, and nothing else', () => {
    const page = parkForPage(svg, 'kpf', ['T'])
    expect(page).toContain('<a href="/tools/" data-g="T" data-on="" aria-current="true"')
    expect(page.match(/data-on=""/g)).toHaveLength(3)
    expect(page.match(/aria-current/g)).toHaveLength(1)
    expect(parkForPage(svg, 'kpf', [])).not.toMatch(/data-on|aria-current/)
  })
})

describe('which room a sheet is in', () => {
  it.each([
    ['A-000', ['home']],
    ['A-100', ['M', 'D', 'F', 'S']],
    ['S-501', ['S']],
    ['M-100', ['M']],
    ['M-101', ['M']],
    ['D-201', ['D']],
    ['F-403', ['F']],
    ['T-300', ['T']],
    ['R', ['R']],
    ['R-01', ['R']],
    ['Draft', ['R']],
    ['A-800', ['office']],
    ['A-900', ['office']],
    ['X-404', []],
  ])('%s is in %j', (sheet, rooms) => {
    expect(currentRooms(sheet)).toEqual(rooms)
  })
})
