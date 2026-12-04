import { describe, expect, it } from 'vitest'
import {
  MAX_SCALE,
  MIN_SCALE,
  PAGE_GAP,
  clampScale,
  currentPage,
  fitWidthScale,
  pageTops,
  stepZoom,
  zoomLabel
} from './layout'

const A4 = { width: 595, height: 842 }

describe('PDF layout', () => {
  it('fitWidthScale fits the widest page inside the gaps, within the zoom limits', () => {
    expect(fitWidthScale([A4], 595 + 2 * PAGE_GAP)).toBeCloseTo(1)
    expect(fitWidthScale([A4, { width: 842, height: 595 }], 842 + 2 * PAGE_GAP)).toBeCloseTo(1)
    expect(fitWidthScale([], 800)).toBe(1)
    expect(fitWidthScale([A4], 0)).toBe(1)
    expect(fitWidthScale([A4], 100_000)).toBe(MAX_SCALE)
    expect(fitWidthScale([A4], 30)).toBe(MIN_SCALE)
  })

  it('stepZoom moves to the next step, also from a scale between steps', () => {
    expect(stepZoom(1, 1)).toBe(1.1)
    expect(stepZoom(1, -1)).toBe(0.9)
    expect(stepZoom(1.17, 1)).toBe(1.25)
    expect(stepZoom(1.17, -1)).toBe(1.1)
    expect(stepZoom(MAX_SCALE, 1)).toBe(MAX_SCALE)
    expect(stepZoom(MIN_SCALE, -1)).toBe(MIN_SCALE)
  })

  it('clampScale keeps scales usable', () => {
    expect(clampScale(100)).toBe(MAX_SCALE)
    expect(clampScale(0)).toBe(MIN_SCALE)
    expect(clampScale(NaN)).toBe(1)
  })

  it('pageTops stacks pages with gaps; currentPage is the page at the middle of the view', () => {
    const tops = pageTops([A4, A4, A4], 0.5)
    const h = Math.floor(842 * 0.5)
    expect(tops).toEqual([PAGE_GAP, 2 * PAGE_GAP + h, 3 * PAGE_GAP + 2 * h])
    expect(currentPage(tops, 0, 400)).toBe(1)
    expect(currentPage(tops, tops[1], 400)).toBe(2)
    expect(currentPage(tops, 100_000, 400)).toBe(3)
    expect(currentPage([], 0, 400)).toBe(0)
  })

  it('zoomLabel shows a whole percentage', () => {
    expect(zoomLabel(1.25)).toBe('125%')
    expect(zoomLabel(0.333)).toBe('33%')
  })
})
