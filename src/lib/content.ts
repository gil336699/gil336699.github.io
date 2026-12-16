// Reads everything the site shows from the content/ folder: site settings, work sheets, tools,
// journal posts and the About and Contact pages. Each item is one folder with an index.md file.
// Mistakes stop the build with a message that names the file and the field to fix.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { parseFrontmatter, parseYaml } from './frontmatter'
import { readImage, type Img } from './images'
import { readModel, type Model } from './models'
import { readVideo, type Video } from './videos'
import { linkSheetNumbers, renderMarkdown } from './markdown'
import { checkSheets, seriesOf, sheetValue, withRevisions, type Field } from './sheets'

export interface Link {
  label: string
  url: string
}

export interface Site {
  name: string
  tagline: string
  heroTitle: string
  heroText: string
  email: string
  links: Link[]
  url: string
}

export interface Work {
  slug: string
  sheet: string
  title: string
  field: Field
  kind: string
  summary: string
  image: Img
  mat: 'white' | 'black'
  featured: boolean
  /**
   * Where a featured work stands in the home page's "Selected work": "featured: 1" comes first. "featured: true"
   * puts it after the numbered ones, in sheet order (Infinity).
   */
  featuredOrder: number
  lead: boolean
  year?: string
  credit?: string
  /** A short line under the card's title, such as "Published, Science 2025" or "Concept, not used". */
  status?: string
  /** Sheets merged into this one: their old addresses still work and send the visitor here. */
  formerly: Former[]
  /** A 3D model beside the file, made with npm run model, drawn by the viewer under the picture. */
  model?: Model
  /** Silent looping videos, made with npm run video, shown in a row under the picture. */
  videos: Video[]
  /**
   * A video marked "top: true", which plays at the top of the sheet in place of the picture. The picture stays the
   * sheet's card and link preview, and is what a printed sheet shows.
   */
  topVideo?: Video
  /**
   * The picture its card and the work index's plate show (Gil, 15 Dec 2026: "make sure it's well stand alone piece or
   * zoom in. Avoid too zoom out or tiles of work"): "card:" with "cardAlt:", often a close-up cut from the picture;
   * else the video marked "card: true", by its poster; else the sheet's picture.
   */
  card: Img
  /** The video marked "card: true", which plays on a loop on the card while it is on screen. */
  cardVideo?: Video
  /** "row: true": the picture and the 3D model side by side in one row, as a sheet with videos shows them. */
  row: boolean
  /** Shown by npm run dev only, never on the live site. For work that isn't cleared to publish. */
  draft: boolean
  html: string
}

export interface Former {
  /** The old address, which forwards to the sheet. None when the sheet kept its address and only its number changed. */
  slug?: string
  sheet: string
}

export interface Tool {
  slug: string
  sheet: string
  title: string
  summary: string
  url: string
  repo: string
  version: string
  image: Img
  featured: boolean
  html: string
}

export interface Post {
  slug: string
  rev: string
  title: string
  date: string
  topic: string
  summary: string
  cover?: Img
  draft: boolean
  html: string
}

export interface Page {
  slug: string
  sheet: string
  title: string
  /** The grey lead under the title, as on work sheets and journal posts. */
  summary?: string
  /** A photo beside the title (Gil, 16 Dec 2026: "show my professional portrait on the about page"). */
  portrait?: Img
  html: string
}

export interface Content {
  site: Site
  works: Work[]
  tools: Tool[]
  posts: Post[]
  pages: Record<'about' | 'contact', Page>
  /** The date the content last changed (YYYY-MM-DD), shown as "Revised" in every title block. */
  revised?: string
}

const FIELDS: readonly Field[] = ['medical', 'design', 'fun', 'studio']
const DATE = /^\d{4}-\d{2}-\d{2}$/

/** Reads one field from a header and checks its type, naming the file when it's wrong. */
class Header {
  constructor(
    private readonly data: Record<string, unknown>,
    private readonly file: string,
  ) {}

  text(key: string): string {
    const v = this.data[key]
    if (typeof v === 'number') return String(v)
    if (typeof v !== 'string' || !v.trim()) throw new Error(`${this.file}: "${key}" is missing or empty`)
    return v.trim()
  }

  optionalText(key: string): string | undefined {
    const v = this.data[key]
    if (v === undefined || v === null || v === '') return undefined
    if (typeof v !== 'string' && typeof v !== 'number') throw new Error(`${this.file}: "${key}" should be text`)
    return String(v).trim()
  }

