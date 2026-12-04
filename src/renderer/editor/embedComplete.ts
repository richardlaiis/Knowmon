// Autocompleting PDF paths inside ![](…): typing ![]( lists the vault's PDFs and fills in the path relative to the note,
// which then shows the inline preview (editor/pdfEmbed.ts). Images aren't listed: the renderer has no list of them.
import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import { syntaxTree } from '@codemirror/language'
import { EditorState, type Extension } from '@codemirror/state'
import type { SyntaxNode } from '@lezer/common'
import { relativeToNote } from '../../shared/assets'
import { notePath } from './images'
import { rankPdfs } from './wikilinks'

const CODE_NODES = new Set(['InlineCode', 'FencedCode', 'CodeBlock', 'CodeText'])

/**
 * Whether an embed's path is being typed before the cursor: `![alt](` then an unfinished path, optionally after `<`.
 * Returns the typed path and where it starts (offset in textBefore, after the `(` or `<`).
 */
export function openEmbedQuery(textBefore: string): { query: string; from: number } | null {
  const m = /!\[[^\]\n]*\]\((<?)([^()<>\n]*)$/.exec(textBefore)
  if (!m) return null
  return { query: m[2], from: textBefore.length - m[2].length }
}

/** The path to insert for a PDF: relative to the note; wrapped in < > when it has spaces or parentheses (unless < is already typed) */
export function embedPathText(note: string, pdf: string, hasOpeningAngle: boolean): string {
  const rel = relativeToNote(note, pdf)
  if (hasOpeningAngle) return `${rel}>`
  return /[\s()<>]/.test(rel) ? `<${rel}>` : rel
}

function inCode(state: EditorState, pos: number): boolean {
  for (let n: SyntaxNode | null = syntaxTree(state).resolveInner(pos, 1); n; n = n.parent) {
    if (CODE_NODES.has(n.name)) return true
  }
  return false
}

export function embedComplete(getPdfs: () => readonly string[]): Extension {
  const source = (ctx: CompletionContext): CompletionResult | null => {
    const line = ctx.state.doc.lineAt(ctx.pos)
    const before = line.text.slice(0, ctx.pos - line.from)
    const open = openEmbedQuery(before)
    if (!open || inCode(ctx.state, ctx.pos)) return null
    const pdfs = rankPdfs(getPdfs(), open.query, 30)
    if (pdfs.length === 0) return null
    const angle = before[open.from - 1] === '<'
    const options: Completion[] = pdfs.map((pdf, i) => {
      const folder = pdf.includes('/') ? pdf.slice(0, pdf.lastIndexOf('/')) : ''
      return {
        label: pdf.slice(pdf.lastIndexOf('/') + 1),
        detail: folder ? `PDF · ${folder}` : 'PDF',
        type: 'pdf',
        boost: -i,
        apply: (view, _c, a, b) => {
          // closeBrackets has usually added ) already (and > after <); replace those too
          let end = b
          if (angle && view.state.sliceDoc(end, end + 1) === '>') end++
          if (view.state.sliceDoc(end, end + 1) === ')') end++
          const insert = embedPathText(view.state.facet(notePath), pdf, angle) + ')'
          view.dispatch({
            changes: { from: a, to: end, insert },
            selection: { anchor: a + insert.length },
            userEvent: 'input.complete'
          })
        }
      }
    })
    return { from: line.from + open.from, options, filter: false }
  }
  return EditorState.languageData.of(() => [{ autocomplete: source }])
}
