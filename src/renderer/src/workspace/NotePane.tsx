// One note tab: its own editor and the external-change notice. The file is read the first time the tab is shown, after which it stays mounted (hidden).
import { useCallback, useEffect, useRef, useState } from 'react'
import type { NoteSummary, VaultChange } from '../../../shared/types'
import { Editor, type Autosave, type EditorHandle } from '../../editor'

export interface NotePaneProps {
  path: string
  active: boolean
  preview: boolean
  autosave: Autosave
  /** While an in-app create/rename/delete is in progress, ignore the watcher's echo */
  isLocalOp: () => boolean
  getNotes: () => Promise<NoteSummary[]>
  /** The vault's PDFs, for [[ and ![]( autocompletion */
  getPdfs: () => readonly string[]
  /** The vault's images and PDFs, for ![[…]] embeds */
  assets: readonly string[]
  /** Saves a pasted, dropped or inserted file (notes.saveAttachment) and returns its vault path */
  saveAttachment: (notePath: string, fileName: string, data: Uint8Array) => Promise<string>
  onTogglePreview: () => void
  onOpenLink: (target: string, newTab: boolean) => void
  /** Opens a vault file (a PDF from its inline preview) */
  onOpenFile: (path: string, newTab: boolean) => void
  onError: (e: unknown) => void
  /** Summarizes this note (only the selection when there is one) */
  onSummarize: () => void
  onSelectionChange: (path: string, text: string) => void
  /** Scrolls to this line (search results); jumps again when n changes */
  reveal: { line: number; n: number } | null
  /** Exports the editor's current content (including unsaved edits) to PDF */
  onExportPdf: (doc: string) => void
  /** An export is running (the button is disabled) */
  exporting: boolean
  /** Incremented to export the active note (Ctrl/Cmd+P) */
  exportKey: number
}

interface Loaded {
  doc: string
  /** A new key on every load from disk, so the editor resets its content */
  key: number
}

export function NotePane(props: NotePaneProps): React.JSX.Element {
  const { path, active, preview, autosave, isLocalOp, onError } = props
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [externalChange, setExternalChange] = useState(false)
  // The editor's current content (not in state, to avoid re-rendering on every keystroke)
  const currentDoc = useRef('')
  // On rename the path changes, but the tab and editor aren't rebuilt
  const pathRef = useRef(path)
  useEffect(() => {
    pathRef.current = path
  })

  const apply = useCallback((doc: string): void => {
    currentDoc.current = doc
    setExternalChange(false)
    setLoaded((prev) => ({ doc, key: (prev?.key ?? 0) + 1 }))
  }, [])

  const load = useCallback(
    async (): Promise<void> => apply(await window.api.notes.read(pathRef.current)),
    [apply]
  )

  // Read the file the first time this tab is shown
  const wanted = active && !loaded
  useEffect(() => {
    if (!wanted) return
    let stale = false
    window.api.notes
      .read(pathRef.current)
      .then((doc) => !stale && apply(doc))
      .catch(onError)
    return () => {
      stale = true
    }
  }, [wanted, apply, onError])

  // External change to this note: reload if there's no unsaved content, otherwise show the notice bar
  const isLoaded = loaded !== null
  useEffect(() => {
    if (!isLoaded) return
    return window.api.vault.onChange(async (c: VaultChange) => {
      const p = pathRef.current
      if (c.type !== 'change' || c.path !== p || isLocalOp()) return
      if (autosave.isDirty(p)) {
        setExternalChange(true)
        return
      }
      const disk = await window.api.notes.read(p).catch(() => null)
      if (disk !== null && disk !== currentDoc.current && pathRef.current === p) await load()
    })
  }, [isLoaded, autosave, isLocalOp, load])

  // "Insert file": the system file dialog (images and PDFs); the files go to attachments/ and are inserted at the cursor
  const editor = useRef<EditorHandle | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  // Ctrl/Cmd+P: only keys that change after mounting count, and only the active tab exports
  const exportNow = useRef<() => void>(() => {})
  useEffect(() => {
    exportNow.current = () => {
      if (active && loaded) props.onExportPdf(currentDoc.current)
    }
  })
  const handledKey = useRef(props.exportKey)
  useEffect(() => {
    if (props.exportKey === handledKey.current) return
    handledKey.current = props.exportKey
    exportNow.current()
  }, [props.exportKey])

  return (
    <div className="note-pane" style={active ? undefined : { display: 'none' }}>
      {externalChange && (
        <div className="banner">
          This note was changed outside the app.
          <button
            onClick={() => {
              autosave.cancel()
              load().catch(onError)
            }}
          >
            Load external version
          </button>
          <button
            onClick={() => {
              setExternalChange(false)
              autosave.schedule(pathRef.current, currentDoc.current)
              void autosave.flush()
            }}
          >
            Keep my version
          </button>
        </div>
      )}
      <div className="note-title">
        <span className="note-path">{path.replace(/\.md$/i, '')}</span>
        <button
          className="mode-toggle"
          onClick={() => fileInput.current?.click()}
          disabled={!loaded}
          title="Insert images or PDFs (copied into attachments/)"
        >
          Insert file
        </button>
        <input
          ref={fileInput}
          type="file"
          multiple
          accept="image/*,.pdf,application/pdf"
          hidden
          onChange={(e) => {
            const files = [...(e.currentTarget.files ?? [])]
            // Reset so choosing the same file again fires change again
            e.currentTarget.value = ''
            if (files.length) void editor.current?.insertFiles(files)
          }}
        />
        <button
          className="mode-toggle"
          onClick={props.onSummarize}
          title="Summarize this note, or the selected text (Ctrl+Shift+S)"
        >
          Summarize
        </button>
        <button
          className="mode-toggle"
          onClick={() => props.onExportPdf(currentDoc.current)}
          disabled={props.exporting || !loaded}
          title="Export this note to PDF (Ctrl+P)"
        >
          Export PDF
        </button>
        <button
          className="mode-toggle"
          onClick={props.onTogglePreview}
          title="Toggle live preview / source mode (Ctrl+E)"
        >
          {preview ? 'Live preview' : 'Source'}
        </button>
      </div>
      {loaded && (
        <Editor
          path={path}
          docKey={String(loaded.key)}
          doc={loaded.doc}
          active={active}
          onChange={(doc) => {
            currentDoc.current = doc
            autosave.schedule(pathRef.current, doc)
          }}
          onSave={() => void autosave.flush()}
          livePreview={preview}
          getNotes={props.getNotes}
          getPdfs={props.getPdfs}
          assets={props.assets}
          onOpenLink={props.onOpenLink}
          onSelectionChange={(text) => props.onSelectionChange(pathRef.current, text)}
          reveal={props.reveal}
          saveAttachment={props.saveAttachment}
          onOpenFile={props.onOpenFile}
          handle={editor}
          onError={onError}
        />
      )}
    </div>
  )
}
