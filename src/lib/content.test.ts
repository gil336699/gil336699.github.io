import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadContent, revisedDate } from './content'
import { parseFrontmatter } from './frontmatter'
import { MAX_IMAGE_BYTES } from './images'
import { glb } from './models.fixture'
import { mp4 } from './videos.fixture'
import { linkSheetNumbers, renderMarkdown } from './markdown'

// A 1 x 1 PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

let root: string

function file(path: string, text: string | Buffer) {
  const full = join(root, path)
  mkdirSync(join(full, '..'), { recursive: true })
  writeFileSync(full, text)
}

function work(slug: string, head: string, body = 'Text.') {
  file(`work/${slug}/pic.png`, PNG)
  file(`work/${slug}/index.md`, `---\n${head}\n---\n${body}\n`)
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'site-'))
  file('site.yaml', 'name: Test\ntagline: T\nheroTitle: H\nheroText: Hello\nurl: https://example.org/\nlinks: []\n')
  file('pages/about.md', '---\nsheet: A-800\ntitle: About\n---\nAbout me.\n')
  file('pages/contact.md', '---\nsheet: A-900\ntitle: Contact\n---\nWrite.\n')
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

const head = (sheet: string, extra = '') =>
  `sheet: ${sheet}\ntitle: A work\nfield: medical\nkind: Figure\nimage: ./pic.png\nalt: A picture\nsummary: One line${extra}`

