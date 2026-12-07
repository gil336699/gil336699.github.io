// Turns a video into a silent loop for a work sheet, and its poster frame:
//   npm run video -- <file> content/work/<slug>/<name>.mp4 [--crop W:H:X:Y] [--size 960] [--poster 0] [--quality 24]
// It crops (in the source's pixels, as ffmpeg's crop filter takes them), scales the picture to --size pixels wide,
// takes the sound and the file's metadata out, and writes H.264 with the index at the front, so a browser can start
// playing before the whole file arrives. The poster is the frame at --poster seconds, as a JPEG beside the video with
// the same name. --quality is x264's CRF: lower is sharper and bigger. Needs ffmpeg (brew install ffmpeg).
import { spawnSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { MAX_VIDEO_BYTES, mp4Info } from '../src/lib/mp4.ts'

export const DEFAULTS = { size: 960, poster: 0, quality: 24 }

function ffmpeg(args) {
  const run = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8' })
  if (run.error) throw new Error('needs ffmpeg. Install it with "brew install ffmpeg", then run this again.')
  if (run.status !== 0) throw new Error(`ffmpeg stopped: ${run.stderr.trim()}`)
}

/** The ffmpeg picture filter: crop if asked, then scale to the width, keeping the height even (H.264 needs it). */
export function filterFor({ crop, size }) {
  if (crop && !/^\d+:\d+:\d+:\d+$/.test(crop)) throw new Error(`--crop should be W:H:X:Y in the source's pixels, such as 1080:1080:0:416, not "${crop}"`)
  if (!(size > 0) || !Number.isInteger(size) || size % 2) throw new Error(`--size should be an even number of pixels, such as 960, not "${size}"`)
  return [crop ? `crop=${crop}` : '', `scale=${size}:-2:flags=lanczos`].filter(Boolean).join(',')
}

export function makeVideo(input, output, options = {}) {
  // flags left off the command line come in as undefined, which must not hide the defaults
  const given = Object.fromEntries(Object.entries(options).filter(([, v]) => v !== undefined))
  const { crop, size, poster, quality } = { ...DEFAULTS, ...given }
  if (!/\.mp4$/i.test(output)) throw new Error(`the output should end in .mp4, not "${output}"`)
  const vf = filterFor({ crop, size })
  ffmpeg(['-i', input, '-an', '-map_metadata', '-1', '-vf', vf, '-c:v', 'libx264', '-preset', 'slow', '-crf', String(quality), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', output])
  const posterFile = output.replace(/\.mp4$/i, '.jpg')
  ffmpeg(['-ss', String(poster), '-i', input, '-map_metadata', '-1', '-vf', vf, '-frames:v', '1', '-q:v', '3', posterFile])
  const info = mp4Info(readFileSync(output))
  const bytes = statSync(output).size
  if (info.sound) throw new Error(`${output} still has a sound track`)
  return { output, poster: posterFile, bytes, ...info }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2)
  const flags = {}
  const files = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a.startsWith('--')) flags[a.slice(2)] = args[++i]
    else files.push(a)
  }
  if (files.length !== 2) {
    console.error('Use: npm run video -- <file> content/work/<slug>/<name>.mp4 [--crop W:H:X:Y] [--size 960] [--poster 0] [--quality 24]')
    process.exit(1)
  }
  try {
    const made = makeVideo(files[0], files[1], {
      crop: flags.crop,
      size: flags.size === undefined ? undefined : Number(flags.size),
      poster: flags.poster === undefined ? undefined : Number(flags.poster),
      quality: flags.quality === undefined ? undefined : Number(flags.quality),
    })
    const mb = (made.bytes / 1_000_000).toFixed(2)
    console.log(`${made.output}: ${String(made.width)} × ${String(made.height)}, ${made.seconds.toFixed(1)} s, ${mb} MB, no sound. Poster: ${made.poster}`)
    if (made.bytes > MAX_VIDEO_BYTES) {
      console.error(`That is more than the site's ${(MAX_VIDEO_BYTES / 1_000_000).toFixed(1)} MB. Try --size 720 or --quality 28.`)
      process.exit(1)
    }
  } catch (e) {
    console.error(`npm run video: ${e.message}`)
    process.exit(1)
  }
}
