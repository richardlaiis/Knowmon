// Images in notes: the image widget for live rendering, pasting/dropping images into the editor,
// and inserting chosen files (images and PDFs, the "Insert file" button).
// Embeds are written ![[name]] (shared/assets.ts, resolved by name across the vault).
import { Facet, type EditorState, type Extension } from '@codemirror/state'
import { EditorView, WidgetType } from '@codemirror/view'
import {
  PDF_MIME,
  assetUrl,
  isPdfPath,
  pastedImageName,
  wikiEmbedAt,
  wikiEmbedMarkdown,
  withEmbedLayout,
  type EmbedAlign
} from '../../shared/assets'

/** Path of the note being edited; relative image paths are based on its folder */
export const notePath = Facet.define<string, string>({
  combine: (values) => values[values.length - 1] ?? ''
})

/** Finds an image or PDF by name for `![[name.png]]` (createLinkResolver over the vault's assets); none = nothing resolves */
export const embedResolver = Facet.define<
  (target: string) => string | null,
  (target: string) => string | null
>({
  combine: (values) => values[values.length - 1] ?? (() => null)
})

/** Size and layout of an image embed, from `![[x.png|…]]` (shared/assets.ts parseWikiEmbed) */
export interface ImageLayout {
  /** `|300` / `|300x200`, in CSS pixels */
  width?: number
  height?: number
  /** `|50%`: share of the note's width */
  percent?: number
  /** `|left` / `|center` / `|right`: own row, aligned */
  align?: EmbedAlign
}

/** The change a layout toolbar button makes to the `![[…]]` at pos (the widget's position), or null when there's none */
export function embedLayoutChange(
  state: EditorState,
  pos: number,
  change: Parameters<typeof withEmbedLayout>[1]
): { from: number; to: number; insert: string } | null {
  const line = state.doc.lineAt(pos)
  const hit = wikiEmbedAt(line.text, pos - line.from)
  if (!hit) return null
  const insert = withEmbedLayout(hit.inner, change)
  if (insert === hit.inner) return null
  return { from: line.from + hit.from + 3, to: line.from + hit.to - 2, insert }
}

/** The layout toolbar shown when hovering an image: alignment, width as a share of the note, and reset */
const TOOLS: { label: string; title: string; change: Parameters<typeof withEmbedLayout>[1] }[] = [
  { label: '⇤', title: 'Align left', change: { align: 'left' } },
  { label: '↔', title: 'Center', change: { align: 'center' } },
  { label: '⇥', title: 'Align right', change: { align: 'right' } },
  { label: '25%', title: 'A quarter of the note width', change: { size: { percent: 25 } } },
  { label: '50%', title: 'Half the note width', change: { size: { percent: 50 } } },
  { label: '75%', title: 'Three quarters of the note width', change: { size: { percent: 75 } } },
  { label: '100%', title: 'The full note width', change: { size: { percent: 100 } } },
  { label: '↺', title: 'Reset size and alignment', change: { align: null, size: null } }
]

export class ImageWidget extends WidgetType {
  constructor(
    /** Vault-relative path */
    readonly path: string,
    readonly alt: string,
    readonly layout: ImageLayout = {}
  ) {
    super()
  }
  eq(other: ImageWidget): boolean {
    const a = this.layout
    const b = other.layout
    return (
      other.path === this.path &&
      other.alt === this.alt &&
      a.width === b.width &&
      a.height === b.height &&
      a.percent === b.percent &&
      a.align === b.align
    )
  }
  toDOM(view: EditorView): HTMLElement {
    const { width, height, percent, align } = this.layout
    const wrap = document.createElement('span')
    wrap.className = 'cm-lp-image'
    // An aligned or percentage-wide image gets its own row (no text wrapping beside it: user decision 2026-12-14)
    if (align || percent) {
      wrap.classList.add('cm-lp-image-block')
      wrap.style.textAlign = align ?? 'left'
    }
    const frame = document.createElement('span')
    frame.className = 'cm-lp-image-frame'
    if (percent) frame.style.width = `${percent}%`
    const img = document.createElement('img')
    img.src = assetUrl(this.path)
    img.alt = this.alt
    img.title = this.alt || this.path
    img.draggable = false
    if (percent) img.style.width = '100%'
    else if (width) img.style.width = `${width}px`
    if (height && !percent) img.style.height = `${height}px`
    // The height is only known after the image loads, so have CodeMirror measure the line again
    img.onload = () => view.requestMeasure()
    img.onerror = () => {
      wrap.classList.remove('cm-lp-image-block')
      wrap.classList.add('cm-lp-image-missing')
      wrap.style.textAlign = ''
      wrap.textContent = `Image not found: ${this.path}`
      view.requestMeasure()
    }
    frame.append(img, this.toolbar(view, wrap))
    wrap.append(frame)
    return wrap
  }
  private toolbar(view: EditorView, wrap: HTMLElement): HTMLElement {
    const bar = document.createElement('span')
    bar.className = 'cm-lp-image-tools'
    for (const tool of TOOLS) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = tool.label
      button.title = tool.title
      const { align, size } = tool.change
      const active =
        (align && align === this.layout.align) || (size && size.percent === this.layout.percent)
      if (active) button.classList.add('active')
      // Keep the editor's focus and selection; the click itself rewrites the syntax
      button.onmousedown = (e) => e.preventDefault()
      button.onclick = (e) => {
        e.preventDefault()
        const change = embedLayoutChange(view.state, view.posAtDOM(wrap), tool.change)
        if (change) view.dispatch({ changes: change, userEvent: 'input.layout' })
      }
      bar.append(button)
    }
    return bar
  }
  /**
   * Clicking the image puts the cursor on the syntax (showing it raw); clicks on the toolbar belong to the toolbar
   */
  ignoreEvent(e: Event): boolean {
    return e.target instanceof Element && !!e.target.closest('.cm-lp-image-tools')
  }
}

/** `![[name.png]]` whose file isn't in the vault: a red box naming it, like a broken `![](…)` */
export class MissingEmbedWidget extends WidgetType {
  constructor(
    readonly target: string,
    readonly kind: 'image' | 'pdf'
  ) {
    super()
  }
  eq(other: MissingEmbedWidget): boolean {
    return other.target === this.target && other.kind === this.kind
  }
  toDOM(): HTMLElement {
    const wrap = document.createElement('span')
    wrap.className = 'cm-lp-image cm-lp-image-missing'
    wrap.textContent = `${this.kind === 'pdf' ? 'PDF' : 'Image'} not found: ${this.target}`
    return wrap
  }
  ignoreEvent(): boolean {
    return false
  }
}

export interface ImagePasteOptions {
  /** Saves a file and returns its vault-relative path (notes.saveAttachment) */
  save: (notePath: string, fileName: string, data: Uint8Array) => Promise<string>
  onError: (e: unknown) => void
  /** The vault's images and PDFs, so the inserted ![[name]] is the shortest target that stays unique */
  getAssets?: () => readonly string[]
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
 * Saves files (images or PDFs) to the vault (attachments/) and inserts ![[name]] for each, one per line,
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
  // The editor may have closed while saving
  if (saved.length === 0 || !view.dom.isConnected) return
  // Files saved together see each other, so two with the same name get distinguishing folders
  const assets = [...(opts.getAssets?.() ?? []), ...saved]
  const text = saved.map((p) => wikiEmbedMarkdown(p, assets)).join('\n')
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
