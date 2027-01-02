// The work index as packed plates (board V-15, Q1: above the cards, 10 Dec 2026). Every sheet is a round plate,
// and the plates of one series gather round that series' centre without overlapping. Plain arithmetic with no
// randomness: the same plates in the same width always land in the same places, so a filter link can slide the
// plates to where the next page will draw them, and the next page picks them up there.

export interface PackItem {
  key: string
  group: string
}

export interface Plate extends PackItem {
  x: number
  y: number
  r: number
}

export interface PackOptions {
  /** Width of the frame, in CSS pixels. */
  width: number
  /** The groups in the order they are laid out, left to right, or top to bottom when stacked. */
  groups: readonly string[]
  /** Radius of a plate. */
  base: number
  /** One group per row, for narrow frames. */
  stack: boolean
  /** Stacked, how many groups share a row: two on a frame as wide as a tablet's, else one. */
  cols?: number
  /** Room above each group for its name. */
  head: number
  /** The plate that is pointed at, drawn `grow` times larger. */
  focus?: string
  grow?: number
  /** Gap between plates of one group. Groups keep six times this apart. */
  gap?: number
}

export interface Packed {
  plates: Plate[]
  height: number
  /** Where each group's name goes: centred over its plates, `head` above the top one. */
  labels: { group: string; x: number; y: number; count: number }[]
}

// `picture`: with links between them (board V-18), each picture is drawn this share of its plate, so the links show
// `settle` and `tidy`: when a plate grows, the steps that pull and then the steps that only push apart (board V-18
// hover fix, 10 Dec 2026: 220 and 60 left plates touching; 120 and 160 cost the same and leave none)
// `give` and `hold`: when a plate grows, how readily the other series' plates give way, and how hard they are held at home
// `gridFrom`: a stacked frame at least this wide puts its series two to a row (QA, 11 Dec 2026: at 768 px the four
// series stood in one column, the plates filling 15 % of a 1,605 px frame)
export const PACK = { gap: 6, grow: 2.4, steps: 700, settle: 120, tidy: 160, stackBelow: 700, gridFrom: 520, head: 34, picture: 0.86, give: 0.35, hold: 0.08 } as const

/**
 * A plate's radius for a frame this wide: about 40 px on a wide screen, less on a narrow one, and less again with
 * two series to a row, each in half the width (a 26th of the frame: 20 to 27 px).
 */
export function plateRadius(width: number, single: boolean, cols = 1): number {
  const stack = width < PACK.stackBelow
  const r = !stack ? Math.min(40, Math.max(28, width / 32)) : cols > 1 ? Math.min(30, Math.max(18, width / 26)) : Math.min(30, Math.max(18, width / 15))
  return Math.round(single ? r * 1.25 : r)
}

/** The options the page packs with, for a frame this wide; the build uses the same ones for the height table. */
export function packOptions(width: number, items: readonly PackItem[], groups: readonly string[]): PackOptions {
  const count = new Set(items.map((i) => i.group)).size
  const stack = width < PACK.stackBelow
  const cols = stack && width >= PACK.gridFrom && count > 2 ? 2 : 1
  // two to a row, a plate grows 1.8 times: at 2.4 its series' neighbours were left 1 px apart, at 2 still 3.4 px
  // at some widths, and at 1.8 at least 5.1 px at every width from 520 to 699 px (QA, 11 Dec 2026)
  const grid = cols > 1 ? { grow: 1.8 } : {}
  return { width, groups, base: plateRadius(width, count === 1, cols), stack, cols, head: PACK.head, ...grid }
}

/** The frame widths the height table is made at: every 10 px where phones and laptops are, coarser beyond. */
export function tableWidths(): number[] {
  const ws: number[] = []
  for (let w = 280; w <= 1600; w += 10) ws.push(w)
  ws.push(PACK.stackBelow - 1, PACK.gridFrom - 1)
  for (let w = 1640; w <= 2400; w += 40) ws.push(w)
  return ws.sort((a, b) => a - b)
}

