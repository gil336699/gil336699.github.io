// Splits a Markdown file into its YAML header (between the two `---` lines) and its body.
import { parse, YAMLError } from 'yaml'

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
  // The header starts on the file's second line, after the first ---.
  const data: unknown = parseYaml(match[1] ?? '', file, 1)
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(`${file}: the header must be a list of "name: value" lines`)
  }
  return { data: data as Record<string, unknown>, body: match[2] ?? '' }
}

/**
 * Parses YAML and, on a mistake, names the file and the line counted from the top of the file (the yaml library
 * counts from the start of the text it was given, and says nothing about which file it was).
 */
export function parseYaml(text: string, file: string, lineOffset = 0, what = 'the header'): unknown {
  try {
    return parse(text)
  } catch (err) {
    if (err instanceof YAMLError) {
      const line = err.linePos?.[0]?.line
      const where = line === undefined ? '' : ` on line ${String(line + lineOffset)}`
      const reason = err.message.split('\n')[0]?.replace(/ at line \d+, column \d+:?$/, '') ?? err.message
      throw new Error(`${file}: ${what} has a mistake${where}: ${reason}`)
    }
    throw err
  }
}
