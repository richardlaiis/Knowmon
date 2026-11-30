// Syntax highlighting for code blocks in exported notes: the same language packages as the editor
// (@codemirror/language-data, loaded on use), turned into class-named pieces that React renders as spans.
import { classHighlighter, highlightCode } from '@lezer/highlight'
import { findCodeLanguage } from '../editor/livePreview'

/** A piece of code; cls is a space-separated list of tok-* classes ('' for plain text) */
export interface CodeToken {
  text: string
  cls: string
}

/** Highlights code in the given language; unknown languages (or a failed load) give one plain token */
export async function highlight(code: string, lang: string): Promise<CodeToken[]> {
  const plain = [{ text: code, cls: '' }]
  const desc = findCodeLanguage(lang)
  if (!desc) return plain
  try {
    const support = desc.support ?? (await desc.load())
    const tree = support.language.parser.parse(code)
    const out: CodeToken[] = []
    const put = (text: string, cls: string): void => {
      const last = out[out.length - 1]
      if (last && last.cls === cls) last.text += text
      else out.push({ text, cls })
    }
    highlightCode(code, tree, classHighlighter, put, () => put('\n', ''))
    return out
  } catch {
    return plain
  }
}

/** Key for caching a block's tokens */
export const codeKey = (code: string, lang: string): string => `${lang}\u0000${code}`
