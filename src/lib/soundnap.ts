// The sound sleeps between sounds (QA, 26 Dec 2026): with Sound on, a page where nothing had moved for 80 s still used
// 3 to 4 % of a processor core, because the browser keeps mixing silence. So once nothing has been played for a while
// the audio is suspended, and the next sound wakes it. src/client/soundcontrol.ts does the suspending.

/** How long after the last sound it sleeps: longer than the longest note takes to die away. */
export const NAP_AFTER_MS = 8000

export class SoundNap {
  private last = -Infinity
  /** A sound is played now. */
  heard(now: number): void {
    this.last = now
  }
  /** How long to wait before looking again; 0 when it may sleep now. */
  wait(now: number): number {
    return Math.max(0, this.last + NAP_AFTER_MS - now)
  }
}
