import { useEffect, useMemo, useRef, useState } from 'react'
import { dayString, localDay } from '../../shared/time'
import type { LinkType } from '../../shared/types'
import type { ExportRequest, GraphSnapshot } from '../print'
import { SettingsIcon } from '../src/components/icons'
import { EdgeTypeFilter } from './EdgeTypeFilter'
import { loadEdgeTypes, saveEdgeTypes } from './edgeTypes'
import { GraphView } from './GraphView'
import { filterEdges, type Point } from './model'
import { loadPref, savePref } from './prefs'
import { TimeRangeBar } from './TimeRangeBar'
import { clampRange, hiddenByTime, timeDomain, type TimeFilter } from './timeFilter'
import { useGraphData } from './useGraphData'

const LABELS_KEY = 'knowmon.graph.labels'
const TYPES_KEY = 'knowmon.graph.types'
const AXIS_KEY = 'knowmon.graph.timeAxis'
const UNDATED_KEY = 'knowmon.graph.undated'

export interface GlobalGraphProps {
  /** When false, hidden but kept (reopening doesn't rebuild the whole graph) */
  visible: boolean
  version: number
  current: string | null
  theme: string
  /** Position cache (one per vault, kept by App) */
  positions: Map<string, Point>
  onOpen: (path: string, newTab: boolean) => void
  onOpenSettings: () => void
  onError: (e: unknown) => void
  onExportPdf: (req: ExportRequest) => void
  /** An export is running (the button is disabled) */
  exporting: boolean
  /** Incremented to export (Ctrl/Cmd+P on the graph tab) */
  exportKey: number
}

/** The global graph: every note, filterable by edge type and time range */
export function GlobalGraph(props: GlobalGraphProps): React.JSX.Element {
  const all = useGraphData(props.version, props.onError)
  const [labels, setLabels] = useState(() => loadPref(LABELS_KEY, ['on', 'off'], 'on') === 'on')
  const [types, setTypes] = useState<Set<LinkType>>(() => loadEdgeTypes(TYPES_KEY))
  const [time, setTime] = useState<TimeFilter>(() => ({
    axis: loadPref(AXIS_KEY, ['event', 'written'], 'event'),
    range: null,
    undated: loadPref(UNDATED_KEY, ['on', 'off'], 'on') === 'on'
  }))
  const [relayoutKey, setRelayoutKey] = useState(0)
  const [fitKey, setFitKey] = useState(0)
  const [progress, setProgress] = useState<number | null>(null)

  const data = useMemo(() => (all ? filterEdges(all, types) : null), [all, types])
  const domain = useMemo(() => (all ? timeDomain(all, time.axis) : null), [all, time.axis])
  // After a data update the range may extend beyond the new dates
  const filter = useMemo(() => ({ ...time, range: clampRange(time.range, domain) }), [time, domain])
  const hidden = useMemo(() => (all ? hiddenByTime(all, filter) : new Set<string>()), [all, filter])
  const shown = data ? data.nodes.length - hidden.size : 0
  const shownEdges = data
    ? data.edges.filter((e) => !hidden.has(e.source) && !hidden.has(e.target)).length
    : 0

  const snapshotRef = useRef<(() => GraphSnapshot) | null>(null)
  const exportPdf = (): void => {
    const snapshot = snapshotRef.current?.()
    if (!snapshot) return
    const r = filter.range
    const range = r
      ? ` · ${filter.axis === 'event' ? 'event dates' : 'written'} ${dayString(r[0])} – ${dayString(r[1])}`
      : ''
    props.onExportPdf({
      kind: 'graph',
      snapshot,
      labels,
      caption: `Knowmon graph · ${snapshot.nodes.length} notes · ${snapshot.edges.length} edges${range} · exported ${localDay(Date.now())}`,
      fileName: 'Graph'
    })
  }
  // Ctrl/Cmd+P: only keys that change after mounting count
  const exportRef = useRef(exportPdf)
  const handledKey = useRef(props.exportKey)
  const visibleRef = useRef(props.visible)
  useEffect(() => {
    exportRef.current = exportPdf
    visibleRef.current = props.visible
  })
  useEffect(() => {
    if (props.exportKey === handledKey.current) return
    handledKey.current = props.exportKey
    if (visibleRef.current) exportRef.current()
  }, [props.exportKey])

  const changeTime = (f: TimeFilter): void => {
    setTime(f)
    savePref(AXIS_KEY, f.axis)
    savePref(UNDATED_KEY, f.undated ? 'on' : 'off')
  }

  return (
    <div className="graph global-graph" style={props.visible ? undefined : { display: 'none' }}>
      <div className="graph-toolbar">
        <span className="graph-count">
          {data
            ? `${hidden.size ? `${shown} of ` : ''}${data.nodes.length} notes · ${shownEdges} edges`
            : 'Loading…'}
          {progress !== null && ` · Laying out… ${Math.round(progress * 100)}%`}
        </span>
        <EdgeTypeFilter
          value={types}
          onChange={(next) => {
            setTypes(next)
            saveEdgeTypes(TYPES_KEY, next)
          }}
        />
        <label>
          <input
            type="checkbox"
            checked={labels}
            onChange={(e) => {
              setLabels(e.target.checked)
              savePref(LABELS_KEY, e.target.checked ? 'on' : 'off')
            }}
          />
          Labels
        </label>
        <button onClick={() => setFitKey((k) => k + 1)} title="Zoom to fit">
          Fit
        </button>
        <button
          onClick={() => setRelayoutKey((k) => k + 1)}
          title="Discard positions and lay out again"
        >
          Re-layout
        </button>
        <button
          onClick={exportPdf}
          disabled={props.exporting || !data || data.nodes.length === 0}
          title="Export the graph as shown to PDF (Ctrl+P)"
        >
          Export PDF
        </button>
        <button
          className="with-icon"
          onClick={props.onOpenSettings}
          title="Time & link settings (session length, semantic links…)"
        >
          <SettingsIcon size={15} />
          Settings
        </button>
      </div>
      {all && <TimeRangeBar domain={domain} filter={filter} onChange={changeTime} />}
      {data && (
        <GraphView
          data={data}
          hidden={hidden}
          current={props.current}
          onOpen={props.onOpen}
          positions={props.positions}
          labels={labels}
          theme={props.theme}
          relayoutKey={relayoutKey}
          fitKey={fitKey}
          onProgress={setProgress}
          snapshotRef={snapshotRef}
        />
      )}
      {data && data.nodes.length === 0 && <p className="graph-empty">No notes yet.</p>}
    </div>
  )
}
