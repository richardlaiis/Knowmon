# Linking PDFs from notes: suggestions in [[ and ![](…)

> 2026-12-14: the `![](` PDF-path suggestions were removed along with `![](…)` embeds; `![[` suggests PDFs and images instead. See `wiki-embeds-only.md`.

## Context

PDFs can be added to the vault (`pdf-preview.md`, `add-files.md`), but linking one from a note means typing its path by hand: `[[` suggests only notes, and nothing suggests paths inside `![](…)`. The user wants file-name suggestions for PDFs.

User decisions (2026-12-04): both

- **`[[` suggests PDFs too.** Choosing one inserts `[[paper.pdf]]`, a link: `Ctrl`+click opens the PDF in a tab. It isn't in the graph or backlinks (PDFs aren't notes).
- **Suggestions inside `![](…)`**: typing `![](` lists the vault's PDFs and fills in the path relative to the note, which shows the inline preview.

No contract change: the renderer already has the file tree (`vault.tree`), which lists PDFs. Images aren't in the tree, so `![](` suggests PDFs only (listing images would need a contract change; not now).

## Implementation

### Shared — `src/shared/links.ts`

- `isPdfTarget(target)`: the target ends in `.pdf` (case-insensitive).
- `resolveFileLink(target, notePaths, pdfPaths)`: a `.pdf` target resolves among PDFs with the same rules as notes (`createLinkResolver` already keeps `.pdf` in the key, since `linkKey` strips only `.md`); anything else resolves among notes as today.
- `linkTextFor` works for PDFs unchanged (it keeps the `.pdf` extension); covered by tests.

### Editor

- `Editor` gets `getPdfs: () => string[] | Promise<string[]>` (vault-relative PDF paths), passed from `App` through `NotePane`. `App` takes them from the tree it already holds (`filePaths(tree)` filtered by `isPdfFile`), via a ref, so typing makes no IPC calls.
- `editor/wikilinks.ts`: the `[[` source adds PDF options after ranking: `pdfLinkOptions(pdfPaths, query)` ranks by `fuzzyScore` on the file name (then path), label `paper.pdf`, detail `PDF · folder`, inserting the shortest unique target (`linkTextFor` with a PDF resolver) + `]]`. Notes come first, then PDFs; both filtered by the query.
- New `editor/embedComplete.ts`: a completion source active when the text before the cursor matches `![alt](` plus an unfinished path (optionally after `<`), outside code. Pure helper `openEmbedQuery(textBefore)` → `{ query, from }`. Options: PDFs ranked by `fuzzyScore` on the path; applying replaces the typed path (and a `)` that closeBrackets added) with `relativeToNote(note, pdf)`, wrapped in `< >` when it has spaces or parentheses, then `)`. Uses the `notePath` facet.

### Opening `[[paper.pdf]]`

- `App.openLink`: uses `resolveFileLink` with notes and the tree's PDFs. A PDF opens in a tab (`openNote` already picks the PDF tab). A `.pdf` target that doesn't exist shows "PDF not found: …" instead of creating `paper.pdf.md` (today's behavior for missing notes stays for everything else).

### Styles

- A small marker for PDF options in the completion list (CSS on the option's `type: 'pdf'` class), so PDFs are told apart from notes.

## Tests

- `src/shared/links.test.ts`: `resolveFileLink` (PDF by name, by folder suffix, case-insensitive; a note and a PDF with the same base name don't mix), `linkTextFor` for PDFs.
- `src/renderer/editor/wikilinks.test.ts`: `pdfLinkOptions` (ranking, label/detail, shortest unique text with clashes).
- `src/renderer/editor/embedComplete.test.ts`: `openEmbedQuery` (`![](`, `![alt](att`, `![](<my pa`, not after `](` without `!`, not when the `)` is already typed before the cursor), and the inserted relative path for notes in subfolders.

## Docs

User guide (`notes-and-editing.md`: links and PDFs), `docs/architecture.md`, `docs/testing.md` (manual rows), `docs/roadmap.md`, `docs/dev-journal.md`.

## Verification

`npx vitest run`, `npm run typecheck`, `npm run lint`; in the app (offscreen harness): in a note in `Journal/`, type `[[sam` → `sample.pdf` is offered with a PDF marker → choosing it inserts `[[sample.pdf]]`, `Ctrl`+click opens the PDF tab; `[[missing.pdf]]` + `Ctrl`+click shows an error and creates nothing; type `![](sam` → choosing inserts `![](../attachments/sample.pdf)` and the preview appears.