/**
 * The frame's height at each table width, flat as [width, height, width, height, …]. The build writes it into
 * the page, so a small inline script can hold the pack's room before the cards below it are drawn, and they
 * don't jump down when the plates arrive (board V-15 build, 10 Dec 2026: the jump scored 0.22 CLS on a phone).
 */
export function heightTable(items: readonly PackItem[], groups: readonly string[]): number[] {
  return tableWidths().flatMap((w) => [w, Math.round(packPlates(items, packOptions(w, items, groups)).height)])
}

/**
 * The table's height for a frame `width` wide: the higher of the two widths either side of it. A packed frame can
 * come out up to about 30 px taller or shorter than a straight line between them; taking the higher means the
 * cards below are almost never pushed down, and the page keeps the held room when the plates need less.
 */
export function heightAt(table: readonly number[], width: number): number {
  let i = 2
  while (i < table.length - 2 && (table[i] ?? 0) < width) i += 2
  const x0 = table[i - 2] ?? 0
  const y0 = table[i - 1] ?? 0
  const x1 = table[i] ?? 0
  const y1 = table[i + 1] ?? 0
  if (width <= x0) return y0
  if (width >= x1) return y1
  return Math.max(y0, y1)
}

/**
 * Runs straight after the pack's element while the page is read, before the cards: shows the empty frame at the
 * height the table gives for its width. The same lookup as heightAt (pack.test.ts checks they agree). Without
 * scripts it never runs and the pack stays hidden; if the site's script never comes, the empty frame goes again.
 */
export const RESERVE_SCRIPT =
  '(function(r){if(!r)return;var t=JSON.parse(r.getAttribute("data-heights")||"[]");if(t.length<4)return;' +
  'r.hidden=false;r.classList.add("is-held");var w=r.clientWidth,i=2;while(i<t.length-2&&t[i]<w)i+=2;' +
  'var x0=t[i-2],y0=t[i-1],x1=t[i],y1=t[i+1];' +
  'r.style.height=(w<=x0?y0:w>=x1?y1:Math.max(y0,y1))+"px";' +
  'window.setTimeout(function(){if(r.classList.contains("is-held")){r.hidden=true;r.classList.remove("is-held");r.style.height=""}},8000)' +
  '})(document.currentScript.previousElementSibling)'

const radius = (p: PackItem, o: PackOptions) => o.base * (p.key === o.focus ? (o.grow ?? PACK.grow) : 1)

/**
 * Pushes overlapping plates apart and pulls each towards its group's centre, `steps` times. With `bands`, each
 * group's plates stay between the top and bottom given for that group. With `still`, that group makes room and
 * the others are held at `home`, giving way only where they are pushed.
 */
