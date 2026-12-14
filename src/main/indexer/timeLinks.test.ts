import { describe, expect, it } from 'vitest'
import { DEFAULT_TIME_SETTINGS } from '../../shared/time'
import {
  deriveTimeLinks,
  noteTimeContext,
  sameDayLinks,
  sequenceLinks,
  sessionLinks,
  type ContextNote,
  type EditEvent,
  type TimeNote
} from './timeLinks'

const MIN = 60_000
const notes: TimeNote[] = [
  { id: 1, path: 'a.md', eventDate: null },
  { id: 2, path: 'b.md', eventDate: '2026-10-05' },
  { id: 3, path: 'c.md', eventDate: '2026-10-05' },
  { id: 4, path: 'journal/2026-10-04.md', eventDate: '2026-10-04' },
  { id: 5, path: 'journal/2026-10-06.md', eventDate: '2026-10-06' },
  { id: 6, path: 'journal/2026-10-05.md', eventDate: '2026-10-05' }
]
const edit = (noteId: number, minute: number): EditEvent => ({ noteId, ts: minute * MIN })

describe('sessionLinks', () => {
  it('notes edited in the same session are all linked, weighted by shared sessions', () => {
    const edits = [edit(3, 0), edit(1, 10), edit(3, 20), edit(2, 45), edit(1, 200), edit(3, 210)]
    expect(sessionLinks(notes, edits, 30 * MIN, 20)).toEqual([
      // c.md comes later, so a.md is src
      { src: 1, dst: 3, type: 'same_session', weight: 2 },
      { src: 2, dst: 3, type: 'same_session', weight: 1 },
      { src: 1, dst: 2, type: 'same_session', weight: 1 }
    ])
  })

  it('single-note sessions, sessions over maxNotes and missing notes produce no edges', () => {
    const edits = [edit(1, 0), edit(1, 5), edit(99, 6), edit(1, 100), edit(2, 101), edit(3, 102)]
    expect(sessionLinks(notes, edits, 30 * MIN, 2)).toEqual([])
  })
})

describe('sameDayLinks', () => {
  it('links only the same day by default', () => {
    const links = sameDayLinks(notes, 0)
    expect(links.map((l) => [l.src, l.dst])).toEqual([
      [2, 3],
      [2, 6],
      [3, 6]
    ])
    expect(links.every((l) => l.weight === 1 && l.type === 'same_day')).toBe(true)
  })

  it('also links within windowDays, with weight decreasing by days apart', () => {
    const links = sameDayLinks(notes, 1)
    const w = (a: number, b: number): number | undefined =>
      links.find((l) => l.src === a && l.dst === b)?.weight
    expect(links).toHaveLength(3 + 3 + 3) // 3 pairs on the same day; 10-04 with the 3 on 10-05; 10-06 with the 3 on 10-05
    expect(w(2, 4)).toBe(0.5)
    expect(w(4, 5)).toBeUndefined() // 2 days apart
  })
})

describe('sequenceLinks', () => {
  it('chains notes in the same folder by date (earlier → later), skipping undated ones', () => {
    expect(sequenceLinks(notes).map((l) => [l.src, l.dst])).toEqual([
      [2, 3], // root: same day, by path
      [4, 6],
      [6, 5]
    ])
  })
})

describe('deriveTimeLinks', () => {
  it('merges the three edge types using the configured parameters', () => {
    const links = deriveTimeLinks(notes, [edit(1, 0), edit(2, 40)], {
      ...DEFAULT_TIME_SETTINGS,
      sessionGapMinutes: 45
    })
    expect(links.filter((l) => l.type === 'same_session')).toHaveLength(1)
    expect(links.filter((l) => l.type === 'same_day')).toHaveLength(3)
    expect(links.filter((l) => l.type === 'sequence')).toHaveLength(3)
  })
})

