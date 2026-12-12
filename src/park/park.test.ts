// The park generator and the pool the site shows. The pool takes about 5 seconds to make, once for this file.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { difference, offset } from '../../vendor/voronoi-studio/src/voronoi/shape'
import { DOOR, PARK_ID, PLAN, ROOMS } from '../lib/keyplan'
import { GATE, HALF, LETTER_HALF, TARGET, areaOf, holdsSquare, inside, makePark, type Polygon, type Pt } from './park'
import { POOL_SIZE, parkPool, poolId } from './pool'
import { VIEW, WALL, parkCopySvg, parkSvg } from './svg'

const both = (a: Polygon[], b: Polygon[]) => difference(a, difference(a, b))

/** How many numbers each path command takes. */
const ARITY: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, a: 7, q: 4, t: 2, c: 6, s: 4, z: 0 }
/**
 * Reads every path in an SVG the way a browser does (a number runs on for as long as it can: 0.24 is one number,
 * .1.2 is two) and lists the commands that come out with the wrong count of numbers. A browser stops drawing a
 * path at the first one.
 */
function badPaths(svg: string): string[] {
  const bad: string[] = []
  for (const [, d = ''] of svg.matchAll(/ d="([^"]*)"/g)) {
    for (const [cmd = ''] of d.matchAll(/[a-z][^a-z]*/gi)) {
      const n = cmd.slice(1).match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)?.length ?? 0
      const k = ARITY[(cmd[0] ?? '').toLowerCase()]
      if (k === undefined || (k === 0 ? n !== 0 : n === 0 || n % k !== 0)) bad.push(cmd)
    }
  }
  return bad
}
const park = makePark(7)

describe('one park', () => {
  it('comes out the same every time from the same seed', () => {
    expect(JSON.stringify(makePark(7))).toBe(JSON.stringify(park))
  })

  it('passes all its checks (seed 7 is one of the good ones)', () => {
    expect(park.problems).toEqual([])
  })

  it('stands every letter on its own garden\'s lawn, clear of the paths', () => {
    ROOMS.forEach((r, g) => {
      if (!r.letter) return
      const lawn = park.lawns[g] ?? []
      const [hx, hy] = [LETTER_HALF[0] - 0.3, LETTER_HALF[1] - 0.3]
      for (const [dx, dy] of [[-hx, -hy], [hx, -hy], [-hx, hy], [hx, hy], [0, 0]] as const) expect(inside(lawn, r.at[0] + dx, r.at[1] + dy), r.key).toBe(true)
    })
  })

  it('keeps the lake a full path from every lawn, the same gap as between two lawns', () => {
    expect(areaOf(park.lake)).toBeGreaterThan(30)
    // grown by a little under one path, the lake still touches no lawn
    const reach = offset(park.lake, 2 * HALF - 0.05)
    for (const lawn of park.lawns) expect(areaOf(both(reach, lawn))).toBeLessThan(1e-6)
  })

  it('keeps every lawn a full path inside the wall, the same gap as between two lawns', () => {
    const path = 2 * HALF
    for (const lawn of park.lawns) {
      for (const [x, y] of lawn.flat()) {
        expect(x).toBeGreaterThanOrEqual(path - 1e-3)
        expect(y).toBeGreaterThanOrEqual(path - 1e-3)
        expect(x).toBeLessThanOrEqual(PLAN.width - path + 1e-3)
        expect(y).toBeLessThanOrEqual(PLAN.height - path + 1e-3)
      }
    }
  })

  it('starts every walk at the gate and ends it at its own garden', () => {
    for (const r of ROOMS) {
      const w = park.walks[r.key]
      expect(w[0], r.key).toEqual([GATE.x, PLAN.height])
      const end = w[w.length - 1] ?? [0, 0]
      if (r.key !== 'home') expect(Math.hypot(end[0] - r.at[0], end[1] - r.at[1]), r.key).toBeLessThan(12)
    }
  })

  it('gives every garden a link area that holds a 24 px square, the areas tiling the plan with no overlaps', () => {
    expect(Math.abs(areaOf(park.areas.flat()) - PLAN.width * PLAN.height)).toBeLessThan(0.05)
    park.areas.forEach((a, g) => {
      expect(holdsSquare(a, TARGET), ROOMS[g]?.key).toBe(true)
      // all its own lawn but a corner at most, where a neighbour's 24 px letter square couldn't give it back (3.25 %
      // at worst over the pool)
      expect(areaOf(both(a, park.lawns[g] ?? [])), 'holds its own lawn').toBeGreaterThan(0.96 * areaOf(park.lawns[g] ?? []))
      park.areas.forEach((b, h) => {
        if (h > g) expect(areaOf(both(a, b)), `${String(g)} and ${String(h)}`).toBeLessThan(0.01)
      })
    })
  })

})

