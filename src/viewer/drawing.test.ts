import { describe, expect, it } from 'vitest'
import {
  clearOfHint,
  FOLD_SHADOWS,
  LINE_WEIGHTS,
  LOOKS,
  PIXELS_PER_CSS,
  looksFor,
  outlineReach,
  AXO_ELEVATION,
  SHEET_MARGINS,
  TILT_RANGE,
  fitFlatView,
  fitTurntable,
  loadPlan,
  megabytes,
  mm,
  savedLook,
  firstLook,
  ease,
  FIELD,
  fieldPush,
  fieldMoves,
  shownAt,
  frontWeight,
  follow,
  turnFrom,
  scaleBarBlock,
  sizeLine,
  turnBounds,
  viewExtents,
  clampTilt,
  freeDirection,
  turnStep,
  MAX_TURN_MS,
  TURN_SECONDS,
  bufferRatio,
  PIXEL_BUDGET,
  viewerHint,
} from './drawing'

const SLUG = [173.9, 67.9, 29.3] as const

describe('the drawing views', () => {
  it('dimension a plan by width and depth, and the elevations by height', () => {
    expect(viewExtents('plan', SLUG)).toEqual([173.9, 67.9])
    expect(viewExtents('front', SLUG)).toEqual([173.9, 29.3])
    expect(viewExtents('side', SLUG)).toEqual([67.9, 29.3])
  })

  it('fit a flat view inside the room kept for its dimensions and scale bar', () => {
    for (const [w, h] of [[1120, 700], [343, 257]] as const) {
      const fit = fitFlatView([173.9, 67.9], w, h)
      const half = (173.9 * fit.pxPerMm) / 2
      const halfUp = (67.9 * fit.pxPerMm) / 2
      expect(fit.cx - half).toBeGreaterThanOrEqual(SHEET_MARGINS.left - 1e-9)
      expect(fit.cx + half).toBeLessThanOrEqual(w - SHEET_MARGINS.right + 1e-9)
      expect(fit.cy - halfUp).toBeGreaterThanOrEqual(SHEET_MARGINS.top - 1e-9)
      expect(fit.cy + halfUp).toBeLessThanOrEqual(h - SHEET_MARGINS.bottom + 1e-9)
    }
  })

  it('keep the scale bar within half the drawing, so it never outgrows the part (the phone bug of 6 Dec 2026)', () => {
    // a phone: the 174 mm tray drawn 205 px wide
    const px = 205 / 173.9
    const block = scaleBarBlock(px, 205)
    expect(4 * block * px).toBeLessThanOrEqual(Math.max(96, 205 / 2))
    // a 320 px phone: the 68 mm side view drawn 150 px wide still gets a bar long enough for its two labels
    expect(4 * scaleBarBlock(150 / 67.9, 150) * (150 / 67.9)).toBeGreaterThan(56)
    expect(4 * block).toBeLessThan(173.9)
    // a wide screen
    expect(scaleBarBlock(5.9, 1026)).toBe(20)
  })

  it('write sizes in whole millimetres, width × depth × height, and in tenths under 20 mm', () => {
    expect(sizeLine(SLUG)).toBe('174 × 68 × 29 mm')
    // a small part, such as M-101's 13 mm mouse brain, reads in tenths
    expect(sizeLine([10.38, 13.17, 7.41])).toBe('10.4 × 13.2 × 7.4 mm')
    expect(sizeLine([19.96, 12.04, 5])).toBe('20 × 12.0 × 5 mm')
    // a round length, such as a scale bar block, stays whole
    expect(mm(4)).toBe('4 mm')
    expect(mm(13.17)).toBe('13.2 mm')
    expect(mm(174.2)).toBe('174 mm')
  })
})

