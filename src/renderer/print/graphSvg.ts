// The graph as vector shapes for PDF export (pure function): drawn from the positions Cytoscape currently shows,
// with the same edge looks as the screen (graph/style.ts EDGE_LOOKS), so the PDF matches the view and stays sharp at any zoom.
import type { LinkType } from '../../shared/types'
import { estimateLabelWidth, LABEL_FONT_SIZE, LABEL_GAP } from '../graph/labelCollide'
import { EDGE_LOOKS, edgeWidth, type GraphColors } from '../graph/style'

/** What GraphView hands over for export: only what is visible (time-filtered nodes and their edges are left out) */
export interface GraphSnapshot {
  nodes: { id: string; title: string; x: number; y: number; size: number; current: boolean }[]
  edges: { source: string; target: string; type: LinkType; weight: number }[]
}

export interface SvgLine {
  x1: number
  y1: number
  x2: number
  y2: number
  stroke: string
  width: number
  opacity: number
  /** stroke-dasharray, when dashed */
  dash?: string
}

export interface SvgCircle {
  cx: number
  cy: number
  r: number
  fill: string
}

export interface SvgLabel {
  /** Center of the text */
  x: number
  /** Top of the text (dominant-baseline: hanging) */
  y: number
  text: string
  bold: boolean
}

export interface SvgModel {
  viewBox: { x: number; y: number; width: number; height: number }
  /** Drawn in this order: lines, then circles, then labels */
  lines: SvgLine[]
  circles: SvgCircle[]
  labels: SvgLabel[]
  fontSize: number
  labelColor: string
  /** The label outline (keeps labels readable over edges) */
  outline: string
  background: string
}

const PADDING = 24
/** Height of one label line, the same estimate as labelCollide's footprint */
const LABEL_HEIGHT = Math.ceil(LABEL_FONT_SIZE * 1.25)

export function graphSvg(
  snap: GraphSnapshot,
  colors: GraphColors,
  opts: { labels: boolean }
): SvgModel {
  const byId = new Map(snap.nodes.map((n) => [n.id, n]))
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const cover = (x1: number, y1: number, x2: number, y2: number): void => {
    minX = Math.min(minX, x1)
    minY = Math.min(minY, y1)
    maxX = Math.max(maxX, x2)
    maxY = Math.max(maxY, y2)
  }

  const lines: SvgLine[] = []
  for (const e of snap.edges) {
    const a = byId.get(e.source)
    const b = byId.get(e.target)
    if (!a || !b) continue
    const look = EDGE_LOOKS[e.type]
    lines.push({
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      stroke: colors[look.color],
      width: edgeWidth(e.type, e.weight),
      opacity: look.opacity,
      ...(look.dash ? { dash: look.dash.join(' ') } : {})
    })
  }

  const circles: SvgCircle[] = []
  const labels: SvgLabel[] = []
  for (const n of snap.nodes) {
    const r = n.size / 2
    circles.push({ cx: n.x, cy: n.y, r, fill: n.current ? colors.accent : colors.muted })
    cover(n.x - r, n.y - r, n.x + r, n.y + r)
    if (opts.labels && n.title) {
      const top = n.y + r + LABEL_GAP
      const half = estimateLabelWidth(n.title) / 2
      labels.push({ x: n.x, y: top, text: n.title, bold: n.current })
      cover(n.x - half, top, n.x + half, top + LABEL_HEIGHT)
    }
  }

  const viewBox =
    snap.nodes.length === 0
      ? { x: 0, y: 0, width: 100, height: 100 }
      : {
          x: minX - PADDING,
          y: minY - PADDING,
          width: maxX - minX + PADDING * 2,
          height: maxY - minY + PADDING * 2
        }
  return {
    viewBox,
    lines,
    circles,
    labels,
    fontSize: LABEL_FONT_SIZE,
    labelColor: colors.fg,
    outline: colors.bg,
    background: colors.bg
  }
}
