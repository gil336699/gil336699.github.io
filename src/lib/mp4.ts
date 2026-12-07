// Reads what an MP4 file says about itself: its length, its picture's size and whether it has a sound track, from
// the boxes in its index (moov). Also holds the site's limits for videos. It imports nothing, so the video script
// (plain Node) can use it too.

/** Largest video file the site accepts. `npm run video` brings a 15 s loop at 960 px to about 1 to 2 MB. */
export const MAX_VIDEO_BYTES = 2_500_000
/** Longest video a sheet plays. The time bar draws one block per second, and a loop should stay short. */
export const MAX_VIDEO_SECONDS = 60

/** What the MP4 says about itself. */
export interface Mp4Info {
  seconds: number
  width: number
  height: number
  sound: boolean
}

interface Box {
  type: string
  start: number // first byte of the box's contents
  end: number
}

/** Lists the boxes in data[from, to). Throws on a box whose size runs past its parent. */
function boxes(view: DataView, from: number, to: number): Box[] {
  const out: Box[] = []
  let at = from
  while (at + 8 <= to) {
    let size = view.getUint32(at)
    const type = String.fromCharCode(view.getUint8(at + 4), view.getUint8(at + 5), view.getUint8(at + 6), view.getUint8(at + 7))
    let head = 8
    if (size === 1) {
      if (at + 16 > to) throw new Error('is a damaged MP4 file')
      size = Number(view.getBigUint64(at + 8))
      head = 16
    } else if (size === 0) {
      size = to - at
    }
    if (size < head || at + size > to) throw new Error('is a damaged MP4 file')
    out.push({ type, start: at + head, end: at + size })
    at += size
  }
  return out
}

function child(view: DataView, parent: Box, type: string): Box | undefined {
  return boxes(view, parent.start, parent.end).find((b) => b.type === type)
}

/** Reads an MP4's length, its picture's size and whether it has a sound track. Throws a plain message when it can't. */
export function mp4Info(data: Uint8Array): Mp4Info {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  // Every MP4 opens with its ftyp box. Check the name before reading sizes, which other files fill with anything.
  if (data.byteLength < 8 || String.fromCharCode(...data.subarray(4, 8)) !== 'ftyp') throw new Error('is not an MP4 video')
  const top = boxes(view, 0, data.byteLength)
  const moov = top.find((b) => b.type === 'moov')
  if (!moov) throw new Error('is a damaged MP4 file (no moov box)')
  const mvhd = child(view, moov, 'mvhd')
  if (!mvhd) throw new Error('is a damaged MP4 file (no mvhd box)')
  const v1 = view.getUint8(mvhd.start) === 1
  const timescale = view.getUint32(mvhd.start + (v1 ? 20 : 12))
  const duration = v1 ? Number(view.getBigUint64(mvhd.start + 24)) : view.getUint32(mvhd.start + 16)
  if (!timescale || !duration) throw new Error('has no length')

  let width = 0
  let height = 0
  let sound = false
  for (const trak of boxes(view, moov.start, moov.end).filter((b) => b.type === 'trak')) {
    const mdia = child(view, trak, 'mdia')
    const hdlr = mdia && child(view, mdia, 'hdlr')
    if (!hdlr) continue
    const handler = String.fromCharCode(...data.subarray(hdlr.start + 8, hdlr.start + 12))
    if (handler === 'soun') sound = true
    if (handler !== 'vide' || width) continue
    const tkhd = child(view, trak, 'tkhd')
    if (!tkhd) continue
    // tkhd: version and flags, then times and ids (version 1 uses 8-byte times), the matrix, then width and height in 16.16
    const at = tkhd.start + (view.getUint8(tkhd.start) === 1 ? 88 : 76)
    width = Math.round(view.getUint32(at) / 65536)
    height = Math.round(view.getUint32(at + 4) / 65536)
  }
  if (!width || !height) throw new Error('has no picture (no video track)')
  return { seconds: duration / timescale, width, height, sound }
}
