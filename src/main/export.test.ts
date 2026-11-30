import { describe, expect, it } from 'vitest'
import { defaultPageSize, pdfExportOptions, pdfFileName, printOptions } from './export'

describe('pdfFileName', () => {
  it('adds .pdf once', () => {
    expect(pdfFileName('Meeting notes')).toBe('Meeting notes.pdf')
    expect(pdfFileName('Report.PDF')).toBe('Report.pdf')
  })

  it('removes path separators and characters Windows rejects', () => {
    expect(pdfFileName('a/b\\c:d*e?"f<g>h|i')).toBe('a b c d e f g h i.pdf')
    expect(pdfFileName('../../etc/passwd')).toBe('etc passwd.pdf')
    expect(pdfFileName('tab\there\nnewline')).toBe('tab here newline.pdf')
  })

  it('keeps CJK names and falls back to Untitled when nothing is left', () => {
    expect(pdfFileName('讀書筆記')).toBe('讀書筆記.pdf')
    expect(pdfFileName('')).toBe('Untitled.pdf')
    expect(pdfFileName(' / ')).toBe('Untitled.pdf')
    expect(pdfFileName('...')).toBe('Untitled.pdf')
  })
})

describe('defaultPageSize', () => {
  it('uses Letter in North America and the Philippines', () => {
    expect(defaultPageSize('en-US')).toBe('Letter')
    expect(defaultPageSize('fr-CA')).toBe('Letter')
    expect(defaultPageSize('es_MX')).toBe('Letter')
  })

  it('uses A4 elsewhere and when there is no region', () => {
    expect(defaultPageSize('en-GB')).toBe('A4')
    expect(defaultPageSize('zh-Hant-TW')).toBe('A4')
    expect(defaultPageSize('de')).toBe('A4')
    expect(defaultPageSize('')).toBe('A4')
  })
})

describe('printOptions', () => {
  it('prints backgrounds in portrait by default, without a footer', () => {
    const o = printOptions({ fileName: 'x' }, 'en-GB')
    expect(o).toMatchObject({ pageSize: 'A4', landscape: false, printBackground: true })
    expect(o.displayHeaderFooter).toBeUndefined()
  })

  it('adds a page-number footer and room for it when asked', () => {
    const o = printOptions({ fileName: 'x', pageNumbers: true, landscape: true }, 'en-US')
    expect(o).toMatchObject({ pageSize: 'Letter', landscape: true, displayHeaderFooter: true })
    expect(o.footerTemplate).toContain('pageNumber')
    expect(o.footerTemplate).toContain('totalPages')
    expect(o.margins!.bottom).toBeGreaterThan(printOptions({ fileName: 'x' }, '').margins!.bottom!)
  })
})

describe('pdfExportOptions', () => {
  it('keeps only valid fields', () => {
    expect(pdfExportOptions({ fileName: 'a', landscape: 'yes', pageNumbers: true, x: 1 })).toEqual({
      fileName: 'a',
      landscape: false,
      pageNumbers: true
    })
    expect(pdfExportOptions(null)).toEqual({ fileName: '', landscape: false, pageNumbers: false })
  })
})
