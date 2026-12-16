// Sheet numbers, as in an architect's drawing set. Each field has a letter and a series:
// M-100 medical, D-200 design, T-300 tools, F-400 fun projects, S-500 studio art. Journal posts get R-01, R-02 ... by date.

export type Field = 'medical' | 'design' | 'fun' | 'studio'
export type Series = Field | 'tools'

export const SERIES: Record<Series, { letter: string; base: number; name: string }> = {
  medical: { letter: 'M', base: 100, name: 'Medical' },
  design: { letter: 'D', base: 200, name: 'Design' },
  tools: { letter: 'T', base: 300, name: 'Tools' },
  fun: { letter: 'F', base: 400, name: 'Fun projects' },
  studio: { letter: 'S', base: 500, name: 'Studio art' },
}

const SHEET = /^([A-Z])-(\d{3})$/

export interface Numbered {
  sheet: string
  series: Series
  file: string
}

/** Sort key for a sheet number such as "M-104". */
/** The series a sheet number belongs to by its letter (M-128 is medical), or undefined for a letter no series uses. */
export function seriesOf(sheet: string): Series | undefined {
  return (Object.keys(SERIES) as Series[]).find((s) => SERIES[s].letter === sheet.charAt(0))
}

export function sheetValue(sheet: string): number {
  const m = SHEET.exec(sheet)
  return m ? Number(m[2]) : Number.POSITIVE_INFINITY
}

/** The next free number in a series, for the error message when a number is wrong or taken. */
export function nextSheet(items: readonly Numbered[], series: Series): string {
  const { letter, base } = SERIES[series]
  const used = items
    .filter((i) => i.series === series && i.sheet.startsWith(`${letter}-`) && SHEET.test(i.sheet))
    .map((i) => sheetValue(i.sheet))
    .filter((v) => v > base && v < base + 100)
  const next = Math.max(base, ...used) + 1
  return `${letter}-${String(next)}`
}

/**
 * Checks every sheet number: right format, right letter and range for its field, and used once.
 * Throws one error that lists every problem, so the build stops with a clear message.
 */
export function checkSheets(items: readonly Numbered[]): void {
  const problems: string[] = []
  const seen = new Map<string, string>()
  for (const item of items) {
    const { letter, base } = SERIES[item.series]
    const m = SHEET.exec(item.sheet)
    const value = m ? Number(m[2]) : NaN
    if (!m || m[1] !== letter || value <= base || value >= base + 100) {
      problems.push(
        `${item.file}: sheet "${item.sheet}" should be ${letter}-${String(base + 1)} to ${letter}-${String(base + 99)}. Next free: ${nextSheet(items, item.series)}`,
      )
      continue
    }
    const other = seen.get(item.sheet)
    if (other) {
      problems.push(`${item.file}: sheet ${item.sheet} is already used by ${other}. Next free: ${nextSheet(items, item.series)}`)
    } else {
      seen.set(item.sheet, item.file)
    }
  }
  if (problems.length > 0) throw new Error(problems.join('\n'))
}

/**
 * Gives journal posts revision numbers R-01, R-02 ... with the oldest post as R-01. Returns newest first.
 * Posts from the same day are numbered in slug order, so the numbers never depend on the order they were read in.
 */
export function withRevisions<T extends { date: string; slug: string }>(posts: readonly T[]): (T & { rev: string })[] {
  const bySlug = (a: T, b: T) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0)
  const oldestFirst = [...posts].sort((a, b) => a.date.localeCompare(b.date) || bySlug(a, b))
  const width = Math.max(2, String(oldestFirst.length).length)
  return oldestFirst
    .map((p, i) => ({ ...p, rev: `R-${String(i + 1).padStart(width, '0')}` }))
    .reverse()
}