describe('the turntable', () => {
  it('measures the room a model needs at every turn and tilt', () => {
    // a ring of points 50 out from the axis, 10 above and below the middle
    const up: number[] = []
    const out: number[] = []
    for (const y of [-10, 10]) {
      up.push(y)
      out.push(50)
    }
    const b = turnBounds(up, out)
    expect(b.half).toBe(50)
    const worst = (e: number) => 10 * Math.cos(e) + 50 * Math.sin(e)
    expect(b.top).toBeCloseTo(Math.max(worst(TILT_RANGE[1]), worst(AXO_ELEVATION)))
    expect(b.bottom).toBeCloseTo(-b.top)
  })

  it('fits the camera box to the frame’s shape without cutting the model', () => {
    const b = { half: 50, top: 30, bottom: -20 }
    const wide = fitTurntable(b, 2, 1)
    expect(wide.right - wide.left).toBeCloseTo(2 * (wide.top - wide.bottom))
    expect(wide.right).toBeGreaterThanOrEqual(50)
    expect(wide.top).toBeGreaterThanOrEqual(30)
    expect(wide.bottom).toBeLessThanOrEqual(-20)
    const tall = fitTurntable(b, 0.5, 1)
    expect(tall.right).toBe(50)
    expect(tall.top - tall.bottom).toBeCloseTo(200)
  })

  it('keeps a share of the width free at each side for labels, shrinking the model only when it would reach in', () => {
    const b = { half: 50, top: 30, bottom: -20 }
    // a quarter each side: the model's 100 units take the middle half of a 200-unit box
    const tight = fitTurntable(b, 2, 1, 0.25)
    expect(tight.right).toBeCloseTo(100)
    expect(tight.top - tight.bottom).toBeCloseTo(100)
    expect((tight.right - b.half) / (tight.right - tight.left)).toBeCloseTo(0.25)
    // a wide frame already has the room, so nothing changes
    expect(fitTurntable(b, 4, 1, 0.25)).toEqual(fitTurntable(b, 4, 1))
  })
})

