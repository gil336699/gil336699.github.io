// Test helper: builds MP4 files by hand for the video checks. They hold only the boxes the checks read (ftyp, and
// moov with mvhd and one trak per track), with no picture data, so a test file is a few hundred bytes.

function box(type: string, ...parts: Buffer[]): Buffer {
  const body = Buffer.concat(parts)
  const head = Buffer.alloc(8)
  head.writeUInt32BE(8 + body.length, 0)
  head.write(type, 4, 'latin1')
  return Buffer.concat([head, body])
}

function mvhd(timescale: number, duration: number, version: 0 | 1): Buffer {
  const b = Buffer.alloc(version === 1 ? 112 : 100)
  b.writeUInt8(version, 0)
  if (version === 1) {
    b.writeUInt32BE(timescale, 20)
    b.writeBigUInt64BE(BigInt(duration), 24)
  } else {
    b.writeUInt32BE(timescale, 12)
    b.writeUInt32BE(duration, 16)
  }
  return box('mvhd', b)
}

function tkhd(width: number, height: number, version: 0 | 1): Buffer {
  const at = version === 1 ? 88 : 76
  const b = Buffer.alloc(at + 8)
  b.writeUInt8(version, 0)
  b.writeUInt32BE(Math.round(width * 65536), at)
  b.writeUInt32BE(Math.round(height * 65536), at + 4)
  return box('tkhd', b)
}

function trak(handler: 'vide' | 'soun', width: number, height: number, version: 0 | 1): Buffer {
  const hdlr = Buffer.alloc(24)
  hdlr.write(handler, 8, 'latin1')
  return box('trak', tkhd(width, height, version), box('mdia', box('hdlr', hdlr)))
}

export interface Mp4Options {
  seconds?: number
  width?: number
  height?: number
  sound?: boolean
  /** Write the boxes in their 64-bit form (version 1), as long recordings do. */
  version?: 0 | 1
  /** Put the moov box after the media, as a camera writes it (npm run video moves it to the front). */
  moovLast?: boolean
}

export function mp4({ seconds = 13.2, width = 720, height = 720, sound = false, version = 0, moovLast = false }: Mp4Options = {}): Buffer {
  const timescale = 1000
  const moov = box(
    'moov',
    mvhd(timescale, Math.round(seconds * timescale), version),
    trak('vide', width, height, version),
    ...(sound ? [trak('soun', 0, 0, version)] : []),
  )
  const ftyp = box('ftyp', Buffer.from('isom\0\0\x02\0isomiso2avc1mp41', 'latin1'))
  const mdat = box('mdat', Buffer.alloc(64))
  return Buffer.concat(moovLast ? [ftyp, mdat, moov] : [ftyp, moov, mdat])
}
