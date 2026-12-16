// The list of every page on the site, with its address, sheet number and title.
// The build turns each one into a plain HTML file, so the site needs no JavaScript to read.
import type { ReactElement } from 'react'
import { Layout, type NavKey } from './components/Layout'
import type { Content } from './lib/content'
import { SERIES } from './lib/sheets'
import {
  AboutPage, ContactPage, HomePage, JournalPage, MovedPage, NotFoundPage, PostPage, ToolsPage, WorkIndexPage, WorkPage,
} from './pages/pages'

export interface Route {
  /** Address such as /work/medical/. The 404 page uses /404.html. */
  path: string
  title: string
  description: string
  /** Picture for link previews in messages and social posts. */
  image?: string
  /** For an old address: the address the page sends the visitor on to. It stays out of the sitemap and search. */
  redirect?: string
  element: ReactElement
}

export function buildRoutes(c: Content): Route[] {
  const revised = c.revised ?? c.posts[0]?.date
  const page = (path: string, sheet: string, sheetTitle: string, nav: NavKey, title: string, description: string,
    body: ReactElement, image?: string, plan?: string): Route => ({
    path,
    title: title === c.site.name ? title : `${title} | ${c.site.name}`,
    description,
    image,
    element: (
      <Layout site={c.site} sheet={sheet} plan={plan} sheetTitle={sheetTitle} pageTitle={title} address={`${c.site.url}${path === '/404.html' ? '/' : path}`}
        nav={nav} revised={revised}>
        {body}
      </Layout>
    ),
  })
  const lead = c.works.find((w) => w.lead) ?? c.works[0]
  // Every page shows a picture when its link is shared (QA, 11 Dec 2026: 14 pages had none). A series page uses its
  // first featured sheet, a post its first photo (previews don't show SVG diagrams), and the rest the home page's.
  const series = (f: string) => (c.works.find((w) => w.field === f && w.featured) ?? c.works.find((w) => w.field === f) ?? lead)?.card.src
  const photo = (html: string) => [...html.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]).find((src) => src && !/\.svg$/i.test(src))

  const routes: Route[] = [
    page('/', 'A-000', 'Index', 'none', c.site.name, c.site.heroText, <HomePage c={c} />, lead?.card.src),
    page('/work/', 'A-100', 'Work', 'work', 'Work', 'Medical illustration, design, fun projects and studio art, one sheet each.',
      <WorkIndexPage c={c} filter="all" />, lead?.card.src),
    ...(['medical', 'design', 'fun', 'studio'] as const).map((f) =>
      page(`/work/${f}/`, `${SERIES[f].letter}-${String(SERIES[f].base)}`, SERIES[f].name, 'work', SERIES[f].name,
        `${SERIES[f].name} sheets by ${c.site.name}.`, <WorkIndexPage c={c} filter={f} />, series(f))),
    ...c.works.map((w) =>
      page(`/work/${w.slug}/`, w.sheet, SERIES[w.field].name, 'work', w.title, w.summary, <WorkPage c={c} w={w} />, w.card.src)),
    page('/tools/', 'T-300', 'Tools', 'tools', 'Tools', 'Free browser apps for drawing, growing and printing.',
      <ToolsPage c={c} />, c.tools[0]?.image.src ?? lead?.card.src),
    page('/journal/', 'R', 'Journal', 'journal', 'Journal', `Journal by ${c.site.name}: notes on drawing, building and printing.`,
      <JournalPage c={c} />, lead?.card.src),
    ...c.posts.map((p) =>
      page(`/journal/${p.slug}/`, p.rev, 'Journal', 'journal', p.title, p.summary, <PostPage c={c} p={p} />, p.cover?.src ?? photo(p.html) ?? lead?.card.src)),
    page('/about/', c.pages.about.sheet, c.pages.about.title, 'about', c.pages.about.title, `About ${c.site.name}.`,
      <AboutPage c={c} />, lead?.card.src),
    page('/contact/', c.pages.contact.sheet, c.pages.contact.title, 'contact', c.pages.contact.title,
      `How to reach ${c.site.name}.`, <ContactPage c={c} />, lead?.card.src),
    page('/404.html', 'X-404', 'Not found', 'none', 'Sheet not found', 'This page is not in the set.', <NotFoundPage />),
    // merged sheets keep their old addresses (review, 12 Dec 2026)
    ...c.works.flatMap((w) => w.formerly.flatMap((f): Route[] => (f.slug ? [{
      ...page(`/work/${f.slug}/`, f.sheet, 'Moved', 'work', `${f.sheet} is now part of ${w.sheet}`, `${f.sheet} joined ${w.sheet}, ${w.title}.`,
        <MovedPage from={f.sheet} to={w} />, w.card.src, w.sheet),
      redirect: `/work/${w.slug}/`,
    }] : []))),
  ]
  const seen = new Set<string>()
  for (const r of routes) {
    if (seen.has(r.path)) throw new Error(`Two pages use the address ${r.path}. Rename one of the folders.`)
    seen.add(r.path)
  }
  return routes
}