function relax(
  plates: Plate[],
  centres: Map<string, [number, number]>,
  o: PackOptions,
  steps: number,
  single: boolean,
  bands?: Map<string, [number, number]>,
  still?: string,
  home?: Map<string, [number, number]>,
  tidy = 60,
  pin = false,
) {
  const gap = o.gap ?? PACK.gap
  const across = columns(o, o.groups.filter((g) => plates.some((p) => p.group === g)))
  // A single group is drawn wide, as a band across the frame; stacked groups a little narrower than tall.
  const kx = single ? 0.08 : o.stack ? 1.4 : 0.7
  const ky = single ? 2 : o.stack ? 0.6 : 1.3
  // the last `tidy` steps only push apart, so the pull can't leave two plates closer than the gap
  for (let step = 0; step < steps + tidy; step++) {
    const pull = step >= steps ? 0 : step < steps * 0.7 ? 0.03 : 0.01
    for (const p of plates) {
      // with `still`, the other series' plates are held at home on a spring: they give way where they are pushed, and
      // go back as far as the room allows
      const h = still !== undefined && p.group !== still ? home?.get(p.key) : undefined
      if (h) {
        if (step < steps) {
          p.x += (h[0] - p.x) * PACK.hold
          p.y += (h[1] - p.y) * PACK.hold
        }
        continue
      }
      const c = centres.get(p.group)
      if (!c || p.key === o.focus) continue
      p.x += (c[0] - p.x) * pull * kx
      p.y += (c[1] - p.y) * pull * ky
    }
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < plates.length; i++) {
        for (let j = i + 1; j < plates.length; j++) {
          const a = plates[i]
          const b = plates[j]
          if (!a || !b) continue
          const dx = b.x - a.x
          const dy = b.y - a.y
          const d = Math.hypot(dx, dy) || 1e-6
          const m = a.r + b.r + (a.group === b.group ? gap : gap * 6) - d
          if (m <= 0) continue
          // with `still`, that series makes most of the room and the other series' plates give a little. The plate
          // pointed at grows where it is while the others are pulled in, so it stays under the pointer; with `pin`
          // it holds there to the end, without it it may give way in the last steps.
          const held = pin || step < steps ? 0 : 1
          const ma = a.key === o.focus ? held : still !== undefined && a.group !== still ? PACK.give : 1
          const mb = b.key === o.focus ? held : still !== undefined && b.group !== still ? PACK.give : 1
          if (ma === 0 && mb === 0) continue // two plates with the key pointed at: neither may move
          const wa = (ma * b.r) / (ma * b.r + mb * a.r)
          const wb = (mb * a.r) / (ma * b.r + mb * a.r)
          a.x -= (dx / d) * m * wa
          a.y -= (dy / d) * m * wa
          b.x += (dx / d) * m * wb
          b.y += (dy / d) * m * wb
        }
      }
    }
    for (const p of plates) {
      const col = across?.get(p.group)
      p.x = col ? Math.min(col[1] - p.r - 2, Math.max(col[0] + p.r + 2, p.x)) : Math.min(o.width - p.r - 2, Math.max(p.r + 2, p.x))
      const band = bands?.get(p.group)
      if (band) p.y = Math.min(band[1] - p.r - 2, Math.max(band[0] + p.r, p.y))
    }
  }
}

/**
 * Packs the plates in a frame `width` wide and returns where each goes and how tall the frame is. With `from`
 * (the plates as they are now) the plates start where they are and the frame keeps its height, so pointing at a
 * plate only nudges its neighbours aside.
 */
