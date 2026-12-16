// Writes one HTML file per page into dist/, copies the pictures, videos and models those pages use, checks every
// address on every page, and adds sitemap.xml and robots.txt. Runs after the two Vite builds in npm run build.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'

const root = resolve(import.meta.dirname, '..')
const dist = join(root, 'dist')
const ssr = join(root, 'dist-ssr')

const { renderSite, renderParks, fillTemplate, contentFiles, brokenLinks, hasLocation, plateSource, plateSpec, cardSource, cardSpec, ogSource, ogSpec } = await import(pathToFileURL(join(ssr, 'entry-server.js')).href)
const template = readFileSync(join(dist, 'index.html'), 'utf8')
const pages = renderSite(join(root, 'content'))

const written = []
for (const page of pages) {
  const out = page.path === '/404.html' ? join(dist, '404.html') : join(dist, page.path, 'index.html')
  mkdirSync(dirname(out), { recursive: true })
  const html = fillTemplate(template, page)
  writeFileSync(out, html)
  written.push({ path: page.path, html })
}

// Copy only the pictures, videos and models the published pages use, so a draft's files never go live.
// contentFiles stops the build if a page points at a draft's file or at anything else under content/.
// A plate of the packed work index (board V-15) is made here from its picture: a square from the middle, as small
// as the index needs, so the index never fetches the full pictures.
const used = contentFiles(written)
let plates = 0
let cards = 0
let previews = 0
for (const url of used) {
  const source = plateSource(url)
  if (source) {
    const from = join(root, source)
    if (!existsSync(from)) throw new Error(`A page uses ${url}, but there is no picture ${source} to cut it from`)
    if (hasLocation(readFileSync(from))) throw new Error(`${source} has GPS location data, which would show where it was taken`)
    const to = join(dist, url)
    mkdirSync(dirname(to), { recursive: true })
    await sharp(from).resize(plateSpec.size, plateSpec.size, { fit: 'cover' }).webp({ quality: plateSpec.quality }).toFile(to)
    plates++
    continue
  }
  // a card's picture: the whole picture, made smaller, so the work index never fetches the full pictures (QA, 11 Dec)
  const original = cardSource(url)
  if (original) {
    const from = join(root, original)
    if (!existsSync(from)) throw new Error(`A page uses ${url}, but there is no picture ${original} to make it from`)
    if (hasLocation(readFileSync(from))) throw new Error(`${original} has GPS location data, which would show where it was taken`)
    const to = join(dist, url)
    mkdirSync(dirname(to), { recursive: true })
    await sharp(from).resize({ width: cardSpec.width, withoutEnlargement: true }).webp({ quality: cardSpec.quality }).toFile(to)
    cards++
    continue
  }
  // a page's picture for shared links: a JPEG on white at most 1,200 px wide, which every app can show (QA, 15 Dec)
  const shared = ogSource(url)
  if (shared) {
    const from = join(root, shared)
    if (!existsSync(from)) throw new Error(`A page shares ${url}, but there is no picture ${shared} to make it from`)
    if (hasLocation(readFileSync(from))) throw new Error(`${shared} has GPS location data, which would show where it was taken`)
    const to = join(dist, url)
    mkdirSync(dirname(to), { recursive: true })
    await sharp(from).resize({ width: ogSpec.width, withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: ogSpec.quality, mozjpeg: true }).toFile(to)
    previews++
    continue
  }
  const from = join(root, url)
  if (!existsSync(from)) throw new Error(`A page uses ${url}, but there is no such file`)
  // Pictures in the Markdown are checked as they are read; this also catches one written as raw HTML.
  if (hasLocation(readFileSync(from))) throw new Error(`${url} has GPS location data, which would show where it was taken`)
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

const urls = pages.filter((p) => p.path !== '/404.html' && !p.redirect).map((p) => `  <url><loc>${p.url}</loc></url>`)
const siteUrl = pages[0].url.replace(/\/$/, '')
writeFileSync(
  join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
)
writeFileSync(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`)
rmSync(ssr, { recursive: true, force: true })

// Every address on every page must lead to a file in dist/: a link to a draft or a misspelt picture stops the build.
const isFile = (p) => existsSync(p) && statSync(p).isFile()
const broken = brokenLinks(written, (path) => isFile(join(dist, path)) || isFile(join(dist, path, 'index.html')))
if (broken.length) throw new Error(`These addresses lead nowhere on the built site:\n  ${broken.join('\n  ')}`)

console.log(`Prerendered ${pages.length} pages and ${parks.length} parks, copied ${used.size - plates - cards - previews} pictures, videos and models, made ${plates} plates and ${cards} card pictures for the work index and ${previews} pictures for shared links, and checked every link.`)