  /** "true" or a whole number from 1 up, which sets an order: false and Infinity when the key is missing or true. */
  rank(key: string): { on: boolean; order: number } {
    const v = this.data[key]
    if (v === undefined || v === null || v === false) return { on: false, order: Infinity }
    if (v === true) return { on: true, order: Infinity }
    if (typeof v === 'number' && Number.isInteger(v) && v >= 1) return { on: true, order: v }
    throw new Error(`${this.file}: "${key}" should be true, false or a whole number from 1 up`)
  }

  flag(key: string): boolean {
    const v = this.data[key]
    if (v === undefined || v === null) return false
    if (typeof v !== 'boolean') throw new Error(`${this.file}: "${key}" should be true or false`)
    return v
  }

  oneOf<T extends string>(key: string, options: readonly T[], fallback?: T): T {
    const v = this.data[key] ?? fallback
    if (typeof v !== 'string' || !options.includes(v as T)) {
      throw new Error(`${this.file}: "${key}" should be one of ${options.join(', ')}`)
    }
    return v as T
  }

  /** A list of "name: value" groups, such as a sheet's videos. Each comes back as its own header, named by its place. */
  items(key: string): Header[] {
    const v = this.data[key]
    if (v === undefined || v === null) return []
    if (!Array.isArray(v)) throw new Error(`${this.file}: "${key}" should be a list, each item starting with "- "`)
    return v.map((item: unknown, i) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error(`${this.file}: "${key}" #${String(i + 1)} should be a group of "name: value" lines`)
      }
      return new Header(item as Record<string, unknown>, `${this.file} ${key} #${String(i + 1)}`)
    })
  }

  date(key: string): string {
    const v = this.text(key)
    // The round trip catches dates that don't exist, such as 2026-02-30, which Date would quietly turn into 2 March.
    if (!DATE.test(v) || Number.isNaN(Date.parse(v)) || new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) !== v) {
      throw new Error(`${this.file}: "${key}" should be a date written as YYYY-MM-DD, such as 2026-12-05`)
    }
    return v
  }
}

interface Entry {
  slug: string
  dir: string
  url: string
  file: string
  head: Header
  body: string
}

function entries(root: string, collection: string): Entry[] {
  const base = join(root, collection)
  if (!existsSync(base)) return []
  return readdirSync(base)
    .filter((name) => !name.startsWith('.') && !name.startsWith('_') && statSync(join(base, name)).isDirectory())
    .sort()
    .map((slug) => {
      const dir = join(base, slug)
      const file = `content/${collection}/${slug}/index.md`
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
        throw new Error(`content/${collection}/${slug}: folder names use lowercase letters, numbers and hyphens only`)
      }
      const path = join(dir, 'index.md')
      if (!existsSync(path)) throw new Error(`${file}: missing. Each folder needs an index.md file`)
      const { data, body } = parseFrontmatter(readFileSync(path, 'utf8'), file)
      return { slug, dir, url: `/content/${collection}/${slug}`, file, head: new Header(data, file), body }
    })
}

function html(e: Entry, titleBlocks = false): string {
  return renderMarkdown(e.body, { dir: e.dir, url: e.url, file: e.file, titleBlocks })
}

function image(e: Entry, key: string, altKey: string): Img {
  return readImage(e.head.text(key), e.head.text(altKey), e)
}

function model(e: Entry): Model | undefined {
  const path = e.head.optionalText('model')
  return path ? readModel(path, e) : undefined
}

function row(e: Entry): boolean {
  const on = e.head.flag('row')
  if (on && !e.head.optionalText('model')) throw new Error(`${e.file}: "row: true" puts the picture beside the 3D model, so it needs a model`)
  return on
}

function videos(e: Entry): { videos: Video[]; topVideo?: Video; cardVideo?: Video } {
  const items = e.head.items('videos')
  const read = (v: (typeof items)[number]) =>
    readVideo({ file: v.text('file'), poster: v.text('poster'), title: v.text('title'), alt: v.text('alt') }, e)
  const tops = items.filter((v) => v.flag('top'))
  if (tops.length > 1) throw new Error(`${e.file}: only one video can have "top: true" (it plays at the top of the sheet)`)
  const cards = items.filter((v) => v.flag('card'))
  if (cards.length > 1) throw new Error(`${e.file}: only one video can have "card: true" (it plays on the sheet's card)`)
  const shown = items.map(read)
  const at = (v: (typeof items)[number] | undefined) => (v ? shown[items.indexOf(v)] : undefined)
  return { videos: shown.filter((_, i) => !items[i]?.flag('top')), topVideo: at(tops[0]), cardVideo: at(cards[0]) }
}

