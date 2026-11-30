// Cytoscape styles. Colors come from CSS variables in main.css and are regenerated when the theme changes.
import type { StylesheetJson } from 'cytoscape'
import type { LinkType } from '../../shared/types'
import { LABEL_FONT_SIZE, LABEL_GAP } from './labelCollide'

export interface GraphColors {
  fg: string
  muted: string
  accent: string
  border: string
  bg: string
  session: string
  day: string
  sequence: string
  semantic: string
}

export function readColors(el: Element = document.documentElement): GraphColors {
  const css = getComputedStyle(el)
  const v = (name: string, fallback: string): string =>
    css.getPropertyValue(name).trim() || fallback
  return {
    fg: v('--fg', '#111'),
    muted: v('--muted', '#666'),
    accent: v('--accent', '#5b4bdb'),
    border: v('--border', '#ddd'),
    bg: v('--bg', '#fff'),
    session: v('--edge-session', '#d97706'),
    day: v('--edge-day', '#0f8a6a'),
    sequence: v('--edge-sequence', '#2563eb'),
    semantic: v('--edge-semantic', '#b0306a')
  }
}

/** How each edge type is drawn; shared by the Cytoscape style and the PDF export (print/graphSvg.ts) */
export interface EdgeLook {
  color: Exclude<keyof GraphColors, 'fg' | 'accent' | 'border' | 'bg'>
  /** Dash pattern (solid when missing) */
  dash?: number[]
  opacity: number
  /** A fixed width; when missing, the width grows with the weight (edgeWidth) */
  width?: number
}

// Time edges: colors and line styles distinguish the types (haystack doesn't support arrows, so sequence's direction isn't drawn).
// --border is too faint when zoomed out, so wikilinks use --muted with transparency.
// Semantic weights are similarities (0–1), so wikilink count widths don't apply.
export const EDGE_LOOKS: Record<LinkType, EdgeLook> = {
  wikilink: { color: 'muted', opacity: 0.35 },
  same_session: { color: 'session', dash: [6, 4], opacity: 0.55 },
  same_day: { color: 'day', dash: [2, 3], opacity: 0.6 },
  sequence: { color: 'sequence', opacity: 0.5 },
  semantic: { color: 'semantic', width: 1.5, opacity: 0.45 }
}

/** Weight-based width, the same as Cytoscape's mapData(weight, 1, 5, 1, 2.5) (clamped at both ends) */
export function edgeWidth(type: LinkType, weight: number): number {
  const fixed = EDGE_LOOKS[type].width
  if (fixed !== undefined) return fixed
  const w = Math.min(5, Math.max(1, weight))
  return 1 + ((w - 1) / 4) * 1.5
}

function edgeTypeStyle(type: LinkType, c: GraphColors): StylesheetJson[number] {
  const look = EDGE_LOOKS[type]
  return {
    selector: `edge[type = "${type}"]`,
    style: {
      'line-color': c[look.color],
      opacity: look.opacity,
      ...(look.dash ? { 'line-style': 'dashed', 'line-dash-pattern': look.dash } : {}),
      ...(look.width !== undefined ? { width: look.width } : {})
    }
  }
}

export function graphStyle(c: GraphColors, labels: boolean): StylesheetJson {
  return [
    {
      selector: 'node',
      style: {
        width: 'data(size)',
        height: 'data(size)',
        'background-color': c.muted,
        label: labels ? 'data(title)' : '',
        color: c.fg,
        'font-size': LABEL_FONT_SIZE,
        'text-valign': 'bottom',
        'text-margin-y': LABEL_GAP,
        'text-outline-color': c.bg,
        'text-outline-width': 2,
        // Don't draw labels once zoomed out so far that the text is tiny (one of the main performance factors for large graphs)
        'min-zoomed-font-size': 9
      }
    },
    {
      selector: 'edge',
      style: {
        // haystack is Cytoscape's fastest edge (straight, no arrows)
        'curve-style': 'haystack',
        'haystack-radius': 0,
        width: 'mapData(weight, 1, 5, 1, 2.5)'
      }
    },
    edgeTypeStyle('wikilink', c),
    edgeTypeStyle('same_session', c),
    edgeTypeStyle('same_day', c),
    edgeTypeStyle('sequence', c),
    edgeTypeStyle('semantic', c),
    { selector: 'node.current', style: { 'background-color': c.accent, 'font-weight': 'bold' } },
    { selector: '.faded', style: { opacity: 0.12 } },
    { selector: 'node.highlight', style: { 'background-color': c.accent, label: 'data(title)' } },
    { selector: 'edge.highlight', style: { 'line-color': c.accent, opacity: 1 } },
    { selector: 'node:grabbed', style: { 'background-color': c.accent } },
    { selector: 'node.hidden', style: { display: 'none' } }
  ]
}
