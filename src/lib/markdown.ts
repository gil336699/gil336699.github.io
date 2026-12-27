// Turns a post or page body into HTML. Images written as ![alt](./photo.jpg "caption") are resolved
// next to the Markdown file, get their real width and height, and become a figure when they have a caption.
import { Marked, type Tokens } from 'marked'
import { linkDois } from './doi'
import { readImage } from './images'

export interface MarkdownContext {
  /** Folder of the Markdown file on disk. */
  dir: string
  /** Public URL of that folder, such as /content/journal/2026-12-05-first-post. */
  url: string
  /** File name, for error messages. */
  file: string
  /**
   * Give each picture a title block as under a sheet's main picture: "Picture", its size in px and a Full size link
   * that src/client/fullview.ts opens over the page. Work sheets have them; journal posts read like articles.
   */
  titleBlocks?: boolean
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function renderMarkdown(body: string, ctx: MarkdownContext): string {
  const marked = new Marked({
    gfm: true,
    renderer: {
      image({ href, title, text }: Tokens.Image): string {
        if (!text.trim()) {
          throw new Error(`${ctx.file}: the image ${href} needs a description, written as ![description](${href})`)
        }
        if (/^https?:\/\//.test(href)) {
          return `<img src="${escapeAttr(href)}" alt="${escapeAttr(text)}" loading="lazy">`
        }
        const img = readImage(href, text, ctx)
        let tag = `<img src="${img.src}" alt="${escapeAttr(img.alt)}" width="${String(img.width)}" height="${String(img.height)}" loading="lazy" decoding="async">`
        if (ctx.titleBlocks) {
          tag =
            `<div class="post-pic">${tag}</div><div class="plate-tb"><span class="plate-k">Picture</span>` +
            `<span class="plate-size">${String(img.width)} × ${String(img.height)} px</span><span class="plate-go">` +
            `<a class="full-button" href="${img.src}" aria-label="Full size: ${escapeAttr(img.alt)}">Full size</a></span></div>`
        }
        const cls = ctx.titleBlocks ? 'post-figure has-tb' : 'post-figure'
        return title
          ? `<figure class="${cls}">${tag}<figcaption>${escapeAttr(title)}</figcaption></figure>`
          : `<figure class="${cls}">${tag}</figure>`
      },
      // A paragraph that holds only an image becomes the figure itself, since a figure can't sit inside <p>.
      paragraph(token: Tokens.Paragraph): string {
        const inner = this.parser.parseInline(token.tokens)
        const onlyImage = token.tokens.length === 1 && token.tokens[0]?.type === 'image'
        return onlyImage ? `${inner}\n` : `<p>${inner}</p>\n`
      },
    },
  })
  // a sheet number that is a link's whole text keeps together ("M-" and "107" were on two lines; QA, 26 Dec 2026)
  return linkDois(marked.parse(body, { async: false })).replace(/<a (href="[^"]*")>(?=[A-Z]-\d{3}<\/a>)/g, '<a class="no-link" $1>')
}

/**
 * Turns the sheet numbers in a body's text, such as "on sheet M-123", into links to those sheets. Only numbers in
 * `hrefs` (the sheets shown on the site) are linked, never inside an existing link, and never a sheet to itself.
 */
export function linkSheetNumbers(html: string, hrefs: ReadonlyMap<string, string>, self?: string): string {
  let inLink = 0
  return html
    .split(/(<[^>]+>)/)
    .map((part) => {
      if (part.startsWith('<')) {
        if (/^<a[\s>]/i.test(part)) inLink++
        else if (/^<\/a>/i.test(part)) inLink = Math.max(0, inLink - 1)
        return part
      }
      if (inLink) return part
      return part.replace(/\b([A-Z]-\d{3})\b/g, (no: string) => {
        const href = hrefs.get(no)
        return href && no !== self ? `<a class="no-link" href="${href}">${no}</a>` : no
      })
    })
    .join('')
}
