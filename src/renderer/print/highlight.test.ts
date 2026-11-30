import { describe, expect, it } from 'vitest'
import { highlight } from './highlight'

describe('highlight', () => {
  it('turns code into tok-* class pieces that join back to the source', async () => {
    const code = 'const a = "x" // note\nreturn a'
    const tokens = await highlight(code, 'js')
    expect(tokens.map((t) => t.text).join('')).toBe(code)
    expect(tokens).toContainEqual({ text: 'const', cls: 'tok-keyword' })
    expect(tokens.some((t) => t.cls.includes('tok-string'))).toBe(true)
    expect(tokens.some((t) => t.cls.includes('tok-comment'))).toBe(true)
  })

  it('gives plain text for unknown languages and no language', async () => {
    expect(await highlight('a < b', 'no-such-lang')).toEqual([{ text: 'a < b', cls: '' }])
    expect(await highlight('a < b', '')).toEqual([{ text: 'a < b', cls: '' }])
  })
})
