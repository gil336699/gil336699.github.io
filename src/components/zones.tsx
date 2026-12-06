// The zone marks on every sheet. On paper the ISO 5457 A3 sheet is exact; on screen the zones use the browser's
// nominal millimetre, which is only roughly real size.
import type { CSSProperties } from 'react'
import { A3, BAND, FRAME, PRINT_KEYPLAN, PRINT_SCALE, TITLE_BLOCK, fieldEdges, zoneLetter } from '../lib/zones'
import { KeyPlan } from './keyplan'

/** The four strips round the screen sheet. src/client/main.ts measures the sheet and fills them. */
export function ZoneStrips() {
  return (
    <>
      {(['top', 'right', 'bottom', 'left'] as const).map((edge) => (
        <div key={edge} className="zone-strip" data-edge={edge} aria-hidden="true" />
      ))}
    </>
  )
}

/**
 * A scale bar of black and white blocks, drawn in CSS millimetres (--mm). On paper that is exact. On screen
 * src/client/main.ts picks the longest length that fits its cell; `live` marks that bar.
 */
export function ScaleBar({ length, block, live }: { length: number; block: number; live?: boolean }) {
  const style = { '--len': String(length), '--seg': String(block) } as CSSProperties
  return (
    <span className="scale-bar" data-scale-bar={live ? '' : undefined} aria-hidden="true" style={style}>
      <span className="sb-bar" />
      <span className="sb-n" style={{ left: '0%' }}>
        0
      </span>
      <span className="sb-n" style={{ left: '50%' }}>
        {String(length / 2)}
      </span>
      <span className="sb-n" style={{ left: '100%' }}>
        {`${String(length)} mm`}
      </span>
    </span>
  )
}

const mm = (n: number) => `${String(Math.round(n * 100) / 100)}mm`

/**
 * Titles up to this many characters fit the printed title block on one line at 3.5 mm capitals, with room for
 * a font wider than San Francisco. Longer ones drop to 2.5 mm, the next ISO 3098 size, which holds about 60.
 */
export const TITLE_FITS = 40

export function IsoSheet({ name, title, sheet, revised, address }: {
  name: string
  title: string
  sheet: string
  revised: string
  address: string
}) {
  const xs = fieldEdges(A3.width)
  const ys = fieldEdges(A3.height)
  const band = {
    left: FRAME.left - BAND,
    right: A3.width - FRAME.right + BAND,
    top: FRAME.top - BAND,
    bottom: A3.height - FRAME.bottom + BAND,
  }
  const across: { key: string; style: CSSProperties; text?: string; cls: string }[] = []
  xs.slice(0, -1).forEach((x, i) => {
    const from = Math.max(x, band.left)
    const to = Math.min(xs[i + 1] ?? A3.width, band.right)
    for (const [where, top] of [['t', band.top], ['b', A3.height - FRAME.bottom]] as const) {
      across.push({
        key: `${where}${String(i)}`,
        cls: 'iso-field across',
        style: { left: mm(from), top: mm(top), width: mm(to - from), height: mm(BAND) },
        text: String(i + 1),
      })
    }
  })
  const down: typeof across = []
  ys.slice(0, -1).forEach((y, i) => {
    const from = Math.max(y, band.top)
    const to = Math.min(ys[i + 1] ?? A3.height, band.bottom)
    for (const [where, left] of [['l', band.left], ['r', A3.width - FRAME.right]] as const) {
      down.push({
        key: `${where}${String(i)}`,
        cls: 'iso-field down',
        style: { left: mm(left), top: mm(from), width: mm(BAND), height: mm(to - from) },
        text: zoneLetter(i),
      })
    }
  })
  // Centring marks: 0.7 mm lines from the grid reference border to 10 mm inside the frame.
  const cx = A3.width / 2
  const cy = A3.height / 2
  const centres: CSSProperties[] = [
    { left: mm(cx), top: mm(band.top), width: mm(0.7), height: mm(BAND + 10) },
    { left: mm(cx), top: mm(A3.height - FRAME.bottom - 10), width: mm(0.7), height: mm(BAND + 10) },
    { left: mm(band.left), top: mm(cy), width: mm(BAND + 10), height: mm(0.7) },
    { left: mm(A3.width - FRAME.right - 10), top: mm(cy), width: mm(BAND + 10), height: mm(0.7) },
  ]
  return (
    <div className="iso" aria-hidden="true">
      <div className="iso-band" style={{ left: mm(band.left), top: mm(band.top), width: mm(band.right - band.left), height: mm(band.bottom - band.top) }} />
      <div className="iso-frame" style={{ left: mm(FRAME.left), top: mm(FRAME.top), width: mm(A3.width - FRAME.left - FRAME.right), height: mm(A3.height - FRAME.top - FRAME.bottom) }} />
      {[...across, ...down].map((f) => (
        <span key={f.key} className={f.cls} style={f.style}>
          {f.text}
        </span>
      ))}
      {centres.map((s, i) => (
        <i key={i} className="iso-centre" style={s} />
      ))}
      <div className="iso-scale" style={{ left: mm(PRINT_SCALE.left), top: mm(PRINT_SCALE.top) }}>
        <span className="label">Reference scale. Measures {PRINT_SCALE.length} mm when printed at actual size</span>
        <ScaleBar length={PRINT_SCALE.length} block={PRINT_SCALE.block} />
      </div>
      <div
        className="iso-keyplan"
        style={{ left: mm(PRINT_KEYPLAN.left), bottom: mm(PRINT_KEYPLAN.bottom), width: mm(PRINT_KEYPLAN.width), height: mm(PRINT_KEYPLAN.height) }}
      >
        <span className="label">Key plan</span>
        <KeyPlan sheet={sheet} />
      </div>
      <div
        className="iso-title"
        style={{ right: mm(FRAME.right), bottom: mm(FRAME.bottom), width: mm(TITLE_BLOCK.width), height: mm(TITLE_BLOCK.height) }}
      >
        <div className={title.length > TITLE_FITS ? 't-title long' : 't-title'}>
          <span className="label">Title</span>
          <span className="t-v">{title}</span>
        </div>
        <div className="t-sheet">
          <span className="label">Sheet</span>
          <span className="t-v">{sheet}</span>
        </div>
        <div>
          <span className="label">Drawn by</span>
          <span className="t-v">{name}</span>
        </div>
        <div>
          <span className="label">Revised</span>
          <span className="t-v">{revised}</span>
        </div>
        <div>
          <span className="label">Size, zones</span>
          <span className="t-v">A3, 50 mm</span>
        </div>
        <div className="t-url">
          <span className="label">Address</span>
          <span className="t-v">{address.replace(/^https?:\/\//, '')}</span>
        </div>
      </div>
    </div>
  )
}

/** The footer title block's Zones cell: the zone size and a scale bar in the same millimetres. */
export function ZoneScale() {
  return (
    <>
      <span className="label">Zones</span>
      <span className="mono">50 mm, nominal</span>
      <ScaleBar length={50} block={10} live />
    </>
  )
}
