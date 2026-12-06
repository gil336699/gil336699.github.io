// Reads and removes the EXIF block of a JPEG photo. Phone photos carry GPS location in EXIF,
// and a published photo would show where it was taken, so the site refuses photos with a location
// and `npm run shrink` strips EXIF (the color profile, kept in a separate block, stays).
// No imports, so scripts can run this file directly with Node.

export interface ExifInfo {
  hasExif: boolean
  hasGps: boolean
  orientation: number
}

const SOI = 0xffd8
const APP1 = 0xffe1
const SOS = 0xffda

interface Segment {
  marker: number
  start: number
  end: number
}

function segments(buf: Uint8Array): Segment[] {
  const out: Segment[] = []
  if (buf.length < 4 || ((buf[0]! << 8) | buf[1]!) !== SOI) return out
  let i = 2
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) break
    const marker = (buf[i]! << 8) | buf[i + 1]!
    if (marker === SOS) break
    const len = (buf[i + 2]! << 8) | buf[i + 3]!
    out.push({ marker, start: i, end: i + 2 + len })
    i += 2 + len
  }
  return out
}

function isExif(buf: Uint8Array, s: Segment): boolean {
  const h = s.start + 4
  return s.marker === APP1 && String.fromCharCode(...buf.subarray(h, h + 4)) === 'Exif' && buf[h + 4] === 0 && buf[h + 5] === 0
}

export function readExif(buf: Uint8Array): ExifInfo {
  const info: ExifInfo = { hasExif: false, hasGps: false, orientation: 1 }
  for (const s of segments(buf)) {
    if (!isExif(buf, s)) continue
    info.hasExif = true
    const t = s.start + 10 // TIFF header after "Exif\0\0"
    const little = buf[t] === 0x49
    const u16 = (o: number) => (little ? buf[t + o]! | (buf[t + o + 1]! << 8) : (buf[t + o]! << 8) | buf[t + o + 1]!)
    const u32 = (o: number) =>
      little
        ? (buf[t + o]! | (buf[t + o + 1]! << 8) | (buf[t + o + 2]! << 16) | (buf[t + o + 3]! << 24)) >>> 0
        : ((buf[t + o]! << 24) | (buf[t + o + 1]! << 16) | (buf[t + o + 2]! << 8) | buf[t + o + 3]!) >>> 0
    const ifd = u32(4)
    if (t + ifd + 2 > s.end) continue
    const count = u16(ifd)
    for (let k = 0; k < count; k++) {
      const e = ifd + 2 + k * 12
      if (t + e + 12 > s.end) break
      const tag = u16(e)
      if (tag === 0x8825) info.hasGps = true
      if (tag === 0x0112) info.orientation = u16(e + 8)
    }
  }
  return info
}

/** The same JPEG without its EXIF block. Pixels and the color profile are untouched. */
export function stripExif(buf: Uint8Array): Uint8Array {
  const drop = segments(buf).filter((s) => isExif(buf, s))
  if (drop.length === 0) return buf
  const parts: Uint8Array[] = []
  let at = 0
  for (const s of drop) {
    parts.push(buf.subarray(at, s.start))
    at = s.end
  }
  parts.push(buf.subarray(at))
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}
