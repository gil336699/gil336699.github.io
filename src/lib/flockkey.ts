// The F key for the cursor flock (src/client/flockcontrol.ts), apart from the flock's arithmetic
// (src/lib/cursorflock.ts) so the page's one script stays small: the flock is fetched only when it is let out.

/** Whether a key press lets the flock out or calls it back: F alone (not Cmd-F, which finds), not held down, and not
 *  while typing. */
/** S, on its own and not while typing: the page's sound on and off (src/client/soundcontrol.ts). */
export function soundKey(e: { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; repeat: boolean }, typing: boolean): boolean {
  return (e.key === 's' || e.key === 'S') && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && !typing
}

export function flockKey(e: { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; repeat: boolean }, typing: boolean): boolean {
  return (e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && !typing
}
