import { describe, expect, it } from 'vitest'
import type { Strand } from '../../vendor/line-growth/src/growth/engine'
import { flat, resample } from '../../vendor/line-growth/src/growth/geometry'
import { canPlant, canvasInset, circle, clearance, EGG, FIELD, fieldSeeds, fieldTint, growthParams, hemSeeds, lineAt, loopCircle, nodesWithin, pathOf, PATH_SCALE, ruleStrand, type Rect } from './growth'

// a field on the home page at 1440 px: the content's width, from a section's rule to the gap above the next
const paper: Rect = [48, 900, 1392, 1700]
const ring = (x: number, y: number, r: number): Strand => ({ closed: true, points: flat(resample(circle(x, y, r), true, FIELD.segment)) })

describe('the growth behind the home page (board V-15, 10 Dec 2026; the page’s background since 14 Dec 2026)', () => {
  it('measures room from the paper’s edge and any holes, and none inside a hole', () => {
    expect(clearance(100, 1650, paper, [])).toBeCloseTo(50, 6) // 50 px above the field's foot
    expect(clearance(300, 1200, paper, [[200, 1100, 400, 1300]])).toBeLessThan(0)
    expect(clearance(1400, 1200, paper, [])).toBeLessThan(0) // off the paper
  })

  it('plants only where the paper is clear: room for the ring, off every line, on the paper', () => {
    const lines = [ring(600, 1300, 40)]
    expect(canPlant(900, 1300, paper, [], lines)).toBe(true)
    expect(canPlant(640, 1300, paper, [], lines)).toBe(false) // on the line
    expect(canPlant(paper[0] + 5, 1300, paper, [], lines)).toBe(false) // no room for its ring
    expect(canPlant(1500, 1300, paper, [], lines)).toBe(false) // off the paper
  })

  it('scales the engine’s lengths to the gap between nodes, keeping its forces', () => {
    const a = growthParams(paper, 90, 4000, true, 3, 1800)
    const b = growthParams(paper, 90, 4000, true, 6, 1800)
    expect(a.segmentLength).toBe(3)
    expect(b.repelRadius / a.repelRadius).toBeCloseTo(2, 9)
    expect(b.stepSize / a.stepSize).toBeCloseTo(2, 9)
    expect(b.repulsion).toBe(a.repulsion)
    expect(a.maxNodes).toBe(1800)
    // the rules' ends move as freely as any node (Gil: "the end should be flexible"), not Line Growth's 0.15
    expect(a.endDamping).toBe(1)
    expect(FIELD.endDamping).toBe(1)
  })

  it('finds the line a click is on by its edges, the nearest of several, and none on open paper', () => {
    const a: Strand = { closed: false, points: Float64Array.from([0, 0, 100, 0]) } // one long edge
    const b: Strand = { closed: true, points: Float64Array.from([0, 10, 10, 10, 10, 20, 0, 20]) }
    expect(lineAt(50, 3, [a, b], FIELD.pickReach)).toBe(0) // mid-edge, 50 px from either node
    expect(lineAt(5, 8, [a, b], FIELD.pickReach)).toBe(1) // nearer b's top edge than a
    expect(lineAt(0, 15, [a, b], FIELD.pickReach)).toBe(1) // b's closing edge, back to its start
    expect(lineAt(50, 40, [a, b], FIELD.pickReach)).toBe(-1)
    expect(FIELD.pickReach).toBeGreaterThan(FIELD.lineGap / 2) // on a full canvas every click finds a line
    expect(FIELD.pickReach).toBeLessThan(FIELD.plantClear) // and where a seed fits, no line is in reach
  })

  it('draws the lines as one smooth path through every node, closing the seeds and not the rule', () => {
    const seed = ring(100, 100, 10)
    const rule: Strand = { closed: false, points: Float64Array.from([0, 0, 10, 0, 20, 5]) }
    const d = pathOf([seed, rule])
    expect(d.match(/M/g)).toHaveLength(2)
    expect(d.match(/Z/g)).toHaveLength(1)
    expect(d.match(/C/g)).toHaveLength(seed.points.length / 2 + 2)
    expect(d.endsWith('C133 8 183 42 200 50')).toBe(true) // Catmull–Rom handles, a sixth of the neighbours' span, in tenths of a px
    expect(pathOf([{ closed: false, points: Float64Array.from([1, 1]) }])).toBe('')
    expect(PATH_SCALE).toBe(10)
  })

  it('gives each line its own red, near the house red (14 Dec 2026)', () => {
    const tints = new Set([0, 1, 2].flatMap((f) => [0, 1, 2].map((l) => fieldTint(f, l))))
    expect(tints.size).toBeGreaterThanOrEqual(7)
    for (const t of tints) {
      expect(t).toMatch(/^oklch\(from var\(--red\) calc\(l \+ -?0(\.\d+)?\) c calc\(h \+ -?\d+\)\)$/)
      const dh = Number(/h \+ (-?\d+)/.exec(t)?.[1])
      expect(Math.abs(dh)).toBeLessThanOrEqual(16) // slightly different reds, never orange or pink
    }
  })

  it('puts every line on one canvas, its white margin at the frame one line gap wide (14 Dec 2026)', () => {
    // the white margin at the frame is one line gap: the canvas's inset plus the gap the outermost line keeps
    expect(canvasInset() + FIELD.edgeGap).toBeCloseTo(FIELD.lineGap, 9)
    expect(FIELD.lineGap).toBeGreaterThan(2 * FIELD.segment * 0.8) // a gap, not a node spacing
    expect(FIELD.lineGap).toBeLessThan(2.6 * FIELD.segment) // and inside the engine's repel radius
    expect(FIELD.maxNodes).toBeGreaterThanOrEqual(80000) // room for every section of a long page
  })

  it('lays a rule down straight, so it only crinkles where the corals press it, and hems it in on both sides', () => {
    const rule = ruleStrand(20, 1372, 900, FIELD.segment)
    const xs = [...rule.points].filter((_, i) => i % 2 === 0)
    const ys = [...rule.points].filter((_, i) => i % 2 === 1)
    expect(xs.slice(1).every((x, i) => x - (xs[i] ?? 0) < FIELD.segment * 1.25)).toBe(true) // no edge splits on its own
    expect(Math.max(...ys.map((y) => Math.abs(y - 900)))).toBeLessThan(1)
    const hem = hemSeeds(20, 1372, 900, FIELD.hemOffset, FIELD.hemSpacing)
    const above = hem.filter(([, y]) => y < 900)
    const below = hem.filter(([, y]) => y > 900)
    expect(above.length).toBe(below.length)
    expect(above.length).toBeGreaterThanOrEqual(Math.floor(1352 / FIELD.hemSpacing))
    for (const [x, y] of hem) {
      expect(Math.abs(Math.abs(y - 900) - FIELD.hemOffset)).toBeLessThan(1e-9)
      expect(x).toBeGreaterThan(20)
      expect(x).toBeLessThan(1372)
    }
    // a hem ring fits between the rule and the lines it is allowed near, so it never crosses them
    expect(FIELD.hemRadius).toBeLessThan(FIELD.hemClear)
    expect(FIELD.hemRadius).toBeLessThan(FIELD.hemOffset)
    // and the rule's ends stay off the canvas's sides, where they would crawl along the edge
    expect(FIELD.end).toBeGreaterThanOrEqual(FIELD.hemRadius + FIELD.lineGap)
  })

  it('spreads a section’s seeds evenly over its band, the same on every visit', () => {
    // a phone's narrow band: every row's seed stays on the paper (odd rows once fell off its side)
    const narrow: Rect = [8, 8, 382, 1250]
    const n = fieldSeeds(narrow, FIELD.seedSpacing, 75)
    expect(n.length).toBe(4)
    for (const [x] of n) expect(x > narrow[0] + FIELD.seedRadius && x < narrow[2] - FIELD.seedRadius).toBe(true)
    const band: Rect = [8, 900, 1432, 1700]
    const a = fieldSeeds(band, FIELD.seedSpacing, 75)
    expect(a).toEqual(fieldSeeds(band, FIELD.seedSpacing, 75))
    expect(a.length).toBeGreaterThanOrEqual(8)
    for (const [x, y] of a) {
      expect(x).toBeGreaterThan(band[0])
      expect(x).toBeLessThan(band[2])
      expect(y).toBeGreaterThan(band[1] + 75)
      expect(y).toBeLessThan(band[3])
    }
  })
})

