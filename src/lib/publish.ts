// Checks what the build publishes, after every page is rendered:
// - which files under content/ the pages use, so only those are copied (never a draft's files, never a Markdown file);
// - that every link and picture address in every page leads to a file in dist/.
// Mistakes stop the build with a message naming the page and the address.

/** The kinds of file a page may load from content/: pictures, videos and 3D models. */
const ASSET = /\.(jpe?g|png|webp|gif|avif|svg|mp4|glb)$/i

function unescape(s: string): string {
  return s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
}

/**
 * Every address in an attribute that loads or links something: src, href, poster and srcset, data-* values
 * written as paths (the 3D viewer reads its model from one), and the page's picture for shared links. That one is
 * written with the site's address in front, so only its path is kept: the build then makes it and checks it, as for
 * any picture (link previews pointed at files the build never copied, QA 15 Dec 2026).
 */
export function addresses(html: string): string[] {
  const out: string[] = []
  for (const m of html.matchAll(/<meta property="og:image" content="([^"]*)"/g)) {
    const value = unescape(m[1] ?? '')
    out.push(/^https?:\/\//.test(value) ? new URL(value).pathname : value)
  }
  for (const m of html.matchAll(/\s(src|href|poster|srcset|data-[a-z-]+)="([^"]*)"/g)) {
    const value = unescape(m[2] ?? '')
    if (m[1] === 'srcset') for (const part of value.split(',')) out.push(part.trim().split(/\s+/)[0] ?? '')
    else if (!m[1]?.startsWith('data-') || /^\.{0,2}\//.test(value)) out.push(value)
  }
  return out.filter(Boolean)
}

/**
 * The content/ folders published pages may use files from: /work/x/ uses /content/work/x/. Tools have no drafts and
 * no page of their own (their cards link to the apps), so all of /content/tools/ is published.
 */
export function publishedFolders(pagePaths: readonly string[]): Set<string> {
  const folders = new Set(['/content/pages/', '/content/tools/'])
  for (const p of pagePaths) {
    const m = /^\/(work|tools|journal)\/([a-z0-9-]+)\/$/.exec(p)
    if (m) folders.add(`/content/${m[1] ?? ''}/${m[2] ?? ''}/`)
  }
  return folders
}

/**
 * The files under content/ that the pages use, as decoded paths such as /content/work/x/my photo.jpg.
 * Throws when a page uses a content file of a draft or a missing folder, or one that isn't a picture, video or model.
 */
export function contentFiles(pages: readonly { path: string; html: string }[]): Set<string> {
  const folders = publishedFolders(pages.map((p) => p.path))
  const used = new Set<string>()
  for (const page of pages) {
    for (const a of addresses(page.html)) {
      if (!a.startsWith('/content/')) continue
      const path = decodeURI(a.split(/[?#]/)[0] ?? a)
      const folder = path.slice(0, path.lastIndexOf('/') + 1)
      if (![...folders].some((f) => folder.startsWith(f))) {
        throw new Error(`${page.path}: links to ${path}, which belongs to a draft or to no published page`)
      }
      if (!ASSET.test(path)) {
        throw new Error(`${page.path}: links to ${path}. Pages can show pictures, videos and 3D models from content/, not other files`)
      }
      used.add(path)
    }
  }
  return used
}

/**
 * Addresses on the pages that lead nowhere in the built site. `exists` answers for a path inside dist/
 * (a file, or a folder with an index.html). Addresses to other sites are not checked here.
 */
export function brokenLinks(
  pages: readonly { path: string; html: string }[],
  exists: (path: string) => boolean,
): string[] {
  const broken: string[] = []
  for (const page of pages) {
    const base = new URL(page.path === '/404.html' ? '/' : page.path, 'https://site.invalid')
    for (const a of addresses(page.html)) {
      if (/^(?:[a-z]+:|\/\/|#)/i.test(a)) continue
      const url = new URL(a, base)
      const path = decodeURI(url.pathname)
      if (!exists(path)) broken.push(`${page.path}: ${a}`)
    }
  }
  return broken
}
