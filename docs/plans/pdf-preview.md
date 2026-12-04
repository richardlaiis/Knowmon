# PDF preview

## Context

Today a note can only embed images: pasting/dropping saves them to `attachments/` (`notes.saveAttachment`) and inserts `![](path)`; `knowmon-asset://` serves image files only, and the file tree lists `.md` only. The user wants to add PDFs to notes and preview them inside the app.

User decisions (2026-12-04):

- Preview **both** inline in a note (`![](doc.pdf)`) **and** in its own tab (PDFs appear in the file tree).
- Render with **pdf.js** (`pdfjs-dist`, new dependency approved).
- Add PDFs with an **"Insert file" dialog** (images and PDFs). Paste/drop stays images-only.

Not in scope: indexing PDF text for search/Q&A/agent, PDFs in the graph, annotations, find-in-PDF.

## Contract changes (approval = approving this plan)

- **Dependency**: `pdfjs-dist` (^5.x).
- **`src/shared/types.ts`**: no new types or IPC calls. Only the doc comment of `notes.saveAttachment` changes: it now accepts PDFs as well as images. `TreeNode` is unchanged (kind `'file'`; the renderer tells PDFs apart by extension).
- **DB schema**: unchanged. PDFs are not in the DB and have no `note_events` (same as images).
- **CSP** (`src/renderer/index.html`): add `connect-src 'self' knowmon-asset:` so pdf.js can fetch PDFs. No `unsafe-eval` (`isEvalSupported: false`); no `wasm-unsafe-eval` (rely on pdf.js's JS fallback for JPX images; if that turns out not to work I'll stop and ask).

## Implementation

### 1. Shared rules — `src/shared/assets.ts`

- Add `pdf: 'application/pdf'` as a served type: rename/split so `assetMime(path)` covers images + PDF, keep `imageMime` for image-only checks.
- `resolveEmbedSrc(notePath, src)` → `{ rel, kind: 'image' | 'pdf' } | null`, same path rules as `resolveImageSrc` (which becomes a thin wrapper, so print/chat callers are unchanged).
- `attachmentFileName` accepts `.pdf`; `isPdfPath(rel)`.
- `imageMarkdown` → reused as-is for PDFs (same `![](<rel>)` syntax); rename to `embedMarkdown` with an alias if it reads better.

### 2. Main process

- `src/main/vault/assets.ts`: serve PDFs with `application/pdf` via `assetMime`.
- `src/main/vault/index.ts` `saveAttachment`: messages say "File" not "Image"; limit stays 50 MB (`MAX_ATTACHMENT_BYTES`).
- `src/main/vault/tree.ts` `buildTree`: list `.pdf` files as well as notes (`listNotes` unchanged, so indexing/reconcile ignore PDFs).
- `src/main/vault/watcher.ts`: also pass through `add`/`unlink` of `.pdf` files (like folder changes) so the tree refreshes on external changes.
- `Vault.rename`: allow renaming/moving a non-note file only when its extension is unchanged (`a.pdf` → `b.pdf`, not → `.md`). `remove` already trashes any path.

### 3. pdf.js setup — new `src/renderer/pdf/`

- `pdfjs.ts`: configure `GlobalWorkerOptions.workerSrc` from `pdfjs-dist/build/pdf.worker.min.mjs?url`; `loadPdf(rel)` = `getDocument({ url: assetUrl(rel), isEvalSupported: false, disableRange: true, disableStream: true, cMapUrl/standardFontDataUrl … })`. cMaps (needed for CJK PDFs without embedded fonts) and standard fonts are bundled by Vite via `import.meta.glob(..., { query: '?url' })` and fed through custom `CMapReaderFactory` / `StandardFontDataFactory`, so no copy step in the build config.
- `PdfPages.tsx`: React component rendering pages into `<canvas>` lazily with an `IntersectionObserver` (only visible pages ± 1 rendered, far-away canvases released), at `devicePixelRatio`; placeholder boxes sized from page viewports so scrolling doesn't jump. Optional text layer (`TextLayer`) for selecting/copying text in the tab view.
- `layout.ts` (pure, tested): fit-width scale, zoom steps/clamping, which page indices to render for a visible range.
- Pages stay white in the dark theme (no colour inversion).

### 4. PDF tab

- `src/renderer/src/workspace/tabs.ts`: new tab kind `{ id, kind: 'pdf', path }`. `openNote` generalises to open by path (kind chosen by extension: `.pdf` → `pdf`); `findNoteTab`, `renamePaths`, `removePaths`, `serializeTabs`/`restoreTabs`, `tabTitle` (keeps `.pdf`) handle it. Same replace-current / Ctrl-click-new-tab rules as notes.
- New `src/renderer/src/workspace/PdfPane.tsx`: toolbar (file path, page n / N, zoom −/+/fit width), `PdfPages` with text layer; reloads when the file changes on disk; error state for missing/corrupt files.
- `App.tsx`: render `PdfPane` for pdf tabs; restore check uses tree file paths (not just notes); backlinks/AI panels treat a PDF tab as "no current note"; `Ctrl+P` does nothing in a PDF tab.
- `FileTree.tsx`: PDF icon (new SVG in `components/icons.tsx`); click opens the PDF tab; context menu offers Rename/Delete (rename keeps `.pdf`).

