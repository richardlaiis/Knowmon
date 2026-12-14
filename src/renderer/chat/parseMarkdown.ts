// Turns Markdown from the model into a simple tree for React to render (no HTML strings).
// Uses the editor's lezer parser (GFM) plus [[wikilink]]; half-finished syntax mid-stream parses too.
import { markdownLanguage } from '@codemirror/lang-markdown'
import type { MarkdownConfig, MarkdownParser } from '@lezer/markdown'
import type { SyntaxNode } from '@lezer/common'
import { resolveWikiEmbed, type EmbedAlign } from '../../shared/assets'
import { wikilinkTarget } from '../../shared/links'
import { isOpenableUrl } from '../editor/livePreview'
import { mathMarkdown, mathSource } from '../editor/mathSyntax'
import { frontmatterLength } from '../editor/syntax'
import { parseAlign, type Align } from '../editor/tables'

export type MdInline =
  | { t: 'text'; text: string }
  | { t: 'strong' | 'em' | 'del'; children: MdInline[] }
  | { t: 'code'; text: string }
  | { t: 'wikilink'; target: string; label: string }
  | { t: 'link'; href: string; children: MdInline[] }
  /** A Q&A citation number [n] (when parseMarkdown's citations option is on) */
  | { t: 'cite'; n: number }
  /** $…$, \(…\); display for $$…$$ or \[…\] */
  | { t: 'math'; tex: string; display: boolean }
  /** ![[x.png]] in note mode; rel is the vault-relative path (resolveWikiEmbed) */
  | {
      t: 'image'
      rel: string
      alt: string
      width?: number
      height?: number
      /** Share of the page width (1–100) */
      percent?: number
      /** Own row, aligned */
      align?: EmbedAlign
    }
  /** ![[x.pdf]] in note mode: shown as the file name (an exported note doesn't include the PDF's pages) */
  | { t: 'pdf'; rel: string }

export type MdBlock =
  | { t: 'p'; children: MdInline[] }
  | { t: 'h'; level: number; children: MdInline[] }
  | {
      t: 'list'
      ordered: boolean
      start: number
      items: MdBlock[][]
      /** Note mode only: per item, true/false for a task ([x] / [ ]), null for an ordinary item */
      checks?: (boolean | null)[]
    }
  /** lang (the fence's language tag) is only set in note mode */
  | { t: 'code'; text: string; lang?: string }
  | { t: 'quote'; children: MdBlock[] }
  | { t: 'hr' }
  /** A $$ … $$ or \[ … \] block */
  | { t: 'math'; tex: string }
  /** GFM table (note mode only; chat shows tables as source) */
  | { t: 'table'; align: Align[]; head: MdInline[][]; rows: MdInline[][][] }

const WikiLink: MarkdownConfig = {
  defineNodes: ['WikiLink'],
  parseInline: [
    {
      name: 'WikiLink',
      before: 'Link',
      parse(cx, next, pos) {
        if (next !== 91 /* [ */ || cx.char(pos + 1) !== 91) return -1
        const m = /^\[\[[^[\]\n]+?\]\]/.exec(cx.slice(pos, cx.end))
        return m ? cx.addElement(cx.elt('WikiLink', pos, pos + m[0].length)) : -1
      }
    }
  ]
}

/** [1], [12]: source numbers in Q&A answers. Parsed before Link, so [1][2] isn't taken as a reference link */
const Citation: MarkdownConfig = {
  defineNodes: ['Citation'],
  parseInline: [
    {
      name: 'Citation',
      before: 'Link',
      parse(cx, next, pos) {
        if (next !== 91 /* [ */ || cx.char(pos + 1) === 91) return -1
        const m = /^\[\d{1,3}\]/.exec(cx.slice(pos, Math.min(cx.end, pos + 6)))
        return m ? cx.addElement(cx.elt('Citation', pos, pos + m[0].length)) : -1
      }
    }
  ]
}

const base = markdownLanguage.parser as MarkdownParser
// Models often write \( \) and \[ \], so answers accept them too (notes only have $ and $$)
const math = mathMarkdown({ brackets: true })
const parser = base.configure([WikiLink, math])
const citationParser = base.configure([WikiLink, Citation, math])
// Notes only have $ and $$ (the same as the editor)
const noteParser = base.configure([WikiLink, mathMarkdown()])

/** Syntax marks that output no content */
const MARKS = new Set([
  'EmphasisMark',
  'CodeMark',
  'LinkMark',
  'HeaderMark',
  'QuoteMark',
  'ListMark',
  'StrikethroughMark',
  'URL',
  'LinkTitle',
  'LinkLabel',
  'CodeInfo'
])

function children(node: SyntaxNode): SyntaxNode[] {
  const out: SyntaxNode[] = []
  for (let c = node.firstChild; c; c = c.nextSibling) out.push(c)
  return out
}