describe('loading and looks', () => {
  it('waits for a button when the visitor saves data, and stands still when they want less motion', () => {
    expect(loadPlan({ saveData: false, reducedMotion: false })).toEqual({ load: 'in-view', turn: true })
    expect(loadPlan({ saveData: true, reducedMotion: false })).toEqual({ load: 'button', turn: true })
    expect(loadPlan({ saveData: false, reducedMotion: true })).toEqual({ load: 'in-view', turn: false })
  })

  it('says the download size on the button', () => {
    expect(megabytes(618_680)).toBe('0.6 MB')
    expect(megabytes(20_000)).toBe('0.1 MB')
  })

  it('moves the parts inside the cursor’s field away from the cursor, most at the middle and none at the ring', () => {
    // a part 10 px right of the cursor in a 100 px field goes right, by push × (100 − 10)
    const [x, y] = fieldPush(10, 0, 100)
    expect(+x.toFixed(6)).toBe(+(90 * FIELD.push).toFixed(6))
    expect(y).toBe(0)
    // up and to the left stays up and to the left
    const [ux, uy] = fieldPush(-30, -40, 100)
    expect(ux).toBeLessThan(0)
    expect(uy).toBeLessThan(0)
    expect(Math.hypot(ux, uy)).toBeCloseTo(50 * FIELD.push)
    // at and past the ring nothing moves, and moves shrink evenly toward it
    expect(fieldPush(100, 0, 100)).toEqual([0, 0])
    expect(fieldPush(0, 300, 100)).toEqual([0, 0])
    expect(fieldPush(99, 0, 100)[0]).toBeLessThan(fieldPush(50, 0, 100)[0])
    // right under the cursor a part goes the way it is told, the whole push
    const [fx, fy] = fieldPush(0, 0, 100, [3, 4])
    expect(fx).toBeCloseTo(0.6 * 100 * FIELD.push)
    expect(fy).toBeCloseTo(0.8 * 100 * FIELD.push)
    // no field, no move
    expect(fieldPush(1, 1, 0)).toEqual([0, 0])
  })

  it('lets the front parts take the field’s whole move and the deep ones none', () => {
    expect(frontWeight(10, 10)).toBe(1)
    expect(frontWeight(-10, 10)).toBe(0)
    expect(frontWeight(-3, 10)).toBe(0)
    const middle = frontWeight(0, 10)
    expect(middle).toBeGreaterThan(0)
    expect(middle).toBeLessThan(0.5)
    expect(frontWeight(4, 10)).toBeGreaterThan(middle)
  })

  it('peels the model a layer at a time, and the field opens only the layer on show (board V-11, A)', () => {
    // outside (0): every part shows; deep (2): only the deep parts
    expect([0, 1, 2].map((p) => shownAt(p, 0))).toEqual([true, true, true])
    expect([0, 1, 2].map((p) => shownAt(p, 1))).toEqual([false, true, true])
    expect([0, 1, 2].map((p) => shownAt(p, 2))).toEqual([false, false, true])
    // the ring moves the layer on show and leaves the deeper ones in place, to be seen through it
    expect([0, 1, 2].map((p) => fieldMoves(p, 0))).toEqual([true, false, false])
    expect([0, 1, 2].map((p) => fieldMoves(p, 1))).toEqual([false, true, false])
  })

  it('glides a part toward where it should be, never past it', () => {
    expect(follow(0, 1, 0)).toBe(0)
    const a = follow(0, 1, 16)
    expect(a).toBeGreaterThan(0)
    expect(a).toBeLessThan(1)
    expect(follow(a, 1, 16)).toBeGreaterThan(a)
    expect(follow(0, 1, 10_000)).toBeCloseTo(1)
    expect(follow(1, 0, 90)).toBeCloseTo(Math.exp(-1))
    // reduced motion: straight there
    expect(follow(0, 1, 16, 0)).toBe(1)
  })

  it('eases the parts in and out, and holds them at either end', () => {
    expect(ease(-1)).toBe(0)
    expect(ease(0)).toBe(0)
    expect(ease(0.5)).toBe(0.5)
    expect(ease(1)).toBe(1)
    expect(ease(2)).toBe(1)
    expect(ease(0.1)).toBeLessThan(0.1)
  })

  it('turns on from the angle the visitor dragged to, and from the axonometric after a flat view', () => {
    expect(turnFrom('free')).toBe('free')
    expect(turnFrom('axo')).toBe('axo')
    for (const v of ['plan', 'front', 'side'] as const) expect(turnFrom(v)).toBe('axo')
  })

  it('starts in Colour unless the visitor picked lines or clay, and in Lines on a model without colours', () => {
    expect(savedLook(null)).toBe('colour')
    expect(savedLook('lines')).toBe('lines')
    expect(savedLook('clay')).toBe('clay')
    expect(savedLook('colour')).toBe('colour')
    expect(savedLook('anything')).toBe('colour')
    expect(firstLook(true)).toBe('colour')
    expect(firstLook(false)).toBe('lines')
  })

  it('offers Colour only on a model made of coloured parts, and shades the folds in Clay and Colour (board V-4)', () => {
    expect(looksFor(true)).toEqual(['lines', 'clay', 'colour'])
    expect(looksFor(false)).toEqual(['lines', 'clay'])
    expect(LOOKS.filter((l) => FOLD_SHADOWS[l])).toEqual(['clay', 'colour'])
  })
})

describe('line weights (board V-4)', () => {
  it('draws the outline 2.5 times as wide as the inside lines, the lines between parts among them (Gil, 8 Dec 2026)', () => {
    expect(LINE_WEIGHTS).toEqual({ outline: 2.5, steps: 2, parts: 1 })
    // an inside line covers about 2 steps (a pixel either side of an edge); the outline adds the edge pixel inside
    // the model to what it draws past the edge, so 1 + 4 = 5 pixels = 2.5 x 2
    expect(outlineReach(2.5, 1)).toBe(4)
    expect(1 + outlineReach(2.5, 1)).toBe(2.5 * 2)
    expect(outlineReach(2.5, 2)).toBe(8)
    expect(outlineReach(1, 1)).toBe(0) // one weight: no outline of its own
    expect(PIXELS_PER_CSS).toBe(2)
  })
})

