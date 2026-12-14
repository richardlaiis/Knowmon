// The right panel's Hybrid links tab: the links Backlinks doesn't show. The current note's sequence neighbors,
// same-day notes, most similar notes and writing sessions, by the same rules as the graph's time and semantic edges.
// The data comes from links.hybrid (computed in main).
import { useEffect, useState } from 'react'
import type { HybridLinks } from '../../../shared/types'
import {
  dayOffsetLabel,
  formatEventDate,
  formatSessionRange,
  sequenceLabel,
  SESSIONS_SHOWN,
  similarityLabel
} from '../../timeline/context'
import { errorMessage } from '../lib/tree'
import { wantsNewTab } from '../workspace/tabs'

export interface HybridLinksPanelProps {
  path: string
  /** Incremented when the index changes, to query again */
  version: number
  /** newTab: Ctrl/Cmd+click or middle click */
  onOpen: (path: string, newTab: boolean) => void
}

export function HybridLinksPanel({
  path,
  version,
  onOpen
}: HybridLinksPanelProps): React.JSX.Element {
  const [ctx, setCtx] = useState<HybridLinks | null>(null)
  /** When ctx was fetched: "Today" / "Yesterday" in session labels are relative to it */
  const [now, setNow] = useState(0)
  const [error, setError] = useState<string | null>(null)
  // "Show all" applies only to the note it was clicked for
  const [allFor, setAllFor] = useState<string | null>(null)

  useEffect(() => {
    let stale = false
    window.api.links
      .hybrid(path)
      .then((c) => {
        if (stale) return
        setCtx(c)
        setNow(Date.now())
        setError(null)
      })
      .catch((e) => !stale && setError(errorMessage(e)))
    return () => {
      stale = true
    }
  }, [path, version])

  const sessions = ctx
    ? allFor === path
      ? ctx.sessions
      : ctx.sessions.slice(0, SESSIONS_SHOWN)
    : []

  const link = (
    n: { path: string; title: string },
    detail: string | null,
    className = 'result'
  ): React.JSX.Element => (
    <button
      className={className}
      onClick={(e) => onOpen(n.path, wantsNewTab(e))}
      onMouseDown={(e) => e.button === 1 && e.preventDefault()}
      onAuxClick={(e) => e.button === 1 && onOpen(n.path, true)}
      title={n.path}
    >
      <span className="result-title">{n.title}</span>
      {detail && <span className="result-folder">{detail}</span>}
    </button>
  )

  return (
    <div className="hybrid-links">
      <header className="panel-header">Hybrid links</header>
      {error && <p className="panel-note error">{error}</p>}
      {ctx && (
        <div className="hybrid-links-body">
          <section>
            <h3 className="time-section">Event date</h3>
            {ctx.eventDate ? (
              <>
                <p className="time-date">{formatEventDate(ctx.eventDate)}</p>
                {ctx.previous || ctx.next ? (
                  <div className="time-sequence">
                    {ctx.previous ? (
                      link(
                        ctx.previous,
                        sequenceLabel(ctx.previous, 'previous'),
                        'result time-prev'
                      )
                    ) : (
                      <span />
                    )}
                    {ctx.next &&
                      link(ctx.next, sequenceLabel(ctx.next, 'next'), 'result time-next')}
                  </div>
                ) : (
                  <p className="panel-note">No other dated notes in this folder.</p>
                )}
              </>
            ) : (
              <p className="panel-note">
                No event date. Add a <code>date:</code> property, or start the file name with
                YYYY-MM-DD, to link this note with others from the same day and its folder.
              </p>
            )}
          </section>

          {ctx.eventDate && (
            <section>
              <h3 className="time-section">
                Same day
                {ctx.sameDay.length > 0 && <span className="count">{ctx.sameDay.length}</span>}
              </h3>
              {ctx.sameDay.length === 0 ? (
                <p className="panel-note">Nothing else on this day.</p>
              ) : (
                <ul className="result-list">
                  {ctx.sameDay.map((n) => {
                    const offset = n.eventDate ? dayOffsetLabel(ctx.eventDate!, n.eventDate) : ''
                    const detail = [offset === 'same day' ? '' : offset, folderOf(n.path)]
                      .filter(Boolean)
                      .join(' · ')
                    return <li key={n.path}>{link(n, detail || null)}</li>
                  })}
                </ul>
              )}
            </section>
          )}

          <section>
            <h3 className="time-section">
              Similar
              {ctx.similar && ctx.similar.length > 0 && (
                <span className="count">{ctx.similar.length}</span>
              )}
            </h3>
            {ctx.similar === null ? (
              <p className="panel-note">
                Similar notes appear once this note is embedded (needs Ollama, see the AI tab).
              </p>
            ) : ctx.similar.length === 0 ? (
              <p className="panel-note">No notes similar enough.</p>
            ) : (
              <ul className="result-list">
                {ctx.similar.map((n) => (
                  <li key={n.path}>
                    {link(
                      n,
                      [similarityLabel(n.similarity), folderOf(n.path)].filter(Boolean).join(' · ')
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="time-section">
              Written together
              {ctx.sessions.length > 0 && (
                <span className="count">
                  {ctx.sessions.length} session{ctx.sessions.length === 1 ? '' : 's'}
                </span>
              )}
            </h3>
            {ctx.sessions.length === 0 ? (
              <p className="panel-note">Not edited in Knowmon yet.</p>
            ) : (
              <ul className="result-list time-sessions">
                {sessions.map((s) => (
                  <li key={s.start} className="time-session">
                    <div className="time-session-range">
                      {formatSessionRange(s.start, s.end, now)}
                    </div>
                    {s.batch ? (
                      <p className="time-session-note">
                        Batch edit of {s.noteCount} notes (not linked)
                      </p>
                    ) : s.notes.length === 0 ? (
                      <p className="time-session-note">Only this note</p>
                    ) : (
                      <ul className="time-session-notes">
                        {s.notes.map((n) => (
                          <li key={n.path}>{link(n, folderOf(n.path) || null)}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {allFor !== path && ctx.sessions.length > SESSIONS_SHOWN && (
              <button className="time-show-all" onClick={() => setAllFor(path)}>
                Show all {ctx.sessions.length} sessions
              </button>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

function folderOf(path: string): string {
  return path.slice(0, Math.max(0, path.lastIndexOf('/')))
}
