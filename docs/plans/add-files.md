# Add files to the vault from the file tree

## Context

After PDF preview (`pdf-preview.md`), the only way to bring a PDF into the vault from inside the app is **Insert file** above a note, which also writes `![](…)` into that note. The user wants to add files to the vault directly, without touching a note.

User decisions (2026-12-04):

- Entry point: the file tree's right-click menu, **Add file…** (no sidebar button, no drag and drop from the file manager for now).
- Accepted files: **PDFs and Markdown notes** (`.md` files are imported as new notes and indexed).

## Contract change (needs approval)

- New IPC call `notes.addFile(folder: string, fileName: string, data: Uint8Array): Promise<string>`: copies a file into a vault folder and returns its vault-relative path. Added along the usual path: `shared/channels.ts` (`notes:addFile`) → `main/ipc.ts` → `preload/index.ts` + `index.d.ts` → `shared/types.ts` (`KnowmonAPI.notes`).
- No DB schema change, no new dependency.

## Implementation

### Shared — `src/shared/assets.ts`

- `importFileName(name)`: like `attachmentFileName` (strips the path, characters the file system doesn't allow, `%` and `#`, leading dots), but accepts only `.pdf` and `.md`; throws otherwise.

### Main — `Vault.addFile(folder, fileName, data)` in `src/main/vault/index.ts`

- Runs in the `Vault` queue. `folder` is `''` (vault root) or a normalized vault-relative folder that must exist (hidden folders refused by `normalizeRel`).
- Size limit `MAX_ATTACHMENT_BYTES` (50 MB). Name from `importFileName`; on a clash a number is added (`name 1.pdf`), never overwriting (`wx`), the same scheme as `saveAttachment`.
- PDF: write the bytes, emit `add` (tree refresh). Not indexed, no events.
- Markdown: decode as UTF-8 and go through the same steps as `create` (index, relink, `create` event, plus `edit` when not empty, emit `add`). Factor `create`'s body into a private `createNow(rel, content)` so both use it. The imported note's history starts now (the file's earlier history is unknown).

### Renderer

- `FileTree.tsx`: context menu item **Add file…** (on a folder: into it; on a file: into its folder; on empty space: the vault root), next to New note / New folder. It opens a hidden `<input type="file" multiple accept=".pdf,.md,application/pdf,text/markdown">` (the native dialog; the IPC call carries the bytes, like `saveAttachment`).
- `App.tsx`: `addFiles(folder, files)` runs through `runLocal` (flush, refresh tree), calls `notes.addFile` per file, reports failures with `showError` and keeps going; when exactly one file was added, it opens it in a new tab.

## Tests

- `src/shared/assets.test.ts`: `importFileName` (pdf/md accepted, others refused, cleaning).
- `src/main/vault/vault.test.ts`: adding a PDF to the root and to a subfolder (numbering on clash, `add` emitted, not indexed); adding a `.md` (indexed, listed, `create` event, wikilinks resolved); refusals (unknown folder, hidden folder, unsupported type, too large).

## Docs

`docs/architecture.md` (PDFs section), user guide (`notes-and-editing.md`, `files-and-data.md`), `docs/testing.md` (manual row), `docs/roadmap.md`, `docs/dev-journal.md`.

## Verification

`npx vitest run`, `npm run typecheck`, `npm run lint`; then in the app (offscreen harness as for PDF preview): right-click `Books` → Add file… with a PDF and a `.md` → both appear in `Books/`, the `.md` is searchable and opens as a note, the PDF opens in a tab; adding the same file again gives `name 1.pdf`.
