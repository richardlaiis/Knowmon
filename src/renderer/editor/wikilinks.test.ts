import { describe, expect, it } from 'vitest'
import type { NoteSummary } from '../../shared/types'
import {
  linkOptions,
  openWikilinkQuery,
  imageEmbedOptions,
  pdfLinkOptions,
  rankPdfs,
  wikilinkAt,
  wikilinkOptions
} from './wikilinks'

const note = (path: string): NoteSummary => ({
  path,
  title: path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/, ''),
  eventDate: null,
  modifiedAt: 0
})

describe('openWikilinkQuery', () => {
  it('returns the text typed so far when the cursor is after [[', () => {
    expect(openWikilinkQuery('See [[')).toBe('')
    expect(openWikilinkQuery('See [[Atom')).toBe('Atom')
    expect(openWikilinkQuery('[[a]] and [[b c')).toBe('b c')
  })

  it('does not complete when the link is closed or | or # has been typed', () => {
    expect(openWikilinkQuery('[[a]]')).toBeNull()
    expect(openWikilinkQuery('[[a|label')).toBeNull()
    expect(openWikilinkQuery('[[a#heading')).toBeNull()
    expect(openWikilinkQuery('[single bracket')).toBeNull()
  })
})

describe('wikilinkAt', () => {
  const line = 'See [[Atomic Habits|book]] and [[Deep Work#Chapter 2]]'
  it('returns the link target at the click position', () => {
    expect(wikilinkAt(line, 5)).toBe('Atomic Habits')
    expect(wikilinkAt(line, 26)).toBe('Atomic Habits')
    expect(wikilinkAt(line, 36)).toBe('Deep Work')
  })

  it('returns null when not on a link or when it is only a heading', () => {
    expect(wikilinkAt(line, 0)).toBeNull()
    expect(wikilinkAt('[[#heading]]', 3)).toBeNull()
  })
})

describe('wikilinkOptions', () => {
  const notes = [
    note('Books/Atomic Habits.md'),
    note('Archive/Atomic Habits.md'),
    note('Welcome.md')
  ]

  it('a note with a duplicate name inserts a target with its folder, and shows the folder', () => {
    expect(wikilinkOptions(notes, 'atom')).toEqual([
      { label: 'Atomic Habits', detail: 'Archive', text: 'Archive/Atomic Habits' },
      { label: 'Atomic Habits', detail: 'Books', text: 'Atomic Habits' }
    ])
  })

  it('notes in the root have no folder description', () => {
    expect(wikilinkOptions(notes, 'Welcome')).toEqual([
      { label: 'Welcome', detail: '', text: 'Welcome' }
    ])
  })
})

describe('PDFs after [[', () => {
  const pdfs = [
    'attachments/sample.pdf',
    'Books/Deep Work.pdf',
    'Archive/sample.pdf',
    'attachments/論文.pdf'
  ]

  it('rankPdfs matches the file name before the folder, and keeps every PDF for an empty query', () => {
    expect(rankPdfs(pdfs, 'deep')).toEqual(['Books/Deep Work.pdf'])
    expect(rankPdfs(pdfs, 'books')).toEqual(['Books/Deep Work.pdf'])
    expect(rankPdfs(pdfs, '論文')).toEqual(['attachments/論文.pdf'])
    expect(rankPdfs(pdfs, '').sort()).toEqual([...pdfs].sort())
    expect(rankPdfs(pdfs, 'zzz')).toEqual([])
  })

  it('pdfLinkOptions shows the file name, marks it as a PDF and inserts the shortest unique target', () => {
    expect(pdfLinkOptions(pdfs, 'deep')).toEqual([
      { label: 'Deep Work.pdf', detail: 'PDF · Books', text: 'Deep Work.pdf' }
    ])
    const samples = pdfLinkOptions(pdfs, 'sample')
    expect(samples.map((o) => o.text).sort()).toEqual(
      ['attachments/sample.pdf', 'sample.pdf'].sort()
    )
    expect(pdfLinkOptions(['root.pdf'], '')).toEqual([
      { label: 'root.pdf', detail: 'PDF', text: 'root.pdf' }
    ])
  })
})

describe('linkOptions', () => {
  const notes = [note('Books/Atomic Habits.md'), note('Inbox/Samples to try.md')]
  const pdfs = ['Books/sample.pdf', 'attachments/other.pdf']

  it('merges notes and PDFs by match quality, so a close PDF match beats a loose note match', () => {
    const labels = linkOptions(notes, pdfs, 'sam').map((o) => o.label)
    // "Samples to try" (prefix) and sample.pdf (prefix) come before Atomic Habits (scattered s-a-m)
    expect(labels.slice(0, 2).sort()).toEqual(['Samples to try', 'sample.pdf'].sort())
    expect(labels.indexOf('sample.pdf')).toBeLessThan(labels.indexOf('Atomic Habits'))
    expect(linkOptions(notes, pdfs, 'sample.p')[0]).toMatchObject({
      label: 'sample.pdf',
      type: 'pdf'
    })
  })

  it('with no query, notes come first, then PDFs', () => {
    expect(linkOptions(notes, pdfs, '').map((o) => o.type ?? 'note')).toEqual([
      'note',
      'note',
      'pdf',
      'pdf'
    ])
  })
})

describe('imageEmbedOptions', () => {
  it('offers images only, marked Image, inserting the shortest unique target with its extension', () => {
    const assets = [
      'attachments/circuit.png',
      'Lab 3/circuit.png',
      'Lab 3/scope.jpg',
      'Slides/circuit.pdf'
    ]
    expect(imageEmbedOptions(assets, 'scope')).toEqual([
      { label: 'scope.jpg', detail: 'Image · Lab 3', text: 'scope.jpg', type: 'image' }
    ])
    // circuit.png alone resolves to the shorter Lab 3/ path
    expect(
      imageEmbedOptions(assets, 'circuit')
        .map((o) => o.text)
        .sort()
    ).toEqual(['attachments/circuit.png', 'circuit.png'].sort())
  })
})
