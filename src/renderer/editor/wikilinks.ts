// wikilinks in the editor: autocompleting note and PDF names after [[ (and images after ![[), and Ctrl/Cmd+click to open links
import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import { syntaxTree } from '@codemirror/language'
import { EditorState, type Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { imageMime } from '../../shared/assets'
import { createLinkResolver, linkTextFor, wikilinkTarget } from '../../shared/links'
import type { NoteSummary } from '../../shared/types'
import { nameOrPathScore, rankNotes } from '../src/lib/fuzzy'

const CODE_NODES = new Set(['InlineCode', 'FencedCode', 'CodeBlock', 'CodeText'])
const WIKILINK = /\[\[([^[\]\n]+?)\]\]/g

/** Whether [[... is being typed before the cursor (no | or # yet); returns the text typed so far */
export function openWikilinkQuery(textBefore: string): string | null {
  const m = /\[\[([^[\]|#\n]*)$/.exec(textBefore)
  return m ? m[1] : null
}

/** The wikilink target at col on the line (col is an index within the line) */
export function wikilinkAt(line: string, col: number): string | null {
  for (const m of line.matchAll(WIKILINK)) {
    if (col >= m.index && col <= m.index + m[0].length) return wikilinkTarget(m[1]) || null
  }
  return null
}

/** Autocompletion option: inserts the shortest target that resolves uniquely, moving the cursor after ]] once chosen */
export function wikilinkOptions(
  notes: readonly NoteSummary[],
  query: string,
  limit = 50
): { label: string; detail: string; text: string }[] {
  const resolve = createLinkResolver(notes.map((n) => n.path))
  return rankNotes(notes, query, [], limit).map((n) => {
    const folder = n.path.includes('/') ? n.path.slice(0, n.path.lastIndexOf('/')) : ''
    return { label: n.title, detail: folder, text: linkTextFor(n.path, resolve) }
  })
}

function pdfScore(query: string, path: string): number | null {
  return nameOrPathScore(query, path.slice(path.lastIndexOf('/') + 1), path)
}

/** Ranks PDFs by query on the file name (then the whole path), like notes; no query keeps them sorted by path */
export function rankPdfs(pdfPaths: readonly string[], query: string, limit = 50): string[] {
  const scored: { path: string; score: number }[] = []
  for (const path of pdfPaths) {
    const score = pdfScore(query, path)
    if (score !== null) scored.push({ path, score })
  }
  return scored
    .sort((a, b) => b.score - a.score || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    .slice(0, limit)
    .map((s) => s.path)
}

/** [[ options for PDFs: label is the file name; text is the shortest target that resolves uniquely among PDFs (with .pdf) */
export function pdfLinkOptions(
  pdfPaths: readonly string[],
  query: string,
  limit = 20
): { label: string; detail: string; text: string }[] {
  const resolve = createLinkResolver(pdfPaths)
  return rankPdfs(pdfPaths, query, limit).map((path) => {
    const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
    return {
      label: path.slice(path.lastIndexOf('/') + 1),
      detail: folder ? `PDF · ${folder}` : 'PDF',
      text: linkTextFor(path, resolve)
    }
  })
}

/**
 * ![[ options for images: ranked like PDFs; text is the shortest target that resolves uniquely among all the vault's
 * images and PDFs (the embed resolver's list), keeping the extension
 */
export function imageEmbedOptions(
  assetPaths: readonly string[],
  query: string,
  limit = 20
): LinkOption[] {
  const resolve = createLinkResolver(assetPaths)
  const images = assetPaths.filter((p) => imageMime(p))
  return rankPdfs(images, query, limit).map((path) => {
    const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
    return {
      label: path.slice(path.lastIndexOf('/') + 1),
      detail: folder ? `Image · ${folder}` : 'Image',
      text: linkTextFor(path, resolve),
      type: 'image'
    }
  })
}

export type LinkOption = { label: string; detail: string; text: string; type?: 'pdf' | 'image' }

/**
 * All [[ options: notes and PDFs merged by how well they match (the same scoring for both), so a close PDF match
 * isn't buried under loose note matches. With no query, notes come first (by recency), then PDFs.
 */
export function linkOptions(
  notes: readonly NoteSummary[],
  pdfPaths: readonly string[],
  query: string
): LinkOption[] {
  const noteOpts = wikilinkOptions(notes, query)
  const pdfOpts: LinkOption[] = pdfLinkOptions(pdfPaths, query).map((o) => ({ ...o, type: 'pdf' }))
  if (!query.trim()) return [...noteOpts, ...pdfOpts]
  const ranked = rankNotes(notes, query, [], noteOpts.length)
  const scoreOfNote = ranked.map(
    (n) => nameOrPathScore(query, n.title, n.path.replace(/\.md$/i, '')) ?? 0
  )
  const scoreOfPdf = rankPdfs(pdfPaths, query, pdfOpts.length).map((p) => pdfScore(query, p) ?? 0)
  // Merge the two sorted lists; ties go to notes
  const out: LinkOption[] = []
  let i = 0
  let j = 0
  while (i < noteOpts.length || j < pdfOpts.length) {
    if (j >= pdfOpts.length || (i < noteOpts.length && scoreOfNote[i] >= scoreOfPdf[j]))
      out.push(noteOpts[i++])
    else out.push(pdfOpts[j++])
  }
  return out
}

function inCode(state: EditorState, pos: number): boolean {
  for (let n: SyntaxNode | null = syntaxTree(state).resolveInner(pos, 1); n; n = n.parent) {
    if (CODE_NODES.has(n.name)) return true
  }
  return false
}

export interface WikilinkOptions {
  getNotes: () => Promise<NoteSummary[]>
  /** Vault-relative paths of the PDFs in the vault, also offered after [[ */
  getPdfs: () => readonly string[]
  /** The vault's images and PDFs; images are offered first after ![[ */
  getAssets?: () => readonly string[]
  /** newTab: Ctrl/Cmd+Shift+click */
  onOpen: (target: string, newTab: boolean) => void
}

export function wikilinks({ getNotes, getPdfs, getAssets, onOpen }: WikilinkOptions): Extension {
  const source = async (ctx: CompletionContext): Promise<CompletionResult | null> => {
    const line = ctx.state.doc.lineAt(ctx.pos)
    const query = openWikilinkQuery(line.text.slice(0, ctx.pos - line.from))
    if (query === null || inCode(ctx.state, ctx.pos)) return null
    const notes = await getNotes()
    if (ctx.aborted) return null
    const from = ctx.pos - query.length
    // ![[ is usually an image: offer images first, then notes and PDFs
    const embed = ctx.state.sliceDoc(from - 3, from) === '![['
    const found = [
      ...(embed && getAssets ? imageEmbedOptions(getAssets(), query) : []),
      ...linkOptions(notes, getPdfs(), query)
    ]
    const options: Completion[] = found.map((o, i) => ({
      label: o.label,
      detail: o.detail,
      type: o.type,
      boost: -i,
      apply: (view, _c, a, b) => {
        // closeBrackets has usually added ]] already; if so, replace it too
        const end = view.state.sliceDoc(b, b + 2) === ']]' ? b + 2 : b
        const insert = o.text + ']]'
        view.dispatch({
          changes: { from: a, to: end, insert },
          selection: { anchor: a + insert.length },
          userEvent: 'input.complete'
        })
      }
    }))
    return { from, options, filter: false }
  }

  return [
    EditorState.languageData.of(() => [{ autocomplete: source }]),
    EditorView.domEventHandlers({
      mousedown(e, view) {
        if (!(e.ctrlKey || e.metaKey) || e.button !== 0) return false
        // A rendered table (tables.ts) has no matching source position, so read data-target directly
        const inTable = (e.target as HTMLElement).closest?.<HTMLElement>(
          '.cm-lp-table [data-target]'
        )
        if (inTable?.dataset.target) {
          e.preventDefault()
          onOpen(inTable.dataset.target, e.shiftKey)
          return true
        }
        const pos = view.posAtCoords({ x: e.clientX, y: e.clientY })
        if (pos === null || inCode(view.state, pos)) return false
        const line = view.state.doc.lineAt(pos)
        const target = wikilinkAt(line.text, pos - line.from)
        if (!target) return false
        e.preventDefault()
        onOpen(target, e.shiftKey)
        return true
      }
    })
  ]
}
