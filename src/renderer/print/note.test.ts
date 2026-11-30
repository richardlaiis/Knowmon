import { describe, expect, it } from 'vitest'
import { parseMarkdown } from '../chat/parseMarkdown'
import { codeBlocks, noteName, startsWithTitle } from './note'

const parse = (md: string): ReturnType<typeof parseMarkdown> =>
  parseMarkdown(md, { note: { path: 'a.md' } })

describe('note export helpers', () => {
  it('noteName drops the folder and .md', () => {
    expect(noteName('Journal/2026-11-30.md')).toBe('2026-11-30')
    expect(noteName('中文/讀書.MD')).toBe('讀書')
  })

  it('codeBlocks finds code at any depth with its language', () => {
    const md = '```py\na = 1\n```\n\n- item\n\n  ```\n  plain\n  ```\n\n> ```js\n> b()\n> ```'
    expect(codeBlocks(parse(md))).toEqual([
      { text: 'a = 1', lang: 'py' },
      { text: 'plain', lang: '' },
      { text: 'b()', lang: 'js' }
    ])
  })

  it('startsWithTitle only for a leading level-1 heading (after the frontmatter)', () => {
    expect(startsWithTitle(parse('---\ndate: 2026-01-01\n---\n# Title\n\ntext'))).toBe(true)
    expect(startsWithTitle(parse('## Section\n\ntext'))).toBe(false)
    expect(startsWithTitle(parse('text\n\n# Later'))).toBe(false)
    expect(startsWithTitle(parse(''))).toBe(false)
  })
})
