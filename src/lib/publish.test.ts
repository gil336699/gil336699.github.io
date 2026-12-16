import { describe, expect, it } from 'vitest'
import { addresses, brokenLinks, contentFiles } from './publish'
import { cardImage, cardSource, ogOf, ogSource, plateOf, plateSource } from './images'

const page = (path: string, html: string) => ({ path, html })

describe('what the build publishes', () => {
  it('reads addresses from src, href, poster, srcset and path-like data attributes only', () => {
    const html = '<img src="/a.jpg" srcset="/b.jpg 1x, /c.jpg 2x"><video poster="/d.jpg" data-video="/e.mp4" data-g="M"></video><a href="/f/?x=1&amp;y=2">f</a>'
    expect(addresses(html)).toEqual(['/a.jpg', '/b.jpg', '/c.jpg', '/d.jpg', '/e.mp4', '/f/?x=1&y=2'])
  })

  it('copies the files the published pages use, decoding spaces, and ignores paths in text or code', () => {
    const pages = [page('/work/a/', '<img src="/content/work/a/my%20photo.jpg"><code>/content/work/b/x.jpg</code> /content/work/b/y.jpg')]
    expect([...contentFiles(pages)]).toEqual(['/content/work/a/my photo.jpg'])
  })

  it("refuses a draft's files and files that aren't pictures, videos or models", () => {
    expect(() => contentFiles([page('/work/a/', '<img src="/content/work/draft/x.jpg">')])).toThrow(/belongs to a draft/)
    expect(() => contentFiles([page('/work/a/', '<a href="/content/work/a/index.md">notes</a>')])).toThrow(/not other files/)
    expect([...contentFiles([page('/', '<img src="/content/tools/t/screen.jpg">')])]).toEqual(['/content/tools/t/screen.jpg'])
  })

  it('finds links that lead nowhere, relative ones included, and leaves other sites alone', () => {
    const files = new Set(['/work/a/index.html', '/content/work/a/x.jpg'])
    const exists = (p: string) => files.has(p) || files.has(`${p}index.html`)
    const html = '<a href="/work/a/">a</a><a href="/work/draft/">d</a><img src="./notes.pdf"><img src="/content/work/a/x.jpg"><a href="https://example.org/">e</a><a href="#main">m</a><a href="mailto:x@example.org">x</a>'
    expect(brokenLinks([page('/work/a/', html)], exists)).toEqual(['/work/a/: /work/draft/', '/work/a/: ./notes.pdf'])
  })

  it('publishes the packed index’s plates of published pictures only, and knows which picture each is cut from (board V-15)', () => {
    const plate = plateOf('/content/work/a/seeds.jpg')
    expect(plate).toBe('/content/work/a/seeds.jpg.plate.webp')
    expect(plateSource(plate)).toBe('/content/work/a/seeds.jpg')
    expect(plateSource('/content/work/a/seeds.jpg')).toBeNull()
    expect([...contentFiles([page('/work/', `<img src="${plate}">`), page('/work/a/', '')])]).toEqual([plate])
    expect(() => contentFiles([page('/work/', `<img src="${plateOf('/content/work/draft/x.jpg')}">`)])).toThrow(/belongs to a draft/)
  })

  it('makes and checks the picture for shared links, though the head writes it with the site’s address (QA, 15 Dec 2026)', () => {
    const shared = ogOf('/content/work/a/seeds-card.jpg')
    expect(shared).toBe('/content/work/a/seeds-card.jpg.og.jpg')
    expect(ogSource(shared)).toBe('/content/work/a/seeds-card.jpg')
    expect(ogSource('/content/work/a/seeds-card.jpg')).toBeNull()
    const head = `<meta property="og:image" content="https://gil336699.github.io${shared}">`
    expect(addresses(head)).toEqual([shared])
    // the build makes it, because it is one of the files the page uses
    expect([...contentFiles([page('/work/a/', head)])]).toEqual([shared])
    // and a preview picture missing from dist/ is a broken link, as a missing <img> is
    expect(brokenLinks([page('/work/a/', head)], () => false)).toEqual([`/work/a/: ${shared}`])
    expect(() => contentFiles([page('/work/a/', head.replace('/work/a/', '/work/draft/'))])).toThrow(/belongs to a draft/)
  })

  it('gives a card a copy of its picture at most 800 px wide, and knows which picture it comes from (QA, 11 Dec 2026)', () => {
    const big = { src: '/content/work/a/seeds.jpg', alt: 'Seeds', width: 2400, height: 1800 }
    const card = cardImage(big)
    expect(card).toEqual({ src: '/content/work/a/seeds.jpg.card.webp', alt: 'Seeds', width: 800, height: 600 })
    expect(cardSource(card.src)).toBe(big.src)
    expect(cardSource(big.src)).toBeNull()
    // a picture no wider than a card copy is used as it is
    const small = { ...big, width: 640, height: 480 }
    expect(cardImage(small)).toBe(small)
    expect(() => contentFiles([page('/work/', `<img src="${cardImage({ ...big, src: '/content/work/draft/x.jpg' }).src}">`)])).toThrow(/belongs to a draft/)
  })
})
