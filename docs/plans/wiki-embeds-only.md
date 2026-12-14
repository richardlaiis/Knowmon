# One embed syntax: `![[…]]` only

Follows `wiki-embeds.md` (same day, 2026-12-14).

## Context

Since `wiki-embeds.md` (2026-12-14), images and PDFs can be embedded two ways: standard `![alt](relative path)` and Obsidian-style `![[name]]`. The user wants **only `![[…]]`**. One syntax means there's one set of rules to explain and test, and paths no longer break when a note moves.

**User decisions (2026-12-14)**:

- `![](…)` no longer renders images or PDFs anywhere: the editor, PDF export, or completion. This overturns the 2026-10-20 standard-syntax decision and the 2026-12-04 `![](` PDF-path suggestions (`pdf-links.md`).
- Paste, drop and **Insert file** write `![[name]]` using the **shortest unique name**, the same as `[[links]]` via `linkTextFor`. Folders are added only when another image or PDF has the same name.
- Existing `![](…)` embeds: **only the sample vault is converted**. In other vaults they show as plain source; there is no converter command.
- `[[x.pdf]]` links (open the PDF in a tab) and PDFs in the file tree are unchanged: they aren't embeds.

## Implementation

**Remove `![](…)` rendering**

- `editor/livePreview.ts`: drop `case 'Image'`. `![](…)` then keeps the normal Markdown highlighting with no widget. `tables.ts` is unchanged: cells show only alt text, as today.
- `chat/parseMarkdown.ts` note mode: an `Image` with a URL is pushed as source text, the same as chat mode. `![[…]]` handling stays.
- Delete `editor/embedComplete.ts` and its test, and remove it from `Editor.tsx`.
- `shared/assets.ts`: remove `resolveEmbedSrc`, `resolveImageSrc`, `embedMarkdown` / `imageMarkdown`, `relativeToNote` and the private `normalize` / `folderOf` once they're unused, together with their tests.

**Insert `![[…]]`**

- `shared/assets.ts`: add `wikiEmbedMarkdown(path, assets)`, which returns `![[${linkTextFor(path, createLinkResolver([...assets, path]))}]]`. It keeps the extension and adds folders only on a name clash.
- `attachmentFileName` / `cleanFileName` also replace `[` and `]`, because they would break `![[…]]`.
- `editor/images.ts` `insertAttachments` uses `wikiEmbedMarkdown`, with the asset list from a new `getAssets` option. `Editor` passes `assetsRef`. Several files saved in one go see each other, so they don't clash.
- The new file must render immediately instead of flashing "Image not found":
  - `App` adds each path returned by `notes.saveAttachment` to its `assets` state right away.
  - `Vault.saveAttachment` now emits `add` for images too (it already does for PDFs), so the tree and asset list refresh.
- Paste/drop still accept images only, and Insert file accepts images and PDFs, as before.

**Sample vault (`test-vault/`)**

| Note                                                | Before                                                        | After                                                                                 |
| --------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `Welcome.md`                                        | `![](Thinking in Systems.pdf)`, `![](attachments/L5-2-1.pdf)` | `![[Thinking in Systems.pdf]]`, `![[L5-2-1.pdf]]`                                     |
| `Books/The Pragmatic Programmer.md`                 | `![](../attachments/L5-2-1.pdf)`                              | `![[L5-2-1.pdf]]`                                                                     |
| `Reference/Markdown showcase.md`                    | `![Knowmon logo](../attachments/knowmon-logo.png)`            | `![[knowmon-logo.png\|Knowmon logo]]`, plus any text there that explains image syntax |
| `Projects/Knowmon/Ideas.md` (your uncommitted edit) | `![](<../../attachments/Pasted image 20261214103033.png>)`    | `![[Pasted image 20261214103033.png]]`                                                |

Your untracked files in `test-vault/` (PDFs, the pasted image) aren't otherwise touched.

## Tests

- `shared/assets.test.ts`:
  - `wikiEmbedMarkdown`: by name, a folder on a clash, a PDF, a Chinese name with spaces.
  - `attachmentFileName` strips `[` and `]`.
  - Remove the tests of the deleted functions.
- `editor/livePreview.test.ts`: `![](a.png)` and `![](a.pdf)` produce no widgets. The `![[…]]` tests stay.
- `chat/parseMarkdown.test.ts`: in note mode `![Chart](a.png)` is source text, and `![[…]]` still gives image / pdf nodes.
- `main/vault/vault.test.ts`: saving an image attachment emits `add`.
- Remove `embedComplete.test.ts`.

## Docs

- `docs/user-guide/notes-and-editing.md`:
  - The Images section describes only `![[…]]`. "Adding images" shows the inserted `![[Pasted image ….png]]`. Drop the relative-path rules table.
  - PDFs section: show `![[x.pdf]]` and `#page=`.
  - Add a note that `![](…)` isn't shown.
  - Update the syntax table row.
  - Also check README / quickstart / faq for `![](`.
- `docs/architecture.md` "Images" / "PDFs": the new decision, insertion, and what was removed.
- `docs/testing.md`: rows 21, 22, 22a and 22e (no more `![](` suggestions), plus 22f.
- `roadmap.md`, `dev-journal.md`.
- `plans/wiki-embeds.md` and `plans/pdf-links.md` each get a short "superseded" note.

## Verification

1. `npx vitest run`, `npm run typecheck`, `npm run lint`.
2. Run the app with the same throwaway setup (scratchpad config and vault copy, dialogs stubbed):
   - The sample notes show their images and PDF previews through `![[…]]`.
   - A hand-written `![](attachments/knowmon-logo.png)` stays plain text.
   - Insert file with an image and a PDF inserts `![[name]]` and renders immediately.
   - A second file with the same name gets a folder-qualified `![[…]]`.
   - Typing `![](` offers no path suggestions, while `![[` still suggests images.
   - Export PDF of "Markdown showcase" includes the logo.