// a hand-drawn loop: n points round (x, y), radii rx and ry, from angle a0 through `sweep` radians, with a little wobble
const loop = (x: number, y: number, rx: number, ry: number, sweep = 2 * Math.PI, n = 48, a0 = 0.3): [number, number][] =>
  Array.from({ length: n + 1 }, (_, k) => {
    const a = a0 + (sweep * k) / n, w = 1 + 0.04 * Math.sin(5 * a)
    return [x + rx * w * Math.cos(a), y + ry * w * Math.sin(a)]
  })

describe('Construction lines, the home page’s easter egg (15 Dec 2026)', () => {
  it('knows a hand-drawn circle either way round, and finds its centre and size', () => {
    for (const pts of [loop(400, 300, 80, 80), loop(400, 300, 80, 80).reverse()]) {
      const c = loopCircle(pts)
      expect(c).not.toBeNull()
      const [x, y, r] = c ?? [0, 0, 0]
      expect(Math.hypot(x - 400, y - 300)).toBeLessThan(4)
      expect(r).toBeGreaterThan(74)
      expect(r).toBeLessThan(86)
    }
  })

  it('takes a loop that stops a little short or is rough, as a hand draws it', () => {
    expect(loopCircle(loop(400, 300, 90, 90, 1.9 * Math.PI))).not.toBeNull() // stopped 18° short of its start
    expect(loopCircle(loop(400, 300, 90, 75))).not.toBeNull() // a little oval
    expect(loopCircle(loop(400, 300, 70, 70, 2.25 * Math.PI))).not.toBeNull() // ran 45° past its start
    expect(loopCircle(loop(400, 300, 70, 70, 4 * Math.PI, 96))).not.toBeNull() // round twice
    const square: [number, number][] = []
    for (const [ax, ay, bx, by] of [[0, 0, 160, 0], [160, 0, 160, 160], [160, 160, 0, 160], [0, 160, 0, 0]] as const)
      for (let k = 0; k < 10; k++) square.push([ax + ((bx - ax) * k) / 10, ay + ((by - ay) * k) / 10])
    square.push([0, 0])
    expect(loopCircle(square)).not.toBeNull()
  })

  it('ignores what isn’t a loop: a stroke, an arc, a flat oval, a tiny circle, a few points', () => {
    expect(loopCircle(Array.from({ length: 30 }, (_, k): [number, number] => [100 + 10 * k, 200]))).toBeNull()
    expect(loopCircle(loop(400, 300, 90, 90, Math.PI))).toBeNull() // half a circle
    expect(loopCircle(loop(400, 300, 90, 90, 1.5 * Math.PI))).toBeNull() // three quarters: open
    expect(loopCircle(loop(400, 300, 160, 25))).toBeNull() // a flat oval is a scribble, not a circle
    expect(loopCircle(loop(400, 300, 15, 15))).toBeNull() // too small to mean anything
    expect(loopCircle(loop(400, 300, 80, 80).slice(0, 8))).toBeNull()
  })

  it('keeps the circle between 40 and 260 px across', () => {
    expect(loopCircle(loop(900, 900, 420, 420, 2 * Math.PI, 120))?.[2]).toBe(260)
    expect(loopCircle(loop(400, 300, 30, 30))?.[2]).toBe(40)
  })

  it('picks every node near the circle, of every line, and only those', () => {
    const lines = [ring(400, 300, 40), ring(900, 300, 40)]
    const near = nodesWithin(lines, 400, 300, EGG.radius)
    expect(near.length).toBe(lines[0]?.points.length)
    expect(nodesWithin(lines, 650, 300, 20).length).toBe(0)
  })
})
