// ![](x.pdf) in live preview: a widget with an inline PDF preview. The React component and pdf.js are loaded
// only when a note first shows a PDF (dynamic import), so notes without PDFs don't pay for them.
import { Facet } from '@codemirror/state'
import { EditorView, WidgetType } from '@codemirror/view'
import type { Root } from 'react-dom/client'

/** Opens a vault file (a PDF) in a tab; set by the Editor */
export const openFile = Facet.define<
  (path: string, newTab: boolean) => void,
  ((path: string, newTab: boolean) => void) | null
>({
  combine: (values) => values[values.length - 1] ?? null
})

/** Height of the preview box (header + pages), also CodeMirror's estimate before it is measured */
export const PDF_EMBED_HEIGHT = 520

/**
 * React state per widget DOM. Kept with the DOM rather than the widget: when a new, equal widget replaces an old one,
 * CodeMirror keeps the DOM and later calls destroy on the new widget.
 */
const mounted = new WeakMap<HTMLElement, { root: Root | null; destroyed: boolean }>()

export class PdfEmbedWidget extends WidgetType {
  constructor(
    /** Vault-relative path */
    readonly path: string,
    /** `![[x.pdf#page=5]]`: the page shown first (1-based) */
    readonly page?: number
  ) {
    super()
  }
  eq(other: PdfEmbedWidget): boolean {
    return other.path === this.path && other.page === this.page
  }
  get estimatedHeight(): number {
    return PDF_EMBED_HEIGHT
  }
  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement('span')
    wrap.className = 'cm-lp-pdf'
    wrap.style.height = `${PDF_EMBED_HEIGHT}px`
    const path = this.path
    const initialPage = this.page
    const state: { root: Root | null; destroyed: boolean } = { root: null, destroyed: false }
    mounted.set(wrap, state)
    void Promise.all([import('react'), import('react-dom/client'), import('../pdf/PdfEmbed')])
      .then(([React, { createRoot }, { default: PdfEmbed }]) => {
        if (state.destroyed) return
        state.root = createRoot(wrap)
        state.root.render(
          React.createElement(PdfEmbed, {
            path,
            initialPage,
            onOpen: (newTab: boolean) => view.state.facet(openFile)?.(path, newTab),
            onLayout: () => view.requestMeasure()
          })
        )
      })
      .catch((e) => {
        wrap.classList.add('cm-lp-image-missing')
        wrap.style.height = ''
        wrap.textContent = `Can't show the PDF: ${e instanceof Error ? e.message : String(e)}`
      })
    return wrap
  }
  destroy(dom: HTMLElement): void {
    const state = mounted.get(dom)
    if (!state) return
    state.destroyed = true
    const root = state.root
    state.root = null
    // CodeMirror may destroy widgets while React is rendering elsewhere; unmount outside that
    if (root) queueMicrotask(() => root.unmount())
  }
  /**
   * Scrolling, selecting and clicking inside the preview belong to the preview, not the editor.
   * Clicking the header (except its button) puts the cursor on the syntax, like clicking an image.
   */
  ignoreEvent(e: Event): boolean {
    const t = e.target
    if (!(t instanceof Element)) return true
    return !(t.closest('.cm-lp-pdf-header') && !t.closest('button'))
  }
}
