# Hybrid links panel: the Time tab renamed, plus three similar notes

Builds on `time-context-panel.md` (same day, 2026-12-14).

## Context

The right panel's new **Time** tab (2026-12-14) shows the current note's time links: event date with previous / next, same day, and writing sessions. The user wants it renamed **Hybrid links**, with the same content, plus the **3 notes most similar in meaning** (from the embeddings). That way one tab gathers every automatic link type (time + semantic) that Backlinks doesn't show.

## Behaviour

- Tab label and panel header: **Hybrid links**. It gets a new icon (two overlapping circles, i.e. "mixed"); the clock fits time only.
- Sections, in order: **Event date** (+ previous / next) · **Same day** · **Similar** (new) · **Written together**. Similar goes before the sessions because the sessions list can be long.
- **Similar**: up to 3 notes nearest to this note's vector, **at or above the Semantic threshold** (`semanticThreshold`, default 0.65, same as the graph's Semantic edges). Each shows its similarity as a percentage, e.g. "78% similar · Books". Without the threshold, "top 3" would also list unrelated notes in a small vault or for an unusual note.
  - If this note has no vector (Ollama never ran, the note isn't embedded yet, or it's empty), show "Similar notes appear once the note is embedded (needs Ollama, see the AI tab)."
  - If it has a vector but nothing is above the threshold: "No notes similar enough."
  - Reading vectors doesn't need Ollama to be running: they're stored in the DB. The panel already refetches when background embedding finishes, because `indexVersion` is bumped then.

## Contract change (approved by the user, 2026-12-14)

The panel is no longer time-only, so the call moves from `timeline` to `links`, next to `backlinks`. Nothing is committed yet, so renaming now costs nothing.

`src/shared/types.ts`:

```ts
/** A semantically similar note */
export interface SimilarNote {
  path: string
  title: string
  /** Cosine similarity 0–1 */
  similarity: number
}

/** Everything the right panel's Hybrid links tab shows (added with the user's approval, 2026-12-14) */
export interface HybridLinks extends TimeContext {
  /** Up to 3 most similar notes at or above semanticThreshold; null = this note has no vector yet */
  similar: SimilarNote[] | null
}
```

- `KnowmonAPI.links.hybrid(path): Promise<HybridLinks>` replaces `timeline.context(path)`. Channel `links:hybrid` replaces `timeline:context`.
- `TimeContext` / `TimeContextNote` / `TimeContextSession` stay as they are (the time part).
- No schema change and no new dependency.

## Implementation

- `src/main/db/vectors.ts`: `getNoteVector(db, noteId): Float32Array | null` (null when there are no vector tables or no row), plus `similarNotes(db, noteId, k, threshold): SimilarNote[] | null`. It runs `nearestNotes(db, vector, k + 1)` (one vec0 KNN query), drops the note itself, maps `similarity = 1 − distance`, keeps those ≥ threshold, takes k, and joins `notes` for path / title.
- `src/main/vault/index.ts`: `timeContext(rel)` becomes `hybridLinks(rel)`, returning `{ ...getTimeContext(...), similar: similarNotes(db, id, 3, this.semanticSettings.semanticThreshold) }`. An unknown path gives an empty context with `similar: null`. It doesn't wait for the semantic edge rebuild, since it reads vectors directly.
- Wiring: `channels.ts` (`linksHybrid`, removing `timelineContext`) → `ipc.ts` → `preload/index.ts`.
- Renderer:
  - `TimeContextPanel.tsx` → `HybridLinksPanel.tsx`: new header and the Similar section; the rest unchanged.
  - `timeline/context.ts`: add `similarityLabel(0.78)` → "78% similar".
  - `App.tsx`: `SideTab` `'time'` → `'hybrid'` (`loadSideTab` maps the old saved value `'time'` to `'hybrid'`), with label "Hybrid links" and a new `HybridIcon` in `icons.tsx`. `ClockIcon` is removed if nothing else uses it.
  - CSS classes stay as they are (`time-section` and so on are generic enough). Only the root class is renamed to `hybrid-links`.

## Tests

- `src/main/db/vectors.test.ts`: `similarNotes`, using hand-made vectors like the existing tests:
  - Ordered by similarity and excludes itself.
  - The threshold filters.
  - At most k results.
  - `null` without vector tables or for a note with no vector.
  - `[]` when nothing passes the threshold.
- `src/main/vault/time.test.ts`: `hybridLinks` replaces the `timeContext` test. It has the same time assertions, plus `similar: null` in a vault without embeddings.
- `src/renderer/timeline/context.test.ts`: `similarityLabel`.
- The existing `noteTimeContext` / `getTimeContext` tests stay unchanged.

## Docs

- Update the earlier Time panel entries in place: `architecture.md`, `time-layer.md` (the panel section mentions Similar and points to `links.hybrid`), `user-guide/time.md` (section renamed "Hybrid links panel"), `user-guide/interface.md` (tab table and diagram), `user-guide/links.md` ("Beyond written links" points to the panel), `testing.md` 38a–38c (tab name, plus a Similar check), and `roadmap.md` / `dev-journal.md` (same day's entries reworded).
- `docs/plans/time-context-panel.md` gets a note at the top that the tab became Hybrid links (see `hybrid-links-panel.md`).

## Verification

1. `npx vitest run`, `npm run typecheck`, `npm run lint`.
2. Run the app with the same throwaway setup as before (scratchpad config and vault copy, dialog stubbed): the tab reads "Hybrid links", and the sections render in order.
   - Without embeddings, Similar shows the "needs Ollama" hint.
   - If Ollama with `bge-m3` is running locally, wait for embedding: "Deep Work" lists up to 3 similar notes with percentages, and clicking one opens it.
