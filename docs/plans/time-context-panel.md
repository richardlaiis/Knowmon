# Time context panel: a "Time" tab in the right panel

> Superseded in part the same day: the tab became **Hybrid links** and gained a Similar section, and the call became `links.hybrid`. See `hybrid-links-panel.md`.

## Context

The time layer (phase 4) builds Session / Same day / Sequence edges, but they only show up in the graph. Backlinks shows wikilinks only, so while writing or reading a note you never see "what was this written together with?", "what else happened that day?", or "what comes before and after?". The user finds the time features not very useful as a result (2026-12-14), and chose to add a per-note time context panel first.

Goal: a fourth right-panel tab, **Time**, which follows the current note like Backlinks and shows:

1. **Event date** and **Sequence** neighbors: the previous / next dated note in the same folder (clickable).
2. **Same day**: notes whose event date is within `sameDayWindowDays`, nearest first.
3. **Written together**: this note's writing sessions, newest first. Each session shows its time range and the other notes edited in it. Solo sessions are one compact line. Batch sessions (more than `sessionMaxNotes` notes) are marked and their notes aren't listed.

The rules are exactly the ones behind the graph's time edges (same `sessionize`, edit events only, same batch rule, same folder rule), so the panel and the graph never disagree.

## Contract change (approved by the user, 2026-12-14)

A computed IPC call keeps the panel cheap (the renderer would otherwise need every edit event in the vault plus the whole graph) and gives session time ranges, which edges don't carry.

`src/shared/types.ts`:

```ts
/** A note in the time context */
export interface TimeContextNote {
  path: string
  title: string
  eventDate: string | null
}

/** One work session in which the note was edited */
export interface TimeContextSession {
  /** First and last edit event of the whole session (ms epoch) */
  start: number
  end: number
  /** Notes edited in the session, this one included */
  noteCount: number
  /** More than sessionMaxNotes notes: treated as a batch, produces no Session edges, notes not listed */
  batch: boolean
  /** Other notes edited in the session, by first edit (empty when batch) */
  notes: TimeContextNote[]
}

/** The time context of one note, for the right panel's Time tab (added with the user's approval, 2026-12-14) */
export interface TimeContext {
  eventDate: string | null
  /** Sequence: the neighbors among dated notes in the same folder */
  previous: TimeContextNote | null
  next: TimeContextNote | null
  /** Same day: event dates within sameDayWindowDays, nearest first, then by path */
  sameDay: TimeContextNote[]
  /** Sessions that edited this note, newest first */
  sessions: TimeContextSession[]
}
```

`KnowmonAPI.timeline` gets `context(path: string): Promise<TimeContext>`. Channel `timeline:context`. An unknown or unindexed path returns an empty context (like `backlinks` returning `[]`). Dot paths are refused by `normalizeRel` as usual.

No schema change and no new dependency.

## Implementation

### Main: pure function, `src/main/indexer/timeLinks.ts`

