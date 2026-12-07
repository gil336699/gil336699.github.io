import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { secondsLine } from './videobar'
import { MAX_VIDEO_BYTES, mp4Info } from './mp4'
import { readVideo } from './videos'
import { mp4 } from './videos.fixture'

// A 1 x 1 PNG: square, like a 720 x 720 video. And a 2 x 1 one, the wrong shape for it.
const SQUARE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const WIDE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAC0lEQVR4nGNggAIAAAkAAftSuKkAAAAASUVORK5CYII=', 'base64')

let dir: string
const ctx = () => ({ dir, url: '/content/work/a', file: 'content/work/a/index.md' })
const entry = (file = './cut.mp4', poster = './cut.png') => ({ file, poster, title: 'Coronal cut', alt: 'A brain cut from front to back' })

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'video-'))
  writeFileSync(join(dir, 'cut.png'), SQUARE)
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('reading an MP4', () => {
  it('reads the length, the picture size and the tracks', () => {
    expect(mp4Info(mp4({ seconds: 16.6, width: 1080, height: 1920 }))).toEqual({ seconds: 16.6, width: 1080, height: 1920, sound: false })
    expect(mp4Info(mp4({ sound: true })).sound).toBe(true)
  })

  it('reads 64-bit boxes, and a moov box after the media', () => {
    expect(mp4Info(mp4({ seconds: 8.3, version: 1 }))).toMatchObject({ seconds: 8.3, width: 720, height: 720 })
    expect(mp4Info(mp4({ seconds: 8.3, moovLast: true })).seconds).toBe(8.3)
  })

  it('says plainly what is wrong with a file that isn’t one', () => {
    expect(() => mp4Info(Buffer.from('GIF89a and then some more bytes here'))).toThrow('is not an MP4 video')
    const cut = mp4().subarray(0, 60)
    expect(() => mp4Info(cut)).toThrow('is a damaged MP4 file')
  })

  it('writes lengths to a tenth of a second', () => {
    expect(secondsLine(16.649967)).toBe('16.6 s')
    expect(secondsLine(13.2)).toBe('13.2 s')
  })
})

describe('a video beside a sheet', () => {
  it('gives its address, size, length and poster', () => {
    writeFileSync(join(dir, 'cut.mp4'), mp4({ seconds: 13.2 }))
    const v = readVideo(entry(), ctx())
    expect(v).toMatchObject({ src: '/content/work/a/cut.mp4', title: 'Coronal cut', seconds: 13.2, width: 720, height: 720 })
    expect(v.poster).toMatchObject({ src: '/content/work/a/cut.png', alt: 'A brain cut from front to back' })
    expect(v.bytes).toBeGreaterThan(100)
  })

  it('must sit in the sheet’s own folder, and be an MP4', () => {
    expect(() => readVideo(entry('../b/cut.mp4'), ctx())).toThrow(/keep the video \.\.\/b\/cut\.mp4 in the same folder/)
    writeFileSync(join(dir, 'cut.mov'), mp4())
    expect(() => readVideo(entry('./cut.mov'), ctx())).toThrow(/isn't an MP4 video\. Run "npm run video/)
    expect(() => readVideo(entry('./gone.mp4'), ctx())).toThrow(/can't find the video \.\/gone\.mp4/)
  })

  it('refuses a video too big for a phone, with the fix', () => {
    writeFileSync(join(dir, 'cut.mp4'), Buffer.concat([mp4(), Buffer.alloc(MAX_VIDEO_BYTES)]))
    expect(() => readVideo(entry(), ctx())).toThrow(/more than 2\.5 MB\. Make it again smaller/)
  })

  it('refuses a sound track, because sheets play videos silently', () => {
    writeFileSync(join(dir, 'cut.mp4'), mp4({ sound: true }))
    expect(() => readVideo(entry(), ctx())).toThrow(/has a sound track\. Sheets play videos silently/)
  })

  it('refuses a long video', () => {
    writeFileSync(join(dir, 'cut.mp4'), mp4({ seconds: 75 }))
    expect(() => readVideo(entry(), ctx())).toThrow(/is 75\.0 s long\. Sheets play loops of up to 60 s/)
  })

  it('needs a poster the shape of the video, so the page doesn’t jump when it plays', () => {
    writeFileSync(join(dir, 'cut.mp4'), mp4())
    writeFileSync(join(dir, 'wide.png'), WIDE)
    expect(() => readVideo(entry('./cut.mp4', './wide.png'), ctx())).toThrow(/the poster \.\/wide\.png \(2 × 1\) isn't the shape of the video/)
    expect(() => readVideo({ ...entry(), alt: ' ' }, ctx())).toThrow(/needs a description \(alt text\)/)
  })
})
