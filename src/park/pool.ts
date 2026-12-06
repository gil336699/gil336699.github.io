// The parks the site shows: the first POOL_SIZE seeds that pass every check, made once per build. Every page
// inlines the first one; the browser script fetches another from /park/<n>.svg on a reload or a new visit.
// The seeds are fixed, so every build makes the same pool, and a seed only changes with the generator or engines.
import { makePark, type Park } from './park'
import { parkSvg } from './svg'

export const POOL_SIZE = 24
/** A safety stop: about 60 % of seeds pass, so 24 parks take 40 seeds. */
const MAX_SEED = 200

export interface PoolPark {
  seed: number
  park: Park
  svg: string
}

let pool: PoolPark[] | null = null
let id: string | null = null

/** The pool, made on first use (about 5 seconds) and kept for the rest of the build or dev session. */
export function parkPool(): readonly PoolPark[] {
  if (pool) return pool
  const out: PoolPark[] = []
  for (let seed = 1; out.length < POOL_SIZE && seed <= MAX_SEED; seed++) {
    const park = makePark(seed)
    if (!park.problems.length) out.push({ seed, park, svg: parkSvg(park) })
  }
  if (out.length < POOL_SIZE) throw new Error(`Only ${String(out.length)} of the first ${String(MAX_SEED)} park seeds pass their checks`)
  pool = out
  return pool
}

/**
 * A short fingerprint of the whole pool (FNV-1a over every SVG). It changes whenever any park's drawing does, so
 * the browser script can drop a park it saved from an older build and fetch the new files past any cache.
 */
export function poolId(): string {
  if (id) return id
  let h = 0x811c9dc5
  for (const p of parkPool()) {
    for (let i = 0; i < p.svg.length; i++) h = Math.imul(h ^ p.svg.charCodeAt(i), 0x01000193)
  }
  id = (h >>> 0).toString(16).padStart(8, '0')
  return id
}
