// Finds a location (GPS) in any picture the site publishes, not only in a JPEG's EXIF block: in XMP, which Lightroom
// and Photoshop exports write, and in the EXIF and XMP chunks of PNG and WebP files. A published picture with a
// location would show where it was taken, so the build refuses it.
import { inflateSync } from 'node:zlib'
import { readExif, tiffHasGps, xmpTextHasGps } from './jpeg'

const latin1 = new TextDecoder('latin1')
const text = (buf: Uint8Array) => latin1.decode(buf)

function exifHasGps(data: Uint8Array): boolean {
  // An EXIF chunk holds a TIFF structure, sometimes after JPEG's "Exif\0\0" prefix.
  const t = text(data.subarray(0, 6)) === 'Exif\0\0' ? 6 : 0
  return tiffHasGps(data, t, data.length)
}

function pngHasGps(buf: Uint8Array): boolean {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  let i = 8
  while (i + 12 <= buf.length) {
    const len = view.getUint32(i)
    const type = text(buf.subarray(i + 4, i + 8))
    const data = buf.subarray(i + 8, Math.min(i + 8 + len, buf.length))
    if (type === 'eXIf' && exifHasGps(data)) return true
    if (type === 'iTXt' || type === 'tEXt' || type === 'zTXt') {
      const nul = data.indexOf(0)
      const keyword = text(data.subarray(0, nul))
      if (keyword === 'XML:com.adobe.xmp' || /exif|xmp/i.test(keyword)) {
        let value = data.subarray(nul + 1)
        if (type === 'iTXt') {
          const compressed = value[0] === 1
          // iTXt: compression flag, method, language tag \0, translated keyword \0, then the text
          let at = 2
          at = value.indexOf(0, at) + 1
          at = value.indexOf(0, at) + 1
          value = value.subarray(at)
          if (compressed) value = inflateSync(value)
        } else if (type === 'zTXt') value = inflateSync(value.subarray(1))
        if (xmpTextHasGps(text(value))) return true
      }
    }
    if (type === 'IEND') break
    i += 12 + len
  }
  return false
}

function webpHasGps(buf: Uint8Array): boolean {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  let i = 12
  while (i + 8 <= buf.length) {
    const type = text(buf.subarray(i, i + 4))
    const len = view.getUint32(i + 4, true)
    const data = buf.subarray(i + 8, Math.min(i + 8 + len, buf.length))
    if (type === 'EXIF' && exifHasGps(data)) return true
    if (type === 'XMP ' && xmpTextHasGps(text(data))) return true
    i += 8 + len + (len % 2)
  }
  return false
}

/** True when the picture carries a location anywhere the site knows to look. */
export function hasLocation(buf: Uint8Array): boolean {
  const head = text(buf.subarray(0, 12))
  if (buf[0] === 0xff && buf[1] === 0xd8) return readExif(buf).hasGps
  // compare bytes: the 'latin1' decoder is really windows-1252, which reads 0x89 as ‰
  if (buf[0] === 0x89 && head.slice(1, 4) === 'PNG') return pngHasGps(buf)
  if (head.startsWith('RIFF') && head.slice(8) === 'WEBP') return webpHasGps(buf)
  // GIF, AVIF and SVG: XMP is stored as plain text when present.
  return xmpTextHasGps(text(buf))
}