describe('the viewer after QA (9 Dec 2026)', () => {
  const deg = (r: number) => (r * 180) / Math.PI
  const elevation = ([x, y, z]: readonly number[]) => deg(Math.atan2(y!, Math.hypot(x!, z!)))

  it('tilts a flat view into the dragging range, keeping its bearing; the plan tips toward the front', () => {
    // plan: straight down has no bearing, so it comes up at the front at the steepest tilt
    const plan = freeDirection([0, 1, 0])
    expect(elevation(plan)).toBeCloseTo(60)
    expect(plan[0]).toBeCloseTo(0)
    expect(plan[2]).toBeGreaterThan(0)
    // front and side look level, so they rise to the lowest tilt and keep facing the same way
    const front = freeDirection([0, 0, 1])
    expect(elevation(front)).toBeCloseTo(10)
    expect(front[0]).toBeCloseTo(0)
    const side = freeDirection([1, 0, 0])
    expect(elevation(side)).toBeCloseTo(10)
    expect(side[2]).toBeCloseTo(0)
    // a view already inside the range is left as it is
    const axo = [1, 1, 1].map((v) => v / Math.sqrt(3))
    freeDirection(axo as [number, number, number]).forEach((v, i) => expect(v).toBeCloseTo(axo[i]!))
    expect(Math.hypot(...plan)).toBeCloseTo(1)
    expect(deg(clampTilt(Math.PI / 2))).toBeCloseTo(60)
    expect(deg(clampTilt(-1))).toBeCloseTo(10)
  })

  it('turns the turntable by the time passed, but never more than one short gap after a hidden tab', () => {
    expect(turnStep(0)).toBe(0)
    expect(turnStep(16)).toBeCloseTo((0.016 * 2 * Math.PI) / TURN_SECONDS)
    expect(turnStep(60_000)).toBe(turnStep(MAX_TURN_MS))
    expect(turnStep(-5)).toBe(0)
  })

  it('draws two pixels per CSS px, fewer only past the largest texture or the pixel budget', () => {
    expect(bufferRatio(1120, 700, 16384)).toBe(2)
    // a 5K window: four times the pixels would pass the budget
    const r = bufferRatio(5120, 2880, 16384)
    expect(r).toBeLessThan(2)
    expect(5120 * 2880 * r * r).toBeLessThanOrEqual(PIXEL_BUDGET + 1)
    // a small GPU texture limit
    expect(1500 * bufferRatio(1500, 800, 2048)).toBeLessThanOrEqual(2048)
  })

  it('says hover to name, not look inside, when motion is reduced (the ring is off)', () => {
    expect(viewerHint(false, true, true).long).toBe('Drag to turn, hover to look inside')
    expect(viewerHint(false, true, false).long).toBe('Drag to turn, hover to name')
    expect(viewerHint(true, true, false).long).toBe('Swipe sideways to turn, tap to name')
    expect(viewerHint(false, false, true)).toEqual({ short: 'Drag to turn', long: 'Drag to turn' })
  })
})

describe('the hint over the turning model (QA, 30 Dec 2026)', () => {
  const brain = { half: 0.105, top: 0.095, bottom: -0.095 }
  /** px from the stage's top to the highest the model can reach. */
  const clear = (f: { top: number; bottom: number }, b: typeof brain, height: number) => ((f.top - b.top) * height) / (f.top - f.bottom)
  it('keeps the model below the words on a phone, inside its frame, and in proportion', () => {
    const f = clearOfHint(brain, 296, 222, { width: 200, height: 26 })
    expect(clear(f, brain, 222)).toBeGreaterThanOrEqual(26)
    expect(f.bottom).toBeLessThanOrEqual(brain.bottom)
    expect((f.right - f.left) / (f.top - f.bottom)).toBeCloseTo(296 / 222, 6)
  })
  it('leaves a model that never reaches the words at its size', () => {
    const flat = { half: 0.105, top: 0.03, bottom: -0.03 }
    expect(clearOfHint(flat, 900, 560, { width: 200, height: 26 })).toEqual(fitTurntable(flat, 900 / 560))
    expect(clearOfHint(brain, 296, 222, { width: 0, height: 0 })).toEqual(fitTurntable(brain, 296 / 222))
  })
})