### 5. Inline embed in notes

- `src/renderer/editor/livePreview.ts` `Image` case: use `resolveEmbedSrc`; for `pdf` create a `PdfEmbedWidget` (new, in `editor/pdfEmbed.ts`) instead of `ImageWidget`. Same cursor rule as images (raw syntax when the cursor is on it).
- The widget is a block-ish box (fixed height ~480 px, internal scroll) mounting `PdfPages` without a text layer, with a header: file name, page count, "Open" button → opens the PDF tab (new tab with Ctrl). Calls `view.requestMeasure()` after layout; `destroy()` unmounts React and destroys the pdf.js document. Missing file → "PDF not found: …" like images.
- PDF export of a note (`chat/parseMarkdown.ts` note mode, `print/`): a PDF embed prints as a one-line "PDF: name.pdf" box rather than pages.

### 6. "Insert file" dialog

- `NotePane.tsx`: an "Insert file" button in the note title bar → hidden `<input type="file" multiple accept="image/*,.pdf,application/pdf">` (native dialog, no new IPC). Each chosen file goes through the existing `saveAttachment` and `![](relative path)` is inserted at the cursor, reusing the insert logic from `editor/images.ts` (factor `insert()` out of `imagePaste` and expose it via an `Editor` handle/prop). No new shortcut.

## Tests (vitest)

- `src/shared/assets.test.ts`: `resolveEmbedSrc` (pdf, image, rejects URLs/hidden/escaping), `attachmentFileName` accepts pdf and rejects others, `isPdfPath`.
- `src/main/vault/assets.test.ts`: serves a PDF with `application/pdf`; still 404s other types.
- `src/main/vault/tree.test.ts`: PDFs listed, other files still hidden.
- `src/main/vault/vault.test.ts`: `saveAttachment` saves a PDF (and name-clash numbering); rename pdf→pdf works, pdf→md refused.
- `src/renderer/src/workspace/tabs.test.ts`: open/replace/dedupe pdf tabs, rename/remove, serialize/restore.
- `src/renderer/pdf/layout.test.ts`: scale and visible-page helpers.
- `chat/parseMarkdown` test (if present) for the print placeholder.

## Docs

- Save this plan to `docs/plans/pdf-preview.md`.
- `docs/architecture.md`: extend "Images" into "Images and PDFs" (protocol types, tree listing, tab kind, pdf.js config, CSP change, user decisions above).
- `docs/roadmap.md` (check off), `docs/dev-journal.md` (2026-12-04), `docs/user-guide/notes-and-editing.md` + `files-and-data.md` (Insert file, PDF tab), `docs/testing.md` (manual checklist). No shortcut changes.

## Verification

1. `npx vitest run`, `npm run typecheck`, `npm run lint` all pass.
2. Manual (`cp -r test-vault ~/knowmon-test-vault`, `npm run dev`): Insert file → pick a PDF (incl. a Chinese PDF and a large multi-page one) → `![](../attachments/x.pdf)` inserted, inline preview scrolls and renders lazily; "Open" opens the tab; zoom/fit width/text selection in the tab; file appears in the tree, rename/delete work; adding/removing a PDF externally refreshes the tree; tabs restore after restart; dark theme; note PDF export shows the placeholder; no CSP errors in the console; `npm run build:unpack` packaged build still loads the worker and cMaps.

## Implementation notes (2026-12-04)

Found while running the real app; the plan was otherwise followed.

- **Legacy build of pdf.js**: the modern build crashed in Electron 39 (`Map.prototype.getOrInsertComputed` missing); the legacy build polyfills it.
- **Data files served by main**: instead of bundling cMaps/fonts through Vite, main serves them from the pdfjs-dist package at `knowmon-asset://pdfjs/…` (four folders only). pdf.js loads its wasm fallbacks by URL, which a Vite glob couldn't provide.
- **CSP**: besides `connect-src`, `font-src 'self' knowmon-asset:` was needed (pdf.js loads standard fonts as web fonts). The scheme is `corsEnabled` with `Access-Control-Allow-Origin: *`.
- **No `isEvalSupported` option**: pdfjs-dist 5.7 no longer uses eval.
- **Error boundary** around the viewers, and a guarded `render()`: an exception in pdf.js had unmounted the whole app.
- **Layout fixes**: zoomed pages no longer widen the pane or get cut off on the left; pdf.js's hidden body canvas is hidden in CSS.
- **Packaging**: `electron-builder.yml` excludes pdfjs-dist's code folders and the optional `@napi-rs/canvas`. Checked with an unpacked Linux build: the PDF tab and CJK cMaps work from `app.asar`.
