# PDF export (notes and graph)

## Context

Users want to share or print a note or the graph outside Knowmon. Today there's no way to export either one. The goal is an **Export PDF** action for the current note, the global graph and the local graph. It writes a PDF wherever the user chooses. The Markdown files stay the only source of truth: nothing is written to the vault, the DB or the event log.

Decisions (user approved, 2026-11-30):

- **Contract change**: one new IPC call, `export.pdf(opts)`. The renderer lays out a print-only view, then main runs `webContents.printToPDF`, shows a Save dialog and writes the file. No new dependency, no DB change.
- **Graph output is vector SVG**, drawn by our own pure function from the current Cytoscape positions (not `cy.png()`), so it stays sharp at any zoom and its text is searchable.
- **PDFs always use light colors**, whatever the app theme.
- **Both graphs** get the button: the global graph tab and the right panel's Local graph.

## Contract (`src/shared/types.ts`)

```ts
export interface PdfExportOptions {
  /** Suggested file name for the Save dialog; ".pdf" is added if missing, path separators are removed */
  fileName: string
  landscape?: boolean
  /** "n / N" page numbers in the footer (notes) */
  pageNumbers?: boolean
}
// KnowmonAPI
export: {
  /** Prints the window's print layout (#print-root) to PDF and saves it where the user picks.
   *  Returns the saved path, or null if cancelled. (Added with the user's approval, 2026-11-30.) */
  pdf(opts: PdfExportOptions): Promise<string | null>
}
```

Wiring follows the usual path: `shared/channels.ts` (`exportPdf: 'export:pdf'`) → `main/ipc.ts` → `preload/index.ts` + `index.d.ts`.

## Main process: `src/main/export.ts` (new)

- Pure helpers (tested):
  - `pdfFileName(name)`: removes `/ \ : * ? " < > |` and control characters, falls back to `Untitled`, and adds `.pdf`.
  - `defaultPageSize(locale)`: Letter for US, CA, MX and PH; A4 everywhere else.
  - `printOptions(opts, locale)`: returns the `printToPDF` options, with `printBackground: true` and default margins. When `pageNumbers` is set, it adds a footer template with `pageNumber` / `totalPages` and an empty header.
- The handler validates `opts`, then calls `dialog.showSaveDialog` (PDF filter). The default folder is the last export folder used in this session, otherwise `app.getPath('documents')`. It then runs `event.sender.printToPDF(...)` and writes the file with `fs.promises.writeFile`.
- This isn't a vault operation: the user picks the target in an OS dialog, so it doesn't go through the `Vault` queue. A PDF saved inside the vault is ignored like any other non-`.md` file.

## Renderer: the print layout (`src/renderer/print/`, new module)

- `index.html` gets a `<div id="print-root">` next to `#root`. The CSS shows only `#print-root` in `@media print` and hides it on screen. `@page` sets the margins, and blocks such as `pre`, `table`, images, math, headings and table rows use `break-inside: avoid` / `break-after: avoid`.
- **Light colors**: in `main.css`, the light variable block becomes `:root, #print-root { … }`. `#print-root` then always gets light values, even under `:root[data-theme='dark']`. `readColors(printRoot)` from `graph/style.ts` already accepts an element.
- `PrintRoot.tsx`: App holds `printJob` state (`{kind:'note', path, doc} | {kind:'graph', snapshot, title, labels}`) and renders it into `#print-root` through a portal.
- `usePdfExport.ts`: `run(job)` sets the job and waits for:
  1. the render to finish (two animation frames),
  2. every `img` in the print root to decode (failures are ignored),
  3. `document.fonts.ready`.
     It then calls `window.api.export.pdf`, clears the job and returns the path. Only one export runs at a time, and the buttons are disabled while it runs. On success App shows a neutral banner, "Saved PDF to …" (a non-error variant of the existing `banner`). Errors go to `showError`.

### Notes (`NotePrint.tsx`)