describe('loading content', () => {
  it('reads the About page’s portrait with its size, and asks for a description (Gil, 16 Dec 2026)', () => {
    file('pages/me.png', PNG)
    file('pages/about.md', '---\nsheet: A-800\ntitle: About\nportrait: ./me.png\nportraitAlt: Gil smiling\n---\nAbout me.\n')
    expect(loadContent(root).pages.about.portrait).toEqual({ src: '/content/pages/me.png', alt: 'Gil smiling', width: 1, height: 1 })
    file('pages/about.md', '---\nsheet: A-800\ntitle: About\nportrait: ./me.png\n---\nAbout me.\n')
    expect(() => loadContent(root)).toThrow('content/pages/about.md: the portrait ./me.png needs a description in portraitAlt')
    file('pages/about.md', '---\nsheet: A-800\ntitle: About\n---\nAbout me.\n')
    expect(loadContent(root).pages.about.portrait).toBeUndefined()
  })

  it('reads a sheet’s videos in order, and names a list written wrong', () => {
    work('a', head('M-101', '\nvideos:\n  - file: ./cut.mp4\n    poster: ./pic.png\n    title: Coronal cut\n    alt: A brain cut front to back'))
    file('work/a/cut.mp4', mp4({ seconds: 13.2 }))
    const [w] = loadContent(root).works
    expect(w?.videos.map((v) => [v.title, v.seconds, v.src])).toEqual([['Coronal cut', 13.2, '/content/work/a/cut.mp4']])

    work('a', head('M-101', '\nvideos: ./cut.mp4'))
    expect(() => loadContent(root)).toThrow('content/work/a/index.md: "videos" should be a list, each item starting with "- "')
    work('a', head('M-101', '\nvideos:\n  - file: ./cut.mp4\n    poster: ./pic.png\n    alt: A brain'))
    expect(() => loadContent(root)).toThrow('content/work/a/index.md videos #1: "title" is missing or empty')
  })

  it('takes "row: true" only on a sheet with a 3D model', () => {
    work('a', head('M-101', '\nrow: true'))
    expect(() => loadContent(root)).toThrow('content/work/a/index.md: "row: true" puts the picture beside the 3D model, so it needs a model')
  })

  it('takes a video marked "top: true" out of the row, to play in the picture’s place, and allows only one', () => {
    const cut = '\n  - file: ./cut.mp4\n    poster: ./pic.png\n    title: Coronal cut\n    alt: A brain cut front to back'
    const turn = '\n  - file: ./turn.mp4\n    poster: ./pic.png\n    title: Turntable\n    alt: A brain turning'
    file('work/a/cut.mp4', mp4({ seconds: 13.2 }))
    file('work/a/turn.mp4', mp4({ seconds: 16.6 }))
    work('a', head('M-101', `\nvideos:${cut}\n    top: true${turn}`))
    const [w] = loadContent(root).works
    expect(w?.topVideo?.title).toBe('Coronal cut')
    expect(w?.videos.map((v) => v.title)).toEqual(['Turntable'])
    work('a', head('M-101', `\nvideos:${cut}${turn}`))
    expect(loadContent(root).works[0]?.topVideo).toBeUndefined()
    work('a', head('M-101', `\nvideos:${cut}\n    top: true${turn}\n    top: true`))
    expect(() => loadContent(root)).toThrow('content/work/a/index.md: only one video can have "top: true"')
    work('a', head('M-101', `\nvideos:${cut}\n    top: yes`))
    expect(() => loadContent(root)).toThrow('content/work/a/index.md videos #1: "top" should be true or false')
  })

  it('keeps the old number of a sheet that moved series taken, with no second address (Gil, 16 Dec 2026: "M-128 belong to fun")', () => {
    work('a', head('F-401', '\nformerly:\n  - sheet: M-128\n  - slug: old-study\n    sheet: M-129').replace('field: medical', 'field: fun'))
    const [w] = loadContent(root).works
    expect(w?.formerly).toEqual([{ slug: undefined, sheet: 'M-128' }, { slug: 'old-study', sheet: 'M-129' }])
    work('b', head('M-128'))
    expect(() => loadContent(root)).toThrow(/sheet M-128 is already used by content\/work\/b\/index.md/)
  })

  it('shows a card picture, a card loop or the sheet’s card video on the card, each with what it shows (15 Dec 2026)', () => {
    const cut = '\n  - file: ./cut.mp4\n    poster: ./pic.png\n    title: Coronal cut\n    alt: A brain cut front to back'
    file('work/a/cut.mp4', mp4({ seconds: 13.2 }))
    file('work/a/loop.mp4', mp4({ seconds: 8 }))
    file('work/a/close.png', PNG)
    work('a', head('M-101'))
    let [w] = loadContent(root).works
    expect([w?.card.src, w?.cardVideo]).toEqual(['/content/work/a/pic.png', undefined])
    work('a', head('M-101', '\ncard: ./close.png\ncardAlt: A close-up of the cut'))
    ;[w] = loadContent(root).works
    expect([w?.card.src, w?.card.alt, w?.image.src]).toEqual(['/content/work/a/close.png', 'A close-up of the cut', '/content/work/a/pic.png'])
    work('a', head('M-101', '\ncard: ./close.png'))
    expect(() => loadContent(root)).toThrow('content/work/a/index.md: "card: ./close.png" needs a "cardAlt:" that says what the card shows')
    work('a', head('M-101', '\ncardLoop: ./loop.mp4\ncardPoster: ./close.png\ncardAlt: The cut, moving'))
    ;[w] = loadContent(root).works
    expect([w?.cardVideo?.src, w?.card.src, w?.card.alt, w?.videos.length]).toEqual(['/content/work/a/loop.mp4', '/content/work/a/close.png', 'The cut, moving', 0])
    work('a', head('M-101', `\nvideos:${cut.replace('./pic.png', './close.png')}\n    card: true`))
    ;[w] = loadContent(root).works
    // the card shows the video's poster under the loop, so the two line up
    expect([w?.cardVideo?.title, w?.card.src, w?.videos.map((v) => v.title)]).toEqual(['Coronal cut', '/content/work/a/close.png', ['Coronal cut']])
    work('a', head('M-101', `\nvideos:${cut}\n    card: true${cut}\n    card: true`))
    expect(() => loadContent(root)).toThrow('content/work/a/index.md: only one video can have "card: true"')
    work('a', head('M-101', `\ncard: ./close.png\ncardAlt: A close-up\nvideos:${cut}\n    card: true`))
    expect(() => loadContent(root)).toThrow('both want the card; keep one')
    work('a', head('M-101', '\ncard: ./close.png\ncardLoop: ./loop.mp4\ncardPoster: ./close.png\ncardAlt: Both'))
    expect(() => loadContent(root)).toThrow('a card shows "cardLoop:" or "card:", not both')
  })

  it('reads works with image sizes and sorts them by sheet', () => {
    work('b', head('M-102'))
    work('a', head('M-101'))
    const c = loadContent(root)
    expect(c.works.map((w) => w.sheet)).toEqual(['M-101', 'M-102'])
    expect(c.works[0]?.image).toEqual({ src: '/content/work/a/pic.png', alt: 'A picture', width: 1, height: 1 })
    expect(c.site.url).toBe('https://example.org')
  })

  it('hides draft works from the live site but keeps their numbers reserved', () => {
    work('a', head('M-101', '\ndraft: true'))
    expect(loadContent(root).works).toHaveLength(0)
    expect(loadContent(root, { includeDrafts: true }).works).toHaveLength(1)
    work('b', head('M-101'))
    expect(() => loadContent(root)).toThrow(/already used/)
  })

  it('names the file and field when something is missing', () => {
    work('a', 'sheet: M-101\ntitle: A work\nfield: medical\nimage: ./pic.png\nalt: A picture\nsummary: One line')
    expect(() => loadContent(root)).toThrow('content/work/a/index.md: "kind" is missing or empty')
  })

  it('reads a 3D model beside the sheet, with its size in mm', () => {
    work('a', head('M-101', '\nmodel: ./tray.glb'))
    file('work/a/tray.glb', glb({ asset: { version: '2.0' }, scenes: [{ extras: { sizeMm: [10, 20, 30] } }] }))
    expect(loadContent(root).works[0]?.model).toEqual({ src: '/content/work/a/tray.glb', bytes: expect.any(Number) as number, sizeMm: [10, 20, 30], colours: false, layers: [] })
    work('b', head('M-102'))
    expect(loadContent(root).works[1]?.model).toBeUndefined()
  })

  it('names the sheet when its model is missing', () => {
    work('a', head('M-101', '\nmodel: ./tray.glb'))
    expect(() => loadContent(root)).toThrow("content/work/a/index.md: can't find the model ./tray.glb")
  })

  it('rejects an unknown field', () => {
    work('a', head('M-101').replace('field: medical', 'field: medicine'))
    expect(() => loadContent(root)).toThrow(/"field" should be one of medical, design, fun/)
  })

  it('rejects an image with no description', () => {
    work('a', head('M-101').replace('alt: A picture', 'alt: ""'))
    expect(() => loadContent(root)).toThrow(/"alt" is missing or empty/)
  })

  it('rejects images that are too big', () => {
    work('a', head('M-101'))
    file('work/a/pic.png', Buffer.alloc(MAX_IMAGE_BYTES + 1))
    expect(() => loadContent(root)).toThrow(/is 0\.9 MB, more than 0\.9 MB\. Run "npm run shrink"/)
  })

  it('refuses a photo with GPS location data', () => {
    const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x88, 0x25, 0, 4, 0, 0, 0, 1, 0, 0, 0, 26, 0, 0, 0, 0]
    const photo = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, exif.length + 2, ...exif, 0xff, 0xda, 0, 2])
    work('a', head('M-101').replace('./pic.png', './photo.jpg'))
    file('work/a/photo.jpg', photo)
    expect(() => loadContent(root)).toThrow(/has GPS location data/)
  })

  it('refuses an iPhone HEIC photo and points to the shrink script', () => {
    work('a', head('M-101').replace('./pic.png', './IMG_0001.HEIC'))
    file('work/a/IMG_0001.HEIC', Buffer.alloc(10))
    expect(() => loadContent(root)).toThrow(/IMG_0001\.HEIC is an iPhone HEIC photo.*npm run shrink/)
  })

  it('refuses files that are not web images', () => {
    work('a', head('M-101').replace('./pic.png', './scan.tiff'))
    file('work/a/scan.tiff', Buffer.alloc(10))
    expect(() => loadContent(root)).toThrow(/scan\.tiff isn't a web image/)
  })

  it('rejects folder names that would make odd web addresses', () => {
    work('My Work', head('M-101'))
    expect(() => loadContent(root)).toThrow(/lowercase letters, numbers and hyphens/)
  })

  it('numbers published posts only, so drafts never shift the numbers', () => {
    const post = (slug: string, date: string, draft = false) =>
      file(`journal/${slug}/index.md`, `---\ntitle: ${slug}\ndate: ${date}\ntopic: Notes\nsummary: S${draft ? '\ndraft: true' : ''}\n---\nBody.\n`)
    post('first', '2026-01-01')
    post('draft', '2026-01-02', true)
    post('second', '2026-01-03')
    expect(loadContent(root).posts.map((p) => p.rev)).toEqual(['R-02', 'R-01'])
    expect(loadContent(root, { includeDrafts: true }).posts.map((p) => p.rev)).toEqual(['R-02', 'Draft', 'R-01'])
  })

  it('rejects a date that is not YYYY-MM-DD', () => {
    file('journal/a/index.md', '---\ntitle: A\ndate: 5 Dec 2026\ntopic: Notes\nsummary: S\n---\n')
    expect(() => loadContent(root)).toThrow(/written as YYYY-MM-DD/)
  })

  it('rejects a date that does not exist, instead of moving it to the next month', () => {
    file('journal/a/index.md', '---\ntitle: A\ndate: 2026-02-30\ntopic: Notes\nsummary: S\n---\n')
    expect(() => loadContent(root)).toThrow('content/journal/a/index.md: "date" should be a date')
    file('journal/a/index.md', '---\ntitle: A\ndate: 2028-02-29\ntopic: Notes\nsummary: S\n---\n')
    expect(loadContent(root).posts[0]?.date).toBe('2028-02-29')
  })

  it('names the file and the real line of a YAML mistake', () => {
    work('a', `${head('M-101')}\ntitle: Twice`)
    expect(() => loadContent(root)).toThrow(/^content\/work\/a\/index\.md: the header has a mistake on line 9: Map keys must be unique$/)
    work('a', head('M-101'))
    file('site.yaml', 'name: Test\nname: Again\n')
    expect(() => loadContent(root)).toThrow(/^content\/site\.yaml: the file has a mistake on line 2: Map keys must be unique$/)
  })

  it('gives a picture whose name has spaces a valid address', () => {
    work('a', head('M-101').replace('./pic.png', './my photo.png'))
    file('work/a/my photo.png', PNG)
    expect(loadContent(root).works[0]?.image.src).toBe('/content/work/a/my%20photo.png')
  })

  it('links the sheet numbers in a body to the sheets on the site, but not drafts, itself or inside a link', () => {
    work('a', head('M-101'), 'See sheet M-102, sheet M-103 and [M-102](/x/). This is M-101.')
    work('b', head('M-102'))
    work('c', head('M-103', '\ndraft: true'))
    const html = loadContent(root).works[0]?.html ?? ''
    expect(html).toContain('See sheet <a class="no-link" href="/work/b/">M-102</a>, sheet M-103 and <a class="no-link" href="/x/">M-102</a>. This is M-101.')
    // every series' numbers link, not only the first three
    expect(linkSheetNumbers('After S-501 and T-301.', new Map([['S-501', '/work/d/']]))).toBe('After <a class="no-link" href="/work/d/">S-501</a> and T-301.')
  })
})

