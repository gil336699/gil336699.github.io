// npm run shrink: gets photos in content/ ready for the site, using macOS's sips.
// 0. Turns iPhone HEIC photos into JPEGs and updates the Markdown in the same folder. The HEIC is moved
//    to local/originals/ (not published), so nothing is lost.
// 1. Removes EXIF and XMP data (GPS location, camera details) from every JPEG, turning the pixels upright first.
// 2. Makes JPEG and PNG images over 0.9 MB smaller: the long side becomes 2400 px, then 1800, then 1400.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, relative, resolve } from 'node:path'
import { readExif, stripExif } from '../src/lib/jpeg.ts'

const LIMIT = 900_000
const root = resolve(import.meta.dirname, '..')
const content = join(root, 'content')
// EXIF orientation -> clockwise degrees for sips. Mirrored orientations (2, 4, 5, 7) are rare and left alone.
const TURN: Record<number, number> = { 3: 180, 6: 90, 8: 270 }

function* walk(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* walk(p)
    else yield p
  }
}

let changed = 0

// Step 0: HEIC to JPEG.
for (const heic of [...walk(content)].filter((f) => /\.(heic|heif)$/i.test(f))) {
  const jpg = join(dirname(heic), `${basename(heic, extname(heic))}.jpg`)
  if (existsSync(jpg)) {
    console.log(`${relative(root, heic)}: skipped, ${basename(jpg)} already exists`)
    continue
  }
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', heic, '--out', jpg], { stdio: 'ignore' })
  for (const md of readdirSync(dirname(heic)).filter((n) => n.endsWith('.md'))) {
    const mdPath = join(dirname(heic), md)
    const text = readFileSync(mdPath, 'utf8')
    const updated = text.split(basename(heic)).join(basename(jpg))
    if (updated !== text) writeFileSync(mdPath, updated)
  }
  const keep = join(root, 'local', 'originals', relative(content, heic))
  mkdirSync(dirname(keep), { recursive: true })
  renameSync(heic, keep)
  console.log(`${relative(root, heic)}: turned into ${basename(jpg)}; the HEIC is kept in ${relative(root, keep)}`)
  changed++
}

for (const file of walk(content)) {
  const ext = extname(file).toLowerCase()
  const name = relative(root, file)
  const notes: string[] = []
  if (ext === '.jpg' || ext === '.jpeg') {
    const info = readExif(readFileSync(file))
    if (info.hasExif || info.hasXmp) {
      const turn = TURN[info.orientation]
      if (turn) execFileSync('sips', ['-r', String(turn), file], { stdio: 'ignore' })
      if ([2, 4, 5, 7].includes(info.orientation)) notes.push('mirrored photo: check it looks right')
      writeFileSync(file, stripExif(readFileSync(file)))
      notes.push(info.hasGps ? 'removed location and camera data' : 'removed camera data')
    }
  }
  if (['.jpg', '.jpeg', '.png'].includes(ext) && statSync(file).size > LIMIT) {
    for (const edge of [2400, 1800, 1400]) {
      const args = ['-Z', String(edge)]
      if (ext !== '.png') args.push('-s', 'formatOptions', '82')
      execFileSync('sips', [...args, file], { stdio: 'ignore' })
      if (statSync(file).size <= LIMIT) break
    }
    const size = statSync(file).size
    notes.push(`now ${(size / 1e6).toFixed(2)} MB${size > LIMIT ? ', still too big: save it as JPEG' : ''}`)
  }
  if (notes.length) {
    console.log(`${name}: ${notes.join('; ')}`)
    changed++
  }
}
console.log(changed ? `Prepared ${changed} image(s).` : 'All images are ready.')
