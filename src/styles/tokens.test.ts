// Checks the design tokens in site.css: colour contrast in light mode and in the blueprint dark mode, that every
// font size comes from the type scale (or, on the printed sheet, from ISO 3098 lettering heights), and that the
// tab icon and the browser bar use the same colours as the page.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(import.meta.dirname, '../..')
const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const shell = readFileSync(join(root, 'index.html'), 'utf8')
const favicon = readFileSync(join(root, 'public/favicon.svg'), 'utf8')

/** The block that starts at `marker`, up to its first closing brace: a :root block has no nested braces. */
function block(marker: string): string {
  const start = css.indexOf(marker)
  expect(start, marker).toBeGreaterThanOrEqual(0)
  return css.slice(start, css.indexOf('}', start))
}

function colours(text: string): Record<string, string> {
  return Object.fromEntries([...text.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1] ?? '', (m[2] ?? '').toLowerCase()]))
}

/** Tokens that name another token, like `--logo: var(--red)`. */
function aliases(text: string): Record<string, string> {
  return Object.fromEntries([...text.matchAll(/--([\w-]+):\s*var\(--([\w-]+)\)/g)].map((m) => [m[1] ?? '', m[2] ?? '']))
}

/** One mode's colours, with each alias looked up in that same mode, as the browser does. */
function mode(hex: Record<string, string>, alias: Record<string, string>): Record<string, string> {
  const out = { ...hex }
  for (const [name, target] of Object.entries(alias)) if (!(name in hex) && hex[target]) out[name] = hex[target]
  return out
}

const rootBlock = block(':root {')
const darkBlock = block('@media (prefers-color-scheme: dark)')
const light = mode(colours(rootBlock), aliases(rootBlock))
const dark = mode({ ...colours(rootBlock), ...colours(darkBlock) }, { ...aliases(rootBlock), ...aliases(darkBlock) })

