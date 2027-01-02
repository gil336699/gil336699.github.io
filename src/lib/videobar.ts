// The time bar under a sheet's video (video board V-3, option B): a block scale bar for time, one block a second,
// filled and open in turn, with a red playhead. The page draws the blocks at build time and the site script moves the
// playhead, so both read these rules. Plain TypeScript with no Node or browser parts.

export interface Block {
  /** Start and width in seconds. The last block is shorter when the video doesn't end on a whole second. */
  at: number
  width: number
  filled: boolean
}

export function timeBlocks(seconds: number): Block[] {
  const blocks: Block[] = []
  // widths to a thousandth of a second, so 16.65 s ends on a block of 0.65, not 0.6499999999999986
  for (let s = 0; s < seconds - 1e-6; s++) blocks.push({ at: s, width: Math.min(1, Math.round((seconds - s) * 1000) / 1000), filled: s % 2 === 0 })
  return blocks
}

/** A length or a moment as the title block writes it: "16.6 s". */
export function secondsLine(seconds: number): string {
  return `${seconds.toFixed(1)} s`
}

/** The moment at a point on the bar, from 0 at its left end to 1 at its right. */
export function timeAt(fraction: number, seconds: number): number {
  return Math.min(Math.max(fraction, 0), 1) * seconds
}

/** The moment the picture is held at: just before the end, because a looping video sent to its very end goes back to
 *  its start in Safari (QA, 2 Jan 2027). */
export function holdAt(t: number, seconds: number): number {
  return Math.min(t, Math.max(seconds - 0.05, 0))
}

/** Whether a failed play() means the video won't play: not when a pause, such as scrolling away, broke it off. */
export function gaveUp(error: unknown): boolean {
  return !(error instanceof Error && error.name === 'AbortError')
}

/** Arrow keys step half a second (2 s with Shift), Page Up and Down 2 s, Home and End go to the ends. */
export function stepTime(now: number, key: string, seconds: number, shift = false): number | undefined {
  const step = shift ? 2 : 0.5
  const to = (t: number) => Math.min(Math.max(t, 0), seconds)
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return to(now + step)
    case 'ArrowLeft':
    case 'ArrowDown':
      return to(now - step)
    case 'PageUp':
      return to(now + 2)
    case 'PageDown':
      return to(now - 2)
    case 'Home':
      return 0
    case 'End':
      return seconds
    default:
      return undefined
  }
}

/**
 * How a sheet's videos start. They play by themselves while on screen, unless the visitor asked for reduced motion
 * (then they wait for Play) or Save-Data (then nothing loads until a button that gives the file size is pressed).
 */
export function videoPlan(v: { saveData: boolean; reducedMotion: boolean }): { load: 'button' | 'in-view'; autoplay: boolean } {
  return { load: v.saveData ? 'button' : 'in-view', autoplay: !v.saveData && !v.reducedMotion }
}
