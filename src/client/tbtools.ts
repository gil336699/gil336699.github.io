// The small controls at the title block's top right (Sound, then Flock), in one row so they never overlap.
export function tools(head: HTMLElement): HTMLElement {
  let row = head.querySelector<HTMLElement>(':scope > .tb-tools')
  if (!row) {
    row = document.createElement('span')
    row.className = 'tb-tools'
    head.append(row)
  }
  return row
}
