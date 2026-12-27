import { describe, expect, it } from 'vitest'
import { doiParts, linkDois } from './doi'

describe('papers link by their DOI (QA, 26 Dec 2026)', () => {
  it('links the DOI and leaves the sentence’s own full stop outside it', () => {
    expect(doiParts('Adv. Sci. 11, 2303775 (2024), doi:10.1002/advs.202303775.')).toEqual([
      { text: 'Adv. Sci. 11, 2303775 (2024), ' },
      { text: 'doi:10.1002/advs.202303775', href: 'https://doi.org/10.1002/advs.202303775' },
      { text: '.' },
    ])
  })
  it('keeps the dots and hyphens inside a DOI', () => {
    expect(doiParts('doi:10.1016/j.neurot.2025.e00712').map((p) => p.href)).toEqual(['https://doi.org/10.1016/j.neurot.2025.e00712'])
    expect(doiParts('(doi:10.1038/s41593-026-02201-7)')[1]?.href).toBe('https://doi.org/10.1038/s41593-026-02201-7')
  })
  it('leaves a line without one as it is', () => {
    expect(doiParts('Made with Jackson W. Mace.')).toEqual([{ text: 'Made with Jackson W. Mace.' }])
  })
  it('in a body, links the text but nothing inside a tag or a link', () => {
    expect(linkDois('<p>See doi:10.1/x and doi:10.1093/nar/gkaf300.</p>')).toBe('<p>See doi:10.1/x and <a class="doi" href="https://doi.org/10.1093/nar/gkaf300">doi:10.1093/nar/gkaf300</a>.</p>')
    const linked = '<p><a href="https://doi.org/10.1093/nar/gkaf300" title="doi:10.1093/nar/gkaf300">doi:10.1093/nar/gkaf300</a></p>'
    expect(linkDois(linked)).toBe(linked)
  })
})