describe('the pool of parks', () => {
  it(
    `holds ${String(POOL_SIZE)} different parks that pass every check, each small enough to inline`,
    () => {
      const pool = parkPool()
      expect(pool).toHaveLength(POOL_SIZE)
      expect(new Set(pool.map((p) => p.seed)).size).toBe(POOL_SIZE)
      expect(new Set(pool.map((p) => p.svg)).size).toBe(POOL_SIZE)
      for (const p of pool) p.park.areas.forEach((a, g) => expect(holdsSquare(a, TARGET), `${String(p.seed)} ${ROOMS[g]?.key ?? ''}`).toBe(true))
      // the pool keeps only seeds with no problems, in order
      expect(pool.map((p) => p.seed)).toEqual([...pool.map((p) => p.seed)].sort((a, b) => a - b))
      for (const p of pool) expect(p.svg.length).toBeLessThan(20_000)
      // every path reads cleanly in a browser
      for (const p of pool) expect(badPaths(p.svg), String(p.seed)).toEqual([])
      // the walks keep to the paths through the park: almost none of their length runs along the wall, and almost
      // none ends there (at the shortest way, when the park had six gardens: 56 % and 72 of its 144 walks)
      const along = (p: Pt) => [p[0] - HALF, p[0] - (PLAN.width - HALF), p[1] - HALF, p[1] - (PLAN.height - HALF)].map((d) => Math.abs(d) < 1e-6)
      let walked = 0
      let byWall = 0
      let endsOnWall = 0
      for (const p of pool) {
        for (const r of ROOMS.filter((room) => room.key !== 'home')) {
          const w = p.park.walks[r.key]
          for (let i = 1; i < w.length; i++) {
            const [a, b] = [w[i - 1] ?? [0, 0], w[i] ?? [0, 0]] as [Pt, Pt]
            const l = Math.hypot(b[0] - a[0], b[1] - a[1])
            walked += l
            if (along(a).some((v, k) => v && along(b)[k])) byWall += l
          }
          if (along(w[w.length - 1] ?? [0, 0]).some(Boolean)) endsOnWall++
        }
      }
      expect(byWall / walked).toBeLessThan(0.05)
      expect(endsOnWall).toBeLessThanOrEqual(2)
      // a fingerprint of the drawings, which the browser script checks a saved park against
      expect(poolId()).toMatch(/^[0-9a-f]{8}$/)
      expect(poolId()).toBe(poolId())
    },
    60_000,
  )

  // An Apple silicon Mac and the Linux x64 machine that builds the site once made different parks (pool 043a0b14
  // against 7b36e642), because Math.sin, Math.cos and Math.atan2 differ in the last bit between chips. Both must make
  // this pool. If you change the parks on purpose, put the new id here and check that CI passes with it too.
  it('is the same on every computer', () => {
    expect(poolId()).toBe('46e575f1') // 12 Dec 2026: the hatch got its ground
  })
})

describe('the SVG', () => {
  const svg = parkSvg(park)

  it('links every garden, with a name and a tooltip', () => {
    for (const r of ROOMS) expect(svg).toContain(`<a href="${r.href}" data-g="${r.key}" aria-label="${r.name}" aria-describedby="${PARK_ID}-tip-${r.key}">`)
    expect(svg.match(/<a /g)).toHaveLength(ROOMS.length)
  })

  it('holds all eight walks, so one file serves every page', () => {
    expect(svg.match(/class="pk-walk"/g)).toHaveLength(ROOMS.length)
  })

  it('leaves every id for the page to name, so two copies on one page never share one', () => {
    const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1] ?? '')
    expect(ids.length).toBeGreaterThan(0)
    for (const id of ids) expect(id.startsWith(`${PARK_ID}-`), id).toBe(true)
  })

  it('draws the wall wholly outside the park, so the path along it is as wide as the rest, with the gate left open', () => {
    const wall = /<path class="pk-wall" stroke-width="([^"]+)" d="([^"]+)"\/>/.exec(svg)
    const width = Number(wall?.[1])
    const n = (wall?.[2] ?? '').match(/-?(?:\d+\.?\d*|\.\d+)/g)?.map(Number) ?? []
    expect(width).toBeCloseTo(WALL)
    // M from H, then H x, V y, H x, V y, H to: the centre line runs half the wall's width outside the edge, so its
    // inner edge lies on the edge itself
    const [from, bottom, left, top, right, bottom2, to] = n
    expect([from, to]).toEqual([DOOR.from, DOOR.to])
    expect([left, top]).toEqual([-width / 2, -width / 2])
    expect([right, bottom, bottom2]).toEqual([PLAN.width + width / 2, PLAN.height + width / 2, PLAN.height + width / 2])
    // the drawing reaches the wall's outer edge, and site.css leaves the width to the SVG
    expect(VIEW.x).toBeLessThanOrEqual(-width)
    expect(VIEW.x + VIEW.w).toBeGreaterThanOrEqual(PLAN.width + width)
    expect(/\.pk-wall \{[^}]*\}/.exec(readFileSync(resolve(__dirname, '../styles/site.css'), 'utf8'))?.[0]).not.toContain('stroke-width')
  })

  it('wraps the whole drawing in one group, which the printed sheet points at', () => {
    expect(svg).toContain(`<g id="${PARK_ID}-all">`)
    expect(parkCopySvg('kpp', 'kpf')).toMatch(/^<svg [^>]*aria-hidden="true"><defs><pattern id="kpp-hatch"[^]*<use href="#kpf-all"\/><\/svg>$/)
    // the hatch has a ground for the blueprint to fill (QA, 12 Dec 2026)
    expect(parkCopySvg('kpp', 'kpf')).toContain('patternTransform="rotate(45)"><rect width="1.2" height="1.2"/><path d="M0 0V1.2"/></pattern>')
  })

  it('hides the drawing from screen readers, leaving only the links', () => {
    const shown = svg.replace(/<g aria-hidden="true">[\s\S]*<\/g><\/g><\/svg>$/, '</svg>')
    expect(shown).not.toMatch(/pk-walk|pk-water/)
  })

  it('draws lawns, the lake, the fountain, the walks and the wall, and no trees, boat or ripples (board K-1)', () => {
    expect([...new Set([...svg.matchAll(/class="(pk-[a-z]+)"/g)].map((m) => m[1]))].sort()).toEqual(
      ['pk-hatch', 'pk-hit', 'pk-lawn', 'pk-lawns', 'pk-plaza', 'pk-post', 'pk-ring', 'pk-spout', 'pk-walk', 'pk-wall', 'pk-water'],
    )
  })
})
