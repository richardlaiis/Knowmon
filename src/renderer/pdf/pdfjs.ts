// pdf.js setup: one shared worker, and PDFs read from the vault through knowmon-asset://.
// The legacy build is used: the modern one needs JS features (Map.prototype.getOrInsertComputed) that Electron 39's
// Chromium doesn't have yet; the legacy build carries polyfills, in the worker too.
// pdf.js's data files (cMaps for CJK text in PDFs without embedded fonts, standard fonts, wasm image decoders)
// are served by main from the pdfjs-dist package at knowmon-asset://pdfjs/ (see src/main/vault/assets.ts).
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy
} from 'pdfjs-dist/legacy/build/pdf.mjs'
import PdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker'
import { PDFJS_ASSET_ORIGIN, assetUrl } from '../../shared/assets'

let workerReady = false

/** A single worker for every document (pdf.js reuses a port given in GlobalWorkerOptions) */
function ensureWorker(): void {
  if (workerReady) return
  GlobalWorkerOptions.workerPort = new PdfjsWorker()
  workerReady = true
}

export class PdfNotFoundError extends Error {}

/**
 * Loads a PDF in the vault. The bytes are fetched here (rather than giving pdf.js the URL) so a missing file
 * is a clear PdfNotFoundError; the caller must destroy() the document when done.
 */
export async function loadPdf(rel: string, signal?: AbortSignal): Promise<PDFDocumentProxy> {
  ensureWorker()
  const res = await fetch(assetUrl(rel), { signal })
  if (!res.ok) throw new PdfNotFoundError(`PDF not found: ${rel}`)
  const data = new Uint8Array(await res.arrayBuffer())
  const task = getDocument({
    data,
    cMapUrl: `${PDFJS_ASSET_ORIGIN}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${PDFJS_ASSET_ORIGIN}standard_fonts/`,
    wasmUrl: `${PDFJS_ASSET_ORIGIN}wasm/`,
    iccUrl: `${PDFJS_ASSET_ORIGIN}iccs/`
  })
  const onAbort = (): void => void task.destroy()
  signal?.addEventListener('abort', onAbort)
  try {
    return await task.promise
  } finally {
    signal?.removeEventListener('abort', onAbort)
  }
}
