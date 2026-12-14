import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { embedLayoutChange } from './images'

/** Applies the toolbar change for the widget at pos, like clicking a button */
function click(doc: string, pos: number, change: Parameters<typeof embedLayoutChange>[2]): string {
  const state = EditorState.create({ doc })
  const c = embedLayoutChange(state, pos, change)
  return c ? state.update({ changes: c }).state.doc.toString() : doc
}

describe('image layout toolbar', () => {
  it('rewrites the embed the widget stands for: center, then 50%, then reset', () => {
    let doc = 'Circuit:\n![[x.png]] after'
    const pos = doc.indexOf('![[')
    doc = click(doc, pos, { align: 'center' })
    expect(doc).toBe('Circuit:\n![[x.png|center]] after')
    doc = click(doc, pos, { size: { percent: 50 } })
    expect(doc).toBe('Circuit:\n![[x.png|center|50%]] after')
    doc = click(doc, pos, { align: null, size: null })
    expect(doc).toBe('Circuit:\n![[x.png]] after')
  })

  it('works from the end of the syntax (the widget shown after it while editing)', () => {
    const doc = '![[a.png]] ![[b.png|Fig]]'
    expect(click(doc, doc.length, { align: 'right' })).toBe('![[a.png]] ![[b.png|right|Fig]]')
  })

  it('does nothing without an embed there, or when nothing changes', () => {
    const state = EditorState.create({ doc: 'text ![[x.png|left]]' })
    expect(embedLayoutChange(state, 0, { align: 'left' })).toBeNull()
    expect(embedLayoutChange(state, 5, { align: 'left' })).toBeNull()
  })
})
