import { describe, expect, it } from 'vitest'
import { readExif, stripExif } from './jpeg'

/** Builds a tiny JPEG-like byte stream: SOI, an EXIF block with the given tags, a color-profile block, then SOS. */
function jpeg(tags: [number, number][], little: boolean): Uint8Array {
  const u16 = (n: number) => (little ? [n & 255, n >> 8] : [n >> 8, n & 255])
  const u32 = (n: number) => (little ? [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24] : [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255])
  const tiff = [...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8), ...u16(tags.length)]
  for (const [tag, value] of tags) tiff.push(...u16(tag), ...u16(3), ...u32(1), ...u16(value), 0, 0)
  tiff.push(...u32(0))
  const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]
  const app1 = [0xff, 0xe1, (exif.length + 2) >> 8, (exif.length + 2) & 255, ...exif]
  const icc = [0xff, 0xe2, 0, 6, 0x49, 0x43, 0x43, 0x5f]
  return new Uint8Array([0xff, 0xd8, ...app1, ...icc, 0xff, 0xda, 0, 2, 1, 2, 3])
}

describe('photo location check', () => {
  it('finds GPS data and orientation in big-endian EXIF (iPhone)', () => {
    expect(readExif(jpeg([[0x0112, 6], [0x8825, 100]], false))).toEqual({ hasExif: true, hasGps: true, orientation: 6 })
  })

  it('finds GPS data in little-endian EXIF', () => {
    expect(readExif(jpeg([[0x8825, 100]], true)).hasGps).toBe(true)
  })

  it('passes a photo with EXIF but no location', () => {
    expect(readExif(jpeg([[0x0112, 1]], true))).toEqual({ hasExif: true, hasGps: false, orientation: 1 })
  })

  it('removes the EXIF block and keeps the color profile and the image data', () => {
    const before = jpeg([[0x8825, 100]], false)
    const after = stripExif(before)
    expect(readExif(after)).toEqual({ hasExif: false, hasGps: false, orientation: 1 })
    expect(Array.from(after.subarray(0, 4))).toEqual([0xff, 0xd8, 0xff, 0xe2])
    expect(Array.from(after.subarray(-3))).toEqual([1, 2, 3])
  })

  it('leaves files that are not JPEG alone', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47])
    expect(readExif(png).hasExif).toBe(false)
    expect(stripExif(png)).toBe(png)
  })
})
