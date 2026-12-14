// The inline preview of ![](x.pdf) in a note: a fixed-height box with the pages at fit width. Loaded lazily from editor/pdfEmbed.ts.
import { useCallback, useState } from 'react'
import { PdfErrorBoundary } from './PdfErrorBoundary'
import { PdfPages } from './PdfPages'
import { fitWidthScale, type PageSize } from './layout'
import { usePdfDocument } from './usePdfDocument'

interface PdfEmbedProps {
  path: string
  /** The page scrolled to first (1-based) */
  initialPage?: number
  /** Opens the PDF in its own tab (new tab with Ctrl/Cmd or middle click) */
  onOpen: (newTab: boolean) => void
  /** The widget's height changed (loading → pages), so CodeMirror must measure again */
  onLayout: () => void
}

/** The preview inside an error boundary, so a pdf.js failure stays inside the widget */
export default function PdfEmbedRoot(props: PdfEmbedProps): React.JSX.Element {
  return (
    <PdfErrorBoundary className="cm-lp-image-missing">
      <PdfEmbed {...props} />
    </PdfErrorBoundary>
  )
}

function PdfEmbed(props: PdfEmbedProps): React.JSX.Element {
  const state = usePdfDocument(props.path)
  const [sizes, setSizes] = useState<PageSize[]>([])
  const [width, setWidth] = useState(0)
  const onWidth = useCallback((w: number) => setWidth(w), [])
  const { onLayout } = props
  const onSizes = useCallback(
    (s: PageSize[]) => {
      setSizes(s)
      onLayout()
    },
    [onLayout]
  )
  const name = props.path.slice(props.path.lastIndexOf('/') + 1)

  if (state.status === 'error') {
    return <span className="cm-lp-image-missing">{state.message}</span>
  }
  return (
    <>
      <span className="cm-lp-pdf-header" title={props.path}>
        <span className="cm-lp-pdf-name">{name}</span>
        <span className="cm-lp-pdf-pages">
          {state.status === 'ready'
            ? `${state.doc.numPages} page${state.doc.numPages === 1 ? '' : 's'}`
            : 'Loading…'}
        </span>
        <button
          className="mode-toggle"
          title="Open the PDF in a tab (Ctrl+click: new tab)"
          onClick={(e) => props.onOpen(e.ctrlKey || e.metaKey)}
          onAuxClick={(e) => e.button === 1 && props.onOpen(true)}
        >
          Open
        </button>
      </span>
      {state.status === 'ready' && (
        <PdfPages
          doc={state.doc}
          scale={fitWidthScale(sizes, width)}
          className="cm-lp-pdf-pages"
          initialPage={props.initialPage}
          onSizes={onSizes}
          onWidth={onWidth}
        />
      )}
    </>
  )
}
