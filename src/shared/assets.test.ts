import { describe, expect, it } from 'vitest'
import {
  assetMime,
  assetPathFromUrl,
  assetUrl,
  attachmentFileName,
  embedMarkdown,
  imageMarkdown,
  importFileName,
  isPdfPath,
  pdfjsAssetFromUrl,
  resolveEmbedSrc,
  imageMime,
  pastedImageName,
  relativeToNote,
  resolveImageSrc
} from './assets'

describe('image paths', () => {
  it('imageMime goes by the extension, case-insensitively', () => {
    expect(imageMime('a/b.PNG')).toBe('image/png')
    expect(imageMime('x.jpeg')).toBe('image/jpeg')
    expect(imageMime('x.svg')).toBe('image/svg+xml')
    expect(imageMime('x.md')).toBeNull()
    expect(imageMime('png')).toBeNull()
  })

  it('assetUrl and assetPathFromUrl are inverses', () => {
    for (const rel of ['attachments/Pasted image 1.png', '日記/圖 #1%.png', 'a.png']) {
      const url = assetUrl(rel)
      expect(url).not.toMatch(/[\s#]/)
      expect(assetPathFromUrl(url)).toBe(rel)
    }
    // Non-ASCII folder names and spaces are percent-encoded
    expect(assetUrl('日記/a b.png')).toBe('knowmon-asset://vault/%E6%97%A5%E8%A8%98/a%20b.png')
    expect(assetPathFromUrl('https://vault/a.png')).toBeNull()
    expect(assetPathFromUrl('knowmon-asset://vault/%E0%A4%A.png')).toBeNull()
  })

  it("resolveImageSrc is relative to the note's folder", () => {
    expect(resolveImageSrc('Journal/a.md', 'img.png')).toBe('Journal/img.png')
    expect(resolveImageSrc('Journal/a.md', './img.png')).toBe('Journal/img.png')
    expect(resolveImageSrc('Journal/a.md', '../attachments/x.png')).toBe('attachments/x.png')
    expect(resolveImageSrc('a.md', 'attachments/x.png')).toBe('attachments/x.png')
    expect(resolveImageSrc('a.md', '<attachments/Pasted image 1.png>')).toBe(
      'attachments/Pasted image 1.png'
    )
    expect(resolveImageSrc('a.md', 'a%20b.png')).toBe('a b.png')
    // Invalid percent-encoding is kept as written
    expect(resolveImageSrc('a.md', '100%.png')).toBe('100%.png')
  })

  it('resolveImageSrc only accepts relative paths inside the vault', () => {
    expect(resolveImageSrc('a.md', 'https://example.com/x.png')).toBeNull()
    expect(resolveImageSrc('a.md', 'data:image/png;base64,AAAA')).toBeNull()
    expect(resolveImageSrc('a.md', 'file:///etc/x.png')).toBeNull()
    expect(resolveImageSrc('a.md', 'C:/x.png')).toBeNull()
    expect(resolveImageSrc('a.md', '/home/x.png')).toBeNull()
    expect(resolveImageSrc('a.md', 'a\\b.png')).toBeNull()
    expect(resolveImageSrc('Journal/a.md', '../../x.png')).toBeNull()
    expect(resolveImageSrc('a.md', '.knowmon/x.png')).toBeNull()
    expect(resolveImageSrc('a.md', 'notes.md')).toBeNull()
    expect(resolveImageSrc('a.md', '  ')).toBeNull()
  })

  it('relativeToNote and imageMarkdown', () => {
    expect(relativeToNote('a.md', 'attachments/x.png')).toBe('attachments/x.png')
    expect(relativeToNote('Journal/a.md', 'attachments/x.png')).toBe('../attachments/x.png')
    expect(relativeToNote('a/b/c.md', 'a/x.png')).toBe('../x.png')
    expect(relativeToNote('a/b/c.md', 'a/b/x.png')).toBe('x.png')
    expect(relativeToNote('ab/c.md', 'a/x.png')).toBe('../a/x.png')
    expect(imageMarkdown('Journal/a.md', 'attachments/x.png')).toBe('![](../attachments/x.png)')
    expect(imageMarkdown('a.md', 'attachments/Pasted image 1.png')).toBe(
      '![](<attachments/Pasted image 1.png>)'
    )
    // The generated syntax parses back to the same file
    for (const [note, target] of [
      ['Journal/a.md', 'attachments/Pasted image (1).png'],
      ['a/b/c.md', 'a/image.png']
    ]) {
      const src = /^!\[\]\((.*)\)$/.exec(imageMarkdown(note, target))![1]
      expect(resolveImageSrc(note, src)).toBe(target)
    }
  })

  it('pastedImageName: screenshots are named by time, others keep their names', () => {
    const d = new Date(2026, 9, 20, 9, 5, 3)
    expect(pastedImageName('image.png', 'image/png', d)).toBe('Pasted image 20261020090503.png')
    expect(pastedImageName('', 'image/jpeg', d)).toBe('Pasted image 20261020090503.jpg')
    expect(pastedImageName('架構圖.webp', 'image/webp', d)).toBe('架構圖.webp')
    expect(pastedImageName('screenshot', 'image/png', d)).toBe('screenshot.png')
  })

  it('importFileName accepts only PDFs and .md notes, cleaned like attachments', () => {
    expect(importFileName('C:\\Users\\me\\Paper #2.PDF')).toBe('Paper -2.PDF')
    expect(importFileName('/home/me/讀書筆記.md')).toBe('讀書筆記.md')
    expect(() => importFileName('x.png')).toThrow()
    expect(() => importFileName('x.txt')).toThrow()
    expect(() => importFileName('.md')).toThrow()
    expect(() => importFileName('')).toThrow()
  })

  it('attachmentFileName accepts PDFs and rejects other non-images', () => {
    expect(attachmentFileName('論文 v2.PDF')).toBe('論文 v2.PDF')
    expect(attachmentFileName('/home/u/Downloads/a#1.pdf')).toBe('a-1.pdf')
    expect(() => attachmentFileName('x.docx')).toThrow()
    expect(() => attachmentFileName('.pdf')).toThrow()
  })

  it('attachmentFileName cleans the name and rejects non-images', () => {
    expect(attachmentFileName('../../etc/x.png')).toBe('x.png')
    expect(attachmentFileName('C:\\tmp\\a.png')).toBe('a.png')
    expect(attachmentFileName('a:b?#1%.png')).toBe('a-b--1-.png')
    expect(attachmentFileName('..hidden.png')).toBe('hidden.png')
    expect(() => attachmentFileName('x.md')).toThrow()
    expect(() => attachmentFileName('.png')).toThrow()
    expect(() => attachmentFileName('')).toThrow()
  })
})

describe('PDF paths', () => {
  it('isPdfPath and assetMime go by the extension', () => {
    expect(isPdfPath('attachments/A.PDF')).toBe(true)
    expect(isPdfPath('a.pdf.md')).toBe(false)
    expect(assetMime('x.pdf')).toBe('application/pdf')
    expect(assetMime('x.png')).toBe('image/png')
    expect(assetMime('x.md')).toBeNull()
  })

  it('resolveEmbedSrc tells images and PDFs apart, with the same path rules', () => {
    expect(resolveEmbedSrc('Journal/a.md', '../attachments/x.pdf')).toEqual({
      rel: 'attachments/x.pdf',
      kind: 'pdf'
    })
    expect(resolveEmbedSrc('a.md', '<My paper (1).pdf>')).toEqual({
      rel: 'My paper (1).pdf',
      kind: 'pdf'
    })
    expect(resolveEmbedSrc('a.md', 'x.png')).toEqual({ rel: 'x.png', kind: 'image' })
    expect(resolveEmbedSrc('a.md', 'https://example.com/x.pdf')).toBeNull()
    expect(resolveEmbedSrc('Journal/a.md', '../../x.pdf')).toBeNull()
    expect(resolveEmbedSrc('a.md', '.hidden/x.pdf')).toBeNull()
    expect(resolveEmbedSrc('a.md', 'x.docx')).toBeNull()
    // resolveImageSrc stays image-only
    expect(resolveImageSrc('a.md', 'x.pdf')).toBeNull()
  })

  it('embedMarkdown for a PDF parses back to the same file', () => {
    const md = embedMarkdown('Journal/a.md', 'attachments/My paper.pdf')
    expect(md).toBe('![](<../attachments/My paper.pdf>)')
    expect(resolveEmbedSrc('Journal/a.md', /^!\[\]\((.*)\)$/.exec(md)![1])?.rel).toBe(
      'attachments/My paper.pdf'
    )
  })

  it('pdfjsAssetFromUrl allows only files directly inside the pdf.js data folders', () => {
    expect(pdfjsAssetFromUrl('knowmon-asset://pdfjs/cmaps/UniCNS-UCS2-H.bcmap')).toEqual({
      file: 'cmaps/UniCNS-UCS2-H.bcmap',
      mime: 'application/octet-stream'
    })
    expect(pdfjsAssetFromUrl('knowmon-asset://pdfjs/wasm/openjpeg.wasm')?.mime).toBe(
      'application/wasm'
    )
    expect(pdfjsAssetFromUrl('knowmon-asset://pdfjs/wasm/openjpeg_nowasm_fallback.js')?.mime).toBe(
      'text/javascript'
    )
    expect(pdfjsAssetFromUrl('knowmon-asset://pdfjs/standard_fonts/FoxitSans.pfb?x=1')?.file).toBe(
      'standard_fonts/FoxitSans.pfb'
    )
    expect(pdfjsAssetFromUrl('knowmon-asset://pdfjs/build/pdf.mjs')).toBeNull()
    expect(pdfjsAssetFromUrl('knowmon-asset://pdfjs/cmaps/../package.json')).toBeNull()
    expect(pdfjsAssetFromUrl('knowmon-asset://pdfjs/cmaps/..')).toBeNull()
    expect(pdfjsAssetFromUrl('knowmon-asset://pdfjs/cmaps/a/b.bcmap')).toBeNull()
    expect(pdfjsAssetFromUrl('knowmon-asset://pdfjs/cmaps/x.json')).toBeNull()
    expect(pdfjsAssetFromUrl('knowmon-asset://vault/cmaps/x.bcmap')).toBeNull()
  })
})