/** WCAG 2 relative luminance and contrast ratio. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0)
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05)
}

// [foreground, background, least ratio, what is drawn with it]
const PAIRS: [string, string, number, string][] = [
  ['ink', 'paper', 7, 'body text'],
  ['ink-2', 'paper', 4.5, 'secondary text, labels and zone numbers'],
  ['red', 'paper', 4.5, 'the current page, sheet numbers and the stamp'],
  ['ink', 'hair', 4.5, 'text on a hover fill'],
  ['line', 'paper', 3, 'frames, rules and the scale bar'],
  ['logo', 'paper', 3, "Gil's logo, a graphic with 2.2 px walls"],
]

describe('colour contrast', () => {
  for (const [mode, t] of [['light', light], ['blueprint dark', dark]] as const) {
    it.each(PAIRS)(`${mode}: --%s on --%s is at least %d:1 (%s)`, (fg, bg, least) => {
      const a = t[fg]
      const b = t[bg]
      expect(a, fg).toBeDefined()
      expect(b, bg).toBeDefined()
      expect(contrast(a ?? '', b ?? '')).toBeGreaterThanOrEqual(least)
    })
  }

  it('makes dark mode a blueprint: white ink on blue paper', () => {
    expect(dark.ink).toBe('#ffffff')
    const p = dark.paper ?? ''
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(p.slice(i, i + 2), 16))
    expect((b ?? 0) > (r ?? 0) && (b ?? 0) > (g ?? 0)).toBe(true)
  })

  it('draws the logo in the red on white paper and in white on the blueprint, and in the system colour in forced colours', () => {
    expect(light.logo).toBe(light.red)
    expect(dark.logo).toBe('#ffffff')
    expect(css).toContain('.logo { flex: none; width: 2.75rem; height: 2.75rem; fill: var(--logo); }')
    const forced = css.slice(css.indexOf('@media (forced-colors: active)'), css.indexOf('@media print'))
    expect(forced).toContain('.logo { fill: currentColor; }')
  })

  it("hatches the current garden on the paper's blue in dark mode, where the red over the lawn was only 2.6:1", () => {
    expect(contrast(dark.red ?? '', dark['park-lawn'] ?? '')).toBeLessThan(3)
    expect(contrast(dark.red ?? '', dark.paper ?? '')).toBeGreaterThanOrEqual(3)
    expect(css).toContain('@media screen and (prefers-color-scheme: dark) { .pk-hatch rect { fill: var(--paper); } }')
    expect(css).toContain('.pk-hatch rect { fill: none; stroke: none; }')
  })

  it('keeps the picture mats white and black in dark mode, so the art keeps its own colours', () => {
    expect(darkBlock).not.toMatch(/--mat\b|--mat-black/)
    expect(light.mat).toBe('#ffffff')
  })
})

describe('type sizes', () => {
  const printAt = css.indexOf('@media print')
  const screen = css.slice(0, printAt)
  const print = css.slice(printAt)
  const sizes = (part: string) => [...part.matchAll(/(?<![-\w])(?:font-size|font)\s*:\s*([^;}]+)/g)].map((m) => m[0])

  it('sizes all screen text from the type tokens (or in em, relative to the text around it)', () => {
    const found = sizes(screen)
    expect(found.length).toBeGreaterThan(20)
    expect(found.filter((d) => !/var\(--step-[\w-]+\)|\b\d*\.?\d+em\b/.test(d))).toEqual([])
  })

  it('keeps the type tokens in rem, except the marks drawn on the sheet', () => {
    const steps = [...block(':root {').matchAll(/--(step-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]] as const)
    expect(steps.map(([name]) => name)).toEqual(['step-note', 'step--1', 'step-ui', 'step-0', 'step-1', 'step-2', 'step-4'])
    for (const [name, value] of steps) {
      if (name === 'step-note') expect(value).toBe('11px')
      else expect(value, name).not.toMatch(/\dpx/)
    }
  })

  it('letters the printed sheet in ISO 3098 sizes, set as the height of the capitals', () => {
    const ISO_3098 = [1.8, 2.5, 3.5, 5, 7, 10, 14, 20]
    const heights = [...print.matchAll(/--h-[\d-]+:\s*calc\(([\d.]+)mm \/ var\(--cap\)\)/g)].map((m) => Number(m[1]))
    expect(heights).toEqual([1.8, 2.5, 3.5, 5])
    for (const h of heights) expect(ISO_3098).toContain(h)
    expect(print).toContain('.iso, .iso * { font-size-adjust: cap-height 1 !important; }')
    const found = sizes(print)
    expect(found.length).toBeGreaterThan(5)
    expect(found.filter((d) => !/var\(--h-[\d-]+\)/.test(d))).toEqual([])
  })

  it('gives the printed lettering line heights in mm, which font-size-adjust cannot shrink under the letters', () => {
    const iso = print.slice(print.indexOf('.iso {'))
    const heights = [
      ...[...iso.matchAll(/(?<![-\w])line-height\s*:\s*([^;}]+)/g)].map((m) => m[1] ?? ''),
      ...[...iso.matchAll(/(?<![-\w])font\s*:[^;}]*?\/\s*([^\s;}]+)/g)].map((m) => m[1] ?? ''),
    ]
    expect(heights.length).toBeGreaterThan(5)
    expect(heights.filter((v) => !/^var\(--lh-[\d-]+\)$/.test(v.trim()))).toEqual([])
  })

  it('fits the printed plate under any page head, so a work prints on one sheet', () => {
    expect(print).toMatch(/\.sheet-view \{[^}]*grid-template-rows: auto 1fr;[^}]*min-height: 240mm;/)
    expect(print).toContain('.sheet-view > .big-plate .plate { aspect-ratio: auto; height: 100%; max-height: 180mm; }')
  })

  it('shrinks the footer key plan to its cell, so it never runs past the frame', () => {
    expect(screen).toContain('.tb-num { container-type: inline-size; }')
    // the drawing's view box reaches the wall's outer edge, so the plan needs no room past its own width
    expect(screen).toContain('.tb-num .keyplan { --u: min(3.4px, calc(100cqi / var(--pw))); }')
  })
})

describe('the tab icon and the browser bar', () => {
  it('draws the dark tab icon on the blueprint paper, and the light one on white', () => {
    const darkRule = /@media \(prefers-color-scheme:dark\)\{\.t\{fill:(#[0-9a-f]{6})\}/i.exec(favicon)?.[1]
    expect(darkRule?.toLowerCase()).toBe(dark.paper)
    expect(favicon).toMatch(/^<svg[^>]+viewBox="0 0 16 16"/)
    expect(favicon).toMatch(/<style>\.t\{fill:#fff\}/)
  })

  it('tints the browser bar with the page colour in both modes', () => {
    expect(shell).toContain(`<meta name="theme-color" content="${light.page ?? ''}" media="(prefers-color-scheme: light)">`)
    expect(shell).toContain(`<meta name="theme-color" content="${dark.page ?? ''}" media="(prefers-color-scheme: dark)">`)
  })
})
