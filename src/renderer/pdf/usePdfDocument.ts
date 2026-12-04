import { useEffect, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { PdfNotFoundError, loadPdf } from './pdfjs'

export type PdfState =
  | { status: 'loading' }
  | { status: 'ready'; doc: PDFDocumentProxy }
  | { status: 'error'; message: string }

/** Loads a PDF in the vault and destroys it on unmount or when path/reloadKey changes */
export function usePdfDocument(path: string, reloadKey = 0): PdfState {
  const key = `${reloadKey}:${path}`
  // The result is tagged with the load it belongs to; while a newer load runs, the state is "loading"
  const [result, setResult] = useState<{ key: string; state: PdfState } | null>(null)
  useEffect(() => {
    const ac = new AbortController()
    let doc: PDFDocumentProxy | null = null
    loadPdf(path, ac.signal)
      .then((d) => {
        if (ac.signal.aborted) {
          void d.destroy()
          return
        }
        doc = d
        setResult({ key, state: { status: 'ready', doc: d } })
      })
      .catch((e) => {
        if (ac.signal.aborted) return
        const message =
          e instanceof PdfNotFoundError
            ? e.message
            : `Can't open the PDF: ${e instanceof Error ? e.message : String(e)}`
        setResult({ key, state: { status: 'error', message } })
      })
    return () => {
      ac.abort()
      void doc?.destroy()
    }
  }, [path, key])
  return result?.key === key ? result.state : { status: 'loading' }
}
