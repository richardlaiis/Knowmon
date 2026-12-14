# Development journal

What was added to Knowmon, oldest first. One entry per working day, covering features users can see and the infrastructure behind them. Design decisions are in `architecture.md`, open tasks in `roadmap.md`, and each feature's plan in `plans/`. Add an entry here when you finish a task.

## 2026-10-06: Skeleton and editor (phase 0–1)

- Electron + electron-vite + React + TypeScript project, vitest, ESLint/Prettier, `CLAUDE.md`, first versions of `src/shared/types.ts` and the SQLite schema, the sample vault.
- Opening a folder as a vault (the last vault isn't reopened automatically; the folder dialog starts there). The file tree can create, rename and delete notes, with deletions going to the system trash.
- CodeMirror 6 editor with autosave (500 ms after typing stops, `Ctrl+S` immediately). chokidar picks up external changes; open notes reload, or offer a choice when they have unsaved edits.
- `note_events` (create / edit / open) recorded from day one in `.knowmon/events.jsonl`, the only source of truth besides the Markdown files.
- Live Markdown preview: marks are hidden except around the cursor, with headings, lists, task checkboxes, code blocks with syntax highlighting and frontmatter. `Ctrl+E` toggles source mode. Light and dark themes.

## 2026-10-07: Links, search, graph and tabs (phases 2–3)

- Indexer: frontmatter, `[[wikilinks]]` and dates parsed by pure functions, written to SQLite incrementally by content hash. The DB is rebuilt from the vault when deleted or when the schema version changes.
- Full-text search with FTS5 `trigram` (works for Chinese), the Backlinks panel, `[[` autocompletion and the Quick switcher (`Ctrl+O`).
- Global graph (Cytoscape drawing, `d3-force` layout in a Web Worker, labels that don't overlap) and the per-note local graph with depth 1–3. Plan: `plans/phase3-graph.md`.
- Browser-like tabs: a note, the graph or (later) the timeline. Clicking replaces the current tab, `Ctrl+click` opens a new one. Resizable side panels and global shortcuts. Plan: `plans/workspace-tabs.md`.

## 2026-10-08: Time layer (phase 4)

- Time edges derived automatically: `same_session` (edited in the same work session), `same_day` (close event dates) and `sequence` (previous/next note in the same folder).
- Timeline tab (`Ctrl+Shift+T`) by event date or by when notes were written.
- Graph filters: edge types and a time range slider. Time parameters configurable in `.knowmon/settings.json`. Plan: `plans/phase4-time.md`; design: `time-layer.md`.

## 2026-10-12: Local LLM basics (phase 5)

- Ollama client with a connection check; every non-AI feature keeps working without it.
- Note chunking and `bge-m3` embeddings in sqlite-vec, with hybrid retrieval (full text + vectors + graph neighbors + time filter).
- Summarize a note or the selection (`Ctrl+Shift+S`), and `semantic` edges in the graph. Plan: `plans/phase5-llm.md`.

## 2026-10-18: Q&A and the Agent (phases 6–7)

- Chat panel: answers grounded in the vault with numbered, clickable sources, and time ranges parsed from the question ("last month", 「最近 7 天」). Plan: `plans/phase6-rag.md`.
- Agent: multi-step tasks with visible progress. Read-only tools (`search_notes`, `get_note`, `get_neighbors`, `list_notes_in_range`) plus write tools (`create_note`, `add_tags`) that wait for the user's confirmation, with proposals editable before Apply. Plan: `plans/phase7-agent.md`.

## 2026-10-19: Agent performance

- Simple Agent tasks took close to 10 minutes on a laptop CPU. Fewer tool calls (8 → 5), smaller tool results within a fixed budget that never rewrites earlier messages (so Ollama's prompt cache keeps working), and one `num_ctx` (8192) for all chat features so switching doesn't reload the model. The same four tasks went from 651 to 410 seconds. Details: "Performance tuning" in `plans/phase7-agent.md`.

## 2026-10-20: Images, user guide, Linux packaging (phase 8 begins)

- New notes and folders are named in the file tree before they're created.
- Images: `![alt](relative path)` renders in live preview through the `knowmon-asset://` protocol. Pasted or dropped images are saved to `attachments/`.
- User guide (then in Traditional Chinese and English) and an installation guide.
- Linux packaging: deb and AppImage, with sqlite-vec working in the packaged app and settings shared with the development build. Plan: `plans/phase8-packaging.md`.

## 2026-11-05: Retrieval ranking plan (not implemented)

- Investigation and plan for Hybrid search ranking: Chinese segmentation, a vector similarity floor and a capped neighbor bonus (`plans/search-ranking.md`). The code changes haven't been made yet.

## 2026-11-11: Tables

- GFM tables render as tables in live preview and turn back into source when the cursor enters. Inline styles, wikilinks and `\|` work in cells; `\|` is also the wikilink label separator inside tables. Plan: `plans/table-rendering.md`.

## 2026-11-13: Logo, icons, remote Ollama guide

- App logo (a K of connected nodes in a dotted time ring) replacing the Electron icon, hand-written SVG UI icons, welcome and empty pages, and a settings gear menu. Plan: `plans/ui-logo-icons.md`.
- User guide page on running Ollama on another machine. Plan: `plans/remote-ollama.md`.

## 2026-11-17: CI, installers for all platforms, v0.1.0

- GitHub Actions: tests on Linux, Windows and macOS for every push and PR. Pushing a `v*` tag builds AppImage, deb, rpm, a Windows installer and macOS dmg files (arm64 and x64) into a draft Release. Plan: `plans/release-ci.md`; process: `releasing.md`.
- MIT license, LF line endings, rpm for Fedora. Version **0.1.0** (tagged 2026-11-18).

## 2026-11-20: Cloud chat providers

- Summaries, Chat and the Agent can use OpenAI, Gemini or any OpenAI-compatible API instead of Ollama, after the user confirms that note content will be sent there. Embeddings still come from Ollama. API keys are encrypted with the OS keyring and never sent to the renderer. Plan: `plans/cloud-providers.md`.

## 2026-11-25: Math

- LaTeX math with KaTeX: `$…$` and `$$…$$` in live preview and table cells; AI replies also accept `\(…\)` and `\[…\]`. Prices like `$5 and $10` stay text. Plan: `plans/latex-rendering.md`.

## 2026-11-26: AI limits, English, sample vault

- Configurable context length and max output for chat, one pair for Ollama and one for cloud providers. Replies cut off by the limit end with a notice. Plan: `plans/configurable-llm-limits.md`.
- Docs, plans, code comments and test titles translated to English. Plan: `plans/english-translation.md`.
- A richer English sample vault (~35 notes over seven weeks) plus a Chinese folder. Plan: `plans/sample-vault-english.md`.

## 2026-11-27: Docs and v0.2.0

- README reworked (privacy and time context up front, local AI setup, a guide to the AI features); the user guide flattened into `docs/user-guide/`.
- Version **0.2.0**.

## 2026-11-30: PDF export, Hack font

- PDF export for the current note and the global or local graph (button, or `Ctrl+P`). Notes keep tables, task boxes, highlighted code, math and images; the graph is vector SVG of what's on screen. Always light colors; the PDF title is the note's or graph's name. Plan: `plans/pdf-export.md`.
- Hack is the code and frontmatter font, with a CJK fallback. Decided: bundle Hack with the app when packaging (open task in `roadmap.md`).

## 2026-12-04: PDF preview

- PDFs in the vault: **Insert file** above a note copies images or PDFs into `attachments/` and inserts `![](…)`. An embedded PDF shows a scrollable preview in the note; PDFs are listed in the file tree and open in their own tab with page count, zoom and selectable text. Rendered with pdf.js (`pdfjs-dist`, legacy build), loaded only when a PDF is shown. Plan: `plans/pdf-preview.md`.
- **Add file…** in the file tree's right-click menu copies PDFs and `.md` notes into a folder without touching any note (new IPC call `notes.addFile`). Plan: `plans/add-files.md`.
- Linking PDFs: `[[` also suggests the vault's PDFs (marked PDF, ranked together with notes) and inserts `[[paper.pdf]]`, which opens the PDF tab on `Ctrl`+click; `![](` suggests PDF paths relative to the note. Plan: `plans/pdf-links.md`.

## 2026-12-14: Hybrid links panel

- A **Hybrid links** tab in the right panel shows the current note's automatic links without opening the graph. It has the note's event date with the previous / next note in its folder, notes from the same day, the 3 most similar notes (note vectors, at or above the Semantic threshold), and every work session it was edited in (time range and the notes written together with it; batch sessions marked). Same rules and settings as the graph's time and Semantic edges. New IPC call `links.hybrid`. With four tabs, only the active right-panel tab shows its label at the default width. Plans: `plans/time-context-panel.md` (first built as a Time tab) and `plans/hybrid-links-panel.md`.
- Obsidian-style embeds: `![[circuit.png]]`, `![[circuit.png|300]]` and `![[slides.pdf#page=5]]` render in the editor and in PDF export. Files are found by name anywhere in the vault, using the same rules as `[[links]]`. Typing `![[` suggests images. A tester's Obsidian lecture notes rely on them. This overturns the 2026-10-20 "standard image syntax only" decision for these embeds; paste and drop still insert `![](…)`. New IPC call `vault.assets`. Plan: `plans/wiki-embeds.md`.
- One embed syntax: only `![[…]]` renders images and PDFs. `![](…)` stays plain text in the editor and in PDF export, and the `![](` path suggestions are gone. Paste, drop and Insert file write `![[name]]` with the shortest unique name, so moving an image no longer breaks its embeds. The sample vault's embeds were converted; other vaults aren't touched. Plan: `plans/wiki-embeds-only.md`.
- User guide: External links now has examples, explains what opens (`http`, `https`, `mailto` with `Ctrl`+click) and what doesn't (bare addresses, `[text](note.md)`), and points to `[[ ]]` for links between notes. Images gained "Embedding an image that's already in the vault" (type `![[` and pick it), and Insert file is listed for images too.
- Image layout: `![[x.png|center]]`, `|left`, `|right` put an image on its own row, aligned; `|50%` sets its width as a share of the note. A toolbar appears when hovering an image (align, 25 / 50 / 75 / 100 %, reset) and writes those options into the embed (undoable). The editor and PDF export show the same layout. Plan: `plans/image-layout.md`.
- **Add file** button in the sidebar header, next to New note and New folder. It copies Markdown notes, PDFs and images from your computer into the folder of the note or PDF in the current tab (the root otherwise); the tooltip shows where. A single added image shows the `![[…]]` to embed it. Right-click → Add file… accepts images too. Plan: `plans/add-file-button.md`.
- Images are listed in the file tree and open in their own tab (fit to the window or actual size). Pasted, dropped and inserted files are saved next to the note instead of in `attachments/`. Images can be renamed and moved in the tree like PDFs, and `Ctrl`+click on `[[image.png]]` opens it. The Add file icon is now an upload arrow, distinct from New note. Plan: `plans/images-in-tree.md`.
- **Git sync**: Settings → Git sync… turns the vault into a git repository (`.gitignore` leaves out `.knowmon/index.db*`; editing history and vault settings are committed) and saves a remote. `Ctrl+Shift+C` or the badge at the bottom of the sidebar opens a dialog that lists the changed files and offers Commit, Commit & Push and Push. **Generate with AI** writes a one-line English message from the diff with the current chat provider. Knowmon uses the system `git` and the user's own SSH key or credential helper, and never asks for a password. There is no pulling or branch handling: a push the remote rejects shows an explanation. New IPC calls under `git.*`. Plan: `plans/git-sync.md`.
- **Help pop-up**: a **?** button next to the settings gear (or `F1`) opens usage tips and keyboard shortcuts grouped by feature (getting around, writing, editing text, AI, Git sync, Quick switcher and search, mouse), with a filter box; on macOS keys show as ⌘. A test fails if the pop-up lists a shortcut that `docs/user-guide/shortcuts.md` doesn't document. Plan: `plans/help-dialog.md`.
