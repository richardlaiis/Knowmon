// Renders the current print job into #print-root (outside the app's #root, so print CSS can show only this)
import { createPortal } from 'react-dom'
import { GraphPrint } from './GraphPrint'
import { NotePrint } from './NotePrint'
import { printRootElement, type PrintJob } from './usePdfExport'

export function PrintRoot({
  job,
  onReady
}: {
  job: PrintJob | null
  onReady: () => void
}): React.JSX.Element | null {
  const root = printRootElement()
  if (!job || !root) return null
  return createPortal(
    job.kind === 'note' ? (
      <NotePrint path={job.path} doc={job.doc} assets={job.assets} onReady={onReady} />
    ) : (
      <GraphPrint model={job.model} caption={job.caption} onReady={onReady} />
    ),
    root
  )
}
