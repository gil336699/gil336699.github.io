import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { imageSize } from 'image-size'
import { mp4Info } from '../src/lib/mp4.ts'
import { filterFor, makeVideo } from './video.mjs'

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0

describe('npm run video', () => {
  it('crops, then scales to an even width', () => {
    expect(filterFor({ crop: '1080:1080:0:416', size: 960 })).toBe('crop=1080:1080:0:416,scale=960:-2:flags=lanczos')
    expect(filterFor({ size: 720 })).toBe('scale=720:-2:flags=lanczos')
    expect(() => filterFor({ crop: '1080x1080', size: 960 })).toThrow(/--crop should be W:H:X:Y/)
    expect(() => filterFor({ size: 721 })).toThrow(/--size should be an even number/)
  })

  // Runs where ffmpeg is installed, as on the Mac the videos are made on.
  it.skipIf(!hasFfmpeg)('makes a silent square loop with its poster from a tall clip with sound', () => {
    const dir = mkdtempSync(join(tmpdir(), 'video-'))
    try {
      const input = join(dir, 'tall.mp4')
      const made = spawnSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=180x320:rate=30:duration=2', '-f', 'lavfi', '-i', 'sine=duration=2', '-shortest', '-c:v', 'libx264', '-c:a', 'aac', '-metadata', 'title=Secret', input])
      expect(made.status).toBe(0)
      expect(mp4Info(readFileSync(input)).sound).toBe(true)

      const out = makeVideo(input, join(dir, 'square.mp4'), { crop: '180:180:0:70', size: 120, poster: 1, quality: undefined })
      expect(out).toMatchObject({ width: 120, height: 120, sound: false })
      expect(out.seconds).toBeCloseTo(2, 1)
      expect(imageSize(readFileSync(out.poster))).toMatchObject({ width: 120, height: 120 })
      expect(readFileSync(out.output).includes('Secret')).toBe(false) // the source's metadata is gone
      // the index (moov) comes before the media (mdat), so playback can start early
      const bytes = readFileSync(out.output)
      expect(bytes.indexOf('moov')).toBeLessThan(bytes.indexOf('mdat'))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
