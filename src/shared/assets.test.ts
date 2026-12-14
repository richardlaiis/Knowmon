import { describe, expect, it } from 'vitest'
import {
  assetMime,
  assetPathFromUrl,
  assetUrl,
  attachmentFileName,
  importFileName,
  isPdfPath,
  pdfjsAssetFromUrl,
  imageMime,
  pastedImageName,
  parseWikiEmbed,
  resolveWikiEmbed,
  wikiEmbedAt,
  wikiEmbedMarkdown,
  withEmbedLayout
} from './assets'
import { createLinkResolver } from './links'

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

  it('pastedImageName: screenshots are named by time, others keep their names', () => {
    const d = new Date(2026, 9, 20, 9, 5, 3)
    expect(pastedImageName('image.png', 'image/png', d)).toBe('Pasted image 20261020090503.png')
    expect(pastedImageName('', 'image/jpeg', d)).toBe('Pasted image 20261020090503.jpg')
    expect(pastedImageName('架構圖.webp', 'image/webp', d)).toBe('架構圖.webp')
    expect(pastedImageName('screenshot', 'image/png', d)).toBe('screenshot.png')
  })

  it('importFileName accepts Markdown notes, PDFs and images, cleaned like attachments', () => {
    expect(importFileName('C:\\Users\\me\\Paper #2.PDF')).toBe('Paper -2.PDF')
    expect(importFileName('/home/me/讀書筆記.md')).toBe('讀書筆記.md')
    expect(importFileName('/home/me/電路 [v2].PNG')).toBe('電路 -v2-.PNG')
    expect(importFileName('scope.jpg')).toBe('scope.jpg')
    expect(importFileName('slide.webp')).toBe('slide.webp')
    expect(() => importFileName('x.txt')).toThrow('Only Markdown notes, PDFs and images')
    expect(() => importFileName('x.docx')).toThrow()
    expect(() => importFileName('.png')).toThrow()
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
    // [ and ] would break the ![[…]] embed
    expect(attachmentFileName('Fig [3].png')).toBe('Fig -3-.png')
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

describe('![[…]] embeds', () => {
  it('parseWikiEmbed reads the target, page, size and alt text', () => {
    expect(parseWikiEmbed('circuit.png')).toEqual({ target: 'circuit.png', alt: '' })
    expect(parseWikiEmbed(' Lab 3/電路 圖.png |300')).toEqual({
      target: 'Lab 3/電路 圖.png',
      width: 300,
      alt: ''
    })
    expect(parseWikiEmbed('a.png|300x200')).toEqual({
      target: 'a.png',
      width: 300,
      height: 200,
      alt: ''
    })
    expect(parseWikiEmbed('a.png\\|Figure 1|120')).toEqual({
      target: 'a.png',
      width: 120,
      alt: 'Figure 1'
    })
    expect(parseWikiEmbed('slides.pdf#page=5')).toEqual({ target: 'slides.pdf', page: 5, alt: '' })
    expect(parseWikiEmbed('slides.pdf#page=0').page).toBeUndefined()
    expect(parseWikiEmbed('Note#Heading').target).toBe('Note')
  })

  it('resolveWikiEmbed finds images and PDFs by name; notes give null, unknown files are missing', () => {
    const resolve = createLinkResolver([
      'attachments/circuit.png',
      'Lab 3/deeper/circuit.png',
      'Lab 3/Scope.JPG',
      'Slides/L5.pdf'
    ])
    expect(resolveWikiEmbed('circuit.png|300', resolve)).toEqual({
      rel: 'attachments/circuit.png', // shortest path wins
      kind: 'image',
      width: 300,
      alt: ''
    })
    expect(resolveWikiEmbed('deeper/circuit.png', resolve)).toMatchObject({
      rel: 'Lab 3/deeper/circuit.png'
    })
    expect(resolveWikiEmbed('scope.jpg', resolve)).toMatchObject({ rel: 'Lab 3/Scope.JPG' })
    expect(resolveWikiEmbed('L5.pdf#page=2', resolve)).toEqual({
      rel: 'Slides/L5.pdf',
      kind: 'pdf',
      page: 2,
      alt: ''
    })
    expect(resolveWikiEmbed('nope.png', resolve)).toEqual({ missing: 'nope.png', kind: 'image' })
    expect(resolveWikiEmbed('Deep Work', resolve)).toBeNull()
    expect(resolveWikiEmbed('Note#Heading|alias', resolve)).toBeNull()
  })
})

describe('wikiEmbedMarkdown', () => {
  it('writes the shortest name that resolves to the file, adding folders only on a clash', () => {
    const assets = ['attachments/circuit.png', 'Lab 3/scope.jpg', 'attachments/L5.pdf']
    expect(wikiEmbedMarkdown('attachments/Pasted image 20261214103033.png', assets)).toBe(
      '![[Pasted image 20261214103033.png]]'
    )
    expect(wikiEmbedMarkdown('attachments/電路 圖.png', assets)).toBe('![[電路 圖.png]]')
    expect(wikiEmbedMarkdown('attachments/L5.pdf', assets)).toBe('![[L5.pdf]]')
    // Another scope.jpg with a shorter path would win the bare name, so this one needs its folder
    expect(wikiEmbedMarkdown('Lab 3/scope.jpg', [...assets, 'a/scope.jpg'])).toBe(
      '![[Lab 3/scope.jpg]]'
    )
  })
})

describe('image layout options', () => {
  it('parseWikiEmbed reads alignment and percentage width, in any order', () => {
    expect(parseWikiEmbed('x.png|center|50%')).toEqual({
      target: 'x.png',
      align: 'center',
      percent: 50,
      alt: ''
    })
    expect(parseWikiEmbed('x.png|60%|RIGHT|Figure 1')).toEqual({
      target: 'x.png',
      align: 'right',
      percent: 60,
      alt: 'Figure 1'
    })
    expect(parseWikiEmbed('x.png|left|300')).toEqual({
      target: 'x.png',
      align: 'left',
      width: 300,
      alt: ''
    })
    // The first size wins; invalid percentages and a second alignment are alt text
    expect(parseWikiEmbed('x.png|300|50%')).toEqual({ target: 'x.png', width: 300, alt: '50%' })
    expect(parseWikiEmbed('x.png|0%')).toEqual({ target: 'x.png', alt: '0%' })
    expect(parseWikiEmbed('x.png|150%')).toEqual({ target: 'x.png', alt: '150%' })
    expect(parseWikiEmbed('x.png|left|right').alt).toBe('right')
    expect(parseWikiEmbed('a.pdf#page=3|center')).toMatchObject({ page: 3, align: 'center' })
  })

  it('withEmbedLayout sets, replaces and removes alignment and size, keeping the rest', () => {
    expect(withEmbedLayout('x.png', { align: 'center' })).toBe('x.png|center')
    expect(withEmbedLayout('x.png|center', { size: { percent: 50 } })).toBe('x.png|center|50%')
    expect(withEmbedLayout('x.png|50%|center', { align: 'right' })).toBe('x.png|right|50%')
    // A percentage replaces pixels; the caption stays last
    expect(withEmbedLayout('x.png|Figure 1|300x200', { size: { percent: 75 } })).toBe(
      'x.png|75%|Figure 1'
    )
    // Reset
    expect(withEmbedLayout('Lab/x.png|right|25%|Figure 1', { align: null, size: null })).toBe(
      'Lab/x.png|Figure 1'
    )
    // Inside a table the pipe stays escaped
    expect(withEmbedLayout('x.png\\|300', { align: 'left' })).toBe('x.png\\|left\\|300')
  })

  it('wikiEmbedAt finds the embed at a position in the line', () => {
    const line = 'A ![[a.png]]![[b.png|50%]] z'
    expect(wikiEmbedAt(line, 2)).toEqual({ from: 2, to: 12, inner: 'a.png' })
    expect(wikiEmbedAt(line, 6)?.inner).toBe('a.png')
    // Where one ends and the next starts, the one starting there wins
    expect(wikiEmbedAt(line, 12)?.inner).toBe('b.png|50%')
    expect(wikiEmbedAt(line, 26)?.inner).toBe('b.png|50%')
    expect(wikiEmbedAt(line, 0)).toBeNull()
    expect(wikiEmbedAt('no embeds [[Note]]', 12)).toBeNull()
  })
})
