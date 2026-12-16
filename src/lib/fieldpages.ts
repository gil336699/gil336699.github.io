// Which pages get the field background (src/lib/field.ts, src/client/field.ts), and which look: kept apart from the
// field itself so main.ts can ask without loading it. Agreed with Gil 15 Dec 2026: the pages without art.
export type Look = 'stream' | 'hair'

/** The look a page gets from its path: streamlets on the reading pages, hairs on Tools and Contact, none elsewhere. */
export function lookFor(path: string): Look | null {
  const p = path.replace(/index\.html$/, '').replace(/\/*$/, '/')
  if (p === '/about/' || p === '/journal/') return 'stream'
  if (p === '/tools/' || p === '/contact/') return 'hair'
  return null
}
