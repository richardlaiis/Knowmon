import { describe, expect, it } from 'vitest'
import { estimateLabelWidth, LABEL_GAP } from '../graph/labelCollide'
import type { GraphColors } from '../graph/style'
import { graphSvg, type GraphSnapshot } from './graphSvg'

const colors: GraphColors = {
  fg: '#111',
  muted: '#555',
  accent: '#50f',
  border: '#ddd',
  bg: '#fff',
  session: '#c40',
  day: '#070',
  sequence: '#24c',
  semantic: '#b36'
}

const snap: GraphSnapshot = {
  nodes: [
    { id: 'a.md', title: 'Alpha', x: 0, y: 0, size: 10, current: false },
    { id: 'b.md', title: 'A much longer title', x: 100, y: 50, size: 20, current: true },
    { id: 'c.md', title: 'C', x: -40, y: 80, size: 8, current: false }
  ],
  edges: [
    { source: 'a.md', target: 'b.md', type: 'wikilink', weight: 5 },
    { source: 'a.md', target: 'c.md', type: 'same_session', weight: 1 },
    { source: 'b.md', target: 'c.md', type: 'same_day', weight: 1 },
    { source: 'a.md', target: 'b.md', type: 'sequence', weight: 1 },
    { source: 'b.md', target: 'c.md', type: 'semantic', weight: 0.8 },
    // An end that isn't in the snapshot (hidden by the time filter): skipped
    { source: 'a.md', target: 'hidden.md', type: 'wikilink', weight: 1 }
  ]
}

describe('graphSvg', () => {
  it('draws one circle per node, accent for the current note', () => {
    const m = graphSvg(snap, colors, { labels: true })
    expect(m.circles).toEqual([
      { cx: 0, cy: 0, r: 5, fill: '#555' },
      { cx: 100, cy: 50, r: 10, fill: '#50f' },
      { cx: -40, cy: 80, r: 4, fill: '#555' }
    ])
  })

  it('styles each edge type like the screen and skips edges to missing nodes', () => {
    const m = graphSvg(snap, colors, { labels: true })
    expect(m.lines).toHaveLength(5)
    const [wiki, session, day, sequence, semantic] = m.lines
    expect(wiki).toEqual({
      x1: 0,
      y1: 0,
      x2: 100,
      y2: 50,
      stroke: '#555',
      width: 2.5,
      opacity: 0.35
    })
    expect(session).toMatchObject({ stroke: '#c40', dash: '6 4', width: 1 })
    expect(day).toMatchObject({ stroke: '#070', dash: '2 3' })
    expect(sequence).toMatchObject({ stroke: '#24c', opacity: 0.5 })
    expect(sequence.dash).toBeUndefined()
    // Semantic weights are similarities: a fixed width
    expect(semantic).toMatchObject({ stroke: '#b36', width: 1.5 })
  })

  it('puts labels below the nodes and covers them in the viewBox', () => {
    const m = graphSvg(snap, colors, { labels: true })
    expect(m.labels).toContainEqual({
      x: 100,
      y: 50 + 10 + LABEL_GAP,
      text: 'A much longer title',
      bold: true
    })
    const { x, y, width, height } = m.viewBox
    const half = estimateLabelWidth('A much longer title') / 2
    expect(x + width).toBeGreaterThanOrEqual(100 + half)
    expect(x).toBeLessThanOrEqual(-40 - 4)
    expect(y).toBeLessThanOrEqual(-5)
    // The lowest label (C under the node at y = 80) fits
    expect(y + height).toBeGreaterThan(80 + 4 + LABEL_GAP + 11)
  })

  it('leaves labels out when they are turned off (and the viewBox shrinks)', () => {
    const on = graphSvg(snap, colors, { labels: true })
    const off = graphSvg(snap, colors, { labels: false })
    expect(off.labels).toEqual([])
    expect(off.viewBox.height).toBeLessThan(on.viewBox.height)
  })

  it('handles an empty graph', () => {
    const m = graphSvg({ nodes: [], edges: [] }, colors, { labels: true })
    expect(m).toMatchObject({ lines: [], circles: [], labels: [] })
    expect(m.viewBox.width).toBeGreaterThan(0)
  })
})
