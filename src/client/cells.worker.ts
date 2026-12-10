// Draws a series page's fine cells (src/lib/cells.ts) off the page's thread: 45 to 120 ms on a laptop for a
// series, about 0.4 s on a phone, which would otherwise hold up the pointer. One request in, one path out.
import { cellPath, type CellOptions } from '../lib/cells'
import type { Packed } from '../lib/pack'

export interface CellRequest {
  id: number
  p: Packed
  o: CellOptions
}

const ctx = self as unknown as { onmessage: ((e: MessageEvent<CellRequest>) => void) | null; postMessage: (m: { id: number; d: string }) => void }
ctx.onmessage = (e) => {
  const { id, p, o } = e.data
  ctx.postMessage({ id, d: cellPath(p, o) })
}
