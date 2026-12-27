// Renders the real site from content/ and checks every page the way a visitor or a search engine would.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { IsoSheet, TITLE_FITS } from './components/zones'
import { fillTemplate, renderSite } from './entry-server'
import { loadContent } from './lib/content'
import { renderMarkdown } from './lib/markdown'
import { ROOMS, cornerCopy } from './lib/keyplan'
import { PRINT_INSET } from './lib/zones'
import { cardSource, ogSource } from './lib/images'
import { contentFiles } from './lib/publish'
import { VIEW } from './park/svg'

const root = resolve(import.meta.dirname, '..')
const live = renderSite(join(root, 'content'))
const dev = renderSite(join(root, 'content'), { includeDrafts: true })
const paths = new Set(live.map((p) => p.path))

describe('the live site', () => {
  it('has every main page', () => {
    for (const p of ['/', '/work/', '/work/medical/', '/work/design/', '/work/fun/', '/work/studio/', '/tools/', '/journal/', '/about/', '/contact/', '/404.html']) {
      expect(paths.has(p), p).toBe(true)
    }
  })

  it.each(live.filter((p) => /^\/work\/[^/]+\/$/.test(p.path) && p.html.includes('<figure class="big-plate">')).map((p) => [p.path, p] as const))(
    '%s holds its big picture’s room before the file arrives',
    (_, page) => {
      const img = /<figure class="big-plate"><div class="plate[^"]*"><img ([^>]+)>/.exec(page.html)?.[1] ?? ''
      const w = Number(/ width="(\d+)"/.exec(img)?.[1])
      const h = Number(/ height="(\d+)"/.exec(img)?.[1])
      expect(img).toContain(`--w:${String(w)}px;--ar:${String(w / h)}`)
    },
  )

  it('gives every series filter on the work index plates to slide to (src/client/pack.ts matches data-key)', () => {
    const index = live.find((p) => p.path === '/work/')?.html ?? ''
    const keys = new Set([...index.matchAll(/<a class="pack-plate[^>]* data-key="([a-z]+)"/g)].map((m) => m[1]))
    const nav = /<nav class="filters"[\s\S]*?<\/nav>/.exec(index)?.[0] ?? ''
    const fields = [...nav.matchAll(/href="\/work\/([a-z]+)\/"/g)].map((m) => m[1])
    expect(fields).toEqual(['medical', 'design', 'fun', 'studio'])
    for (const f of fields) expect(keys.has(f), f).toBe(true)
  })

  it('draws links on the main work index and fine cells on each series page (board V-18, src/client/pack.ts)', () => {
    const art = (path: string) => /<div class="pack" data-pack="[^"]*" data-art="([a-z]+)"/.exec(live.find((p) => p.path === path)?.html ?? '')?.[1]
    expect(art('/work/')).toBe('links')
    for (const f of ['medical', 'design', 'fun', 'studio']) expect(art(`/work/${f}/`), f).toBe('cells')
  })

  it.each(live.map((p) => [p.path, p] as const))('%s has one h1, a unique title and a description', (_, page) => {
    expect(page.html.match(/<h1[ >]/g)).toHaveLength(1)
    expect(page.description.length).toBeGreaterThan(10)
    expect(live.filter((p) => p.title === page.title)).toHaveLength(1)
  })

  it.each(live.map((p) => [p.path, p] as const))('%s links only to pages and files that exist', (_, page) => {
    for (const [, href] of page.html.matchAll(/href="([^"]+)"/g)) {
      if (!href || /^(https?:|mailto:)/.test(href) || href.startsWith('#')) continue
      if (href.startsWith('/content/')) expect(existsSync(join(root, href)), href).toBe(true)
      else expect(paths.has(href), `${page.path} links to ${href}`).toBe(true)
    }
  })

  it.each(live.map((p) => [p.path, p] as const))('%s gives every image a description and a size', (_, page) => {
    // the packed index's plates are a second way to the cards' sheets, hidden from screen readers: no description
    const html = page.html.replace(/<div class="pack" [^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/div><script>/, (pack) => {
      for (const [tag] of pack.matchAll(/<img [^>]+>/g)) {
        expect(tag, tag).toMatch(/ alt="" /)
        // and no src: with scripts off, browsers load lazy pictures at once, so the address waits in data-src
        expect(tag, tag).toMatch(/ data-src="\/content\/[^"]+\.plate\.webp"/)
        expect(tag, tag).not.toMatch(/\ssrc=/)
      }
      return ''
    })
    for (const [tag] of html.matchAll(/<img [^>]+>/g)) {
      expect(tag, tag).toMatch(/ alt="[^"]+"/)
      expect(tag, tag).toMatch(/ width="\d+" height="\d+"/)
      const src = /src="([^"]+)"/.exec(tag)?.[1] ?? ''
      // a card's copy is made by the build from its picture, so the picture must be there (QA, 11 Dec 2026)
      if (src.startsWith('/content/')) expect(existsSync(join(root, decodeURI(cardSource(src) ?? src))), src).toBe(true)
    }
    // the cards show copies at most 800 px wide, so an index never fetches the full pictures (QA, 11 Dec 2026)
    for (const [card] of html.matchAll(/<article class="card">[\s\S]*?<\/article>/g)) {
      const width = Number(/<img [^>]*width="(\d+)"/.exec(card)?.[1] ?? 0)
      expect(width, card.slice(0, 200)).toBeLessThanOrEqual(800)
    }
  })

  it('marks the current page in the navigation', () => {
    const tools = live.find((p) => p.path === '/tools/')
    expect(tools?.html).toMatch(/<a href="\/tools\/" aria-describedby="[^"]+" aria-current="page">Tools<\/a>/)
  })

  it('gives every control in the header a tooltip', () => {
    const home = live.find((p) => p.path === '/')?.html ?? ''
    const nav = /<nav aria-label="Main">([\s\S]*?)<\/nav>/.exec(home)?.[1] ?? ''
    const links = nav.match(/<a /g) ?? []
    const tips = nav.match(/role="tooltip"/g) ?? []
    expect(links.length).toBe(5)
    expect(tips.length).toBe(links.length)
  })

  // Private drafts are left out of git, so this checks whatever drafts this copy of the site has.
  const all = loadContent(join(root, 'content'), { includeDrafts: true })
  const drafts = [...all.works.filter((w) => w.draft).map((w) => w.title), ...all.posts.filter((p) => p.draft).map((p) => p.title)]

  it.each(drafts.map((d) => [d]))('keeps the draft "%s" off the live site, and shows it while writing', (draft) => {
    expect(live.some((p) => p.html.includes(draft))).toBe(false)
    expect(dev.some((p) => p.html.includes(draft))).toBe(true)
  })

  it('has one lead plate on the home page, loaded first', () => {
    const home = live.find((p) => p.path === '/')?.html ?? ''
    expect(home.match(/<img [^>]*fetchpriority="high"/gi)).toHaveLength(1)
    expect(home).not.toContain('<link rel="preload"')
    expect(live.find((p) => p.path === '/')?.head).toMatch(/<link rel="preload" as="image" href="\/content\/work\/[^"]+"/)
  })
})

describe('the zone marks', () => {
  const texts = (html: string, cls: string) =>
    [...html.matchAll(new RegExp(`<span class="${cls}"[^>]*>([^<]*)</span>`, 'g'))].map((m) => m[1])

  it.each(live.map((p) => [p.path, p] as const))('%s has a screen sheet with four zone strips', (_, page) => {
    expect(page.html.match(/data-sheet/g)).toHaveLength(1)
    const edges = [...page.html.matchAll(/class="zone-strip" data-edge="(\w+)"/g)].map((m) => m[1])
    expect(edges.sort()).toEqual(['bottom', 'left', 'right', 'top'])
  })

  it.each(live.map((p) => [p.path, p] as const))('%s prints on an A3 sheet zoned as in ISO 5457', (_, page) => {
    // 8 numbered fields along the top and the bottom, 6 lettered fields down each side, 4 centring marks.
    expect(texts(page.html, 'iso-field across')).toEqual(['1', '1', '2', '2', '3', '3', '4', '4', '5', '5', '6', '6', '7', '7', '8', '8'])
    expect(texts(page.html, 'iso-field down')).toEqual(['A', 'A', 'B', 'B', 'C', 'C', 'D', 'D', 'E', 'E', 'F', 'F'])
    expect(page.html.match(/class="iso-centre"/g)).toHaveLength(4)
    expect(page.html).toMatch(/<span class="label">Size, zones<\/span><span class="t-v">A3, 50 mm<\/span>/)
  })

  it('names the page and its address in the printed title block', () => {
    const work = live.find((p) => p.path === '/work/mouse-brain-atlas-model/')?.html ?? ''
    expect(work).toMatch(/<div class="t-title"><span class="label">Title<\/span><span class="t-v">Mouse brain atlas model<\/span><\/div>/)
    expect(work).toMatch(/<div class="t-url"><span class="label">Address<\/span><span class="t-v">gil336699\.github\.io\/work\/mouse-brain-atlas-model\/<\/span><\/div>/)
  })

  it.each(live.map((p) => [p.path, p] as const))('%s shows the zone size and a scale bar under Zones, with nothing to set', (_, page) => {
    expect(page.html).toMatch(/<div class="tb-zones"><span class="label">Zones<\/span><span class="mono">50 mm, nominal<\/span><span class="scale-bar" data-scale-bar=""/)
    // no Calibrate step (removed in 0.4.3): no dialog, and no button in the title blocks
    expect(page.html).not.toMatch(/<dialog|data-cal/)
    expect(page.html.slice(page.html.indexOf('class="tb-foot"'))).not.toMatch(/<button/)
    expect(/<header class="tb-head">[\s\S]*?<\/header>/.exec(page.html)?.[0] ?? '').not.toMatch(/<button/)
  })

  it('keeps printed pages clear of the frame, the grid band and the title block', () => {
    const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
    const print = css.slice(css.indexOf('@media print'))
    const { top, right, bottom, left } = PRINT_INSET
    expect(print).toContain('@page { size: A3 landscape; margin: 0; }')
    expect(print).toContain(`padding: ${String(top)}mm ${String(right)}mm ${String(bottom)}mm ${String(left)}mm;`)
  })

  it('prints a short sheet on one page: the picture fits inside its plate, and lines about the screen are left off (QA, 11 Dec 2026)', () => {
    const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
    const print = css.slice(css.indexOf('@media print'))
    // the picture adds nothing to the plate's height: under the screen's 78vh it ran off the page or pushed the plate onto a second
    expect(print).toMatch(/\.sheet-view > \.big-plate \.plate img \{\s*position: absolute;[^}]*object-fit: contain;/)
    expect(print).toContain('.screen-only { display: none; }')
    // every line on a sheet that tells the reader how to handle the 3D model is marked as being about the screen
    for (const page of live.filter((p) => p.path.startsWith('/work/'))) {
      const prose = /<div class="prose">([\s\S]*?)<\/div>\s*<\/div>/.exec(page.html)?.[1] ?? ''
      const bare = prose.replace(/<span class="screen-only">[\s\S]*?<\/span>/g, '')
      expect(bare, page.path).not.toMatch(/drag it to turn it|hover over the model|press pause/i)
    }
  })
})

