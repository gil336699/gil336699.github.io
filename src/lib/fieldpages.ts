// Which pages get a background, and which: kept apart from the backgrounds themselves so main.ts can ask without
// loading them. The pages without art (Gil, 15 Dec 2026): the field (src/lib/field.ts, src/client/field.ts) as
// streamlets on Journal and hairs on Tools, and from 16 Dec 2026 the school of fish (src/lib/boids.ts,
// src/client/boids.ts) on About and Contact, the pages with the most open paper.
export type Look = 'stream' | 'hair'
export type Background = Look | 'boids'

/** The background a page gets from its path, or null for none. */
export function lookFor(path: string): Background | null {
  const p = path.replace(/index\.html$/, '').replace(/\/*$/, '/')
  if (p === '/journal/') return 'stream'
  if (p === '/tools/') return 'hair'
  if (p === '/about/' || p === '/contact/') return 'boids'
  return null
}
