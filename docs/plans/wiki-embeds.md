# Obsidian-style `![[…]]` embeds for images and PDFs

> Superseded in part the same day: `![[…]]` became the only embed syntax and paste / drop / Insert file write it. See `wiki-embeds-only.md`.

## Context

A tester moving from Obsidian has many notes with `![[circuit.png]]` image embeds (circuit diagrams and slide images used alongside lectures). In Knowmon these show as plain wikilinks, which makes their notes unusable. Notes have supported only `![alt](relative path)` since a 2026-10-20 user decision.

**User decisions (2026-12-14)**, overturning the 2026-10-20 one in part:

- Render `![[…]]` for **images and PDFs**. Note transclusion (`![[Note]]`) stays a plain wikilink.
- The renderer learns where images are through a **new IPC call** (`vault.assets()`). The file tree is unchanged.
- Paste and drop keep inserting `![](relative path)`; both syntaxes render.

## Syntax (Obsidian-compatible)

| Written                                              | Result                                                                                                                                                                                                                                 |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `![[circuit.png]]`, `![[Lab 3/circuit.png]]`         | The image, found by file name anywhere in the vault (a target with `/` matches the end of a path). Case-insensitive; shortest path wins on a clash. These are the same rules as `[[links]]` (`createLinkResolver`, `shared/links.ts`). |
| `![[circuit.png\|300]]`, `![[circuit.png\|300x200]]` | Width (and height) in CSS pixels                                                                                                                                                                                                       |
| `![[circuit.png\|Figure 1]]`                         | Non-numeric text becomes the alt / title                                                                                                                                                                                               |
| `![[slides.pdf]]`, `![[slides.pdf#page=5]]`          | The existing inline PDF preview, scrolled to page 5                                                                                                                                                                                    |
| `![[missing.png]]`                                   | A red "Image not found: missing.png" box (like a broken `![](…)`)                                                                                                                                                                      |
| `![[Some note]]`                                     | Unchanged: shown as a wikilink                                                                                                                                                                                                         |

Embeds inside code are left alone. Escaped `\|` (in tables) works like it does in links.

## Contract change (approved by the user, 2026-12-14)

`KnowmonAPI.vault.assets(): Promise<string[]>` returns the vault-relative paths of all image and PDF files (the `embedKind` extensions), skipping dot files and folders, sorted. Channel `vault:assets`. There's no schema change and no dependency.

## Implementation

**Shared, `src/shared/assets.ts` (pure)**

- `parseWikiEmbed(inner)` → `{ target, page?, width?, height?, alt }`. It splits on an unescaped or `\|` pipe, reads `#page=N`, and reads `300` / `300x200` sizes.
- `resolveWikiEmbed(inner, resolve)` → `{ rel, kind, page?, width?, height?, alt }`, or `{ missing, kind }` for an image or PDF target that doesn't resolve, or `null` for a note target. `resolve` comes from `createLinkResolver(assets)`.

**Main**

- `src/main/vault/tree.ts`: `listAssets(root)`, the same walk as `buildTree` keeping only `embedKind` files.
- `Vault.assets()`, `channels.ts` (`vaultAssets`), `ipc.ts`, `preload`.
- `src/main/vault/watcher.ts`: image `add`/`unlink` pass through like PDFs, so the renderer refreshes its list when an image is added or removed outside the app.
- Indexing: an embed whose target is an image is not a link (`setWikilinks` skips image targets). Otherwise `![[c.png]]` shows up as a missing note, e.g. in the agent's `get_neighbors`. PDFs keep today's behaviour (`pdf-links.md`).

**Renderer**

- `App.tsx` holds `assets: string[]`, loaded with the tree and refreshed in `refreshTree`. It passes them to `NotePane` → `Editor`.
- `editor/images.ts`:
  - A new `embedResolver` facet (`LinkResolver`), set in a Compartment and reconfigured when `assets` changes. This works like `notePath` and doesn't rebuild the editor.
  - `ImageWidget` gains optional `width` / `height`.
