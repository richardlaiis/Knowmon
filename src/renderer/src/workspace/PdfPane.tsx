// One PDF tab: the file path and the viewer. pdf.js is loaded the first time a PDF tab is shown; like note tabs,
// the pane stays mounted (hidden) when another tab is active, so it keeps its scroll position and zoom.
import { Suspense, lazy, useEffect, useState } from 'react'
import type { VaultChange } from '../../../shared/types'
import { PdfErrorBoundary } from '../../pdf/PdfErrorBoundary'

const PdfViewer = lazy(() => import('../../pdf/PdfViewer'))

export function PdfPane(props: { path: string; active: boolean }): React.JSX.Element {
  const { path, active } = props
  // Load only once the tab has been shown (restored tabs don't all load at startup)
  const [shown, setShown] = useState(active)
  if (active && !shown) setShown(true)
  // Reload when the file is replaced on disk
  const [reloadKey, setReloadKey] = useState(0)
  useEffect(
    () =>
      window.api.vault.onChange((c: VaultChange) => {
        if (c.path === path && c.type !== 'unlink') setReloadKey((k) => k + 1)
      }),
    [path]
  )

  return (
    <div className="note-pane pdf-pane" style={active ? undefined : { display: 'none' }}>
      <div className="note-title">
        <span className="note-path">{path}</span>
      </div>
      {shown && (
        <PdfErrorBoundary key={`${path}:${reloadKey}`}>
          <Suspense fallback={<div className="pdf-message">Loading…</div>}>
            <PdfViewer path={path} reloadKey={reloadKey} />
          </Suspense>
        </PdfErrorBoundary>
      )}
    </div>
  )
}