export function packPlates(items: readonly PackItem[], o: PackOptions, from?: Packed): Packed {
  const groups = o.groups.filter((g) => items.some((i) => i.group === g))
  const single = groups.length === 1
  const count = (g: string) => items.filter((i) => i.group === g).length
  // a group's rough diameter, from the area its plates need
  const need = new Map(groups.map((g) => [g, Math.sqrt(count(g)) * o.base * 2.1 + o.base]))
  const centres = new Map<string, [number, number]>()
  if (o.stack) {
    // a row at a time: one group, or two side by side, each in its own column
    const across = columns(o, groups)
    let y = 0
    for (const row of rows(o, groups)) {
      const n = Math.max(...row.map((g) => need.get(g) ?? 0))
      for (const g of row) {
        const col = across?.get(g) ?? [0, o.width]
        centres.set(g, [(col[0] + col[1]) / 2, y + o.head + n / 2])
      }
      y += o.head + n + 24
    }
  } else {
    const total = groups.reduce((a, g) => a + (need.get(g) ?? 0), 0)
    const spare = (o.width - total) / (groups.length + 1)
    const tall = Math.max(...groups.map((g) => need.get(g) ?? 0))
    let x = spare
    for (const g of groups) {
      const n = need.get(g) ?? 0
      centres.set(g, [x + n / 2, o.head + tall / 2])
      x += n + spare
    }
  }

  if (from) {
    // the same plates, started where they are, in a frame that keeps its height
    const at = new Map(from.plates.map((p) => [p.key, p]))
    // the centres move to where the groups are now, so a group doesn't drift as a plate grows
    for (const g of groups) {
      const mine = from.plates.filter((p) => p.group === g)
      if (mine.length) centres.set(g, [mine.reduce((a, p) => a + p.x, 0) / mine.length, mine.reduce((a, p) => a + p.y, 0) / mine.length])
    }
    const focusGroup = items.find((i) => i.key === o.focus)?.group
    // each series keeps below its name; stacked, it also keeps above the next series' name
    const bands = new Map<string, [number, number]>()
    for (const l of from.labels) {
      // the next row's names, below this one's
      const next = o.stack ? Math.min(...from.labels.filter((m) => m.y > l.y + 1).map((m) => m.y)) : Infinity
      bands.set(l.group, [l.y + o.head, Math.min(next, from.height)])
    }
    const home = new Map(from.plates.map((p) => [p.key, [p.x, p.y] as [number, number]]))
    // The plate grows `grow` times where it is, so it stays under the pointer: if it moved off, the plate the pointer
    // is now over would grow instead (about half the plates did, 10 Dec 2026). If that leaves plates touching, it
    // may give way, and if they still touch, it grows a quarter less. It is never taller than its series' band: a
    // series page is about as tall as a grown plate, and with the frame's height held its neighbours can't go far.
    const band = focusGroup === undefined ? undefined : bands.get(focusGroup)
    let grow = o.grow ?? PACK.grow
    if (band) grow = Math.min(grow, Math.max(1, (band[1] - band[0] - 2) / 2 / o.base))
    for (let tries = 0; ; tries++) {
      const pin = tries % 2 === 0
      const g = { ...o, grow }
      const plates = items.map((it) => {
        const was = at.get(it.key)
        return { ...it, x: was?.x ?? o.width / 2, y: was?.y ?? from.height / 2, r: radius(it, g) }
      })
      relax(plates, centres, o, PACK.settle, single, bands, focusGroup, home, PACK.tidy, pin)
      if (tries >= 7 || (!pin && grow <= 1) || clear(plates, o.gap ?? PACK.gap)) return { plates, height: from.height, labels: from.labels }
      if (!pin) grow = 1 + (grow - 1) * 0.75
    }
  }

  // Start on a sunflower spiral round each centre, in the order the sheets are listed.
  const seen = new Map<string, number>()
  const plates = items.map((it) => {
    const k = seen.get(it.group) ?? 0
    seen.set(it.group, k + 1)
    const c = centres.get(it.group) ?? [o.width / 2, 0]
    const a = k * 2.39996
    const d = Math.sqrt(k + 0.5) * o.base * 1.1
    return { ...it, x: c[0] + Math.cos(a) * d, y: c[1] + Math.sin(a) * d, r: radius(it, o) }
  })
  relax(plates, centres, o, PACK.steps, single)

  // Fit the frame to the plates: a row of names, the plates, and a margin below.
  const labels: Packed['labels'] = []
  let height: number
  if (o.stack) {
    const across = columns(o, groups)
    let y = o.head + 6
    for (const row of rows(o, groups)) {
      let tall = 0
      for (const g of row) {
        const mine = plates.filter((p) => p.group === g)
        const top = Math.min(...mine.map((p) => p.y - p.r))
        const bottom = Math.max(...mine.map((p) => p.y + p.r))
        for (const p of mine) p.y += y - top
        const col = across?.get(g) ?? [0, o.width]
        labels.push({ group: g, x: (col[0] + col[1]) / 2, y: y - o.head, count: mine.length })
        tall = Math.max(tall, bottom - top)
      }
      y += tall + o.head + 18
    }
    height = y - o.head
  } else {
    const top = Math.min(...plates.map((p) => p.y - p.r))
    const bottom = Math.max(...plates.map((p) => p.y + p.r))
    for (const p of plates) p.y += o.head + 10 - top
    height = bottom - top + o.head + 26
    for (const g of groups) {
      const mine = plates.filter((p) => p.group === g)
      const x0 = Math.min(...mine.map((p) => p.x - p.r))
      const x1 = Math.max(...mine.map((p) => p.x + p.r))
      labels.push({ group: g, x: (x0 + x1) / 2, y: 0, count: mine.length })
    }
  }
  return { plates, height: Math.ceil(height), labels }
}