- `noteTimeContext(noteId, notes, edits, settings)`, next to `deriveTimeLinks`, reusing `sessionize` and `dayNumber` from `src/shared/time.ts`:
  - Sessions: `sessionize(edits, gap)` over all vault edit events (the gap depends on other notes' edits too), keeping sessions that contain `noteId`. `noteCount` = distinct notes, `batch` = `noteCount > sessionMaxNotes`, `notes` = other notes in first-edit order. Notes missing from `notes` are dropped, as in `sessionLinks`.
  - Same day / Sequence: same rules as `sameDayLinks` / `sequenceLinks`. Extract a small `folderOf(path)` helper shared by `sequenceLinks` and the new function. Sequence order is event date, then path.
- `TimeNote` gains `title` for this function only (or a parallel map; whichever keeps `deriveTimeLinks` callers unchanged).

### Main: DB and Vault

- `src/main/db/time.ts`: `getTimeContext(db, path, settings)` runs the same two queries as `rebuildTimeLinks` (notes plus `title`; edits ordered by `ts, rowid`) and calls `noteTimeContext`. It doesn't touch the `links` table, so it doesn't depend on `timeDirty`.
- `src/main/vault/index.ts`: `timeContext(rel)` → `getTimeContext(this.db, normalizeRel(rel), this.timeSettings)`.
- Wiring: `shared/channels.ts` (`timelineContext`) → `main/ipc.ts` → `preload/index.ts`. `index.d.ts` needs no change because it re-exports `KnowmonAPI`.

### Renderer

- `src/renderer/timeline/context.ts` (pure, tested): `formatSessionRange(start, end, now)` gives "Today 14:20–15:40", "Dec 12 14:20–15:40", or with the year when it isn't the current year. When a session crosses midnight both dates are shown. Also `dayOffsetLabel(eventDate, other)` ("same day", "1 day before" …) for a widened Same day window.
- `src/renderer/src/components/TimeContextPanel.tsx`, built like `BacklinksPanel` (`path`, `version`, `onOpen`; stale-guarded fetch; click / Ctrl+click / middle click via `wantsNewTab`; `result-list` styles):
  - **Event date** row with ← previous / next → buttons (title + date). If there's no event date, a hint: add `date:` in properties to link this note by date.
  - **Same day (n)** list with folder and offset.
  - **Written together (n sessions)**: the first 10 sessions, then "Show all". Each has a time range, the notes edited with it, or "only this note" / "batch edit of N notes". If there are no edit events: "Not edited in Knowmon yet."
- `App.tsx`: `SideTab` gains `'time'` (`loadSideTab` accepts it), and a Time tab button sits between Local graph and AI with a new `ClockIcon` (`icons.tsx`). It uses the same "No note is open in this tab" fallback.
- Refresh: refetches on `path` / `indexVersion` like Backlinks. `indexVersion` bumps on every autosave, but the panel only fetches while it's the active tab, and the call is measured to be cheap (see tests).
- CSS in `main.css`: section headers and session rows, reusing `panel-header` / `result` / `result-folder` / `result-snippet`.
- No new keyboard shortcut (Backlinks and Local graph have none either), so `shortcuts.md` doesn't change.

## Tests

- `src/main/indexer/timeLinks.test.ts`: `noteTimeContext`:
  - Sessions newest first, with a gap exactly equal to the limit staying in one session.
  - Other notes in first-edit order, with no duplicates.
  - Solo sessions and batch sessions (`batch`, empty `notes`, correct `noteCount`).
  - Consistency: the union of notes in non-batch sessions equals the note's `same_session` neighbors from `sessionLinks`.
  - Same day window and ordering.
  - Previous / next in a folder, the root folder, ties on the same date broken by path, first and last notes.
  - An undated note.
- `src/main/db/time.test.ts`: `getTimeContext` through the DB, plus a timing check at 1000 notes / 50,000 events (target < 100 ms, alongside the existing 500 ms rebuild test).
- `src/main/vault/time.test.ts`: `Vault.timeContext` after in-app edits (sessions appear), after a rename (history follows the path), and for an unknown path (empty context).
- `src/renderer/timeline/context.test.ts`: `formatSessionRange` (today, this year, other year, crossing midnight) and `dayOffsetLabel`.

## Docs

- `docs/architecture.md` "Time layer": the `timeline.context` call and the shared rules.
- `docs/time-layer.md`: a "Time panel" section.
- `docs/user-guide/time.md` and `interface.md` (the right panel now has four tabs; update the diagram and the table).
- `docs/testing.md`: manual checks.
- `docs/roadmap.md`: a checked item under phase 8.
- `docs/dev-journal.md`: a 2026-12-14 entry.

## Verification

1. `npx vitest run`, `npm run typecheck`, `npm run lint` all pass.
2. Manual: `cp -r test-vault ~/knowmon-test-vault`, `npm run dev`, then open it.
   - Open a journal entry: the Time tab shows previous / next journal entries and same-day notes (e.g. a project log with the same `date:`).
   - Edit two notes within a few minutes: each one's "Written together" lists the other with the session time.
   - Change the session gap in time settings: the sessions regroup.
   - A note without `date:` shows the hint.
   - Ctrl+click opens in a new tab.
   - A narrow panel hides the tab labels as before.
