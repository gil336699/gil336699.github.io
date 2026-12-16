// Finds an image next to its Markdown file, reads its pixel size and checks its file size,
// so every image on the site has width and height (no jumping while loading) and stays light on phones.
import { readFileSync, statSync } from 'node:fs'
import { join, normalize } from 'node:path'
import { imageSize } from 'image-size'
import { hasLocation } from './metadata'

/** Largest image file the site accepts. Bigger photos are shrunk with `npm run shrink`. */
export const MAX_IMAGE_BYTES = 900_000

export interface Img {
  src: string
  alt: string
  width: number
  height: number
}

export interface ImageContext {
  dir: string
  url: string
  file: string
}

function mb(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(1)} MB`
}

export function readImage(path: string, alt: string, ctx: ImageContext): Img {
  const rel = normalize(path.replace(/^\.\//, ''))
  if (rel.startsWith('..') || rel.startsWith('/')) {
    throw new Error(`${ctx.file}: keep the image ${path} in the same folder as the file`)
  }
  if (/\.(heic|heif)$/i.test(rel)) {
    throw new Error(`${ctx.file}: ${path} is an iPhone HEIC photo, which most browsers can't show. Run "npm run shrink" to turn it into a JPEG.`)
  }
  if (!/\.(jpe?g|png|webp|gif|avif|svg)$/i.test(rel)) {
    throw new Error(`${ctx.file}: ${path} isn't a web image. Use JPEG, PNG, WebP, GIF, AVIF or SVG.`)
  }
  const onDisk = join(ctx.dir, rel)
  let bytes: number
  try {
    bytes = statSync(onDisk).size
  } catch {
    throw new Error(`${ctx.file}: can't find the image ${path} in ${ctx.dir}`)
  }
  // npm run shrink resizes JPEG and PNG pictures only (with macOS's sips).
  const shrinkable = /\.(jpe?g|png)$/i.test(rel)
  if (bytes > MAX_IMAGE_BYTES) {
    throw new Error(
      `${ctx.file}: ${path} is ${mb(bytes)}, more than ${mb(MAX_IMAGE_BYTES)}. ` +
        (shrinkable ? 'Run "npm run shrink" to make it smaller.' : 'Save it as a JPEG, then run "npm run shrink" to make it smaller.'),
    )
  }
  if (!alt.trim()) throw new Error(`${ctx.file}: the image ${path} needs a description (alt text)`)
  const data = readFileSync(onDisk)
  if (hasLocation(data)) {
    throw new Error(
      `${ctx.file}: ${path} has GPS location data, which would show where it was taken. ` +
        (/\.jpe?g$/i.test(rel) ? 'Run "npm run shrink" to remove it.' : 'Save it as a JPEG, then run "npm run shrink" to remove it.'),
    )
  }
  const size = imageSize(data)
  if (!size.width || !size.height) throw new Error(`${ctx.file}: can't read the size of ${path}`)
  return {
    // encodeURI keeps a name with spaces (allowed by the OneDrive naming rule) a valid address
    src: encodeURI(`${ctx.url}/${rel.split('\\').join('/')}`),
    alt: alt.trim(),
    width: size.width,
    height: size.height,
  }
}

/**
 * The packed work index's small round picture of a sheet (board V-15): `<picture>.plate.webp`, a 256 px square
 * cut from the middle of the picture. scripts/prerender.mjs makes it into dist/ as the build runs, so it is never
 * stored in content/ or in this repository.
 */
export const PLATE = { suffix: '.plate.webp', size: 256, quality: 72 } as const
export const plateOf = (src: string) => `${src}${PLATE.suffix}`
/** The picture a plate is cut from, or null if `url` isn't a plate's address. */
export const plateSource = (url: string) => (url.endsWith(PLATE.suffix) ? url.slice(0, -PLATE.suffix.length) : null)

/**
 * A card's picture: `<picture>.card.webp`, the whole picture at most 800 px wide (a card is at most about 400 px wide,
 * so this is sharp at twice that). scripts/prerender.mjs makes it as it makes the plates. The work index's cards
 * fetched the full pictures, up to 2,400 px wide and about 32 MB for the page (QA, 11 Dec 2026).
 */
export const CARD = { suffix: '.card.webp', width: 800, quality: 80 } as const
export const cardOf = (src: string) => `${src}${CARD.suffix}`
/** The picture a card's copy is made from, or null if `url` isn't a card copy's address. */
export const cardSource = (url: string) => (url.endsWith(CARD.suffix) ? url.slice(0, -CARD.suffix.length) : null)
/**
 * A page's picture for shared links (og:image): `<picture>.og.jpg`, at most 1,200 px wide, on white, as a JPEG.
 * scripts/prerender.mjs makes it as it makes the cards. Link previews pointed at card pictures the build never
 * copied, and a transparent WebP showed as black in some apps (QA, 15 Dec 2026).
 */
export const OG = { suffix: '.og.jpg', width: 1200, quality: 82 } as const
export const ogOf = (src: string) => `${src}${OG.suffix}`
/** The picture a link-preview copy is made from, or null if `url` isn't one's address. */
export const ogSource = (url: string) => (url.endsWith(OG.suffix) ? url.slice(0, -OG.suffix.length) : null)
/** A card's copy of a picture, with its size: the picture itself if it is no wider than a card copy. */
export function cardImage(img: Img): Img {
  if (img.width <= CARD.width) return img
  return { ...img, src: cardOf(img.src), width: CARD.width, height: Math.round((img.height * CARD.width) / img.width) }
}