- The note is rendered with the existing `parseMarkdown` + `Markdown` pipeline (React elements, never HTML strings), extended with a `note` mode. Chat mode stays exactly as it is.
  - `parseMarkdown(text, { note: true })` (`chat/parseMarkdown.ts`):
    - Strips the frontmatter. A string version of `frontmatterEnd` from `editor/syntax.ts` is shared with the editor.
    - Keeps note math syntax only (`$`, `$$`, no `\(`).
    - Adds `{t:'table', align, head, rows}` from GFM `Table` nodes, with inline content in the cells (`\|` handled as in `tables.ts`).
    - Adds inline `{t:'image', rel, alt}` through `resolveImageSrc` from `shared/assets.ts`. Rejected sources show their alt text.
    - Adds `checked: boolean | null` on list items (GFM `Task`).
    - Adds `lang` on code blocks.
  - `Markdown.tsx` gets three new props:
    - `headingOffset` (default 2, as now; 0 for notes).
    - `notePath` (images become `<img src={assetUrl(rel)}>`).
    - An optional `onOpenLink`: without it, wikilinks render as plain styled spans, since they can't link anywhere in a PDF. External links stay `<a href>`, which `printToPDF` keeps clickable.
- **Code highlighting**: `findCodeLanguage(lang).load()` (`editor/livePreview.ts`) runs before printing, then `highlightCode` + `classHighlighter` from `@lezer/highlight` (already a dependency) produce spans. CSS maps the `tok-*` classes to the existing `--hl-*` variables. Unknown languages stay plain monospace.
- **Title**: the file name goes at the top as an H1, unless the note already starts with an H1.
- **Content**: the current editor content is exported, including unsaved edits. `NotePane` passes `currentDoc.current` and doesn't call `notes.read`, so no `open` event is recorded.
- Pages are portrait, with page numbers. The default file name is `<note name>.pdf`.

### Graph (`graphSvg.ts` pure model + `GraphPrint.tsx`)

- `GraphView` takes a new optional `snapshotRef` prop. It is filled when Cytoscape is created, with a function that returns the visible nodes (`id`, `title`, `x`, `y`, `size`, `current`) and the edges whose two ends are both visible (`type`, `weight`). Nodes hidden by the time filter are left out, and the snapshot takes no hover classes.
- `graphSvg(snapshot, colors, {labels})` is a pure function that returns a shape model: a `viewBox` (the bounds of nodes and estimated labels plus padding, using `estimateLabelWidth`), plus lines, circles and texts.
  - Edges are drawn first, then nodes, then labels.
  - Each edge type gets its color, dash pattern, opacity and width. To keep the screen and the PDF from drifting, these move into a shared `EDGE_STYLES` table in `graph/style.ts` that `graphStyle` also uses.
  - The current note is drawn in the accent color, in bold.
  - A label outline is an SVG `stroke` in the background color with `paint-order="stroke"`.
- `GraphPrint.tsx` renders the model as JSX `<svg>` (with `preserveAspectRatio="xMidYMid meet"`) on one page. A small caption sits above it: "Knowmon graph · N notes · M edges · <date>", plus the time range when a filter is active.
- The page is landscape when the bounds are wider than they are tall.
- File names: `Graph.pdf` for the global graph, `<note> – local graph.pdf` for the local graph.

## UI

- `NotePane` title bar: an **Export PDF** button next to Summarize.
- `GlobalGraph` toolbar: an **Export PDF** button. `LocalGraph` toolbar: a **PDF** button next to Fit.
- **Shortcut `Ctrl/Cmd+P`** (currently unused): exports the active tab, whether a note or the graph, and does nothing on the timeline. It is handled in App's capture-phase handler. It reaches the active note or graph through an `exportKey` counter prop, the same pattern as `fitKey` and `reveal`.

## Files

- **New**:
  - `src/main/export.ts` + `export.test.ts`
  - `src/renderer/print/` (`PrintRoot.tsx`, `NotePrint.tsx`, `GraphPrint.tsx`, `graphSvg.ts` + `graphSvg.test.ts`, `usePdfExport.ts`, `highlight.ts` + test, `index.ts`)