describe('noteTimeContext', () => {
  const titled: ContextNote[] = notes.map((n) => ({
    ...n,
    title: n.path.slice(n.path.lastIndexOf('/') + 1).replace(/\.md$/, '')
  }))
  const settings = DEFAULT_TIME_SETTINGS // 30-minute gap, 20 notes, same day only
  const brief = (id: number): { path: string; title: string; eventDate: string | null } => {
    const n = titled.find((x) => x.id === id)!
    return { path: n.path, title: n.title, eventDate: n.eventDate }
  }

  it('lists the sessions that edited the note, newest first, with the other notes in first-edit order', () => {
    // Session 1 (0–30, a gap of exactly 30 stays in it): 1, 3, 2; session 2 (100): only 1; session 3 (200): 4 then 1
    const edits = [
      edit(1, 0),
      edit(3, 10),
      edit(1, 15),
      edit(2, 30),
      edit(1, 100),
      edit(5, 150), // a session without note 1
      edit(4, 200),
      edit(1, 205),
      edit(4, 206)
    ]
    const ctx = noteTimeContext(1, titled, edits, settings)
    expect(ctx.sessions).toEqual([
      { start: 200 * MIN, end: 206 * MIN, noteCount: 2, batch: false, notes: [brief(4)] },
      { start: 100 * MIN, end: 100 * MIN, noteCount: 1, batch: false, notes: [] },
      { start: 0, end: 30 * MIN, noteCount: 3, batch: false, notes: [brief(3), brief(2)] }
    ])
  })

  it('marks batch sessions without listing their notes, and drops notes that no longer exist', () => {
    const edits = [edit(1, 0), edit(2, 1), edit(3, 2), edit(99, 3)]
    const ctx = noteTimeContext(1, titled, edits, { ...settings, sessionMaxNotes: 2 })
    expect(ctx.sessions).toEqual([{ start: 0, end: 3 * MIN, noteCount: 3, batch: true, notes: [] }])
  })

  it('agrees with the same_session edges', () => {
    const edits = [edit(1, 0), edit(2, 5), edit(3, 100), edit(1, 110), edit(4, 300), edit(5, 301)]
    for (const id of [1, 2, 3, 4, 5, 6]) {
      const fromContext = new Set(
        noteTimeContext(id, titled, edits, settings).sessions.flatMap((s) =>
          s.notes.map((n) => n.path)
        )
      )
      const fromEdges = new Set(
        sessionLinks(notes, edits, 30 * MIN, 20)
          .filter((l) => l.src === id || l.dst === id)
          .map((l) => brief(l.src === id ? l.dst : l.src).path)
      )
      expect(fromContext).toEqual(fromEdges)
    }
  })

  it('same day: other notes within the window, nearest first, then by path', () => {
    expect(noteTimeContext(6, titled, [], settings).sameDay).toEqual([brief(2), brief(3)])
    expect(
      noteTimeContext(6, titled, [], { ...settings, sameDayWindowDays: 1 }).sameDay.map(
        (n) => n.path
      )
    ).toEqual(['b.md', 'c.md', 'journal/2026-10-04.md', 'journal/2026-10-06.md'])
  })

  it('sequence: previous and next dated notes in the same folder', () => {
    const middle = noteTimeContext(6, titled, [], settings)
    expect(middle.eventDate).toBe('2026-10-05')
    expect([middle.previous, middle.next]).toEqual([brief(4), brief(5)])
    const first = noteTimeContext(4, titled, [], settings)
    expect([first.previous, first.next]).toEqual([null, brief(6)])
    expect(noteTimeContext(5, titled, [], settings).next).toBeNull()
    // Root folder, same day: ordered by path
    const b = noteTimeContext(2, titled, [], settings)
    expect([b.previous, b.next]).toEqual([null, brief(3)])
  })

  it('an undated note has sessions but no event date, same day or neighbors; an unknown note is empty', () => {
    const ctx = noteTimeContext(1, titled, [edit(1, 0)], settings)
    expect(ctx).toEqual({
      eventDate: null,
      previous: null,
      next: null,
      sameDay: [],
      sessions: [{ start: 0, end: 0, noteCount: 1, batch: false, notes: [] }]
    })
    expect(noteTimeContext(42, titled, [edit(1, 0)], settings).sessions).toEqual([])
  })
})
