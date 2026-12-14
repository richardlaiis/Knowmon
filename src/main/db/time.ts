// DB operations for the time layer: recomputing time edges, querying events for the timeline
import {
  deriveTimeLinks,
  emptyTimeContext,
  noteTimeContext,
  type ContextNote,
  type EditEvent,
  type TimeLinkType
} from '../indexer/timeLinks'
import type { ActivityEvent, TimeContext, TimeSettings } from '../../shared/types'
import { getNoteByPath, type DB } from '.'

export const TIME_LINK_TYPES: readonly TimeLinkType[] = ['same_session', 'same_day', 'sequence']

/** Deletes all time edges and rewrites them from the current notes, edit events and settings */
export function rebuildTimeLinks(db: DB, settings: TimeSettings): void {
  const notes = db.prepare('SELECT id, path, event_date AS eventDate FROM notes').all() as {
    id: number
    path: string
    eventDate: string | null
  }[]
  const links = deriveTimeLinks(notes, allEdits(db), settings)
  const remove = db.prepare('DELETE FROM links WHERE type = ?')
  const insert = db.prepare('INSERT INTO links (src, dst, type, weight) VALUES (?, ?, ?, ?)')
  db.transaction(() => {
    for (const type of TIME_LINK_TYPES) remove.run(type)
    for (const l of links) insert.run(l.src, l.dst, l.type, l.weight)
  })()
}

/** create / edit events in [from, to), sorted by time */
export function listActivity(db: DB, from: number, to: number): ActivityEvent[] {
  return db
    .prepare(
      `SELECT n.path AS path, n.title AS title, e.ts AS ts, e.kind AS kind
       FROM note_events e JOIN notes n ON n.id = e.note_id
       WHERE e.kind IN ('create', 'edit') AND e.ts >= ? AND e.ts < ?
       ORDER BY e.ts, e.rowid`
    )
    .all(from, to) as ActivityEvent[]
}

/** All edit events in the vault, sorted by time (the same order time edges use) */
function allEdits(db: DB): EditEvent[] {
  return db
    .prepare("SELECT note_id AS noteId, ts FROM note_events WHERE kind = 'edit' ORDER BY ts, rowid")
    .all() as EditEvent[]
}

/** The Time panel's data for one note; reads notes and events directly, so it doesn't depend on the links table being fresh */
export function getTimeContext(db: DB, path: string, settings: TimeSettings): TimeContext {
  const note = getNoteByPath(db, path)
  if (!note) return emptyTimeContext()
  const notes = db
    .prepare('SELECT id, path, title, event_date AS eventDate FROM notes')
    .all() as ContextNote[]
  return noteTimeContext(note.id, notes, allEdits(db), settings)
}
