# Image alignment and percentage width for `![[…]]` embeds

## Context

Image embeds (`![[x.png]]`, the only embed syntax since `wiki-embeds-only.md`) currently take only a pixel size (`|300`, `|300x200`) and sit inline in the text line. The user wants to choose the **alignment** (left / center / right) and a **width relative to the note** (50 %, 60 %, …).

**User decisions (2026-12-14)**:

- An aligned image sits **on its own row**; text doesn't wrap beside it. Floats would break CodeMirror's line measuring.
- Options are written in the embed. A **hover toolbar** on the image also rewrites them, so nobody has to remember the syntax.

## Syntax

The options are extra `|` parts in any order. This extends `parseWikiEmbed` in `src/shared/assets.ts`.

| Written                        | Result                                                                   |
| ------------------------------ | ------------------------------------------------------------------------ |
| `![[x.png\|center]]`           | Own row, centered, natural size (capped at the note width as today)      |
| `![[x.png\|left]]` / `\|right` | Own row, aligned left / right                                            |
| `![[x.png\|50%]]`              | Own row, 50 % of the note's width, left-aligned                          |
| `![[x.png\|center\|60%]]`      | Both                                                                     |
| `![[x.png\|300]]`, `\|300x200` | Unchanged: pixels, inline as today (combined with an alignment: own row) |
| `![[x.png\|Figure 1\|center]]` | Other text is still the alt / caption                                    |

- Keywords are case-insensitive.
- Percentages must be 1–100; anything else counts as alt text.
- The first size given wins, as now.
- Obsidian ignores `|center` and `|50%` (it treats them as alt), so notes stay readable there.
- PDF embeds ignore these options.

## Implementation

**Shared, `src/shared/assets.ts` (pure)**

- `WikiEmbed` gains `align?: 'left' | 'center' | 'right'` and `percent?: number`, and `parseWikiEmbed` reads them.
- `withEmbedLayout(inner, change: { align?: Align | null; size?: { percent: number } | null })` returns the new inner text. It keeps the target, `#page`, the alt text and any untouched option, and writes the parts in a stable order: `target|align|size|alt`. `null` removes the option.
- `wikiEmbedAt(lineText, col)` returns the `{ from, to, inner }` of the `![[…]]` that contains `col` or ends at it, so the toolbar can find the source of its own widget.

**Editor**

- `editor/images.ts` `ImageWidget`:
  - It gains `align` / `percent`, compared in `eq`.
  - When either is set, the wrapper becomes a full-width block (`cm-lp-image-block`, with `text-align`) and the image gets `width: N%`. Pixel-only images stay inline-block.
  - **Toolbar**: a small bar in the image's top-right corner, shown on hover.
    - Buttons: align left, center and right; 25 %, 50 %, 75 % and 100 %; and reset.
    - The current options are highlighted.
    - On click it takes `view.posAtDOM(wrapper)`, finds the embed with `wikiEmbedAt` on that line, and dispatches one undoable change with `withEmbedLayout`.
    - `ignoreEvent` returns true for events inside the toolbar, so the cursor doesn't jump onto the syntax; this is the same pattern as `PdfEmbedWidget`. `mousedown` calls `preventDefault`, so the editor keeps focus.
  - The toolbar appears only on images from `![[…]]`. Missing files and PDFs don't get it.
- `editor/livePreview.ts`: passes `align` / `percent` from `resolveWikiEmbed` into `ImageWidget`.
- `main.css`: styles for `cm-lp-image-block` and the toolbar, following the theme variables and dark mode.

**PDF export**

- `chat/parseMarkdown.ts`: the `image` node gains `align?` / `percent?`.
- `chat/Markdown.tsx`: an image with either option is wrapped in a block span with `text-align`, and `width: N%` goes on the image. `print-note` CSS is adjusted if needed.

## Tests

- `src/shared/assets.test.ts`:
  - `parseWikiEmbed`: the align keywords and their case, `50%`, combinations with px and alt, invalid `0%` and `150%`, and that PDFs keep their page.
  - `withEmbedLayout`:
    - Set and replace the alignment.
    - A percent replaces px.
    - Reset removes both but keeps alt and `#page`.
    - `\|` inside tables is kept.
  - `wikiEmbedAt`: the cursor inside, at the end, between two embeds, and with no embed.
- `src/renderer/editor/livePreview.test.ts`: widgets carry `align` / `percent`; `eq` distinguishes them.
- A toolbar test in `src/renderer/editor/images.test.ts`, using a real `EditorView` in jsdom if the project's test environment allows, otherwise via the pure helpers above. Clicking "center" and then "50%" rewrites `![[x.png]]` to `![[x.png|center|50%]]`.
- `src/renderer/chat/parseMarkdown.test.ts` and `Markdown.test.ts`: the export node and its styles.

## Docs

- `docs/user-guide/notes-and-editing.md` "Writing embeds": the new rows and a short "Layout toolbar" paragraph.
- `docs/architecture.md` "Images": the decisions above.
- `docs/testing.md`: a manual row.
- `roadmap.md`, `dev-journal.md`, and `docs/plans/image-layout.md`.

## Verification

1. `npx vitest run`, `npm run typecheck`, `npm run lint`.
2. Run the app with the throwaway setup (scratchpad config and vault copy, dialogs stubbed). In a scratch note with `![[knowmon-logo.png]]`, I'll hover the image, click center and then 50 %, and check:
   - The source becomes `![[knowmon-logo.png|center|50%]]`.
   - The image is centered at half the note's width.
   - Undo restores it.
   - Typing `|right|30%` by hand works.
   - The dark theme and Export PDF both show the same layout.