describe('the key plan', () => {
  const site = loadContent(join(root, 'content'))
  const series: Record<string, string> = { M: 'Medical', D: 'Design', F: 'Fun projects', S: 'Studio art' }
  const expected: Record<string, string[]> = {
    '/': ['Home'],
    '/work/': ['Medical', 'Design', 'Fun projects', 'Studio art'],
    '/work/medical/': ['Medical'],
    '/work/design/': ['Design'],
    '/work/fun/': ['Fun projects'],
    '/work/studio/': ['Studio art'],
    '/tools/': ['Tools'],
    '/journal/': ['Journal'],
    '/about/': ['About and contact'],
    '/contact/': ['About and contact'],
    '/404.html': [],
  }
  for (const w of site.works) expected[`/work/${w.slug}/`] = [series[w.sheet.charAt(0)] ?? '?']
  // a merged sheet's old address sits in the same garden as the sheet it joined
  for (const w of site.works) for (const f of w.formerly) if (f.slug) expected[`/work/${f.slug}/`] = [series[w.sheet.charAt(0)] ?? '?']
  for (const p of site.posts) expected[`/journal/${p.slug}/`] = ['Journal']

  const nav = (html: string) => /<nav class="kp-nav" aria-label="Key plan">([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? ''
  const marked = (html: string) => [...nav(html).matchAll(/<a [^>]*aria-current="true" aria-label="([^"]+)"/g)].map((m) => m[1])
  const paper = (html: string) => /<div class="iso-keyplan"[\s\S]*?<\/div>/.exec(html)?.[0] ?? ''
  const hatched = (html: string) => nav(html).match(/<a [^>]*data-on=""/g)?.length ?? 0

  it('knows which garden every page is in', () => {
    expect(Object.keys(expected).sort()).toEqual([...paths].sort())
  })

  it.each(live.map((p) => [p.path, p] as const))('%s marks its own garden, on screen and on paper', (_, page) => {
    expect(page.html.match(/aria-label="Key plan"/g)).toHaveLength(1)
    expect(marked(page.html)).toEqual(expected[page.path])
    expect(hatched(page.html)).toBe(expected[page.path]?.length)
    // the printed sheet shows the footer's park (so the same marks) by reference
    expect(paper(page.html)).toContain('<use href="#kpf-all"/>')
  })

  it('names every garden for screen readers and gives each a tooltip it points to', () => {
    const home = nav(live.find((p) => p.path === '/')?.html ?? '')
    expect(home.match(/<a href=/g)).toHaveLength(ROOMS.length)
    expect(home.match(/<a [^>]*aria-label="[^"]+"/g)).toHaveLength(ROOMS.length)
    expect(home.match(/role="tooltip"/g)).toHaveLength(ROOMS.length)
    expect(ROOMS).toHaveLength(8)
    for (const [, id] of home.matchAll(/aria-describedby="([^"]+)"/g)) expect(home, id).toContain(`id="${id ?? ''}" class="tip"`)
  })

  it('inlines the same park on every page, so browsing keeps one park until the script swaps it', () => {
    const seeds = new Set(live.map((p) => /<svg [^>]*class="pk"[^>]*data-seed="(\d+)"/.exec(p.html)?.[1]))
    expect(seeds.size).toBe(1)
    for (const page of live) expect(page.html).toMatch(/class="keyplan" data-park="0" data-pool="24" data-prefix="kpf" data-pool-id="[0-9a-f]{8}"/)
    // one fingerprint for the whole build, which the script checks a saved park against
    expect(new Set(live.map((p) => /data-pool-id="(\w+)"/.exec(p.html)?.[1])).size).toBe(1)
  })

  it.each(live.map((p) => [p.path, p] as const))('%s gives every id on the page once, the footer and paper copies included', (_, page) => {
    const ids = [...page.html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])
    expect(ids.length).toBeGreaterThan(10)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
  })

  it('carries the park once a page: the printed sheet points at the footer\'s, with its own hatch and no links', () => {
    const html = live[0]?.html ?? ''
    expect(html.match(/class="pk-lawns"/g)).toHaveLength(1)
    expect(html).toContain('id="kpf-all"')
    expect(paper(html)).toContain('id="kpp-hatch"')
    expect(paper(html)).not.toMatch(/<a |aria-describedby/)
  })

  it('keeps the footer cell wide enough for the full-size plan, so its links keep 24 px between 1185 and 1700 px', () => {
    const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
    // the cell knows the plan's width in units, and site.css turns it into the cell's least width at 3.4 px a unit
    expect(live[0]?.html).toContain(`<div class="tb-num" id="key-plan" style="--pw:${String(VIEW.w)}">`)
    expect(css).toContain('.tb-foot > .tb-num { min-width: calc(var(--pw) * 3.4px')
  })
})

describe('the pinned title strip', () => {
  const strip = (html: string) => /<nav class="tb-strip" aria-label="Pinned title strip" data-strip="true">([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? ''
  const header = (html: string) => /<nav aria-label="Main">([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? ''
  const current = (html: string) => [...html.matchAll(/<a href="([^"]+)" aria-describedby="[^"]+" aria-current="page">/g)].map((m) => m[1])

  it.each(live.map((p) => [p.path, p] as const))('%s has the strip: its sheet number, a way back up and to the key plan, and the nav', (_, page) => {
    const s = strip(page.html)
    const sheet = /<div class="tb-num" id="key-plan"[^>]*><span class="label">Sheet<\/span><span class="mono">([^<]+)<\/span>/.exec(page.html)?.[1]
    expect(sheet, 'the footer names the sheet').toBeTruthy()
    expect(s).toContain(`<span class="ts-num">${sheet ?? ''}</span>`)
    expect(s).toMatch(/<a href="#top" class="ts-sheet" aria-describedby="[^"]+">/)
    expect(s).toMatch(/<a href="#key-plan" class="ts-plan" aria-describedby="[^"]+"><span class="vh">Full key plan<\/span>/)
    expect(page.html).toContain('<div class="sheet" data-sheet="true" id="top">')
    // the same five links as the header, the same one marked, each with its tooltip
    expect(s.match(/<a href="\/[^"]*" aria-describedby=/g)).toHaveLength(5)
    expect(current(s)).toEqual(current(header(page.html)))
    for (const [, id] of s.matchAll(/aria-describedby="([^"]+)"/g)) expect(s, id).toContain(`id="${id ?? ''}" class="tip"`)
  })

  it('names the sheet by its own title, and the home page by its sheet name', () => {
    const title = (path: string) => /<span class="ts-title">([^<]+)<\/span>/.exec(strip(live.find((p) => p.path === path)?.html ?? ''))?.[1]
    expect(title('/work/dandelion-seeds/')).toBe('The clever flying strategy of dandelion seeds')
    expect(title('/')).toBe('Index')
  })

  it('draws its small plan as the footer\'s park by reference, with its own hatch and no links or letters', () => {
    const s = strip(live.find((p) => p.path === '/work/dandelion-seeds/')?.html ?? '')
    const plan = /<span class="keyplan"[\s\S]*?<\/svg><\/span>/.exec(s)?.[0] ?? ''
    expect(plan).toContain('<use href="#kpf-all"/>')
    expect(plan).toContain('id="kps-hatch"')
    expect(plan).not.toMatch(/<a |kp-letter|data-park/)
    // the <use> clones the footer's garden links: inert keeps those copies out of the tab order
    expect(plan).toMatch(/^<span class="keyplan" inert=""/)
  })

  it('shows only in windows tall enough for it, keeps room above jump targets, and stays off paper', () => {
    const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
    const tall = /@media screen and \(min-height: 30rem\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? ''
    expect(tall).toContain('html.strip-on .tb-strip, .tb-strip:focus-within { display: flex; }')
    expect(tall).toContain('html.js:has(.tb-strip:focus-within) { scroll-padding-top: 0; }')
    expect(tall).toMatch(/html\.js \{ scroll-padding-top: /)
    expect(css).toMatch(/\.tb-strip \{\n {2}display: none;/)
    expect(css).toMatch(/\.skip, \.zone-strip, \.tb-head, \.tb-pin,/)
    const script = readFileSync(join(root, 'src/client/main.ts'), 'utf8')
    expect(script).toContain("classList.toggle('strip-on', !last.isIntersecting && last.boundingClientRect.bottom <= 0)")
  })
})

describe('the corner key plan', () => {
  const dock = '<div class="tb-dock" aria-hidden="true"><div class="kp-corner" data-corner="true"></div></div>'
  const footerPlan = (html: string) => /<nav class="kp-nav" aria-label="Key plan">(<span class="keyplan"[\s\S]*<\/span>)<\/nav><\/div><\/footer>/.exec(html)?.[1] ?? ''
  const count = (s: string, re: RegExp) => s.match(re)?.length ?? 0

  it.each(live.map((p) => [p.path, p] as const))('%s has an empty corner for the script to fill, after the page and before the footer', (_, page) => {
    expect(page.html).toContain(`</main>${dock}<footer class="tb-foot">`)
  })

  it('copies the footer\'s plan with ids of its own, its links out of the tab order and no park number', () => {
    const html = live.find((p) => p.path === '/work/dandelion-seeds/')?.html ?? ''
    const plan = footerPlan(html)
    expect(plan).toMatch(/^<span class="keyplan" data-park="0"/)
    const copy = cornerCopy(plan)
    expect(copy).toMatch(/^<div class="kp-nav"><span class="keyplan" /)
    expect(copy).toMatch(/<\/span><\/div>$/)
    expect(copy).not.toMatch(/kpf-|data-park=/)
    expect(copy).toContain('id="kpc-all"')
    expect(copy).toContain('id="kpc-hatch"')
    // every garden is a link, none of them a tab stop; the letters, tooltips and this sheet's garden come too
    expect(count(copy, /<a /g)).toBe(ROOMS.length)
    expect(count(copy, /<a tabindex="-1" /g)).toBe(ROOMS.length)
    for (const re of [/class="kp-letter/g, /role="tooltip"/g, /aria-current="true"/g, /data-on=""/g]) expect(count(copy, re), String(re)).toBe(count(plan, re))
    expect(count(copy, /aria-current="true"/g)).toBeGreaterThan(0)
    // each link's tooltip is in the copy, and no id in the copy is already on the page
    for (const [, id] of copy.matchAll(/aria-describedby="([^"]+)"/g)) expect(copy, id).toContain(`id="${id ?? ''}"`)
    for (const [, id] of copy.matchAll(/ id="([^"]+)"/g)) expect(html, id).not.toContain(`id="${id ?? ''}"`)
  })

  it('shows on wide, tall screens with the strip until the foot of the sheet, where the strip drops its small plan', () => {
    const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
    const wide = /@media screen and \(min-height: 30rem\) and \(min-width: 40\.0625rem\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? ''
    // it also steps aside while a title block with buttons passes under it: it covered Full size on 68 of 74 sheets (QA, 11 Dec 2026)
    expect(wide).toContain('html.strip-on:not(.foot-in):not(.tb-in) .kp-corner:not(:empty) { display: block; }')
    const main = readFileSync(join(root, 'src/client/main.ts'), 'utf8')
    expect(main).toContain("document.querySelectorAll('main .plate-tb, main .model-tb, main .video-tb')")
    expect(main).toContain("classList.toggle('tb-in', under.size > 0)")
    expect(wide).toContain('.tb-strip > .has-tip:has(> .ts-plan) { display: none; }')
    // room below jump targets: the plan's height at 3.4 px a unit, rounded up, then its padding, rules and gap
    expect(css).toContain('.keyplan {\n  --u: 3.4px;')
    expect(wide).toContain(`html.js { scroll-padding-bottom: calc(${String(Math.ceil(VIEW.h * 3.4))}px + 2 * var(--space-xs) + 2 * var(--rule) + var(--margin)`)
    expect(css).toMatch(/\.kp-corner \{\n {2}display: none;/)
    expect(css).toContain('.tb-dock { position: sticky; bottom: 0; height: 0;')
    expect(css).toMatch(/\.tb-pin, \.tb-dock, \.tb-foot,/)
    const script = readFileSync(join(root, 'src/client/main.ts'), 'utf8')
    expect(script).toContain("document.querySelector('main .pager') ?? document.querySelector('.tb-foot')")
    expect(script).toContain("classList.toggle('foot-in', last.isIntersecting || last.boundingClientRect.top < 0)")
    expect(script).toContain('corner.innerHTML = cornerCopy(plan.outerHTML)')
    // a new park is copied to the corner as soon as the footer shows it
    expect(script).toMatch(/plan\.dataset\.park = String\(picked\.n\)\n {2}\}\n {2}fillCorner\(\)/)
  })
})

describe('the scale bar', () => {
  const page = live.find((p) => p.path === '/')?.html ?? ''

  it('sits in the footer as one 50 mm zone, sized by the script', () => {
    expect(page.match(/data-scale-bar/g)).toHaveLength(1)
    expect(page).toMatch(/<span class="scale-bar" data-scale-bar="" aria-hidden="true" style="--len:50;--seg:10">/)
  })

  it('prints as a 100 mm reference bar in 10 mm blocks', () => {
    const strip = /<div class="iso-scale"[\s\S]*?<\/div>/.exec(page)?.[0] ?? ''
    expect(strip).toContain('Measures 100 mm when printed at actual size')
    expect(strip).toContain('style="--len:100;--seg:10"')
    expect([...strip.matchAll(/<span class="sb-n"[^>]*>([^<]*)<\/span>/g)].map((m) => m[1])).toEqual(['0', '50', '100 mm'])
  })
})

describe('the draft stamp', () => {
  const all = loadContent(join(root, 'content'), { includeDrafts: true })
  const drafts = [...all.works.filter((w) => w.draft).map((w) => w.title), ...all.posts.filter((p) => p.draft).map((p) => p.title)]

  it('never reaches the live site', () => {
    for (const p of live) expect(p.html, p.path).not.toContain('class="stamp"')
  })

  it.each(drafts.map((d) => [d]))('is on the draft "%s" while writing', (draft) => {
    const page = dev.find((p) => p.title.startsWith(draft))
    expect(page?.html).toContain('<p class="stamp" role="note"><b>In preparation</b>')
  })

  it('marks only drafts, on works and journal posts', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'stamp-'))
    const file = (path: string, text: string | Buffer) => {
      mkdirSync(join(tmp, path, '..'), { recursive: true })
      writeFileSync(join(tmp, path), text)
    }
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
    const work = (slug: string, sheet: string, extra = '') => {
      file(`work/${slug}/pic.png`, png)
      file(`work/${slug}/index.md`, `---\nsheet: ${sheet}\ntitle: ${slug}\nfield: medical\nkind: Figure\nimage: ./pic.png\nalt: A picture\nsummary: One line${extra}\n---\nText.\n`)
    }
    try {
      file('site.yaml', 'name: Test\ntagline: T\nheroTitle: H\nheroText: Hello\nurl: https://example.org/\nlinks: []\n')
      file('pages/about.md', '---\nsheet: A-800\ntitle: About\n---\nAbout me.\n')
      file('pages/contact.md', '---\nsheet: A-900\ntitle: Contact\n---\nWrite.\n')
      work('shown', 'M-101')
      work('hidden', 'M-102', '\ndraft: true')
      file('journal/note/index.md', '---\ntitle: note\ndate: 2026-01-02\ntopic: Notes\nsummary: S\ndraft: true\n---\nBody.\n')

      const stamped = (pages: ReturnType<typeof renderSite>) => pages.filter((p) => p.html.includes('class="stamp"')).map((p) => p.path).sort()
      expect(stamped(renderSite(tmp, { includeDrafts: true }))).toEqual(['/journal/note/', '/work/hidden/'])
      expect(stamped(renderSite(tmp))).toEqual([])
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
  })
})

describe('the 3D model', () => {
  const slug = live.find((p) => p.path === '/work/sea-slug-tray/')?.html ?? ''

  it('sits under the picture of a sheet that has one, with its size before any script runs', () => {
    const figure = /<figure class="model"[^>]*>/.exec(slug)?.[0] ?? ''
    expect(figure).toContain('data-model="/content/work/sea-slug-tray/sea-slug-tray.glb"')
    expect(slug.indexOf('class="big-plate"')).toBeLessThan(slug.indexOf('class="model"'))
    expect(slug).toContain('<span class="model-size">174 × 68 × 29 mm</span>')
    // the buttons do nothing without the script, so they stay hidden until the model has loaded
    expect(slug).toMatch(/<span class="model-controls" hidden="">/)
    expect(slug).toContain('The 3D model needs JavaScript to show.')
  })

  it('offers the Colour look only on a model made of coloured parts (board V-4)', () => {
    const brain = live.find((p) => p.path === '/work/my-brain-mri/')?.html ?? ''
    const looks = (html: string) => [...html.matchAll(/data-look="(\w+)"/g)].map((m) => m[1])
    expect(looks(brain)).toEqual(['lines', 'clay', 'colour'])
    expect(brain).toContain('<span class="model-size">145 × 164 × 144 mm</span>')
    const coloured = ['/work/my-brain-mri/', '/work/mouse-brain-atlas-model/']
    for (const p of live.filter((q) => q.html.includes('data-model='))) {
      expect(looks(p.html)).toEqual(coloured.includes(p.path) ? ['lines', 'clay', 'colour'] : ['lines', 'clay'])
    }
    // a model starts in Colour (Gil, 8 Dec 2026), or in Lines when it has no coloured parts
    const pressed = (html: string) => /data-look="(\w+)" aria-pressed="true"/.exec(html)?.[1]
    expect(pressed(brain)).toBe('colour')
    expect(pressed(slug)).toBe('lines')
  })

  it('is copied to the live site, because its address is in the page', () => {
    const copied = [...slug.matchAll(/\/content\/[^"'\s)]+/g)].map((m) => m[0])
    expect(copied).toContain('/content/work/sea-slug-tray/sea-slug-tray.glb')
    expect(existsSync(join(root, 'content/work/sea-slug-tray/sea-slug-tray.glb'))).toBe(true)
  })

  it('names every button for screen readers, and keeps the axonometric’s full name when phones show "Axo"', () => {
    expect(slug).toContain('<span class="seg" role="group" aria-label="Look">')
    expect(slug).toContain('<span class="seg" role="group" aria-label="Drawing view">')
    // the name holds the word on the button at both sizes, so a voice command for what is seen works (WCAG 2.5.3;
    // axe flagged "Axonometric" alone on a phone, 11 Dec 2026)
    expect(slug).toMatch(/data-view="axo" aria-pressed="true" aria-label="Axo, axonometric">Axo<span class="model-long">nometric<\/span>/)
  })

  it('keeps three.js out of the site script: the viewer is fetched only on a sheet with a model', () => {
    const main = readFileSync(join(root, 'src/client/main.ts'), 'utf8')
    expect(main).not.toMatch(/from 'three/)
    expect(main).not.toMatch(/from '..\/viewer\/viewer'/)
    expect(main).toContain("import('../viewer/viewer')")
    const withModel = loadContent(join(root, 'content')).works.filter((w) => w.model).map((w) => `/work/${w.slug}/`)
    expect(withModel).toContain('/work/sea-slug-tray/')
    expect(live.filter((p) => p.html.includes('data-model=')).map((p) => p.path).sort()).toEqual(withModel.sort())
  })

  it('peel the Allen brain a layer at a time, outside first, and nothing else (board V-11, A)', () => {
    const layered = live.filter((p) => p.html.includes('class="seg model-layers"')).map((p) => p.path)
    expect(layered).toEqual(['/work/mouse-brain-atlas-model/'])
    const row = /<span class="seg model-layers" role="group" aria-label="Layer">([\s\S]*?)<\/span>/.exec(live.find((p) => p.path === layered[0])?.html ?? '')?.[1] ?? ''
    expect([...row.matchAll(/data-layer="(\d)" aria-pressed="(true|false)">([^<]+)</g)].map((m) => m.slice(1))).toEqual([
      ['0', 'true', 'Outside'],
      ['1', 'false', 'Under the neocortex'],
      ['2', 'false', 'Deep'],
    ])
    // the Layer row takes the place of the first try, an Explode button
    expect(live.some((p) => p.html.includes('model-explode'))).toBe(false)
  })
})

describe('the videos', () => {
  const brain = live.find((p) => p.path === '/work/my-brain-mri/')?.html ?? ''
  const figures = [...brain.matchAll(/<figure class="video"[\s\S]*?<\/figure>/g)].map((m) => m[0])

  it('show the coronal cut, the 3D model and the turntable side by side in one row (Gil, 8 Dec 2026)', () => {
    expect(figures).toHaveLength(2)
    const row = /<div class="media-row n3">([\s\S]*?)<\/div><figure class="big-plate print-only">/.exec(brain)?.[1] ?? ''
    const cut = row.indexOf('data-video="/content/work/my-brain-mri/brain-coronal-cut.mp4"')
    const model = row.indexOf('class="model"')
    const turn = row.indexOf('data-video="/content/work/my-brain-mri/brain-turntable.mp4"')
    expect(cut).toBeGreaterThan(-1)
    expect(cut).toBeLessThan(model)
    expect(model).toBeLessThan(turn)
    // the row replaces the big plate and the row of videos under it
    expect(brain).not.toContain('class="top-video"')
    expect(brain).not.toContain('class="videos')
    expect(brain).not.toContain('brain-still')
    // the picture stays in a plate for print, where neither a video nor the model can play, and loads only then
    expect(brain).toMatch(/<figure class="big-plate print-only"><div class="plate mat-white"><img [^>]*src="\/content\/work\/my-brain-mri\/brain-coronal-cut[^"]*"[^>]*loading="lazy"/)
    expect(brain.indexOf('class="media-row"')).toBeLessThan(brain.indexOf('class="sheet-body"'))
  })

  it('line up the row on a desktop: the same top, the same first rule and the same bottom edge (Gil, 8 Dec 2026)', () => {
    const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
    const desk = css.slice(css.indexOf('@media (min-width: 40.0625rem) {\n  /* every plate stretches'))
    // the plates stretch to the row's height, and each title block takes what is left
    expect(desk).toMatch(/\.media-row \{ display: flex; align-items: stretch; \}/)
    expect(desk).toMatch(/\.media-row > \* > figcaption \{ flex: 1 0 auto; \}/)
    // the spare height goes to the last row (the time bar, the model's buttons), never the first
    expect(desk).toMatch(/\.media-row \.video-time \{ flex: 1 0 auto; \}/)
    expect(desk).toMatch(/\.media-row \.model-tb \{ display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto 1fr; \}/)
    // every row of names is as tall as a row with a button
    expect(desk).toMatch(/\.media-row \.video-row > \*, \.media-row \.model-tb > \.model-k, \.media-row \.model-tb > \.model-size \{\s*min-height: calc\(var\(--target\) \+ 2 \* var\(--space-2xs\) \+ 2 \* var\(--rule\)\);/)
  })

  it('put M-101’s picture and its 3D model side by side, as "row: true" asks (Gil, 8 Dec 2026)', () => {
    const mouse = live.find((p) => p.path === '/work/mouse-brain-atlas-model/')?.html ?? ''
    const row = /<div class="media-row n2">([\s\S]*?)<\/div><figure class="big-plate print-only">/.exec(mouse)?.[1] ?? ''
    // the picture first, on its mat in its own shape, with a title block like a video's, then the model
    expect(row).toMatch(/^<figure class="picture" style="--ratio:1200 \/ 1200"><div class="plate mat-white"><img [^>]*src="\/content\/work\/mouse-brain-atlas-model\/mouse-brain-cutaway[^"]*"[^>]*loading="eager"/)
    // beside the model the picture runs the model's full height; since 0.13.0 (board V-13, A) it has a title block of
    // its own, laid out as the model's (names, then Full size) and made as tall by fullview.ts, so the rules are level
    const picture = row.slice(0, row.indexOf('</figure>'))
    expect(picture).not.toContain('<figcaption')
    expect(picture).toContain('<span class="plate-size">1200 × 1200 px</span>')
    const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
    expect(css).toMatch(/\.media-row \.picture \.plate \{ flex: 1 0 auto; aspect-ratio: auto; \}/)
    expect(row.indexOf('class="picture"')).toBeLessThan(row.indexOf('data-model="/content/work/mouse-brain-atlas-model/mouse-brain.glb"'))
    expect(mouse).toContain('<span class="model-size">10.3 × 13.2 × 7.4 mm</span>')
    // the big plate is left for print only
    expect(mouse).not.toMatch(/<figure class="big-plate">/)
  })

  it('lay a row of two side by side on a tablet too, and only a longer row as two plus one', () => {
    const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
    expect(css).toMatch(/@media \(min-width: 40\.0625rem\) and \(max-width: 64rem\) \{\n {2}\.media-row:not\(\.n2\) \{ display: grid;/)
  })

  it('print the picture in place of the row', () => {
    const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
    const print = css.slice(css.indexOf('@media print'))
    expect(css).toMatch(/\.big-plate\.print-only \{ display: none; \}/)
    expect(print).toMatch(/\.media-row \{ display: none !important; \}/)
    expect(print).toMatch(/\.big-plate\.print-only \{ display: block; \}/)
  })

  it('show the poster and keep their space before anything loads, with the browser’s controls until the script runs', () => {
    const [cut, turn] = figures
    expect(turn).toContain('data-video="/content/work/my-brain-mri/brain-turntable.mp4"')
    expect(turn).toContain('poster="/content/work/my-brain-mri/brain-turntable.jpg"')
    expect(turn).toContain('style="aspect-ratio:960 / 960"')
    expect(turn).toMatch(/<video [^>]*muted=""[^>]*loop=""[^>]*controls="" preload="none"/)
    expect(cut).toContain('data-video="/content/work/my-brain-mri/brain-coronal-cut.mp4"')
    // Play, Pause and the time bar do nothing without the script, so they stay hidden until it runs
    for (const f of figures) {
      expect(f).toMatch(/<span class="video-controls" hidden="">/)
      expect(f).toMatch(/<span class="video-time" hidden="">/)
    }
  })

  it('describe each video to screen readers, and name the time bar as a slider', () => {
    const [cut, turn] = figures
    expect(cut).toContain('aria-label="Coronal cut" aria-describedby="my-brain-mri-v0-d"')
    expect(turn).toContain('aria-label="Turntable" aria-describedby="my-brain-mri-v1-d"')
    expect(turn).toMatch(/<p class="vh" id="my-brain-mri-v1-d">My brain turning/)
    expect(turn).toContain('role="slider" tabindex="0" aria-label="Turntable, time" aria-valuemin="0" aria-valuemax="16.6"')
  })

  it('draw the time bar like the block scale bar: one block a second, with the length at its end', () => {
    const [cut, turn] = figures
    expect(turn?.match(/<rect /g)).toHaveLength(17) // 16 whole seconds and the last 0.65 s
    expect(turn).toContain('<rect x="16" y="0" width="0.65" height="1" class="on">')
    expect(turn).toContain('<span class="video-end">16.6 s</span>')
    expect(cut?.match(/<rect /g)).toHaveLength(14)
    expect(cut).toContain('<span class="video-len">13.2 s loop</span>')
  })

  it('are copied to the live site, posters too, and appear only on sheets that list videos', () => {
    for (const f of ['brain-turntable.mp4', 'brain-turntable.jpg', 'brain-coronal-cut.mp4', 'brain-coronal-cut.jpg']) {
      expect(brain).toContain(`/content/work/my-brain-mri/${f}`)
      expect(existsSync(join(root, 'content/work/my-brain-mri', f))).toBe(true)
    }
    // A sheet whose only video plays at the top (topVideo) has an empty videos list, so count both.
    const withVideos = loadContent(join(root, 'content'))
      .works.filter((w) => w.videos.length > 0 || w.topVideo)
      .map((w) => `/work/${w.slug}/`)
    expect(withVideos).toContain('/work/my-brain-mri/')
    expect(live.filter((p) => p.html.includes('data-video=')).map((p) => p.path).sort()).toEqual(withVideos.sort())
  })
})

describe('the HTML shell', () => {
  it('loads one small script, for the zone marks and the scale bar', () => {
    const shell = readFileSync(join(root, 'index.html'), 'utf8')
    expect(shell.match(/<script type="module"/g)).toHaveLength(1)
    expect(shell).toContain('<script type="module" src="/src/client/main.ts"></script>')
  })

  it('puts a page into the template without reading "$" as a pattern', () => {
    const page = { path: '/', url: 'https://x/', title: 'A $& B', description: 'D', head: '', html: '<p>$1 and $&</p>' }
    expect(fillTemplate('<title><!--title--></title><!--app-->', page)).toBe('<title>A $&amp; B</title><p>$1 and $&</p>')
  })
})

describe('the logo and the icons', () => {
  it.each(live.map((p) => [p.path, p] as const))('%s shows logo 3 in the header, as decoration beside the name', (_, page) => {
    const brand = /<a class="brand" href="\/">([\s\S]*?)<\/a>/.exec(page.html)?.[1] ?? ''
    // one path with no fill of its own, so the stylesheet colours it: red on white, white on the blueprint
    expect(brand).toMatch(/^<svg class="logo" viewBox="[^"]+" aria-hidden="true" focusable="false"><path d="[^"]+"><\/path><\/svg>/)
    expect(brand).toMatch(/<span class="brand-text"><b>[^<]+<\/b><span class="tagline">[^<]+<\/span><\/span>$/)
  })

  it('crops logo 3 to its frame, so the mark fills its 44 px box instead of floating on Gil\'s artboard', () => {
    const brand = /<a class="brand" href="\/">([\s\S]*?)<\/a>/.exec(live[0]?.html ?? '')?.[1] ?? ''
    const [x, y, w, h] = (/viewBox="([^"]+)"/.exec(brand)?.[1] ?? '').split(' ')
    const d = /<path d="([^"]+)"/.exec(brand)?.[1] ?? ''
    // the path opens with the frame's outer square: from (x, y) down h, across w, up, and back
    expect(d.startsWith(`M${x},${y}v${h}h${w}V${y}H${x}Z`)).toBe(true)
    expect(Number(w)).toBe(Number(h))
  })

  it('links logo 2 as the tab icon, with an ICO for older browsers and a home-screen PNG', () => {
    const shell = readFileSync(join(root, 'index.html'), 'utf8')
    expect(shell).toContain('<link rel="icon" href="/favicon.ico" sizes="32x32">')
    expect(shell).toContain('<link rel="icon" href="/favicon.svg" type="image/svg+xml">')
    expect(shell).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png">')
    for (const f of ['favicon.ico', 'favicon.svg', 'apple-touch-icon.png']) expect(existsSync(join(root, 'public', f)), f).toBe(true)
    // the home-screen icon is a 180 px PNG: its size is in the IHDR chunk
    const png = readFileSync(join(root, 'public/apple-touch-icon.png'))
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([180, 180])
  })

  it('drops a long title on the printed sheet to the next ISO size down, so it stays on one line', () => {
    const titleClass = (title: string) =>
      /<div class="(t-title[^"]*)">/.exec(
        renderToStaticMarkup(<IsoSheet name="Gil Chen" title={title} sheet="M-101" revised="2026-12-06" address="/work/x/" />),
      )?.[1]
    const fits = 'Mouse brain atlas model'
    const long = 'A title long enough to run past the title block'
    expect(fits.length).toBeLessThanOrEqual(TITLE_FITS)
    expect(long.length).toBeGreaterThan(TITLE_FITS)
    expect(titleClass(fits)).toBe('t-title')
    expect(titleClass(long)).toBe('t-title long')
  })
})

describe('the picture’s title block (board V-13, A, 9 Dec 2026)', () => {
  const sheets = live.filter((p) => p.path.startsWith('/work/') && p.path !== '/work/')
  it('sits under every picture shown on screen, with the file’s size and a link to the file, and never on the print copy', () => {
    let seen = 0
    for (const { path, html } of sheets) {
      for (const m of html.matchAll(/<figure class="(big-plate|picture)"[^>]*>([\s\S]*?)<\/figure>/g)) {
        const [, kind, body] = m as unknown as [string, string, string]
        const img = /<img [^>]*src="([^"]+)"[^>]*width="(\d+)" height="(\d+)"/.exec(body)
        if (!img) continue // a video at the top: no picture on screen
        const strip = /<div class="plate-tb">([\s\S]*?)<\/div>/.exec(body)?.[1]
        if (/print-only|print-plate/.test(m[0] + body.slice(0, 80))) continue
        expect(strip, `${path} ${kind}`).toBeDefined()
        expect(strip).toContain(`<span class="plate-size">${img[2] ?? ''} × ${img[3] ?? ''} px</span>`)
        expect(strip).toMatch(new RegExp(`<a class="full-button" href="${(img[1] ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}" aria-label="Full size: [^"]+">Full size</a>`))
        seen++
      }
      // the printed copy of the picture has no strip
      for (const m of html.matchAll(/<figure class="big-plate print-only">([\s\S]*?)<\/figure>/g)) expect(m[1]).not.toContain('plate-tb')
      expect(html.match(/<div class="plate mat-\w+ print-plate">[\s\S]*?<\/div>/)?.[0] ?? '').not.toContain('plate-tb')
    }
    expect(seen).toBeGreaterThan(30)
  })
  it('stays off paper', () => {
    const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
    const print = css.slice(css.indexOf('@media print'))
    expect(print).toMatch(/\.plate-tb[^{]*\{ display: none; \}/)
  })
})

describe('pictures in a sheet’s text hold their room (QA, 15 Dec 2026)', () => {
  it('keeps the width attribute, so a lazy picture is not 0 × 0 until it loads', () => {
    const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
    const rule = /\.post-figure\.has-tb \.post-pic img \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(rule).toContain('object-fit: contain')
    expect(rule).toContain('height: auto')
    expect(rule).not.toMatch(/(^|[^-])width: auto/)
  })
})

describe('the field behind About, Journal, Tools and Contact (QA, 15 Dec 2026)', () => {
  const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
  const print = css.slice(css.indexOf('@media print {'))
  it('keeps a paper halo round sheet numbers too, so they stay readable where a line crosses them', () => {
    const rule = /\.wrap\.has-field :is\(([^)]*)\) \{ text-shadow/.exec(css)?.[1] ?? ''
    expect(rule.split(', ')).toContain('.no')
  })
  it('prints without the halo, which only kept letters clear of lines that are never printed', () => {
    expect(print.slice(0, print.indexOf('@page'))).toContain('.wrap:is(.has-field, .has-growth) :is(*, .more, .no) { text-shadow: none; }')
  })
  it('stops asking for frames once the current is still, and wakes on a mouse move, a scroll or a resize (16 Dec 2026)', () => {
    const field = readFileSync(join(root, 'src/client/field.ts'), 'utf8')
    expect(field).toContain('const after = stillAfter(used.yes)')
    expect(field).toContain('const speed = drift ? driftSpeed(idle, after) : 0')
    expect(field).toContain('field.step(dt, at, last, speed)')
    expect(field).toContain('if (speed > 0 || (calmFor < 1.5 && idle < after + 1000)) wake()')
    // 60 s once used, 5 s on arrival (17 Dec 2026): only real input counts as using the page, never a scroll the
    // browser restores or a resize, so motion that starts by itself still stops within 5 s (WCAG 2.2.2)
    const used = readFileSync(join(root, 'src/client/used.ts'), 'utf8')
    expect(used).toContain('if (e.isTrusted) used.yes = true')
    expect(used).toContain("['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart']")
    expect(used).not.toMatch(/'scroll'|'resize'/)
    const boids = readFileSync(join(root, 'src/client/boids.ts'), 'utf8')
    expect(boids).toContain('const settling = now - lastInput > stillAfter(used.yes) - STILL.ease')
    const scroll = field.slice(field.indexOf("addEventListener('scroll'"), field.indexOf("addEventListener('resize'"))
    const resize = field.slice(field.indexOf("addEventListener('resize'"), field.indexOf("document.addEventListener('visibilitychange'"))
    expect(scroll).toContain('stir()')
    expect(resize).toContain('stir()')
  })
  it('leaves the paper plain with forced colours or more contrast', () => {
    expect(css).toContain('@media (forced-colors: active), (prefers-contrast: more) { .field-bg { display: none; } }')
    const field = readFileSync(join(root, 'src/client/field.ts'), 'utf8')
    const start = field.slice(field.indexOf('export function startField'))
    expect(start.indexOf("matchMedia('(forced-colors: active), (prefers-contrast: more)').matches) return")).toBeGreaterThan(-1)
    expect(start.indexOf('(prefers-contrast: more)')).toBeLessThan(start.indexOf("createElement('canvas')"))
  })
})

describe('link previews (QA, 11 Dec 2026)', () => {
  it('gives every page but the 404 a picture for shared links, a photo that the site has, never an SVG', () => {
    // 14 pages had none: the posts, the series pages, the indexes, About and Contact
    const built = contentFiles(live.map((p) => ({ path: p.path, html: p.head })))
    for (const p of live) {
      const image = /<meta property="og:image" content="([^"]+)">/.exec(p.head)?.[1]
      if (p.path === '/404.html' || p.redirect) {
        expect(image).toBeUndefined()
        continue
      }
      expect(image, p.path).toBeDefined()
      expect(image, p.path).not.toMatch(/\.svg$/i)
      expect(p.head, p.path).toContain('<meta name="twitter:card" content="summary_large_image">')
      // a copy the build makes for shared links (1,200 px JPEG on white), from a picture the site has (QA, 15 Dec 2026)
      const path = (image ?? '').replace(/^https:\/\/[^/]+/, '')
      expect(ogSource(path), image).not.toBeNull()
      expect(existsSync(join(root, decodeURI(ogSource(path) ?? ''))), image).toBe(true)
      expect(built.has(decodeURI(path)), image).toBe(true)
    }
    // a post with photos is shown by its first one, not by a diagram
    const penholder = live.find((p) => p.path === '/journal/2026-12-10-the-penholder-that-snapped/')
    expect(penholder?.head).toContain('/content/journal/2026-12-10-the-penholder-that-snapped/penholder.jpg')
    // a sheet is shared by its card, the close cut picked for it, not by a grid of several works (QA, 15 Dec 2026)
    const thesis = live.find((p) => p.path === '/work/eesbs-thesis/')
    const shared = /<meta property="og:image" content="([^"]+)">/.exec(thesis?.head ?? '')?.[1]
    expect(shared).toBe('https://gil336699.github.io/content/work/eesbs-thesis/eesbs-thesis-card.jpg.og.jpg')
  })
})

describe('title blocks on a phone (QA, 11 Dec 2026)', () => {
  it('keeps Pause with the drawing views, so it never sits alone on a row', () => {
    const models = live.filter((p) => p.html.includes('class="model"'))
    expect(models.length).toBeGreaterThan(0)
    for (const page of models) {
      const pair = /<span class="model-pair">([\s\S]*?)<\/span>\s*(?:<span class="seg model-layers"|<\/span>)/.exec(page.html)?.[1] ?? ''
      expect(pair, page.path).toContain('aria-label="Drawing view"')
      expect(pair, page.path).toContain('class="model-turn"')
    }
  })

  it('lays a picture\'s title block out in two rows on a phone, Full size across the width under a rule', () => {
    const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
    const phone = /\/\* on a phone it is the same two rows[\s\S]*?@media \(max-width: 40rem\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? ''
    expect(phone).toContain('.plate-tb { display: grid; grid-template-columns: auto minmax(0, 1fr); }')
    expect(phone).toContain('.plate-go { grid-column: 1 / -1; margin-left: 0; border-top: var(--rule) solid var(--line); }')
  })
})

describe('the remaining QA items (12 Dec 2026)', () => {
  const page = (path: string) => live.find((p) => p.path === path)?.html ?? ''
  const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')

  it('gives About a grey lead under its title, as the other pages have', () => {
    expect(page('/about/')).toMatch(/<h1>About<\/h1><div class="lede"><p>I(’|'|&#x27;)m Gil Chen, /)
  })

  it('shows Gil’s portrait beside the About title, framed with a title block, and copies the photo (16 Dec 2026)', () => {
    const about = page('/about/')
    expect(about).toMatch(/<div class="about-head"><header class="page-head">.*<\/header><figure class="portrait"><div class="portrait-pic"><img src="\/content\/pages\/gil-chen-portrait\.jpg" alt="Gil Chen, smiling, [^"]+" width="960" height="1200"/s)
    expect(about).toContain('<figcaption class="plate-tb"><span class="plate-k">Portrait</span><span>Gil Chen</span></figcaption>')
    expect(contentFiles(live.map((p) => ({ path: p.path, html: p.html })))).toContain('/content/pages/gil-chen-portrait.jpg')
    expect(css).toMatch(/\.about-head \{ display: grid; grid-template-columns: minmax\(0, 1fr\) clamp\(9rem, 20vw, 14rem\);/)
    expect(css).toContain('@media (max-width: 40rem) {\n  .about-head { grid-template-columns: minmax(0, 1fr); }')
  })

  it('lets a Contact address wrap only after a slash or before an @', () => {
    expect(page('/contact/')).toContain('makerworld.com/<wbr/>en/<wbr/>@user_3823799705')
    expect(css).toContain('table.rev.contact td a { text-decoration: underline; overflow-wrap: break-word;')
  })

  it('fills every row of cards: as many across as fit, never more than there are cards, and no last card alone', () => {
    const block = css.slice(css.indexOf('/* rows that fill'), css.indexOf('.card { position: relative;'))
    expect(block).toContain('.cards { display: flex; flex-wrap: wrap; container-type: inline-size; }')
    expect(block).toContain('.cards.three:not(:has(> :nth-child(3))) > * { --k: 2; }')
    expect(block).toContain('.cards.three:has(> :last-child:nth-child(3n+1)) > :nth-last-child(-n+2) { flex-basis: calc((100% - var(--gutter)) / 2 - 0.1px); }')
    // each width range is closed, so a narrower range's rule for a lone last card can't reach a wider one
    expect(block).toContain('@container (min-width: 54rem) and (max-width: 83.99rem)')
  })

  it('gives the Fun filter its full tooltip', () => {
    expect(page('/work/')).toContain('Prints, drawings, posters and videos, F-400')
  })
})

describe('the three-reviewer round (12 Dec 2026)', () => {
  const page = (path: string) => live.find((p) => p.path === path)?.html ?? ''
  const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
  const selected = (html: string) => {
    const block = html.slice(html.indexOf('<div class="cards three">'), html.indexOf('Tools I built'))
    return [...block.matchAll(/<span class="no">([A-Z]-\d+)<\/span>/g)].map((m) => m[1])
  }

  it('shows Gil’s Mix A in "Selected work", in his order, under the M-101 hero, with F-401 sixth (15 Dec 2026)', () => {
    expect(selected(page('/'))).toEqual(['M-112', 'M-114', 'M-108', 'F-403', 'F-415', 'F-401'])
  })

  it('reads "featured: 3" as an order, and refuses one that isn’t true, false or a whole number', () => {
    const dir = mkdtempSync(join(tmpdir(), 'featured-'))
    try {
      for (const sub of ['work/a', 'pages']) mkdirSync(join(dir, sub), { recursive: true })
      writeFileSync(join(dir, 'site.yaml'), readFileSync(join(root, 'content', 'site.yaml'), 'utf8'))
      for (const name of ['about', 'contact']) writeFileSync(join(dir, 'pages', `${name}.md`), readFileSync(join(root, 'content', 'pages', `${name}.md`), 'utf8'))
      copyFileSync(join(root, 'content', 'pages', 'gil-chen-portrait.jpg'), join(dir, 'pages', 'gil-chen-portrait.jpg'))
      const sheet = (featured: string) => `---\nsheet: M-101\ntitle: A\nfield: medical\nkind: K\nsummary: S\nimage: ./a.png\nalt: "A"\nfeatured: ${featured}\n---\n\nText.\n`
      writeFileSync(join(dir, 'work/a/a.png'), readFileSync(join(root, 'public', 'apple-touch-icon.png')))
      writeFileSync(join(dir, 'work/a/index.md'), sheet('3'))
      const w = loadContent(dir).works[0]
      expect([w?.featured, w?.featuredOrder]).toEqual([true, 3])
      writeFileSync(join(dir, 'work/a/index.md'), sheet('0.5'))
      expect(() => loadContent(dir)).toThrow('"featured" should be true, false or a whole number from 1 up')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('tags published and concept pieces on their cards, everywhere the card shows', () => {
    const status = (html: string, slug: string) =>
      new RegExp(`href="/work/${slug}/">[^<]*</a><span class="end">[^<]*</span><span class="status">([^<]+)</span>`).exec(html)?.[1]
    expect(status(page('/'), 'lag3-tau-cover')).toBe('Published, Advanced Science 2024')
    expect(status(page('/'), 'air-pollution-lewy-body')).toBe('Made for Science 2025')
    expect(status(page('/work/medical/'), 'mif-cover-concept')).toBe('Concept, not used')
    expect(status(page('/work/'), 'mif-parthanatos-pathway')).toBe('Published, Nature Neuroscience 2026')
    // a card without a status keeps the plain title link
    expect(page('/')).toMatch(/href="\/work\/cochlear-implant\/">[^<]*<\/a><span class="end">Medical<\/span><\/div>/)
    // its own row across the title block, so it never squeezes the title
    expect(css).toContain('.tag .status { grid-column: 1 / -1; border-left: 0; border-top: var(--rule) solid var(--line);')
  })

  it('keeps the old addresses of the merged GLP-1 sheets, sending visitors to M-123', () => {
    for (const [slug, sheet] of [['glp1r-brain-map', 'M-122'], ['glp1-receptor-activation', 'M-115'], ['alpha-synuclein-glia', 'M-105']] as const) {
      const p = live.find((x) => x.path === `/work/${slug}/`)
      expect(p?.redirect, slug).toBe('/work/glp1ra-three-diseases/')
      expect(p?.head).toContain('<meta http-equiv="refresh" content="0; url=/work/glp1ra-three-diseases/">')
      expect(p?.head).toContain('<meta name="robots" content="noindex">')
      expect(p?.html).toContain(`${sheet} is now part of M-123`)
      expect(p?.html).toContain('href="/work/glp1ra-three-diseases/"')
    }
    // the merged sheet holds all four pictures, and the old numbers can't be given out again
    const m123 = page('/work/glp1ra-three-diseases/')
    for (const f of ['glp1ra-effects', 'glp1r-expression', 'glp1r-activation', 'alpha-synuclein-pathway']) expect(m123, f).toContain(f)
    expect(live.filter((x) => /<span class="no">M-1(05|15|22)<\/span>/.test(x.html) && !x.redirect).map((x) => x.path)).toEqual([])
  })
})

describe('quieter cursor and the growth behind the words (14 Dec 2026)', () => {
  const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
  const cursor = readFileSync(join(root, 'src/client/zonecursor.ts'), 'utf8')
  const growth = readFileSync(join(root, 'src/client/growth.ts'), 'utf8')

  it('marks the cursor with ruler ticks in the zone strips, not lines across the sheet or a tag beside it', () => {
    expect(cursor).not.toMatch(/zone-hair|zone-tag/)
    expect(css).not.toMatch(/\.zone-hair|\.zone-tag/)
    expect(cursor).toContain("tick.className = 'zone-tick'")
    expect(cursor).toContain(":scope > .zone-tick") // found again after main.ts redraws the strips
    for (const edge of ['top', 'bottom', 'left', 'right']) expect(css).toContain(`.zone-strip[data-edge="${edge}"] .zone-tick`)
  })

  it('grows the whole home page’s background on one canvas under everything (14 Dec 2026)', () => {
    expect(css).toMatch(/\.wrap\.has-growth \{[^}]*isolation: isolate/)
    expect(css).toMatch(/\.grow-field \{[^}]*z-index: -1/)
    expect(growth).toContain('main.prepend(svg)')
    expect(growth).toContain("main.querySelectorAll<HTMLElement>(':scope > .sec')")
    // one worker for every line, sections joining it
    expect(growth.match(/new GrowthClient\(/g)).toHaveLength(1)
    // the page's lines are the one list: the worker gets them whole, never line by line (14 Dec 2026: an add racing a
    // load lost a section's rule and rings in the worker while the page kept drawing them)
    expect(growth).not.toMatch(/client\.(add|remove)\(/)
    expect(growth).toContain('client.load(strands, step, params, rings())')
    // a frame with a different count is from before a load: never adopted, and never allowed to stop the canvas
    expect(growth).toContain('if (next.length !== owner.length) {')
    expect(growth).toContain('if (!fresh) settleFrom = null')
    // the paper ends at the last joined section, so no line reaches a rule before the rule is laid down
    expect(growth).toMatch(/for \(const sec of sections\) if \(sec\.joined\) bottom = Math\.max\(bottom, sec\.bottom\)/)
    // the corals show a little while they grow, then settle into a faint ground; the rules stay a little stronger
    const op = (re: RegExp) => Number(re.exec(css)?.[1])
    const growing = op(/\.grow-field path \{ stroke-opacity: ([\d.]+)/)
    const ground = op(/\.grow-field \.is-ground path \{ stroke-opacity: ([\d.]+)/)
    const rule = op(/\.grow-field path\.grow-rule \{ stroke-opacity: ([\d.]+)/)
    expect(growing).toBeLessThanOrEqual(0.3)
    expect(ground).toBeLessThan(growing)
    expect(ground).toBeLessThanOrEqual(0.15)
    expect(rule).toBeGreaterThan(growing)
  })

  it('lets each section’s rule join as a line in place of its ink, the first time it is seen', () => {
    expect(css).toMatch(/\.wrap\.has-growth > \.sec\.grows \{ border-top-color: transparent; \}/)
    expect(growth).toContain("sec.rule.classList.add('grows')")
    expect(growth).toMatch(/if \(!sec\.joined && top \+ sec\.top < innerHeight - FIELD\.reveal[^)]*\) join\(sec\)/)
  })

  it('keeps the words clear of the lines: a paper halo round letters and paper under labels', () => {
    expect(css).toMatch(/\.wrap\.has-growth :is\(h1, h2, p, td[^)]*\) \{ text-shadow: 0 0 2px var\(--paper\)/)
    expect(css).toMatch(/\.wrap\.has-growth :is\(\.tag, \.card, \.hero-plate\) \{ background: var\(--paper\); \}/)
  })

  it('clears the whole loop a click or tap lands on, keeps the section rules, and plants on open paper (14–15 Dec 2026)', () => {
    expect(growth).toContain('const hit = lineAt(x, y, strands, FIELD.pickReach)')
    expect(growth).toContain('if (isRule(hit) || pending.removes.has(hit)) return')
    expect(growth).toMatch(/if \(i >= strands\.length \|\| isRule\(i\)\) continue/)
    expect(css).toMatch(/\.grow-field path\.is-gone \{ stroke-opacity: 0; transition: stroke-opacity 0\.6s/)
    expect(growth).toContain("' Click a line to clear it.'")
    expect(growth).toContain("' Tap a line to clear it.'")
  })

  it('eases the lines under a resting or moving mouse, never by touch or with reduced motion (Gil’s board pick)', () => {
    expect(growth).toContain("import { easeAround } from '../lib/relax'")
    expect(growth).toContain('if (fine && !reduced) {')
    expect(growth).toContain("hint.textContent = fine && !reduced ? ' Rest the pointer") // the hint offers it only where it works
    expect(growth).toContain("e.pointerType !== 'mouse'")
    // not over links, cards and pictures, which hide the paper
    expect(growth).toMatch(/closest\('a, button[^']*\.card[^']*'\)\)\) \{\s*brush = pointer = null/)
    // only when no frame is on its way, so a frame from before can't undo it
    expect(growth).toContain('if (!acked && !stopSent && c === client) commit(now)')
    expect(growth).toContain('if (!running && commit(now))')
    expect(growth).toContain('if (!idling) {') // one idle loop, however often the pointer comes and goes
    // a resting pointer keeps easing: nothing waits for the pointer to move
    expect(growth).not.toMatch(/brush\.at|now - brush/)
    // eased lines are redrawn even in a settled section
    expect(growth).toContain('!force.has(i)')
  })
})

describe('home page QA round (14 Dec 2026)', () => {
  const growth = readFileSync(join(root, 'src/client/growth.ts'), 'utf8')
  const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
  const pages = readFileSync(join(root, 'src/pages/pages.tsx'), 'utf8')

  it('stops the worker once the drawing gains almost nothing, instead of running on for minutes', () => {
    expect(growth).toMatch(/fr\.step - progress\.step >= FIELD\.stopWindow/)
    expect(growth).toMatch(/fr\.nodes - progress\.nodes < FIELD\.stopGain && !stopSent && pending\.adds\.length === 0 && pending\.removes\.size === 0/)
    expect(growth).toContain('progress = null // and a fresh window')
  })

  it('lets a resting pointer ease for a while, then lets the growth stop', () => {
    expect(growth).toContain('const resting = !!rest && now - rest.since > FIELD.easeRestMs')
    expect(growth).toMatch(/if \(brush && !resting && now - lastEase/)
    expect(growth).toMatch(/if \(!brush \|\| done\) \{\s*idling = false\s*return\s*\}/)
  })

  it('leaves reading and selecting text alone: a click on words never clears a line', () => {
    expect(growth).toMatch(/closest\('a, button[^']*, h1, h2, h3, p, li, td, th, dt, dd, time, figcaption'\)\) return/)
  })

  it('reports a paused growth as paused and resets every flag after a worker error', () => {
    expect(growth).toContain("main.dataset.growth = napping ? 'paused' : running ? 'growing' : 'settled'")
    expect(growth).toMatch(/kind === 'error'\) \{\s*running = stopSent = again = napping = false/)
    expect(growth).toContain('(!running && !napping)) sec.group.classList.add')
  })

  it('keeps the credit line, the journal table and the card title blocks readable', () => {
    expect(css).toMatch(/@media \(max-width: 64rem\)[\s\S]*\.grow-note \{ position: static; grid-column: 1 \/ -1;/)
    expect(css).toContain('.wrap.has-growth table.rev { background: var(--paper); }')
    expect(css).toMatch(/\.card \.tag \{ flex: 1; grid-template-rows: 1fr auto; \}/)
  })

  it('clears the whole loop on a click, not a piece of it (Gil, 15 Dec 2026)', () => {
    expect(growth).toContain('pending.removes.add(hit)')
    expect(growth).toMatch(/strands\.splice\(i, 1\)\s*owner\.splice\(i, 1\)\s*fade\(paths\.splice\(i, 1\)\[0\]\)/)
    expect(growth).not.toMatch(/cutAt|pending\.cuts/)
  })

  it('draws growing lines at 18 % and fades the corner key plan over cards', () => {
    expect(css).toContain('.grow-field path { stroke-opacity: 0.18; }')
    expect(css).toContain('html.kp-over .kp-corner { opacity: 0; visibility: hidden;')
    const main = readFileSync(join(root, 'src/client/main.ts'), 'utf8')
    expect(main).toContain("document.querySelectorAll('main .card, main .hero-plate')")
    expect(main).toMatch(/r\.left < c\.right && r\.right > c\.left && r\.top < c\.bottom && r\.bottom > c\.top/)
    expect(main).toContain("document.documentElement.classList.toggle('kp-over', hit)")
    expect(main).toContain("new MutationObserver(queue).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })")
  })

  it('draws the lines thin and lets the cursor’s field swell them on a canvas under the words (15 Dec 2026)', () => {
    expect(css).toContain('stroke-width: var(--grow-w, 1);')
    expect(css).toContain('.grow-lens { position: fixed; left: 0; top: 0; z-index: -1; pointer-events: none; }')
    expect(css).toMatch(/\.grow-field, \.grow-lens, \.grow-note \{ display: none; \}/) // not in print
    expect(growth).toContain('const lens = reduced ? null : startLens(main, svg, () => strands, () => frames)')
    expect(growth).toContain('lens?.point(pointer)')
    expect(growth).toContain('lens?.ripple(e.clientX, e.clientY)')
    const lens = readFileSync(join(root, 'src/client/lens.ts'), 'utf8')
    expect(lens).toContain('svg.after(canvas)')
    expect(lens).toContain('const h = swell(f.sample((x1 + x2) / 2, (y1 + y2) / 2), settings.soft)')
    expect(lens).toContain("main.style.setProperty('--grow-w', String(settings.base))")
  })

  it('keeps hovering smooth: redraws only lines that moved, in whole tenths, and never reads the layout per move (15 Dec 2026)', () => {
    expect(growth).toContain('} else if (!all && !force.has(i) && !moved(drawn.get(p), s.points)) return')
    expect(growth).not.toContain('redrawAll')
    expect(growth).toContain("group.setAttribute('transform', `scale(${String(1 / PATH_SCALE)})`)")
    expect(css).toContain('.grow-field path { fill: none; stroke: var(--red); stroke-width: var(--grow-w, 1); vector-effect: non-scaling-stroke;')
    expect(growth).toContain('brush = [pointer[0] - (paperAt.left - sx), pointer[1] - (paperAt.top - sy)]')
    const lens = readFileSync(join(root, 'src/client/lens.ts'), 'utf8')
    expect(lens).toContain('if (now - geo.at > 1000) measure(now)')
    expect(lens).toContain('if (next !== sig) {')
    expect(lens).toContain('if (box) ctx.clearRect(box[0], box[1], box[2] - box[0], box[3] - box[1])')
    expect(lens).toContain('if (s.points.length !== builtLens[si]) {')
  })

  it('keeps the hero in two columns on a tablet, and the lead title opens its sheet', () => {
    expect(css).toMatch(/@media \(min-width: 40\.0625rem\) and \(max-width: 64rem\) \{\s*\.hero \{ grid-template-columns: repeat\(12, minmax\(0, 1fr\)\); \}\s*\.hero-copy \{ grid-column: 1 \/ 7; \}\s*\.hero-plate \{ grid-column: 7 \/ 13;/)
    expect(pages).toContain('<a className="title" href={`/work/${lead.slug}/`}>')
  })
})

describe('previews and the detail callout (Gil, 15 Dec 2026)', () => {
  const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
  const detail = readFileSync(join(root, 'src/client/detail.ts'), 'utf8')
  const loops = readFileSync(join(root, 'src/client/cardvideos.ts'), 'utf8')

  it('keeps the detail callout off until Magnify turns it on, for every picture at once', () => {
    expect(detail).toContain('let on = detailsOn(stored, location.hash)')
    expect(detail).toContain("p.plate.classList.toggle('can-zoom', on && Boolean(m.k))")
    expect(detail).toContain('if (!on || !m.k) return')
    expect(detail).toContain("if (e.pointerType === 'touch' || !on) return")
    expect(detail).toContain("p.button?.addEventListener('click', toggle)")
    expect(detail).toContain("localStorage.setItem(DETAILS_KEY, on ? 'on' : 'off')")
    expect(css).toContain('.magnify-button[aria-pressed="true"] { background: var(--ink); color: var(--paper); }')
    // a touch screen keeps :hover on the last button tapped: the buttons' hover looks only where a pointer hovers
    expect(css).toContain('@media (hover: hover) { .full-button:hover, .magnify-button:hover, .loop-toggle:hover { background: var(--ink); color: var(--paper); } }')
    expect(css).not.toMatch(/^\.(full-button|magnify-button|loop-toggle):hover/m)
    // where a picture can't be magnified on this screen the button is left out, not greyed out with a reason a touch
    // screen never shows (QA, 15 Dec 2026)
    expect(detail).toContain('p.button.hidden = !m.k')
    expect(detail).not.toContain('disabled')
    expect(css).toContain('.magnify-button[hidden] { display: none; }')
    // the button comes from the script, so a page without scripts shows no button that does nothing
    expect(live.some((p) => p.html.includes('magnify-button'))).toBe(false)
  })

  it('lays a card’s loop over its picture, fetched only on screen, with a Pause that holds every loop', () => {
    const home = live.find((p) => p.path === '/')?.html ?? ''
    const markup = /<div class="plate mat-[a-z]+ has-loop"><img [^>]+><video class="card-video" data-src="[^"]+\.mp4"[^>]*>/.exec(home)?.[0] ?? ''
    expect(markup, 'a card with a loop on the home page').not.toBe('')
    expect(markup).toContain('preload="none"')
    expect(markup).toContain('aria-hidden="true"')
    expect(/<video [^>]*>/.exec(markup)?.[0]).not.toMatch(/ src="/)
    expect(loops).toContain('if (!plan.autoplay) return')
    expect(loops).toContain('{ threshold: 0.5 }')
    expect(loops).toContain("v.addEventListener('playing', () => plate.classList.add('is-playing'))")
    expect(loops).toContain("localStorage.setItem(KEY, held ? 'paused' : 'playing')")
    expect(css).toContain('.card .plate.is-playing .card-video { opacity: 1; }')
    expect(css).toMatch(/\.card-video, \.loop-toggle, \.detail-layer, \.plate-tb,/)
  })
})

describe('Sound and Flock in the title block (Gil’s pick 2, 17 Dec 2026)', () => {
  const css = readFileSync(join(root, 'src/styles/site.css'), 'utf8')
  /** the body of the media block that holds `marker` */
  const block = (query: string, marker: string) => {
    let at = css.indexOf(`@media (${query}) {`)
    while (at >= 0) {
      const end = css.indexOf('\n}\n', at)
      const body = css.slice(at, end)
      if (body.includes(marker)) return { body, at }
      at = css.indexOf(`@media (${query}) {`, end)
    }
    return { body: '', at: -1 }
  }
  it('makes them a ruled column beside the name on phones, its rules running to the frame', () => {
    const { body } = block('max-width: 40rem', '.tb-head > .tb-tools {')
    expect(body).toContain('.tb-head:has(> .tb-tools) { grid-template-columns: minmax(0, 1fr) auto; }')
    expect(body).toContain('.tb-head > .tb-tools { position: static; grid-column: 2; grid-row: 1; display: grid; grid-auto-rows: 1fr;')
    expect(body).toContain('border-left: var(--rule) solid var(--line); margin-right: calc(-1 * var(--margin)); }') // to the frame
    expect(body).toContain('.tb-head > .tb-tools > .has-tip + .has-tip { border-top: var(--rule) solid var(--line); }')
    expect(body).toContain('padding: 0 var(--margin) 0 var(--space-xs); }') // the word keeps clear of the frame
    expect(body).toContain('.tb-head nav { justify-content: space-between; padding: 0 var(--margin); margin: 0 calc(-1 * var(--margin));') // the rule over the nav, frame to frame
    expect(body).not.toContain('padding-right: 5rem') // the old float's room
  })
  it('keeps the five links on one line at 320 px, with icon fields a finger wide, after the 40rem block', () => {
    const phones = block('max-width: 40rem', '.tb-head > .tb-tools {'), narrow = block('max-width: 22.5rem', '.sheet { --zone: 16px; }')
    expect(narrow.at).toBeGreaterThan(phones.at)
    expect(narrow.body).toContain('.tb-head nav { gap: 0 0.25rem; }')
    expect(narrow.body).toContain('min-width: var(--target); }')
  })
  it('stacks them under the name as a row of two fields when the text is very large', () => {
    const { body } = block('max-width: 19.9rem', '.tb-head > .tb-tools {')
    expect(body).toContain('.tb-head:has(> .tb-tools) { grid-template-columns: minmax(0, 1fr); }')
    expect(body).toContain('grid-auto-flow: column; grid-auto-columns: 1fr;')
    expect(block('max-width: 19.9rem', '.tb-head > .tb-tools {').at).toBeGreaterThan(block('max-width: 40rem', '.tb-head > .tb-tools {').at)
  })
  it('ends Flock’s word on the nav’s right edge on wide screens', () => {
    expect(css).toContain('.tb-head > .tb-tools { position: absolute; top: var(--space-2xs); right: calc(var(--margin) - var(--space-2xs) - var(--rule));')
  })
})

describe('the four reviews of 26 Dec 2026', () => {
  const read = (f: string) => readFileSync(join(root, f), 'utf8')
  const css = read('src/styles/site.css')
  /** Every rule inside the media blocks with this query, joined. */
  const inside = (query: string) => {
    let out = ''
    for (let at = css.indexOf(`@media ${query} {`); at >= 0; at = css.indexOf(`@media ${query} {`, at + 1)) {
      let depth = 0, end = css.indexOf('{', at)
      for (; end < css.length; end++) {
        if (css[end] === '{') depth++
        else if (css[end] === '}' && --depth === 0) break
      }
      out += css.slice(at, end)
    }
    return out
  }

  it('gives Sound and Flock a column of their own on tablets, so they never lie over the menu', () => {
    const tablets = inside('(min-width: 40.0625rem) and (max-width: 64rem)')
    expect(tablets).toContain('.tb-head > .tb-tools { position: static; grid-column: 3; grid-row: 1;')
    expect(tablets).toContain('.tb-head:has(> .tb-tools) > nav { grid-column: 2; grid-row: 1;')
    expect(inside('(min-width: 40.0625rem) and (max-width: 56rem)')).toContain('.tb-head:has(> .tb-tools) > nav { grid-column: 1 / -1; grid-row: 2;')
    expect(inside('(pointer: coarse) and (min-width: 64.0625rem)')).toContain('padding-top: calc(var(--target) + var(--space-2xs) + 2px);')
  })

  it('shows a tooltip on hover only where a pointer can hover, so none stays up after a tap', () => {
    const hover = inside('(hover: hover)')
    expect(hover).toContain('.has-tip:hover .tip {')
    expect(hover).toContain('.kp-nav:has(a[data-g="home"]:hover) .tip[data-g="home"],')
    const elsewhere = css.split(hover.length ? '@media (hover: hover) {' : '\0')[0] ?? ''
    expect(elsewhere).not.toMatch(/\.has-tip:hover \.tip|a\[data-g="home"\]:hover\) \.tip/)
    expect(css.match(/\.has-tip:hover \.tip/g)).toHaveLength(1)
    expect(css.match(/a\[data-g="home"\]:hover\) \.tip/g)).toHaveLength(1)
  })

  it('closes a full-size picture with Back and stays on the page', () => {
    const full = read('src/client/fullview.ts')
    expect(full).toContain("history.pushState({ [STEP]: true }, '')")
    expect(full).toMatch(/addEventListener\('popstate', \(\) => \{\s*if \(!onStep\(\)\) dialog\?\.close\(\)/)
    expect(full).toContain('if (onStep()) history.back()') // Esc and Close take the step away again
  })

  it('makes a page brought back by Back follow the Sound and Flock choice made since', () => {
    expect(read('src/client/soundcontrol.ts')).toContain("addEventListener('pageshow', (e) => { if (e.persisted) follow() })")
    expect(read('src/client/flockcontrol.ts')).toContain("addEventListener('pageshow', (e) => { if (e.persisted && kept() !== out) toggle(lastAt(), false) })")
  })

  it('lets a press on Flock or F while the page loads decide, not the flock kept from the last page', () => {
    const flock = read('src/client/flockcontrol.ts')
    expect(flock).toContain('if (!chosen && !out) toggle(from, false)')
    expect(flock.match(/chosen = true/g)).toHaveLength(2) // the button and the key
  })

  it('says so when the sound or the flock doesn’t load, and turns Sound off', () => {
    const sound = read('src/client/soundcontrol.ts')
    expect(sound).toMatch(/sound\.on = false\s*if \(!on\) return\s*show\(false, true\)\s*tip\.textContent = said\.textContent = TIP_FAIL/)
    expect(read('src/client/flockcontrol.ts')).toContain('.catch(() => { tip.textContent = said.textContent = TIP_FAIL })')
  })

  it('leaves the home page’s finished growth alone when you scroll, and clears selected words on a click', () => {
    const growth = read('src/client/growth.ts')
    expect(growth).toContain('} else if (!document.hidden && !running && !full) play()')
    expect(growth.match(/stopSent = full = true/g)).toHaveLength(2) // both ways it ends
    expect(growth).toMatch(/settleFrom = null \/\/ room to grow again\s*full = false/)
    expect(growth).toContain('getSelection()?.removeAllRanges()')
  })

  it('fades the corner key plan over a paragraph as over a card', () => {
    const main = read('src/client/main.ts')
    expect(main).toContain("document.querySelectorAll('main :is(p, li, h1, h2, h3, td, th, dt, dd, figcaption)')")
    expect(main).toContain('|| words.some(wordsUnder))')
  })

  it('keeps the room of the 3D buttons while the model loads', () => {
    expect(css).toContain('html.js .model .model-controls[hidden] { display: flex !important; visibility: hidden; }')
    expect(css.indexOf('html.js .model .model-controls[hidden]')).toBeGreaterThan(css.indexOf('.model [hidden] { display: none !important; }'))
  })

  it('prints a sheet’s headings at the sheet’s own lettering sizes', () => {
    const print = css.slice(css.indexOf('@media print'))
    expect(print).toContain('.sheet-view > .sheet-body .prose h2 { font-size: var(--h-3-5); line-height: var(--lh-3-5);')
    expect(print).toContain('.sheet-view > .page-head { grid-column: 1 / -1; max-width: none; }') // so no plate runs over the page's end
  })

  it('keeps a sheet number written as a link on one line', () => {
    const html = renderMarkdown('My thesis ([M-107](/work/x/)) and [the M-107 film](/work/x/).', { dir: root, url: '/x', file: 'x.md' })
    expect(html).toContain('(<a class="no-link" href="/work/x/">M-107</a>)')
    expect(html).toContain('<a href="/work/x/">the M-107 film</a>') // a longer link may still wrap
    expect(css).toContain('.no-link { white-space: nowrap; }')
  })
})
