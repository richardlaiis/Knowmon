# Files next to their note, images in the file tree, a distinct Add file icon

## Context

The user made three requests (2026-12-14):

1. **No more `attachments/` folder.** A pasted, dropped or inserted file (**Insert file**) is saved in the **folder of the current note**, the vault root for a root note. Embeds find files by name anywhere since `wiki-embeds-only.md`, so the location doesn't matter for rendering.
2. **"I can't view the image in the file tree."** The tree deliberately lists only notes and PDFs, so images can't be seen or opened from it. The fix:
   - List images in the tree with an image icon.
   - Clicking one opens it in its own **image tab**, like a PDF.
   - Images can be renamed, moved by dragging, and deleted like PDFs.
3. **The Add file icon looks too much like New note.** It becomes a simple **upload icon**: an arrow rising out of an open tray. It shares no outline with the page-shaped New note icon.

## Behaviour

- **Saving pasted, dropped and inserted files**:
  - `Pasted image 20261214103033.png` is written next to the note, numbered on a clash and never overwritten, as before.
  - The inserted `![[name]]` is still the shortest unique name.
  - Existing `attachments/` folders and their files are left alone; nothing moves.
- **File tree**:
  - Images (`png`, `jpg`, `jpeg`, `gif`, `webp`, `svg`, `bmp`, `avif`) are listed with notes and PDFs, with a picture icon.
  - Renaming keeps the extension; typing a name without it adds it back, as for PDFs.
  - An image can't be renamed into a note or PDF.
- **Image tab**:
  - Opened from the tree, from Ctrl+click on `[[x.png]]` (which today does nothing when the file exists), or by a restored session.
  - The image is centred on a neutral background and **fits the pane** by default.
  - A **Fit / 100%** toggle in a small top bar, together with the file name and pixel size, shows it at actual size, scrolling if needed.
  - It reloads when the file changes outside the app.
  - The tab icon is the same picture icon.
  - Backlinks, Hybrid links, Summary and `Ctrl+P` treat it as "no note", like a PDF tab.
- **Add file icon**: an upload glyph, i.e. an open tray with an arrow up out of it. It uses the same 24×24, 1.8 px stroke style as the other icons.
- In the **Add file** button and the tree's **Add file…**, a single added image now opens in its image tab instead of the "embed it with …" message.

## Implementation

**Main**

- `src/main/vault/index.ts` `saveAttachment`: the target directory is the note's folder (`path.dirname`). The `ATTACHMENTS_DIR` mkdir and its `add` event go away. `ATTACHMENTS_DIR` is removed from `shared/assets.ts`.
- `src/main/vault/tree.ts` `buildTree`: lists `embedKind` files, i.e. images and PDFs, plus notes.
- `Vault.rename`: the PDF-only guard becomes "a non-note file keeps its kind". PDF stays PDF, an image stays an image (`embedKind(from) === embedKind(to)`), and a note must stay `.md`.
- `src/shared/types.ts`: doc comment for `saveAttachment` ("in the note's folder"). The signature is unchanged; this is a behaviour change of an IPC call, which the plan approval covers.

**Renderer**

- `lib/tree.ts`:
  - `isImageFile(path)`.
  - `renamedPath` keeps any non-note file's own extension.
- `workspace/tabs.ts`:
  - `FileKind` gains `'image'`, and `fileKind` and `isFileTab` follow.
  - Session restore accepts `image`.
  - `tabTitle` keeps the image extension; the `.md` strip is unchanged.
- `workspace/ImagePane.tsx` (new):
  - The fit/100% toggle and the size readout.
  - A cache-busting `?v=` bump on an external `change` for its path, the same way `PdfPane` listens.
  - Styles in `main.css`, with the pane background following the theme.
- `App.tsx`:
  - Renders `ImagePane` for `kind === 'image'`.
  - `openLink` opens a found image target in a tab.
  - `addFiles` opens a single image like a PDF, and the hint message goes.
  - The image tab counts as "no note" wherever `currentNote` is used. That already holds, because `currentNote` only takes `note` tabs.
- `components/icons.tsx`:
  - New `ImageIcon` (rounded frame, sun dot, mountain line).
  - `AddFileIcon` redrawn as the upload glyph.
  - `FileTree` `TreeIcon` and `TabBar` `TabIcon` use `ImageIcon` for images.

## Tests

- `src/main/vault/vault.test.ts`:
  - `saveAttachment` writes next to the note: `Journal/…` for a journal note and the root for a root note. It numbers clashes, emits only the file's `add`, and creates no `attachments/` folder.
  - Rename and move an image: an image can go to another folder or another image name, but not to `.md` or `.pdf`.
- `src/main/vault/tree.test.ts`: images are listed (the fixture's `圖片.png` now appears), and hidden ones aren't.
- `src/renderer/src/lib/tree.test.ts`: `isImageFile`; `renamedPath` for an image, with and without the extension typed.
- `src/renderer/src/workspace/tabs.test.ts`: an image path opens as kind `image`; restore keeps image tabs whose file exists.
- `src/renderer/src/components/icons.test.ts`: the new icon passes the existing icon checks.

## Docs

- `docs/user-guide/notes-and-editing.md`: Adding images and Insert file now save next to the note, with no `attachments/` mention.
- `interface.md`:
  - The file tree lists images.
  - The image tab.
  - The new icon description in the header table.
- `faq.md` if it mentions `attachments/`; grep README, quickstart and the guide for "attachments".
- `docs/architecture.md`:
  - Images: saving location, tree listing, image tab, rename rule.
  - Add file: the icon.
- `docs/testing.md`:
  - Rows 21, 22a and 22d.
  - A new row for the image tab.
- `roadmap.md`, `dev-journal.md`, and `docs/plans/images-in-tree.md`.

## Verification

1. `npx vitest run`, `npm run typecheck`, `npm run lint`.
2. Run the app with the throwaway setup:
   - Paste an image into `Journal/2026-10-06`: the file appears in `Journal/` in the tree, `![[Pasted image ….png]]` renders, and no `attachments/` folder is created.
   - Click the image in the tree: an image tab opens that fits the pane, and the toggle switches to 100%.
   - Rename it in the tree without typing the extension: the extension is kept and the embed text is unchanged; the embed breaks only if the name changes.
   - Drag the image into another folder: the embed still renders.
   - `Ctrl`+click `[[x.png]]`: the image tab opens.
   - Screenshot the sidebar header to compare the Add file and New note icons, and the tree with image icons.
