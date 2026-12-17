// Whether someone has used this page yet: a real mouse move, tap, wheel or key, not a scroll the browser restores or a
// resize. The backgrounds stay alive 60 s after the last input once it has (Gil, 17 Dec 2026), but motion that starts
// by itself on arrival stops within 5 s (WCAG 2.2.2; STILL in src/lib/current.ts).
export const used = { yes: false }

const mark = (e: Event) => {
  if (e.isTrusted) used.yes = true
}
for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart']) {
  addEventListener(type, mark, { capture: true, passive: true })
}
