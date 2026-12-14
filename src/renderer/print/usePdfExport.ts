// Runs a PDF export: renders the job into #print-root, waits until it's fully laid out (code highlighting,
// images, fonts), then asks main to print the window to PDF. One export at a time.
import { useCallback, useRef, useState } from 'react'
import type { PdfExportOptions } from '../../shared/types'
import { readColors } from '../graph/style'
import { graphSvg, type GraphSnapshot, type SvgModel } from './graphSvg'
import { noteName } from './note'

/** What the caller asks to export */
export type ExportRequest =
  | { kind: 'note'; path: string; doc: string; assets?: readonly string[] }
  | {
      kind: 'graph'
      snapshot: GraphSnapshot
      labels: boolean
      caption: string
      fileName: string
    }

/** What PrintRoot renders */
export type PrintJob =
  | { kind: 'note'; path: string; doc: string; assets?: readonly string[] }
  | { kind: 'graph'; model: SvgModel; caption: string }

/** The PDF's Title metadata (printToPDF takes it from document.title): the note's name, or the graph's file name */
export function pdfTitle(req: ExportRequest): string {
  return req.kind === 'note' ? noteName(req.path) : req.fileName
}

export function printRootElement(): HTMLElement | null {
  return document.getElementById('print-root')
}

const nextFrame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()))

export interface PdfExport {
  job: PrintJob | null
  busy: boolean
  /** PrintRoot calls this once the job is in the DOM */
  onReady: () => void
  /** Returns the saved path, or null when cancelled (or another export is running) */
  run: (req: ExportRequest) => Promise<string | null>
}

export function usePdfExport(): PdfExport {
  const [job, setJob] = useState<PrintJob | null>(null)
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  const ready = useRef<(() => void) | null>(null)

  const onReady = useCallback(() => {
    ready.current?.()
    ready.current = null
  }, [])

  const run = useCallback(async (req: ExportRequest): Promise<string | null> => {
    const root = printRootElement()
    if (running.current || !root) return null
    running.current = true
    setBusy(true)
    const appTitle = document.title
    try {
      let opts: PdfExportOptions
      let next: PrintJob
      if (req.kind === 'note') {
        next = req
        opts = { fileName: noteName(req.path), pageNumbers: true }
      } else {
        // #print-root always has the light theme's colors
        const model = graphSvg(req.snapshot, readColors(root), { labels: req.labels })
        next = { kind: 'graph', model, caption: req.caption }
        opts = { fileName: req.fileName, landscape: model.viewBox.width > model.viewBox.height }
      }
      const shown = new Promise<void>((resolve) => (ready.current = resolve))
      setJob(next)
      await shown
      // Lay it out now, so the fonts it uses (KaTeX) start loading before fonts.ready is checked
      void root.offsetHeight
      await Promise.all(
        Array.from(root.querySelectorAll('img'), (img) => img.decode().catch(() => undefined))
      )
      await nextFrame()
      await document.fonts.ready
      await nextFrame()
      document.title = pdfTitle(req)
      return await window.api.export.pdf(opts)
    } finally {
      document.title = appTitle
      ready.current = null
      setJob(null)
      setBusy(false)
      running.current = false
    }
  }, [])

  return { job, busy, onReady, run }
}