/**
 * What the card shows: "cardLoop:" (a loop made for the card, often a close 4:3 cut, with "cardPoster:"), else
 * "card:" (a picture), both with their own "cardAlt:"; else the sheet's video marked "card: true"; else the sheet's
 * picture. A card with a loop shows the loop's poster under it.
 */
function cardOf(e: Entry, picture: Img, sheetVideo: Video | undefined): { card: Img; cardVideo?: Video } {
  const loop = e.head.optionalText('cardLoop')
  const still = e.head.optionalText('card')
  if (!loop && !still) return { card: sheetVideo?.poster ?? picture, cardVideo: sheetVideo }
  const what = loop ? `cardLoop: ${loop}` : `card: ${still ?? ''}`
  const alt = e.head.optionalText('cardAlt')
  if (!alt) throw new Error(`${e.file}: "${what}" needs a "cardAlt:" that says what the card shows`)
  if (loop && still) throw new Error(`${e.file}: a card shows "cardLoop:" or "card:", not both`)
  if (sheetVideo) throw new Error(`${e.file}: "${what}" and a video with "card: true" both want the card; keep one`)
  if (loop) {
    const cardVideo = readVideo({ file: loop, poster: e.head.text('cardPoster'), title: e.head.text('title'), alt }, e)
    return { card: cardVideo.poster, cardVideo }
  }
  return { card: readImage(still ?? '', alt, e) }
}

function loadSite(root: string): Site {
  const file = 'content/site.yaml'
  const raw: unknown = parseYaml(readFileSync(join(root, 'site.yaml'), 'utf8'), file, 0, 'the file')
  if (!raw || typeof raw !== 'object') throw new Error(`${file}: should be a list of "name: value" lines`)
  const head = new Header(raw as Record<string, unknown>, file)
  const rawLinks = (raw as Record<string, unknown>).links ?? []
  if (!Array.isArray(rawLinks)) throw new Error(`${file}: "links" should be a list`)
  const links = rawLinks.map((l: unknown, i): Link => {
    const h = new Header((l ?? {}) as Record<string, unknown>, `${file} links #${String(i + 1)}`)
    return { label: h.text('label'), url: h.text('url') }
  })
  return {
    name: head.text('name'),
    tagline: head.text('tagline'),
    heroTitle: head.text('heroTitle'),
    heroText: head.text('heroText'),
    email: head.optionalText('email') ?? '',
    links,
    url: head.text('url').replace(/\/$/, ''),
  }
}

/** A page's portrait: `portrait` names the photo beside the page file, `portraitAlt` says what it shows. */
function portraitOf(head: Header, root: string, file: string): Img | undefined {
  const path = head.optionalText('portrait')
  if (!path) return undefined
  const alt = head.optionalText('portraitAlt')
  if (!alt) throw new Error(`${file}: the portrait ${path} needs a description in portraitAlt`)
  return readImage(path, alt, { dir: join(root, 'pages'), url: '/content/pages', file })
}

function loadPage(root: string, slug: 'about' | 'contact'): Page {
  const file = `content/pages/${slug}.md`
  const { data, body } = parseFrontmatter(readFileSync(join(root, 'pages', `${slug}.md`), 'utf8'), file)
  const head = new Header(data, file)
  return {
    slug,
    sheet: head.text('sheet'),
    title: head.text('title'),
    summary: head.optionalText('summary'),
    portrait: portraitOf(head, root, file),
    html: renderMarkdown(body, { dir: join(root, 'pages'), url: '/content/pages', file }),
  }
}

export interface LoadOptions {
  /** Show posts and work sheets marked draft: true. On while writing (npm run dev), off for the live site. */
  includeDrafts?: boolean
}

/** The date of the content's last commit, or nothing outside a git checkout. Every rebuild of one commit gets the same
 *  date, so the live files still match the tested build. */