describe('headers and Markdown', () => {
  it('needs a header between two --- lines', () => {
    expect(() => parseFrontmatter('title: x', 'a.md')).toThrow(/must start with a header/)
    expect(parseFrontmatter('---\ntitle: x\n---\nBody', 'a.md')).toEqual({ data: { title: 'x' }, body: 'Body' })
  })

  it('turns a captioned image into a figure with its size, outside any paragraph', () => {
    file('journal/p/pic.png', PNG)
    const html = renderMarkdown('![A dot](./pic.png "The caption")', { dir: join(root, 'journal/p'), url: '/content/journal/p', file: 'p.md' })
    expect(html).toContain('<figure class="post-figure"><img src="/content/journal/p/pic.png" alt="A dot" width="1" height="1"')
    expect(html).toContain('<figcaption>The caption</figcaption>')
    expect(html).not.toContain('<p><figure')
  })

  it("gives a picture in a work sheet's text the main picture's title block, with its size and a Full size link", () => {
    file('work/w/pic.png', PNG)
    const ctx = { dir: join(root, 'work/w'), url: '/content/work/w', file: 'w.md' }
    const html = renderMarkdown('![A dot](./pic.png "The caption")', { ...ctx, titleBlocks: true })
    expect(html).toContain('<figure class="post-figure has-tb"><div class="post-pic"><img src="/content/work/w/pic.png"')
    expect(html).toContain('<span class="plate-k">Picture</span><span class="plate-size">1 × 1 px</span>')
    expect(html).toContain('<a class="full-button" href="/content/work/w/pic.png" aria-label="Full size: A dot">Full size</a>')
    expect(html.indexOf('plate-tb')).toBeLessThan(html.indexOf('<figcaption>'))
    // a journal post's pictures stay plain
    expect(renderMarkdown('![A dot](./pic.png)', ctx)).not.toContain('plate-tb')
  })

  it('refuses an image without a description', () => {
    expect(() => renderMarkdown('![](./pic.png)', { dir: root, url: '/x', file: 'p.md' })).toThrow(/needs a description/)
  })

  it('refuses an image outside the post folder', () => {
    expect(() => renderMarkdown('![A](../other/pic.png)', { dir: root, url: '/x', file: 'p.md' })).toThrow(/same folder/)
  })
})

describe('revisedDate', () => {
  it('takes the later of the last content change and the newest post', () => {
    expect(revisedDate('2026-12-14', '2026-12-10')).toBe('2026-12-14')
    expect(revisedDate('2026-12-01', '2026-12-10')).toBe('2026-12-10')
    expect(revisedDate(undefined, '2026-12-10')).toBe('2026-12-10')
    expect(revisedDate('2026-12-14', undefined)).toBe('2026-12-14')
    expect(revisedDate(undefined, undefined)).toBeUndefined()
  })
})
