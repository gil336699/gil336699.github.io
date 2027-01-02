// The history steps a view over the window stands on: the full-size picture, a model at its real size and Where you look
// each add one, so Back closes them. A step outlives its page: after a reload, or on Forward later, it can be a
// step nobody here opened, one press of Back that seems to do nothing. A page that loads on such a step goes back over
// it; one met on the way forward becomes the page itself, for going back there would hold Forward in place for good
// (QA, 30 Dec 2026).
export type Step = 'fullView' | 'realSize' | 'looked'
const NAMES: readonly Step[] = ['fullView', 'realSize', 'looked']

/** How to open each view again when Forward comes back to its step; a view sets it when it first opens on this page. */
export const reopen: Partial<Record<Step, () => void>> = {}

/** The view the page's history stands on now, if any. */
export function stepNow(): Step | undefined {
  const state = history.state as Record<string, unknown> | null
  return NAMES.find((n) => state?.[n])
}

export function setUpSteps(): void {
  const orphan = () => {
    const step = stepNow()
    return !!step && !reopen[step]
  }
  if (orphan()) history.back()
  addEventListener('popstate', () => {
    if (orphan()) history.replaceState(null, '')
  })
}

/**
 * Gives a closed view's button the focus again, without its tooltip, which would lie over the controls beside it
 * (QA, 2 Jan 2027). The tooltip comes back once the focus has moved on.
 */
export function focusQuietly(button: HTMLElement | null): void {
  const host = button?.closest('.has-tip')
  if (!button || !host) return
  host.classList.add('is-quiet')
  button.focus({ preventScroll: true })
  button.addEventListener('blur', () => host.classList.remove('is-quiet'), { once: true })
}
