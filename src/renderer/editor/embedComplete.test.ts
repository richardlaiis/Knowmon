import { describe, expect, it } from 'vitest'
import { resolveEmbedSrc } from '../../shared/assets'
import { embedPathText, openEmbedQuery } from './embedComplete'

describe('openEmbedQuery', () => {
  it('finds the path being typed after ![alt](', () => {
    expect(openEmbedQuery('See ![](')).toEqual({ query: '', from: 8 })
    expect(openEmbedQuery('![Paper](../att')).toEqual({ query: '../att', from: 9 })
    expect(openEmbedQuery('![](<my pa')).toEqual({ query: 'my pa', from: 5 })
  })

  it('does not complete plain links, finished embeds or text after them', () => {
    expect(openEmbedQuery('[text](att')).toBeNull()
    expect(openEmbedQuery('![](a.pdf)')).toBeNull()
    expect(openEmbedQuery('![](a.pdf) and more')).toBeNull()
    expect(openEmbedQuery('![no close')).toBeNull()
  })
})

describe('embedPathText', () => {
  it('is relative to the note and parses back to the same PDF', () => {
    for (const [note, pdf] of [
      ['Journal/2026-10-06.md', 'attachments/sample.pdf'],
      ['a.md', 'attachments/My paper (1).pdf'],
      ['Books/x.md', 'Books/Deep Work.pdf']
    ]) {
      const text = embedPathText(note, pdf, false)
      expect(resolveEmbedSrc(note, text)).toEqual({ rel: pdf, kind: 'pdf' })
    }
    expect(embedPathText('Journal/a.md', 'attachments/sample.pdf', false)).toBe(
      '../attachments/sample.pdf'
    )
    expect(embedPathText('a.md', 'attachments/My paper.pdf', false)).toBe(
      '<attachments/My paper.pdf>'
    )
    // After a typed <, only the closing > is added
    expect(embedPathText('a.md', 'attachments/My paper.pdf', true)).toBe(
      'attachments/My paper.pdf>'
    )
  })
})
