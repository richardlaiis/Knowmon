// Page layout and zoom for the PDF viewer (pure functions). Sizes are in PDF points (1/72 in) at scale 1;
// on screen a point is `scale` CSS pixels (pdf.js's viewport scale).

export interface PageSize {
  width: number
  height: number
}

/** Space between pages and around them, in CSS pixels */
export const PAGE_GAP = 12

export const MIN_SCALE = 0.25
export const MAX_SCALE = 5

/** Zoom levels the −/+ buttons step through */
export const ZOOM_STEPS = [
  0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5
]

export function clampScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
}

/** The scale at which the widest page fills the container's width (minus the gaps on both sides) */
export function fitWidthScale(pages: PageSize[], containerWidth: number): number {
  const widest = Math.max(0, ...pages.map((p) => p.width))
  if (widest <= 0 || containerWidth <= 0) return 1
  return clampScale((containerWidth - 2 * PAGE_GAP) / widest)
}

/** The next zoom step above (dir = 1) or below (dir = -1) the current scale, which may lie between steps (fit width) */
export function stepZoom(scale: number, dir: 1 | -1): number {
  const eps = 1e-3
  if (dir > 0) return ZOOM_STEPS.find((s) => s > scale + eps) ?? MAX_SCALE
  for (let i = ZOOM_STEPS.length - 1; i >= 0; i--)
    if (ZOOM_STEPS[i] < scale - eps) return ZOOM_STEPS[i]
  return MIN_SCALE
}

/** Top offset of each page (CSS pixels) inside the scrolled content, with PAGE_GAP before the first page and between pages */
export function pageTops(pages: PageSize[], scale: number): number[] {
  const tops: number[] = []
  let y = PAGE_GAP
  for (const p of pages) {
    tops.push(y)
    y += Math.floor(p.height * scale) + PAGE_GAP
  }
  return tops
}

/** Scroll position that puts page (1-based, clamped to the document) at the top of the view, just below the gap */
export function pageScrollTop(tops: number[], page: number): number {
  if (tops.length === 0) return 0
  const i = Math.min(tops.length, Math.max(1, Math.floor(page))) - 1
  return Math.max(0, tops[i] - PAGE_GAP)
}

/**
 * The 1-based page number shown as "current" for a scroll position: the last page whose top is above the middle of the view.
 * 0 when there are no pages.
 */
export function currentPage(tops: number[], scrollTop: number, viewHeight: number): number {
  if (tops.length === 0) return 0
  const mid = scrollTop + viewHeight / 2
  let n = 1
  for (let i = 0; i < tops.length; i++) if (tops[i] <= mid) n = i + 1
  return n
}

/** The zoom shown in the toolbar, e.g. "125%" */
export function zoomLabel(scale: number): string {
  return `${Math.round(scale * 100)}%`
}