- `editor/livePreview.ts` `buildDecorations`:
  - Scan each visible line for `![[…]]` outside code (same check as `wikilinks.ts`) and call `resolveWikiEmbed`.
  - Images, PDFs and missing files use the same replace-or-widget-after behaviour as `case 'Image'`.
  - The plugin also rebuilds when the `embedResolver` facet changes.
- `editor/pdfEmbed.ts` / `pdf/PdfEmbed.tsx` / `pdf/PdfPages.tsx`: an optional `initialPage`. `PdfPages` scrolls its own box to that page once the sizes are known, once only. The tab viewer is unchanged.
- `editor/wikilinks.ts`:
  - After `![[`, completion also offers images (ranked like PDFs with `rankPdfs` / `nameOrPathScore`, marked "Image").
  - Plain `[[` is unchanged.
- `App.openLink`: a `[[x.png]]` / `![[x.png]]` target never creates `x.png.md`. A missing one shows "Image not found: x.png"; a found one does nothing (it's shown inline).
- PDF export (`chat/parseMarkdown.ts` note mode + `print/`): `![[img]]` becomes the same `image` node as `![](…)`, with width, and `![[x.pdf]]` becomes the existing "PDF: name.pdf" box. The resolver is passed in from the export call, which takes it from App's `assets`.

## Tests

- `src/shared/assets.test.ts`:
  - `parseWikiEmbed`: pipe and `\|`, width, `WxH`, alt text, `#page=5`, spaces and Chinese names.
  - `resolveWikiEmbed`: by name, by folder suffix, case, shortest path, missing image vs note target.
- `src/main/vault/tree.test.ts`: `listAssets` (images and PDFs in subfolders, hidden folders skipped, notes left out).
- Watcher and indexing:
  - `vault.test.ts`: an image `add` passes through.
  - `indexing.test.ts`: `![[c.png]]` produces no link row, and `[[Note]]` / `[[x.pdf]]` are unchanged.
- `src/renderer/editor/livePreview.test.ts` (replacing the "`![[x]]` not rendered" case):
  - Image widget with width.
  - PDF widget with page.
  - Missing box.
  - `![[Note]]` not rendered.
  - Not inside code.
  - Cursor on the syntax shows it raw, with the image after it.
- `src/renderer/editor/wikilinks.test.ts`: image options after `![[` only.
- `src/renderer/chat/parseMarkdown.test.ts`: the export image node from `![[…]]`. The "stays as source" case still applies to chat mode.
- `src/renderer/pdf/layout.test.ts` (or a pure helper): the scroll offset for `initialPage`.

## Docs

- `docs/architecture.md` "Images" / "PDFs": record the 2026-12-14 user decision and how resolution works.
- `docs/user-guide/notes-and-editing.md` (the images section): both syntaxes, sizes, `#page=`, with a "Coming from Obsidian" note. Also `faq.md` if it mentions Obsidian.
- `docs/testing.md`: manual checks.
- `docs/roadmap.md`: a checked item.
- `docs/dev-journal.md`.
- `docs/plans/wiki-embeds.md`.
- No shortcut changes.

## Verification

1. `npx vitest run`, `npm run typecheck`, `npm run lint`.
2. Run the app with the same throwaway setup as before (scratchpad config and vault copy, folder dialog stubbed over the inspector). In a scratch note I'll write:
   - `![[knowmon-logo.png]]`, `![[knowmon-logo.png|120]]` and `![[attachments/knowmon-logo.png|Logo]]`
   - `![[L5-2-1.pdf#page=2]]`
   - `![[nope.png]]`
   - `![[Deep Work]]`

   Then I'll screenshot it. Expected:
   - The images render, the PDF preview opens on page 2, and the missing box shows.
   - `![[Deep Work]]` stays a link.
   - Moving the cursor onto an embed shows the source.
   - Adding an image file to the vault from outside makes a pending `![[new.png]]` render after the refresh.
   - Export PDF includes the images.
