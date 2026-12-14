// The pages of a PDF in a scroll container. Pages are laid out at their final size straight away (so scrolling doesn't jump),
// but only pages near the visible area are drawn to a canvas; far-away canvases are released to save memory.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  RenderingCancelledException,
  TextLayer,
  type PDFDocumentProxy,
  type PDFPageProxy
} from 'pdfjs-dist/legacy/build/pdf.mjs'
import { currentPage, pageScrollTop, pageTops, type PageSize } from './layout'

/** Canvases larger than this many pixels are drawn at a lower resolution (Chromium's canvas limits and memory) */
const MAX_CANVAS_PIXELS = 16_777_216

export interface PdfPagesProps {
  doc: PDFDocumentProxy
  /** CSS pixels per PDF point */
  scale: number
  /** Selectable text over the pages (tab view); the inline preview leaves it out */
  textLayer?: boolean
  className?: string
  /** Page sizes at scale 1, once known (for fit width) */
  onSizes?: (sizes: PageSize[]) => void
  /** The 1-based page in the middle of the view */
  onPage?: (page: number) => void
  /** Reports the scroll container's width (for fit width) */
  onWidth?: (width: number) => void
  /** Scroll to this page (1-based) first, and keep it there while the scale settles, until the user scrolls */
  initialPage?: number
}

export function PdfPages(props: PdfPagesProps): React.JSX.Element {
  const { doc, scale, onSizes, onPage, onWidth } = props
  const scroller = useRef<HTMLDivElement>(null)
  const [pages, setPages] = useState<{ proxy: PDFPageProxy; size: PageSize }[] | null>(null)

  // Page sizes (getPage only parses the page dictionary; nothing is drawn yet)
  useEffect(() => {
    let stale = false
    Promise.all(Array.from({ length: doc.numPages }, (_, i) => doc.getPage(i + 1)))
      .then((proxies) => {
        if (stale) return
        const loaded = proxies.map((proxy) => {
          const vp = proxy.getViewport({ scale: 1 })
          return { proxy, size: { width: vp.width, height: vp.height } }
        })
        setPages(loaded)
        onSizes?.(loaded.map((p) => p.size))
      })
      .catch((e) => console.error('[pdf] reading pages failed', e))
    return () => {
      stale = true
    }
    // onSizes is a callback from the parent; only a new document needs the sizes again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc])

  // Width for fit width
  useEffect(() => {
    const el = scroller.current
    if (!el || !onWidth) return
    const ro = new ResizeObserver(() => onWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [onWidth])

  // Zooming keeps the same spot in the document in view (proportionally)
  const lastScale = useRef(scale)
  useLayoutEffect(() => {
    const el = scroller.current
    const prev = lastScale.current
    lastScale.current = scale
    if (!el || prev === scale || !pages) return
    const ratio = scale / prev
    el.scrollTop = (el.scrollTop + el.clientHeight / 2) * ratio - el.clientHeight / 2
  }, [scale, pages])

  const tops = pages
    ? pageTops(
        pages.map((p) => p.size),
        scale
      )
    : []

  // ![[x.pdf#page=5]]: pinned to that page (fit width may change the scale a few times) until the user scrolls
  const pinned = useRef(props.initialPage && props.initialPage > 1 ? props.initialPage : null)
  const pinnedTop = useRef<number | null>(null)
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el || !pages || pinned.current === null) return
    const top = pageScrollTop(
      pageTops(
        pages.map((p) => p.size),
        scale
      ),
      pinned.current
    )
    el.scrollTop = top
    pinnedTop.current = el.scrollTop
  }, [scale, pages])

  const reportPage = (): void => {
    const el = scroller.current
    if (el && pinnedTop.current !== null && Math.abs(el.scrollTop - pinnedTop.current) > 2) {
      pinned.current = null
      pinnedTop.current = null
    }
    if (el && onPage) onPage(currentPage(tops, el.scrollTop, el.clientHeight))
  }
  // The page number also changes when zooming or when the pages first appear
  useEffect(reportPage)

  return (
    <div ref={scroller} className={`pdf-pages ${props.className ?? ''}`} onScroll={reportPage}>
      {pages?.map((p, i) => (
        <Page
          key={i}
          page={p.proxy}
          size={p.size}
          scale={scale}
          root={scroller}
          textLayer={props.textLayer ?? false}
        />
      ))}
    </div>
  )
}

function Page(props: {
  page: PDFPageProxy
  size: PageSize
  scale: number
  root: React.RefObject<HTMLDivElement | null>
  textLayer: boolean
}): React.JSX.Element {
  const { page, scale, textLayer } = props
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)

  // Drawn while within about one screen of the visible area
  useEffect(() => {
    const el = box.current
    if (!el) return
    const io = new IntersectionObserver((entries) => setNear(entries[0].isIntersecting), {
      root: props.root.current,
      rootMargin: '100% 0px'
    })
    io.observe(el)
    return () => io.disconnect()
  }, [props.root])

  useEffect(() => {
    const c = canvas.current
    const t = text.current
    if (!c) return
    if (!near) {
      // Release the bitmap
      c.width = 0
      c.height = 0
      if (t) t.replaceChildren()
      return
    }
    const viewport = page.getViewport({ scale })
    const ratio = Math.min(
      window.devicePixelRatio || 1,
      Math.sqrt(MAX_CANVAS_PIXELS / Math.max(1, viewport.width * viewport.height))
    )
    c.width = Math.floor(viewport.width * ratio)
    c.height = Math.floor(viewport.height * ratio)
    let task: ReturnType<PDFPageProxy['render']> | null = null
    try {
      task = page.render({
        canvas: c,
        viewport,
        transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined
      })
      task.promise.catch((e) => {
        if (!(e instanceof RenderingCancelledException)) console.error('[pdf] render failed', e)
      })
    } catch (e) {
      // A page that can't be drawn stays blank; it must not take the app down
      console.error('[pdf] render failed', e)
    }
    let layer: TextLayer | null = null
    if (t && textLayer) {
      t.replaceChildren()
      try {
        layer = new TextLayer({
          textContentSource: page.streamTextContent(),
          container: t,
          viewport
        })
        layer.render().catch(() => {})
      } catch (e) {
        console.error('[pdf] text layer failed', e)
      }
    }
    return () => {
      task?.cancel()
      layer?.cancel()
    }
  }, [near, page, scale, textLayer])

  const width = Math.floor(props.size.width * scale)
  const height = Math.floor(props.size.height * scale)
  return (
    <div
      ref={box}
      className="pdf-page"
      style={
        {
          width,
          height,
          '--total-scale-factor': scale,
          '--scale-round-x': '1px',
          '--scale-round-y': '1px'
        } as React.CSSProperties
      }
    >
      <canvas ref={canvas} style={{ width, height }} />
      {textLayer && <div ref={text} className="textLayer" />}
    </div>
  )
}
