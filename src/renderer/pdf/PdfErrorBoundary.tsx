import { Component, type ReactNode } from 'react'

/** Keeps a failure inside pdf.js (or the viewer) from unmounting the whole app: shows the error in place instead */
export class PdfErrorBoundary extends Component<
  { children: ReactNode; className?: string },
  { error: string | null }
> {
  state = { error: null as string | null }

  static getDerivedStateFromError(e: unknown): { error: string } {
    return { error: e instanceof Error ? e.message : String(e) }
  }

  componentDidCatch(e: unknown): void {
    console.error('[pdf] viewer failed', e)
  }

  render(): ReactNode {
    if (this.state.error !== null) {
      return (
        <span className={this.props.className ?? 'pdf-message error'}>
          Can&apos;t show the PDF: {this.state.error}
        </span>
      )
    }
    return this.props.children
  }
}
