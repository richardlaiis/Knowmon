// Images in notes: the image widget for live rendering, pasting/dropping images into the editor,
// and inserting chosen files (images and PDFs, the "Insert file" button).
// For the path rules (only paths relative to the note), see shared/assets.ts.
import { Facet, type Extension } from '@codemirror/state'
import { EditorView, WidgetType } from '@codemirror/view'
import { PDF_MIME, assetUrl, embedMarkdown, isPdfPath, pastedImageName } from '../../shared/assets'

/** Path of the note being edited; relative image paths are based on its folder */
export const notePath = Facet.define<string, string>({
  combine: (values) => values[values.length - 1] ?? ''
})

export class ImageWidget extends WidgetType {
  constructor(
    /** Vault-relative path */
    readonly path: string,
    readonly alt: string
  ) {
    super()
  }
  eq(other: ImageWidget): boolean {
    return other.path === this.path && other.alt === this.alt
  }
  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement('span')
    wrap.className = 'cm-lp-image'
    const img = document.createElement('img')
    img.src = assetUrl(this.path)
    img.alt = this.alt
    img.title = this.alt || this.path
    img.draggable = false
    // The height is only known after the image loads, so have CodeMirror measure the line again
    img.onload = () => view.requestMeasure()
    img.onerror = () => {
      wrap.classList.add('cm-lp-image-missing')
      wrap.textContent = `Image not found: ${this.path}`
      view.requestMeasure()
    }
    wrap.append(img)
    return wrap
  }
  /** Where the editor puts the cursor when the image is clicked (showing the raw syntax) */
  ignoreEvent(): boolean {
    return false
  }
}

export interface ImagePasteOptions {
  /** Saves a file and returns its vault-relative path (notes.saveAttachment) */
  save: (notePath: string, fileName: string, data: Uint8Array) => Promise<string>
  onError: (e: unknown) => void
}

function imageFiles(data: DataTransfer | null): File[] {
  return [...(data?.files ?? [])].filter((f) => f.type.startsWith('image/'))
}

/** The name a file is saved under: pasted/dropped images get a name from pastedImageName, PDFs keep theirs */
function attachmentName(f: File): string {
  if (isPdfPath(f.name)) return f.name
  if (f.type === PDF_MIME) return `${f.name || 'Document'}.pdf`
  return pastedImageName(f.name, f.type, new Date())
}

/**
 * Saves files (images or PDFs) to the vault (attachments/) and inserts ![](relative path) for each, one per line,
 * at pos, or over the selection when pos is null. Files that fail are reported through onError; the rest are still inserted.
 */
export async function insertAttachments(
  view: EditorView,
  files: File[],
  pos: number | null,
  opts: ImagePasteOptions
): Promise<void> {
  const saved: string[] = []
  for (const f of files) {
    try {
      const data = new Uint8Array(await f.arrayBuffer())
      saved.push(await opts.save(view.state.facet(notePath), attachmentName(f), data))
    } catch (e) {
      opts.onError(e)
    }
  }
  // The editor may have closed while saving, and the note may have been renamed, so the relative path uses the path at insertion time
  if (saved.length === 0 || !view.dom.isConnected) return
  const note = view.state.facet(notePath)
  const text = saved.map((p) => embedMarkdown(note, p)).join('\n')
  const range =
    pos === null
      ? view.state.selection.main
      : { from: Math.min(pos, view.state.doc.length), to: Math.min(pos, view.state.doc.length) }
  view.dispatch({
    changes: { from: range.from, to: range.to, insert: text },
    selection: { anchor: range.from + text.length },
    scrollIntoView: true,
    userEvent: 'input.paste'
  })
}

/**
 * When an image is pasted or dropped, saves it to the vault (attachments/) and inserts ![](relative path) at the cursor or drop position.
 * When the clipboard also has text (for example copied from a word processor), it's pasted as ordinary text.
 */
export function imagePaste(opts: ImagePasteOptions): Extension {
  return EditorView.domEventHandlers({
    paste(e, view) {
      const files = imageFiles(e.clipboardData)
      if (files.length === 0 || e.clipboardData?.getData('text/plain')) return false
      e.preventDefault()
      void insertAttachments(view, files, null, opts)
      return true
    },
    drop(e, view) {
      const files = imageFiles(e.dataTransfer)
      if (files.length === 0) return false
      e.preventDefault()
      void insertAttachments(view, files, view.posAtCoords({ x: e.clientX, y: e.clientY }), opts)
      return true
    }
  })
}
