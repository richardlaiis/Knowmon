// Pure helpers for exporting a note
import type { MdBlock } from '../chat/parseMarkdown'

/** The note's name: the file name without .md */
export function noteName(path: string): string {
  return path.replace(/^.*\//, '').replace(/\.md$/i, '')
}

/** Every code block (also inside lists and quotes), for highlighting before printing */
export function codeBlocks(blocks: MdBlock[]): { text: string; lang: string }[] {
  const out: { text: string; lang: string }[] = []
  const walk = (list: MdBlock[]): void => {
    for (const b of list) {
      if (b.t === 'code') out.push({ text: b.text, lang: b.lang ?? '' })
      else if (b.t === 'quote') walk(b.children)
      else if (b.t === 'list') b.items.forEach(walk)
    }
  }
  walk(blocks)
  return out
}

/** The note already starts with a # heading, so the file name isn't added as a title */
export function startsWithTitle(blocks: MdBlock[]): boolean {
  const first = blocks[0]
  return first?.t === 'h' && first.level === 1
}
