import { describe, expect, it } from 'vitest'
import { checkSheets, nextSheet, seriesOf, sheetValue, withRevisions, type Numbered } from './sheets'

const item = (sheet: string, series: Numbered['series'], file = `${sheet}.md`): Numbered => ({ sheet, series, file })

describe('sheet numbers', () => {
  it('accepts numbers in the right series, used once', () => {
    expect(() => checkSheets([item('M-101', 'medical'), item('M-102', 'medical'), item('T-301', 'tools')])).not.toThrow()
  })

  it('rejects the wrong letter and suggests the next free number', () => {
    expect(() => checkSheets([item('M-101', 'medical'), item('D-102', 'medical', 'a.md')])).toThrow(
      /a\.md: sheet "D-102" should be M-101 to M-199\. Next free: M-102/,
    )
  })

  it('rejects numbers outside the series range, including the series number itself', () => {
    expect(() => checkSheets([item('M-100', 'medical')])).toThrow(/should be M-101 to M-199/)
    expect(() => checkSheets([item('M-200', 'medical')])).toThrow(/should be M-101 to M-199/)
    expect(() => checkSheets([item('F-41', 'fun')])).toThrow(/should be F-401 to F-499/)
  })

  it('rejects a number used twice and names both files', () => {
    expect(() => checkSheets([item('F-401', 'fun', 'one.md'), item('F-401', 'fun', 'two.md')])).toThrow(
      /two\.md: sheet F-401 is already used by one\.md\. Next free: F-402/,
    )
  })

  it('lists every problem at once', () => {
    let message = ''
    try {
      checkSheets([item('X-1', 'design', 'a.md'), item('D-201', 'design'), item('D-201', 'design', 'b.md')])
    } catch (e) {
      message = (e as Error).message
    }
    expect(message.split('\n')).toHaveLength(2)
  })

  it('finds the next free number in a series', () => {
    expect(nextSheet([], 'tools')).toBe('T-301')
    expect(nextSheet([item('M-101', 'medical'), item('M-105', 'medical'), item('D-201', 'design')], 'medical')).toBe('M-106')
  })

  it('sorts by number', () => {
    expect(['M-110', 'D-201', 'M-102'].sort((a, b) => sheetValue(a) - sheetValue(b))).toEqual(['M-102', 'M-110', 'D-201'])
  })
})

describe('journal revisions', () => {
  it('numbers the oldest post R-01 and lists newest first', () => {
    const posts = withRevisions([{ date: '2026-12-05', slug: 'c' }, { date: '2026-11-25', slug: 'a' }, { date: '2026-12-01', slug: 'b' }])
    expect(posts.map((p) => `${p.rev} ${p.date}`)).toEqual(['R-03 2026-12-05', 'R-02 2026-12-01', 'R-01 2026-11-25'])
  })

  it('widens the number past 99 posts', () => {
    const posts = withRevisions(Array.from({ length: 100 }, (_, i) => ({ date: `2026-01-01T${String(i).padStart(3, '0')}`, slug: `p${i}` })))
    expect(posts[0]?.rev).toBe('R-100')
    expect(posts.at(-1)?.rev).toBe('R-001')
  })

  it('numbers posts from the same day by slug, whatever order they come in', () => {
    const a = { date: '2026-12-09', slug: 'making-a-molecular-figure' }
    const b = { date: '2026-12-09', slug: 'how-claude-and-i-build-web-apps' }
    const older = { date: '2026-12-01', slug: 'zebra' }
    const numbers = (posts: { slug: string; rev: string }[]) => posts.map((p) => `${p.rev} ${p.slug}`)
    const expected = ['R-03 making-a-molecular-figure', 'R-02 how-claude-and-i-build-web-apps', 'R-01 zebra']
    expect(numbers(withRevisions([a, b, older]))).toEqual(expected)
    expect(numbers(withRevisions([older, b, a]))).toEqual(expected)
  })
})

describe('seriesOf', () => {
  it('names the series a sheet number belongs to by its letter', () => {
    expect([seriesOf('M-128'), seriesOf('F-428'), seriesOf('T-301'), seriesOf('X-1')]).toEqual(['medical', 'fun', 'tools', undefined])
  })
})
