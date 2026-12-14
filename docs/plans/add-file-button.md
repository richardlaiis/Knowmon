# "Add file" button in the sidebar header (Markdown, PDFs, images)

> Superseded in part the same day: images are now listed in the file tree and a single added image opens in an image tab (no "embed it with …" message), and the icon became an upload glyph. See `images-in-tree.md`.

Follows `add-files.md`.

## Context

Files can only be added to the vault through right-click → **Add file…** in the file tree, which the user finds hard to discover. That menu item also accepts only `.md` and PDFs. The user wants an **Add file** button next to **New note** and **New folder** in the sidebar header, for Markdown notes, PDFs and images.

**User decision (2026-12-14)**: the header button adds files to the **folder of the note open in the current tab**, or the vault root when no note is open. This lets slides and diagrams land next to that course's notes. Right-click → Add file… keeps adding to the folder that was clicked.

## Behaviour

- A new icon button sits between New folder and the theme toggle. Its tooltip names the destination, e.g. "Add file to Courses/Circuits (Markdown, PDF or image)". It opens the system file dialog for `.md`, PDFs and images, with multiple selection.
- **Images are now accepted** by both the header button and right-click → Add file…, with the same naming rules: a number is added on a clash, nothing is overwritten, and the limit is 50 MB. As before:
  - A `.md` file becomes an indexed note.
  - A PDF appears in the tree.
  - An image isn't listed in the tree, but it joins the asset list, so `![[name.png]]` finds it right away.
- After adding a single file:
  - A note or PDF opens in a new tab, as now.
  - An image has no tab, so a short message appears instead: "Added Courses/Circuits/scope.png — embed it with ![[scope.png]]". The suggested embed is the shortest unique name (`wikiEmbedMarkdown`).
- No embed is inserted. **Insert file** above a note still does that.

## Implementation

- `src/shared/assets.ts` `importFileName`: accept image extensions too (`imageMime`), keeping the same cleaning, including the `[`/`]` rule.
- `src/main/vault/index.ts` `addFile`: no logic change. Non-notes already only emit `add`, which also refreshes the asset list. The doc comment is updated.
- `src/shared/types.ts`: only the doc comment of `notes.addFile` changes ("a PDF, image or Markdown note"). The signature is unchanged, but this widens what the call accepts, so it's a contract change that this plan's approval covers.
- Renderer:
  - `src/renderer/src/lib/tree.ts`: `addFileFolder(currentNote: string | null): string` returns the note's folder or `''` (pure).
  - `src/renderer/src/components/icons.tsx`: `AddFileIcon` (a page with an upward arrow).
  - `src/renderer/src/App.tsx`:
    - The header button and a hidden `<input type="file" multiple accept=".md,.pdf,image/*,…">` call the existing `addFiles(folder, files)`.
    - `addFiles` opens a single added file only if it's a note or PDF. For a single image it shows the message.
    - Added images also go into `assets` at once, like `saveAttachment` does.
  - `src/renderer/src/components/FileTree.tsx`: the context-menu input also accepts images. The tooltip and docs say so.

## Tests

- `src/shared/assets.test.ts`: `importFileName` accepts `.png` / `.JPG` / `.webp`, still rejects `.docx` and `.txt`, and cleans names.
- `src/main/vault/vault.test.ts`: `addFile` of an image writes it into the folder, numbers clashes, emits `add`, doesn't index it, and `assets()` lists it.
- `src/renderer/src/lib/tree.test.ts`: `addFileFolder` for a nested note, a root note and no note.

## Docs

- `docs/user-guide/interface.md`: the sidebar header row.
- `notes-and-editing.md`: Adding images (via the button or Add file…), and Adding a PDF (point to the button first).
- `docs/architecture.md`: the Add file bullet.
- `docs/testing.md`: row 22d gets the header button and an image.
- `roadmap.md`, `dev-journal.md`, and `docs/plans/add-file-button.md`.
- No shortcut is added.

## Verification

1. `npx vitest run`, `npm run typecheck`, `npm run lint`.
2. Run the app with the throwaway setup, stubbing the file dialog. The header's `<input type="file">` is filled through CDP `DOM.setFileInputFiles`.
   - With `Books/Deep Work` open, add a PDF and a `.md`: both land in `Books/`, and a single PDF opens in a tab.
   - Add an image: it lands in `Books/`, the message suggests `![[name.png]]`, and typing that in a note renders it.
   - With no note open (graph tab), files go to the root.
   - Right-click → Add file… accepts an image.
   - Check the tooltip shows the destination.
