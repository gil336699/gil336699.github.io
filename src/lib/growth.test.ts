import { describe, expect, it } from 'vitest'
import { Grower, type Strand } from '../../vendor/line-growth/src/growth/engine'
import { boundaryOf } from '../../vendor/line-growth/src/growth/boundary'
import { flat, resample } from '../../vendor/line-growth/src/growth/geometry'
import { canPlant, circle, clearance, GROW, growthParams, pathOf, pointerHole, rectRing, ruleLine, seedSpot, type Rect } from './growth'

// the home page's hero at 1440 px on 10 Dec 2026, in px from its corner: the headline, the lede and the plate
const paper: Rect = [-2, 8, 1274, 640]
const holes: Rect[] = [
  [-18, 82, 700, 330],
  [-14, 340, 640, 460],
  [778, 60, 1296, 640],
]
const ring = (x: number, y: number, r: number): Strand => ({ closed: true, points: flat(resample(circle(x, y, r), true, GROW.seedSegment)) })

describe('the growth line on the home page (board V-15, 10 Dec 2026)', () => {
  it('measures room from the paper edge and the holes, and none inside a hole', () => {
    expect(clearance(100, 600, paper, holes)).toBeCloseTo(40, 6) // 40 px above the paper's foot
    expect(clearance(300, 200, paper, holes)).toBeLessThan(0) // in the headline
    expect(clearance(740, 200, paper, holes)).toBeCloseTo(38, 6) // between the headline and the plate
  })

  it('seeds the roomiest spot, clear of every hole', () => {
    const s = seedSpot(paper, holes)
    expect(s.room).toBeGreaterThan(GROW.room)
    expect(clearance(s.x, s.y, paper, holes)).toBe(s.room) // its room is its distance to the nearest edge or hole
    // and nowhere on the paper has clearly more room
    for (let x = 0; x < 1274; x += 7) for (let y = 10; y < 640; y += 7) expect(clearance(x, y, paper, holes)).toBeLessThan(s.room + 15)
    // a phone's hero is all words and plate: too little room, so the page draws the rule instead
    expect(seedSpot([0, 0, 342, 700], [[-18, 0, 360, 420], [-14, 400, 356, 700]]).room).toBeLessThan(GROW.room)
  })

  it('plants only on empty paper: not in a hole, not on a line, not off the paper', () => {
    const lines = [ring(200, 560, 30)]
    expect(canPlant(1000 - 300, 590, paper, holes, lines)).toBe(true)
    expect(canPlant(300, 200, paper, holes, lines)).toBe(false) // the headline
    expect(canPlant(200, 560 + 30, paper, holes, lines)).toBe(false) // on the line
    expect(canPlant(1400, 600, paper, holes, lines)).toBe(false) // off the paper
  })

  it('keeps the pointer’s hole off every node, so no node jumps onto its edge', () => {
    const lines = [ring(400, 560, 40)]
    expect(pointerHole(400, 560, lines)).toBeCloseTo(40 - GROW.holeGap, 0)
    expect(pointerHole(400 + 200, 560, lines)).toBe(GROW.holeMax)
    expect(pointerHole(400 + 45, 560, lines)).toBe(0) // too near the line for a hole
    // run the engine with the hole: every node stays where it was or outside the hole, none lands on its rim
    const r = pointerHole(400, 560, lines)
    const params = growthParams(paper, 2 * Math.PI * 40, 4000, true, GROW.seedSegment, 600)
    const g = new Grower(lines.map((s) => ({ closed: s.closed, points: s.points.slice() })), 0, params, boundaryOf([rectRing(paper), circle(400, 560, r)]))
    for (let i = 0; i < 40; i++) g.stepOnce()
    const p = g.strands[0]?.points ?? new Float64Array()
    let inside = 0
    for (let i = 0; i < p.length; i += 2) if (Math.hypot((p[i] ?? 0) - 400, (p[i + 1] ?? 0) - 560) < r + 0.5) inside++
    expect(inside).toBe(0)
  })

  it('scales the engine’s lengths to the gap between nodes, keeping its forces', () => {
    const a = growthParams(paper, 90, 4000, true, 3, 1800)
    const b = growthParams(paper, 90, 4000, true, 6, 1800)
    expect(a.segmentLength).toBe(3)
    expect(b.repelRadius / a.repelRadius).toBeCloseTo(2, 9)
    expect(b.stepSize / a.stepSize).toBeCloseTo(2, 9)
    expect(b.repulsion).toBe(a.repulsion)
    expect(a.maxNodes).toBe(1800)
  })

  it('draws the lines as one smooth path through every node, closing the seeds and not the rule', () => {
    const seed = ring(100, 100, 10)
    const rule: Strand = { closed: false, points: Float64Array.from([0, 0, 10, 0, 20, 5]) }
    const d = pathOf([seed, rule])
    expect(d.match(/M/g)).toHaveLength(2)
    expect(d.match(/Z/g)).toHaveLength(1)
    expect(d.match(/C/g)).toHaveLength(seed.points.length / 2 + 2)
    expect(d.endsWith('C13.3,0.8 18.3,4.2 20,5')).toBe(true) // Catmull–Rom handles: a sixth of the neighbours' span
    expect(pathOf([{ closed: false, points: Float64Array.from([1, 1]) }])).toBe('')
  })

  it('starts the rule growing from both ends at every width, as an evenly spaced line may not', () => {
    for (const w of [249, 268, 287, 315, 342, 600, 1272]) {
      const line = ruleLine(GROW.ruleEnd, w - GROW.ruleEnd, 100, GROW.ruleSegmentNarrow)
      const xs = [...line].filter((_, i) => i % 2 === 0)
      expect(xs[0]).toBe(GROW.ruleEnd)
      expect(xs[xs.length - 1]).toBeCloseTo(w - GROW.ruleEnd, 9)
      const gaps = xs.slice(1).map((x, i) => x - (xs[i] ?? 0))
      // the end edges are past the engine's split length, the middle ones under it
      const split = GROW.ruleSegmentNarrow * 1.25
      expect(gaps.slice(0, GROW.ruleKick).every((g) => g > split)).toBe(true)
      expect(gaps.slice(-GROW.ruleKick).every((g) => g > split)).toBe(true)
      expect(gaps.slice(GROW.ruleKick, -GROW.ruleKick).every((g) => g < split)).toBe(true)
      // and the engine grows it: new nodes within a few steps, at both ends first
      const band: Rect = [0, 100 - GROW.ruleHalf, w, 100 + GROW.ruleHalf]
      const params = growthParams(band, w - 16, 2 * (w + 2 * GROW.ruleHalf), false, GROW.ruleSegmentNarrow, Math.round(w * 2.6))
      const g = new Grower([{ closed: false, points: line.slice() }], 0, params, boundaryOf([rectRing(band)]))
      for (let i = 0; i < 40; i++) g.stepOnce()
      expect(g.nodes).toBeGreaterThan(xs.length + 2 * GROW.ruleKick)
    }
  })
})
