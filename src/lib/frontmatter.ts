// Splits a Markdown file into its YAML header (between the two `---` lines) and its body.
import { parse } from 'yaml'

export interface Parsed {
  data: Record<string, unknown>
  body: string
}

const FENCE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/

export function parseFrontmatter(text: string, file: string): Parsed {
  const match = FENCE.exec(text.replace(/^\uFEFF/, ''))
  if (!match) {
    throw new Error(`${file}: the file must start with a header between two --- lines`)
  }
  const data: unknown = parse(match[1] ?? '')
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(`${file}: the header must be a list of "name: value" lines`)
  }
  return { data: data as Record<string, unknown>, body: match[2] ?? '' }
}
