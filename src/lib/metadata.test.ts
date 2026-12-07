import { deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { hasLocation } from './metadata'

const bytes = (s: string) => [...s].map((c) => c.charCodeAt(0))
const be32 = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]
const le32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24]

/** A little-endian TIFF block whose first directory holds the given tags (0x8825 points to GPS data). */
function tiff(tags: number[]): number[] {
  const out = [0x49, 0x49, 42, 0, 8, 0, 0, 0, tags.length, 0]
  for (const tag of tags) out.push(tag & 255, tag >> 8, 4, 0, 1, 0, 0, 0, 0, 0, 0, 0)
  return [...out, 0, 0, 0, 0]
}

function png(chunks: [string, number[]][]): Uint8Array {
  const out = [0x89, ...bytes('PNG\r\n\x1a\n')]
  for (const [type, data] of [...chunks, ['IEND', []] as [string, number[]]]) out.push(...be32(data.length), ...bytes(type), ...data, 0, 0, 0, 0)
  return new Uint8Array(out)
}

function webp(chunks: [string, number[]][]): Uint8Array {
  const body: number[] = [...bytes('WEBP')]
  for (const [type, data] of chunks) body.push(...bytes(type), ...le32(data.length), ...data, ...(data.length % 2 ? [0] : []))
  return new Uint8Array([...bytes('RIFF'), ...le32(body.length), ...body])
}

const XMP_GPS = '<x:xmpmeta><rdf:Description exif:GPSLatitude="39,17.5N"/></x:xmpmeta>'

describe('location data in any picture', () => {
  it('finds GPS in a PNG eXIf chunk, with or without the Exif prefix', () => {
    expect(hasLocation(png([['eXIf', tiff([0x8825])]]))).toBe(true)
    expect(hasLocation(png([['eXIf', [...bytes('Exif\0\0'), ...tiff([0x8825])]]]))).toBe(true)
    expect(hasLocation(png([['eXIf', tiff([0x0112])]]))).toBe(false)
  })

  it('finds GPS in PNG XMP, plain or compressed', () => {
    const head = [...bytes('XML:com.adobe.xmp'), 0]
    expect(hasLocation(png([['iTXt', [...head, 0, 0, 0, 0, ...bytes(XMP_GPS)]]]))).toBe(true)
    expect(hasLocation(png([['iTXt', [...head, 1, 0, 0, 0, ...deflateSync(Buffer.from(XMP_GPS))]]]))).toBe(true)
    expect(hasLocation(png([['iTXt', [...head, 0, 0, 0, 0, ...bytes('<x:xmpmeta/>')]]]))).toBe(false)
  })

  it('finds GPS in WebP EXIF and XMP chunks', () => {
    expect(hasLocation(webp([['EXIF', tiff([0x8825])]]))).toBe(true)
    expect(hasLocation(webp([['XMP ', bytes(XMP_GPS)]]))).toBe(true)
    expect(hasLocation(webp([['VP8 ', [1, 2, 3]]]))).toBe(false)
  })

  it('finds XMP GPS written as text in other formats such as SVG', () => {
    expect(hasLocation(new Uint8Array(bytes(`<svg><metadata>${XMP_GPS}</metadata></svg>`)))).toBe(true)
    expect(hasLocation(new Uint8Array(bytes('<svg><path d="M0 0"/></svg>')))).toBe(false)
  })
})
