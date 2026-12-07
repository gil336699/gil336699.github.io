// Checks a video next to its Markdown file and reads its length, frame size and tracks from the MP4 itself (see
// mp4.ts), so the work page can draw the time bar and keep the video's space before any script runs. Videos are made
// with `npm run video`, which crops and shrinks them and takes the sound out.
import { readFileSync, statSync } from 'node:fs'
import { join, normalize } from 'node:path'
import { readImage, type Img } from './images'
import { MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS, mp4Info, type Mp4Info } from './mp4'
import { secondsLine } from './videobar'

export interface Video {
  src: string
  /** The still shown before the video plays, with the description of the whole video as its alt text. */
  poster: Img
  title: string
  bytes: number
  seconds: number
  width: number
  height: number
}

export interface VideoEntry {
  file: string
  poster: string
  title: string
  alt: string
}

export interface VideoContext {
  dir: string
  url: string
  file: string
}

function mb(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(1)} MB`
}

export function readVideo(entry: VideoEntry, ctx: VideoContext): Video {
  const rel = normalize(entry.file.replace(/^\.\//, ''))
  if (rel.startsWith('..') || rel.startsWith('/')) {
    throw new Error(`${ctx.file}: keep the video ${entry.file} in the same folder as the file`)
  }
  if (!/\.mp4$/i.test(rel)) {
    throw new Error(`${ctx.file}: ${entry.file} isn't an MP4 video. Run "npm run video -- <file> <folder>/<name>.mp4" to make one.`)
  }
  const onDisk = join(ctx.dir, rel)
  let bytes: number
  try {
    bytes = statSync(onDisk).size
  } catch {
    throw new Error(`${ctx.file}: can't find the video ${entry.file} in ${ctx.dir}`)
  }
  if (bytes > MAX_VIDEO_BYTES) {
    throw new Error(
      `${ctx.file}: ${entry.file} is ${mb(bytes)}, more than ${mb(MAX_VIDEO_BYTES)}. Make it again smaller: "npm run video -- <file> <folder>/<name>.mp4 --size 720".`,
    )
  }
  let info: Mp4Info
  try {
    info = mp4Info(readFileSync(onDisk))
  } catch (e) {
    throw new Error(`${ctx.file}: ${entry.file} ${(e as Error).message}`)
  }
  if (info.sound) {
    throw new Error(`${ctx.file}: ${entry.file} has a sound track. Sheets play videos silently, so make it with "npm run video", which takes the sound out.`)
  }
  if (info.seconds > MAX_VIDEO_SECONDS) {
    throw new Error(`${ctx.file}: ${entry.file} is ${secondsLine(info.seconds)} long. Sheets play loops of up to ${String(MAX_VIDEO_SECONDS)} s.`)
  }
  const poster = readImage(entry.poster, entry.alt, ctx)
  if (Math.abs(poster.width / poster.height - info.width / info.height) > 0.01) {
    throw new Error(
      `${ctx.file}: the poster ${entry.poster} (${String(poster.width)} × ${String(poster.height)}) isn't the shape of the video ${entry.file} (${String(info.width)} × ${String(info.height)}), so the page would jump when it plays. "npm run video" makes both.`,
    )
  }
  return {
    src: encodeURI(`${ctx.url}/${rel.split('\\').join('/')}`),
    poster,
    title: entry.title,
    bytes,
    seconds: info.seconds,
    width: info.width,
    height: info.height,
  }
}
