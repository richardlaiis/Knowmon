// The PDF tab's viewer: toolbar (page n / N, zoom) and the pages with selectable text. Loaded lazily (pdf.js is large).
import { useCallback, useState } from 'react'
import { PdfPages } from './PdfPages'
import { fitWidthScale, stepZoom, zoomLabel, type PageSize } from './layout'
import { usePdfDocument } from './usePdfDocument'

export default function PdfViewer(props: {
  path: string
  /** Bumped when the file changes on disk */
  reloadKey: number
}): React.JSX.Element {
  const state = usePdfDocument(props.path, props.reloadKey)
  const [sizes, setSizes] = useState<PageSize[]>([])
  const [width, setWidth] = useState(0)
  const [page, setPage] = useState(0)
  /** null: fit width (follows the window); otherwise a fixed scale */
  const [zoom, setZoom] = useState<number | null>(null)
  const fit = fitWidthScale(sizes, width)
  const scale = zoom ?? fit
  const onWidth = useCallback((w: number) => setWidth(w), [])

  if (state.status === 'error') return <div className="pdf-message error">{state.message}</div>
  return (
    <>
      <div className="pdf-toolbar">
        <span className="pdf-page-count">
          {state.status === 'ready' ? `Page ${page} / ${state.doc.numPages}` : 'Loading…'}
        </span>
        <button
          className="mode-toggle"
          onClick={() => setZoom(stepZoom(scale, -1))}
          title="Zoom out"
          aria-label="Zoom out"
        >
          −
        </button>
        <span className="pdf-zoom">{zoomLabel(scale)}</span>
        <button
          className="mode-toggle"
          onClick={() => setZoom(stepZoom(scale, 1))}
          title="Zoom in"
          aria-label="Zoom in"
        >
          +
        </button>
        <button
          className="mode-toggle"
          onClick={() => setZoom(null)}
          disabled={zoom === null}
          title="Fit the page width to the window"
        >
          Fit width
        </button>
      </div>
      {state.status === 'ready' && (
        <PdfPages
          doc={state.doc}
          scale={scale}
          textLayer
          className="pdf-tab-pages"
          onSizes={setSizes}
          onPage={setPage}
          onWidth={onWidth}
        />
      )}
    </>
  )
}
