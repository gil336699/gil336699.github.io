// Renders every page to HTML. Used by the build (scripts/prerender.mjs) and by npm run dev.
import { renderToStaticMarkup } from 'react-dom/server'
import { loadContent, type LoadOptions } from './lib/content'
import { ogOf } from './lib/images'
import { parkPool } from './park/pool'
import { buildRoutes } from './routes'

export { brokenLinks, contentFiles } from './lib/publish'
export { hasLocation } from './lib/metadata'
export { plateSource, PLATE as plateSpec, cardSource, CARD as cardSpec, ogSource, OG as ogSpec } from './lib/images' // lower case: react-refresh reads a capital as a component

export interface RenderedPage {
  path: string
  /** Full address on the live site, used for the sitemap and link previews. */
  url: string
  title: string
  description: string
  /** Set on an old address: where it sends the visitor. */
  redirect?: string
  head: string
  html: string
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function renderSite(contentRoot: string, options: LoadOptions = {}): RenderedPage[] {
  const content = loadContent(contentRoot, options)
  const base = content.site.url
  return buildRoutes(content).map((r) => {
    const url = `${base}${r.path === '/404.html' ? '/' : r.path}`
    const notFound = r.path === '/404.html'
    if (r.redirect) {
      // An old address: search engines follow the canonical link, browsers the refresh, and the page body has a link.
      const to = `${base}${r.redirect}`
      const head = [
        '<meta name="robots" content="noindex">',
        `<link rel="canonical" href="${esc(to)}">`,
        `<meta http-equiv="refresh" content="0; url=${esc(r.redirect)}">`,
      ].join('\n')
      return { path: r.path, url, title: r.title, description: r.description, redirect: r.redirect, head, html: renderToStaticMarkup(r.element) }
    }
    const head = [
      // The 404 page answers any missing address, so it has no address of its own and stays out of search results.
      notFound ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(url)}">`,
      `<meta property="og:title" content="${esc(r.title)}">`,
      `<meta property="og:description" content="${esc(r.description)}">`,
      notFound ? '' : `<meta property="og:url" content="${esc(url)}">`,
      `<meta property="og:type" content="website">`,
      // a copy made for shared links (1,200 px, on white), not the picture itself: see ogOf
      r.image ? `<meta property="og:image" content="${esc(base + ogOf(r.image))}">` : '',
      `<meta name="twitter:card" content="${r.image ? 'summary_large_image' : 'summary'}">`,
    ].filter(Boolean).join('\n')
    // React adds a preload hint for the lead image at the top of the markup; it belongs in <head>.
    const markup = renderToStaticMarkup(r.element)
    const preloads = markup.match(/<link rel="preload"[^>]*>/g) ?? []
    const html = preloads.reduce((h, l) => h.replace(l, ''), markup)
    return { path: r.path, url, title: r.title, description: r.description, head: [head, ...preloads].join('\n'), html }
  })
}

/** Puts one rendered page into the HTML shell from index.html. */
export function fillTemplate(template: string, page: RenderedPage): string {
  return template
    // Replacer functions, so a "$" in a post is never read as a replace pattern.
    .replace('<!--title-->', () => esc(page.title))
    .replace('<!--description-->', () => esc(page.description))
    .replace('<!--head-->', () => page.head)
    .replace('<!--app-->', () => page.html)
}

/** The parks the key plan swaps between, one file each: /park/0.svg, /park/1.svg ... */
export function renderParks(): { path: string; body: string }[] {
  return parkPool().map((p, i) => ({ path: `/park/${String(i)}.svg`, body: p.svg }))
}