function lastCommitDate(root: string): string | undefined {
  try {
    const d = execFileSync('git', ['-C', root, 'log', '-1', '--format=%cs'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    return DATE.test(d) ? d : undefined
  } catch {
    return undefined
  }
}

/** "Revised" is the later of the content's last commit and the newest journal post (QA 14 Dec 2026: it showed only the
 *  newest post, so a new sheet or a fixed picture never moved it). */
export function revisedDate(commit: string | undefined, newestPost: string | undefined): string | undefined {
  return [commit, newestPost].filter((d): d is string => !!d).sort().at(-1)
}

export function loadContent(root: string, options: LoadOptions = {}): Content {
  const works: Work[] = entries(root, 'work').map((e) => {
    const picture = image(e, 'image', 'alt')
    const moving = videos(e)
    return {
    slug: e.slug,
    sheet: e.head.text('sheet'),
    title: e.head.text('title'),
    field: e.head.oneOf('field', FIELDS),
    kind: e.head.text('kind'),
    summary: e.head.text('summary'),
    image: picture,
    mat: e.head.oneOf('mat', ['white', 'black'] as const, 'white'),
    featured: e.head.rank('featured').on,
    featuredOrder: e.head.rank('featured').order,
    lead: e.head.flag('lead'),
    year: e.head.optionalText('year'),
    credit: e.head.optionalText('credit'),
    status: e.head.optionalText('status'),
    formerly: e.head.items('formerly').map((f) => ({ slug: f.optionalText('slug'), sheet: f.text('sheet') })),
    model: model(e),
    ...moving,
    ...cardOf(e, picture, moving.cardVideo),
    row: row(e),
    draft: e.head.flag('draft'),
    html: html(e, true),
  }
  })

  const tools: Tool[] = entries(root, 'tools').map((e) => ({
    slug: e.slug,
    sheet: e.head.text('sheet'),
    title: e.head.text('title'),
    summary: e.head.text('summary'),
    url: e.head.text('url'),
    repo: e.head.text('repo'),
    version: e.head.text('version'),
    image: image(e, 'image', 'alt'),
    featured: e.head.flag('featured'),
    html: html(e),
  }))

  checkSheets([
    ...works.map((w) => ({ sheet: w.sheet, series: w.field, file: `content/work/${w.slug}/index.md` })),
    ...tools.map((t) => ({ sheet: t.sheet, series: 'tools' as const, file: `content/tools/${t.slug}/index.md` })),
    // a merged sheet's old number stays taken, so its old address never points at two different works
    // in the series its letter names, so a sheet that moved series (M-128 to Fun, 16 Dec 2026) keeps its old number
    ...works.flatMap((w) => w.formerly.map((f) => ({ sheet: f.sheet, series: seriesOf(f.sheet) ?? w.field, file: `content/work/${w.slug}/index.md` }))),
  ])
  // Drafts keep their sheet numbers in the check above, so a number can't be given out twice.
  const shownWorks = works.filter((w) => options.includeDrafts || !w.draft)
  if (shownWorks.filter((w) => w.lead).length > 1) {
    throw new Error('content/work: only one work can have "lead: true" (the big plate on the home page)')
  }

  const allPosts = entries(root, 'journal').map((e) => {
    const cover = e.head.optionalText('cover')
    return {
      slug: e.slug,
      title: e.head.text('title'),
      date: e.head.date('date'),
      topic: e.head.text('topic'),
      summary: e.head.text('summary'),
      cover: cover ? readImage(cover, e.head.text('coverAlt'), e) : undefined,
      draft: e.head.flag('draft'),
      html: html(e),
    }
  })
  // Only published posts get revision numbers, so a draft never shifts the numbers on the live site.
  const published = withRevisions(allPosts.filter((p) => !p.draft))
  const drafts = options.includeDrafts ? allPosts.filter((p) => p.draft).map((p) => ({ ...p, rev: 'Draft' })) : []
  const posts = [...drafts, ...published].sort((a, b) => b.date.localeCompare(a.date))

  // "on sheet M-123" in a body becomes a link to that sheet, if the sheet is on the site.
  const hrefs = new Map(shownWorks.map((w) => [w.sheet, `/work/${w.slug}/`]))
  const link = <T extends { html: string }>(item: T, self?: string): T => ({ ...item, html: linkSheetNumbers(item.html, hrefs, self) })
  const pages = { about: loadPage(root, 'about'), contact: loadPage(root, 'contact') }

  const bySheet = <T extends { sheet: string }>(a: T, b: T) => sheetValue(a.sheet) - sheetValue(b.sheet)
  return {
    site: loadSite(root),
    works: shownWorks.map((w) => link(w, w.sheet)).sort(bySheet),
    tools: tools.map((t) => link(t)).sort(bySheet),
    posts: posts.map((p) => link(p)),
    pages: { about: link(pages.about), contact: link(pages.contact) },
    revised: revisedDate(lastCommitDate(root), published.map((p) => p.date).sort().at(-1)),
  }
}
