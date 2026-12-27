// Papers named by their DOI, such as "doi:10.1126/science.adu4132", become links to the paper (QA, 26 Dec 2026: a
// visitor had to copy them by hand). The words stay as they were written; the link opens doi.org, which keeps its
// addresses when a journal moves.

const DOI = /\bdoi:(10\.\d{4,9}\/[^\s<>"]*[^\s<>".,;:)\]])/gi

export interface DoiPart { text: string; href?: string }

/** A line cut at its DOIs; the full stop or bracket after one stays outside the link. */
export function doiParts(line: string): DoiPart[] {
  const out: DoiPart[] = []
  let at = 0
  for (const m of line.matchAll(DOI)) {
    if (m.index > at) out.push({ text: line.slice(at, m.index) })
    out.push({ text: m[0], href: `https://doi.org/${m[1] ?? ''}` })
    at = m.index + m[0].length
  }
  if (at < line.length) out.push({ text: line.slice(at) })
  return out
}

/** The same in a body's HTML: only in its text, never inside a tag or a link already there. */
export function linkDois(html: string): string {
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
      return doiParts(part).map((p) => (p.href ? `<a class="doi" href="${p.href}">${p.text}</a>` : p.text)).join('')
    })
    .join('')
}