- **Changed**:
  - IPC wiring: `shared/types.ts`, `shared/channels.ts`, `main/ipc.ts`, `preload/index.ts`, `preload/index.d.ts`
  - Markdown rendering: `chat/parseMarkdown.ts` (+ tests), `chat/Markdown.tsx`, `editor/syntax.ts`
  - Graph: `graph/GraphView.tsx`, `graph/GlobalGraph.tsx`, `graph/LocalGraph.tsx`, `graph/style.ts`
  - Workspace: `workspace/NotePane.tsx`, `App.tsx`
  - Styles and page: `assets/main.css`, `renderer/index.html`

## Tests (vitest)

- `parseMarkdown.test.ts` (note mode):
  - frontmatter is stripped
  - heading levels are kept
  - tables keep their alignment, inline styles, `\|` and math in cells
  - images resolve relative paths; URLs and `..` escapes are rejected
  - task items get `checked`
  - code blocks keep `lang`
  - chat mode is unchanged: tables still show as source and `\(` still works
- `graphSvg.test.ts`:
  - the viewBox covers the nodes and their labels plus padding
  - each edge type gets the right style
  - the current node uses the accent color
  - turning labels off removes the texts
  - an empty graph doesn't crash
- `export.test.ts`: file-name sanitizing, the `.pdf` suffix, page size by locale, landscape, and the footer template only when page numbers are on.
- `highlight.test.ts`: tokens turn into class spans, and an unknown language gives plain text.
- The `printToPDF` and dialog path is checked by hand (below).

## Docs

- `docs/architecture.md`: a new "Export (PDF)" section covering the print root, light colors, the vector graph, no vault access and why there's no queue.
- `docs/roadmap.md`: a checked item in Phase 8.
- `docs/user-guide/shortcuts.md`: `Ctrl+P`.
- User guide: `notes-and-editing.md` and `graph.md` get "Exporting to PDF" sections.
- `docs/testing.md`: new test files and manual checklist rows.
- `docs/plans/pdf-export.md`: this plan.

## Verification

1. Run `npx vitest run`, `npm run typecheck` and `npm run lint`. All must pass.
2. `cp -r test-vault ~/knowmon-test-vault`, run `npm run dev`, open that vault and check:
   - Export the Markdown showcase note:
     - headings, tables, images, a task list, code with highlighting, inline and block math
     - wikilinks as plain text, and external links clickable in the PDF viewer
     - page breaks don't split tables or code
     - page numbers in the footer
   - Export a note in `中文/` and check the CJK glyphs.
   - Export the same note in the dark theme: the PDF must still be light.
   - Export the global graph:
     - with a time filter and some edge types off: hidden nodes and edges must be absent
     - with labels on and off
     - zoom far into the PDF: it must stay sharp
   - Export the local graph.
   - Press `Ctrl+P` on a note tab, on the graph tab and on the timeline tab (where nothing should happen).
   - Cancel the Save dialog: no banner, nothing written.
   - Export with unsaved edits: the PDF must contain them.

## Implementation notes (2026-11-30)

Verified with a harness that rendered the real print components in a hidden Electron window (dark theme) and ran `printToPDF` with the real `printOptions`:

- With `#print-root` at `display: none` on screen, KaTeX glyphs came out blank: its fonts only started loading during printing. `#print-root` is now laid out off-screen with `visibility: hidden`, and `usePdfExport` forces a layout before waiting for `document.fonts.ready`.
- Under the dark theme, the page margins and the space below the content were dark, because `color-scheme: dark` sets the canvas color. Print CSS sets `color-scheme: light` on `:root`.
- `height: 100vh` in print is the page's content height, so the graph SVG fills exactly one page.
- `![[embed]]` (unsupported) stays as source text in exported notes, as in chat.
- PDF viewers showed "Knowmon" as the title: `printToPDF` takes the Title metadata from `document.title`. `usePdfExport` now sets it to the note's name (or the graph's file name) while printing and restores it afterwards (`pdfTitle`, tested).
