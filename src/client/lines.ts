// The visible lines of text an element holds, shared by the school of fish (src/client/boids.ts) and the cursor flock
// (src/client/cursorflock.ts), which both keep off the words.

/** The visible lines of text an element holds, in window px: one box per line, not the whole block (the UX review:
 *  35 % of the paper that looked open on Contact was inside a full-width paragraph or cell box). A hidden tooltip
 *  inside a link still has boxes, so hidden text is left out. */
export function lineBoxes(el: Element): DOMRect[] {
  const out: DOMRect[] = [], r = document.createRange(), w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let t = w.nextNode(); t; t = w.nextNode()) {
    const p = t.parentElement
    if (!t.nodeValue?.trim() || !p || p.closest('.tip, [role=tooltip], [hidden]')) continue
    if (typeof p.checkVisibility === 'function' && !p.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    r.selectNodeContents(t)
    for (const q of r.getClientRects()) if (q.width > 1 && q.height > 1) out.push(q)
  }
  return out
}
