/**
 * How far to slide a tooltip sideways so it stays inside the window: `left` and `right` are its edges where the
 * stylesheet puts it, `view` the window's width. A tip wider than the room is lined up with the left margin, so its
 * first words show. On a phone a tip under the header's first link, lined up with the link's right edge, ran up to
 * 176 px off the left of the screen (QA, 11 Dec 2026).
 */
export function tipShift(left: number, right: number, view: number, margin = 8): number {
  if (right - left > view - 2 * margin || left < margin) return margin - left
  if (right > view - margin) return view - margin - right
  return 0
}