/** Stacked, the groups row by row: one to a row, or `cols` side by side. */
function rows(o: PackOptions, groups: readonly string[]): string[][] {
  const n = o.stack ? Math.max(1, o.cols ?? 1) : groups.length
  const out: string[][] = []
  for (let i = 0; i < groups.length; i += n) out.push(groups.slice(i, i + n))
  return out
}

/**
 * Stacked two or more to a row, the strip of the frame each group keeps to, its inner edges three gaps in from the
 * column's, so series in one row keep six gaps apart; a group alone on its row has the frame's width.
 */
function columns(o: PackOptions, groups: readonly string[]): Map<string, [number, number]> | undefined {
  if (!o.stack || (o.cols ?? 1) < 2) return undefined
  const inset = (o.gap ?? PACK.gap) * 3
  const out = new Map<string, [number, number]>()
  for (const row of rows(o, groups)) {
    const w = o.width / row.length
    row.forEach((g, i) => {
      if (row.length === 1) out.set(g, [0, o.width])
      else out.set(g, [i * w + (i > 0 ? inset : 0), (i + 1) * w - (i < row.length - 1 ? inset : 0)])
    })
  }
  return out
}

/**
 * How far a move of `ms` milliseconds begun at `start` has eased by `now`: 0 to 1, quick then slow. Never below 0:
 * a frame's time can be earlier than the start, when packing the layout delayed the move, and a negative share ran
 * the move backwards, so the plate pointed at shrank away from the pointer and the next one grew (10 Dec 2026).
 */
export function eased(now: number, start: number, ms: number): number {
  const t = Math.max(0, Math.min(1, (now - start) / ms))
  return 1 - (1 - t) ** 3
}

/** Whether no two plates touch (with a gap under 2 px, keep half of it), and series keep three gaps apart. */
function clear(plates: readonly Plate[], gap: number): boolean {
  for (let i = 0; i < plates.length; i++) {
    for (let j = i + 1; j < plates.length; j++) {
      const a = plates[i]
      const b = plates[j]
      if (a && b && Math.hypot(b.x - a.x, b.y - a.y) - a.r - b.r < (a.group === b.group ? Math.min(1, gap / 2) - 0.01 : gap * 3)) return false
    }
  }
  return true
}

/** The smallest gap between two plates (negative if they overlap), and how far any plate pokes out of the frame. */
export function packFaults(p: Packed, width: number): { closest: number; outside: number } {
  let closest = Infinity
  let outside = 0
  for (let i = 0; i < p.plates.length; i++) {
    const a = p.plates[i]
    if (!a) continue
    outside = Math.max(outside, a.r - a.x, a.x + a.r - width, a.r - a.y, a.y + a.r - p.height)
    for (let j = i + 1; j < p.plates.length; j++) {
      const b = p.plates[j]
      if (b) closest = Math.min(closest, Math.hypot(b.x - a.x, b.y - a.y) - a.r - b.r)
    }
  }
  return { closest, outside }
}

/** Whether names this wide fit side by side in the frame at all: with a reader's larger text they may not. */
export function namesFit(widths: readonly number[], frame: number, pad = 8, gap = 12): boolean {
  return widths.reduce((sum, w) => sum + w, 0) + gap * Math.max(widths.length - 1, 0) + 2 * pad <= frame
}

/**
 * Where the series' names stand in a row, as centres: each over its plates, moved only as far as it must to stay `pad`
 * px inside the frame and `gap` px from the next name. `xs` run left to right. (QA, 30 Dec 2026: from 900 to 1,120 px
 * wide the last name ran up to 26 px past the frame.)
 */
export function spreadNames(xs: readonly number[], widths: readonly number[], frame: number, pad = 8, gap = 12): number[] {
  const out = [...xs]
  let edge = frame - pad
  for (let i = out.length - 1; i >= 0; i--) {
    const half = (widths[i] ?? 0) / 2
    out[i] = Math.min(out[i]!, edge - half)
    edge = out[i]! - half - gap
  }
  edge = pad
  for (let i = 0; i < out.length; i++) {
    const half = (widths[i] ?? 0) / 2
    out[i] = Math.max(out[i]!, edge + half)
    edge = out[i]! + half + gap
  }
  return out
}
