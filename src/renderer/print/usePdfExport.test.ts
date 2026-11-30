import { describe, expect, it } from 'vitest'
import { pdfTitle } from './usePdfExport'

describe('pdfTitle', () => {
  it("is the note's name, or the graph's file name", () => {
    expect(pdfTitle({ kind: 'note', path: 'Reference/Markdown showcase.md', doc: '' })).toBe(
      'Markdown showcase'
    )
    expect(
      pdfTitle({
        kind: 'graph',
        snapshot: { nodes: [], edges: [] },
        labels: true,
        caption: '',
        fileName: 'Deep Work – local graph'
      })
    ).toBe('Deep Work – local graph')
  })
})