export interface ParseOptions {
  /** Parse [n] as citation numbers */
  citations?: boolean
  /**
   * A whole note (PDF export): skips the frontmatter, accepts only $ / $$ math, and adds tables, images,
   * task items and code languages. path is the note's vault path, used to resolve image paths;
   * resolveAsset finds `![[name.png]]` embeds by name (createLinkResolver over the vault's images and PDFs).
   */
  note?: { path: string; resolveAsset?: (target: string) => string | null }
}

export function parseMarkdown(text: string, opts: ParseOptions = {}): MdBlock[] {
  const note = opts.note
  const src = note ? text.slice(frontmatterLength(text)) : text
  const slice = (from: number, to: number): string => src.slice(from, to)
  /** Inside a table cell, \| in code and math stands for | (in GFM a bare | always separates columns) */
  let inCell = false
  const unpipe = (s: string): string => (inCell ? s.replace(/\\\|/g, '|') : s)

  /** The inline content between from and to; anything outside child nodes is plain text */
  function inlines(node: SyntaxNode, from: number, to: number): MdInline[] {
    const out: MdInline[] = []
    const push = (s: string): void => {
      // Line breaks and continuation indentation inside a paragraph count as spaces
      const t = s.replace(/\n[ \t>]*/g, ' ')
      if (!t) return
      const last = out[out.length - 1]
      if (last?.t === 'text') last.text += t
      else out.push({ t: 'text', text: t })
    }
    let pos = from
    for (const c of children(node)) {
      if (c.to <= from || c.from >= to) continue
      if (c.from > pos) push(slice(pos, c.from))
      pos = c.to
      if (MARKS.has(c.name)) continue
      switch (c.name) {
        case 'StrongEmphasis':
          out.push({ t: 'strong', children: inlines(c, c.from, c.to) })
          break
        case 'Emphasis':
          out.push({ t: 'em', children: inlines(c, c.from, c.to) })
          break
        case 'Strikethrough':
          out.push({ t: 'del', children: inlines(c, c.from, c.to) })
          break
        case 'InlineCode': {
          const marks = children(c).filter((m) => m.name === 'CodeMark')
          const a = marks[0]?.to ?? c.from
          const b = marks.length > 1 ? marks[marks.length - 1].from : c.to
          out.push({ t: 'code', text: unpipe(slice(a, b).trim() || slice(a, b)) })
          break
        }
        case 'WikiLink': {
          const inner = slice(c.from + 2, c.to - 2)
          const target = wikilinkTarget(inner)
          const label = inner.includes('|') ? inner.slice(inner.indexOf('|') + 1) : inner
          if (target) out.push({ t: 'wikilink', target, label })
          else push(slice(c.from, c.to))
          break
        }
        case 'Link': {
          const marks = children(c).filter((m) => m.name === 'LinkMark')
          const url = c.getChild('URL')
          const labelEnd = marks.length > 1 ? marks[1].from : c.to
          const label = inlines(c, marks[0]?.to ?? c.from, labelEnd)
          const href = url ? slice(url.from, url.to) : ''
          if (href && isOpenableUrl(href)) out.push({ t: 'link', href, children: label })
          else
            for (const n of label) {
              if (n.t === 'text') push(n.text)
              else out.push(n)
            }
          break
        }
        case 'Citation':
          out.push({ t: 'cite', n: Number(slice(c.from + 1, c.to - 1)) })
          break
        case 'InlineMath': {
          const m = mathSource(c, slice)
          if (m.tex) out.push({ t: 'math', tex: unpipe(m.tex), display: m.display })
          else push(slice(c.from, c.to))
          break
        }
        case 'Image': {
          // Note mode only (chat keeps the source): ![[x.png]] / ![[x.pdf]] (no URL) are found by name; other ![[x]] stay text
          const url = c.getChild('URL')
          const wiki = note && !url ? /^!\[\[([^[\]\n]+)\]\]$/.exec(slice(c.from, c.to)) : null
          const wikiEmbed =
            wiki && note?.resolveAsset ? resolveWikiEmbed(wiki[1], note.resolveAsset) : null
          if (wikiEmbed && !('missing' in wikiEmbed)) {
            if (wikiEmbed.kind === 'pdf') out.push({ t: 'pdf', rel: wikiEmbed.rel })
            else {
              const { rel, alt, width, height, percent, align } = wikiEmbed
              out.push({
                t: 'image',
                rel,
                alt,
                ...(width ? { width } : {}),
                ...(height ? { height } : {}),
                ...(percent ? { percent } : {}),
                ...(align ? { align } : {})
              })
            }
            break
          }
          // ![alt](path) isn't an embed (only ![[…]] is, user decision 2026-12-14): kept as source, like in chat
          push(slice(c.from, c.to))
          break
        }
        case 'Escape':
          push(slice(c.from + 1, c.to))
          break
        case 'HardBreak':
          push(' ')
          break
        default:
          push(slice(c.from, c.to))
      }
    }
    if (pos < to) push(slice(pos, to))
    // Trim surrounding whitespace (after a heading's #, indentation at the start of a paragraph)
    const first = out[0]
    if (first?.t === 'text') first.text = first.text.trimStart()
    const last = out[out.length - 1]
    if (last?.t === 'text') last.text = last.text.trimEnd()
    return out.filter((n) => n.t !== 'text' || n.text)
  }

  function blocks(node: SyntaxNode): MdBlock[] {
    const out: MdBlock[] = []
    for (const c of children(node)) {
      if (MARKS.has(c.name)) continue
      const heading = /^(?:ATX|Setext)Heading(\d)$/.exec(c.name)
      if (heading) {
        out.push({ t: 'h', level: Number(heading[1]), children: inlines(c, c.from, c.to) })
        continue
      }
      switch (c.name) {
        case 'Paragraph':
          out.push({ t: 'p', children: inlines(c, c.from, c.to) })
          break
        case 'BulletList':
        case 'OrderedList': {
          const items = children(c).filter((i) => i.name === 'ListItem')
          const mark = items[0]?.getChild('ListMark')
          const start = mark ? parseInt(slice(mark.from, mark.to), 10) : 1
          const checks = note
            ? items.map((item) => {
                const marker = item.getChild('Task')?.getChild('TaskMarker')
                return marker ? /x/i.test(slice(marker.from, marker.to)) : null
              })
            : null
          out.push({
            t: 'list',
            ordered: c.name === 'OrderedList',
            start: Number.isFinite(start) ? start : 1,
            items: items.map(blocks),
            ...(checks?.some((x) => x !== null) ? { checks } : {})
          })
          break
        }
        case 'Task': {
          if (!note) {
            pushRaw(out, c)
            break
          }
          // The [ ] / [x] marker becomes the list's checks
          const marker = c.getChild('TaskMarker')
          out.push({ t: 'p', children: inlines(c, marker?.to ?? c.from, c.to) })
          break
        }
        case 'FencedCode':
        case 'CodeBlock': {
          const code = children(c).filter((x) => x.name === 'CodeText')
          const info = note ? c.getChild('CodeInfo') : null
          const lang = info ? slice(info.from, info.to).trim() : ''
          out.push({
            t: 'code',
            text: code.map((x) => slice(x.from, x.to)).join('\n'),
            ...(lang ? { lang } : {})
          })
          break
        }
        case 'Table':
          if (note) {
            out.push(table(c))
            break
          }
          pushRaw(out, c)
          break
        case 'Blockquote':
          out.push({ t: 'quote', children: blocks(c) })
          break
        case 'HorizontalRule':
          out.push({ t: 'hr' })
          break
        case 'BlockMath': {
          // Not closed yet (streaming) or empty blocks show the source
          const m = mathSource(c, slice)
          if (m.closed && m.tex) out.push({ t: 'math', tex: m.tex })
          else {
            const raw = slice(c.from, c.to).trim()
            if (raw) out.push({ t: 'p', children: [{ t: 'text', text: raw }] })
          }
          break
        }
        default:
          // Tables (in chat), HTML and so on: show the source
          pushRaw(out, c)
      }
    }
    return out
  }

  function pushRaw(out: MdBlock[], c: SyntaxNode): void {
    const raw = slice(c.from, c.to).trim()
    if (raw) out.push({ t: 'p', children: [{ t: 'text', text: raw }] })
  }

  /** A row's cells, split at the | delimiters (leading and trailing | produce no empty cells; the same as tables.ts) */
  function rowCells(row: SyntaxNode): MdInline[][] {
    const delims = children(row).filter((x) => x.name === 'TableDelimiter')
    const segs: [number, number][] = []
    let start = row.from
    for (const d of delims) {
      segs.push([start, d.from])
      start = d.to
    }
    segs.push([start, row.to])
    const blank = ([a, b]: [number, number]): boolean => slice(a, b).trim() === ''
    if (delims.length > 0 && blank(segs[0])) segs.shift()
    if (delims.length > 0 && segs.length > 0 && blank(segs[segs.length - 1])) segs.pop()
    inCell = true
    try {
      return segs.map(([a, b]) => {
        const cell = children(row).find((x) => x.name === 'TableCell' && x.from >= a && x.to <= b)
        return cell ? inlines(cell, cell.from, cell.to) : []
      })
    } finally {
      inCell = false
    }
  }

  function table(node: SyntaxNode): MdBlock {
    let head: MdInline[][] = []
    let align: Align[] = []
    const rows: MdInline[][][] = []
    for (const c of children(node)) {
      if (c.name === 'TableHeader') head = rowCells(c)
      else if (c.name === 'TableRow') rows.push(rowCells(c))
      else if (c.name === 'TableDelimiter' && align.length === 0)
        align = parseAlign(slice(c.from, c.to))
    }
    // The header sets the column count: short rows are padded, long rows are cut (the GFM rule)
    const width = head.length
    const fit = (row: MdInline[][]): MdInline[][] =>
      Array.from({ length: width }, (_, i) => row[i] ?? [])
    return {
      t: 'table',
      align: Array.from({ length: width }, (_, i) => align[i] ?? null),
      head,
      rows: rows.map(fit)
    }
  }

  const p = note ? noteParser : opts.citations ? citationParser : parser
  return blocks(p.parse(src).topNode)
}
