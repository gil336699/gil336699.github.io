// Writes one HTML file per page into dist/, copies the images those pages use,
// and adds sitemap.xml and robots.txt. Runs after the two Vite builds in npm run build.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '..')
const dist = join(root, 'dist')
const ssr = join(root, 'dist-ssr')

const { renderSite, renderParks, fillTemplate } = await import(pathToFileURL(join(ssr, 'entry-server.js')).href)
const template = readFileSync(join(dist, 'index.html'), 'utf8')
const pages = renderSite(join(root, 'content'))

const used = new Set()
for (const page of pages) {
  const out = page.path === '/404.html' ? join(dist, '404.html') : join(dist, page.path, 'index.html')
  mkdirSync(dirname(out), { recursive: true })
  const html = fillTemplate(template, page)
  writeFileSync(out, html)
  // Copy only the images a published page links to, so drafts' photos never go live.
  for (const m of html.matchAll(/\/content\/[^"'\s)]+/g)) used.add(decodeURI(m[0]))
}

for (const url of used) {
  const from = join(root, url)
  const to = join(dist, url)
  mkdirSync(dirname(to), { recursive: true })
  copyFileSync(from, to)
}

// the parks the key plan swaps in on a reload or a new visit
const parks = renderParks()
for (const park of parks) {
  const out = join(dist, park.path)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, park.body)
}

const urls = pages.filter((p) => p.path !== '/404.html').map((p) => `  <url><loc>${p.url}</loc></url>`)
const siteUrl = pages[0].url.replace(/\/$/, '')
writeFileSync(
  join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
)
writeFileSync(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`)
rmSync(ssr, { recursive: true, force: true })

console.log(`Prerendered ${pages.length} pages and ${parks.length} parks, and copied ${used.size} images.`)
