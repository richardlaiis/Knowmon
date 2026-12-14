// The help pop-up (? in the sidebar footer, F1): usage tips and keyboard shortcuts by feature, with a filter
import { useState } from 'react'
import { filterHelp, HELP_SECTIONS, rowKeys } from '../lib/help'

export interface HelpDialogProps {
  mac: boolean
  onClose: () => void
}

export function HelpDialog({ mac, onClose }: HelpDialogProps): React.JSX.Element {
  const [query, setQuery] = useState('')
  const sections = filterHelp(HELP_SECTIONS, query)

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="dialog help-dialog"
        role="dialog"
        aria-label="Help and shortcuts"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            onClose()
          }
        }}
      >
        <div className="help-header">
          <h2>Help and shortcuts</h2>
          <input
            autoFocus
            type="search"
            className="help-filter"
            placeholder="Filter tips and shortcuts…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="help-body">
          {sections.length === 0 && <p className="hint">No matches</p>}
          {sections.map((s) => (
            <section key={s.id} className="help-section">
              <h3>{s.title}</h3>
              {s.tips.length > 0 && (
                <ul className="help-tips">
                  {s.tips.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              )}
              {s.rows.length > 0 && (
                <dl className="help-rows">
                  {s.rows.map((r) => {
                    const combos = rowKeys(r, mac)
                    return (
                      <div
                        key={`${r.keys ?? ''}|${r.label}`}
                        className={combos.length ? '' : 'mouse'}
                      >
                        {combos.length > 0 && (
                          <dt>
                            {combos.map((keys, i) => (
                              <span key={i} className="help-combo">
                                {i > 0 && <span className="help-or">/</span>}
                                {keys.map((k, j) => (
                                  <span key={j}>
                                    {j > 0 && '+'}
                                    <kbd>{k}</kbd>
                                  </span>
                                ))}
                              </span>
                            ))}
                          </dt>
                        )}
                        <dd>{r.label}</dd>
                      </div>
                    )
                  })}
                </dl>
              )}
            </section>
          ))}
        </div>
        <p className="hint help-footer">Full guide: docs/user-guide in the Knowmon repository.</p>
      </div>
    </div>
  )
}
