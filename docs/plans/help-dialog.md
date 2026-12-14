# Help pop-up: usage tips and keyboard shortcuts

## Context

Knowmon's shortcuts and features are documented only in `docs/user-guide/`, outside the app. The empty page shows five hints, and those disappear once a note is open. The user wants a **?** button in the bottom bar of the sidebar, next to the settings gear. Clicking it opens a pop-up with short usage tips and the related keyboard shortcuts, grouped by feature. This is renderer-only: no IPC, contract, schema or dependency changes.

Step 0 after approval: copy this plan to `docs/plans/help-dialog.md`.

## Design

- **Button**: a `?` icon button in `.sidebar-footer` (`src/renderer/src/App.tsx`), right after `SettingsMenu`, styled like `.settings-button`. The tooltip is "Help and shortcuts (F1)".
- **Shortcut**: `F1` opens it (nothing uses F1 today). `Esc` or a click outside closes it.
- **Pop-up**: a modal (`components/HelpDialog.tsx`) using the existing `.modal-backdrop` / `.dialog` styles, wider (about 640 px) and scrollable.
  - At the top, a filter box ("Filter tips and shortcuts…", focused on open). It matches section titles, tips, shortcut labels and keys, case-insensitively.
  - Sections, each with 1–3 one-line usage tips followed by a table of shortcut rows. Each row shows the keys as `<kbd>` and the action.
  - The sections follow the order of `docs/user-guide/shortcuts.md`:
    1. **Getting around**: Quick switcher, search, graph, timeline, tabs, sidebar and panels, live preview, PDF export
    2. **Writing notes**: save, `[[` suggestions, `Ctrl`+click links, pasting images, `![[embed]]`, checkboxes
    3. **Editing text**: undo/redo, find and replace, multi-select, move and duplicate lines, fold, comment
    4. **AI**: summarize, Chat, Agent, Enter / Shift+Enter in the inputs, with a tip that AI is optional and needs Ollama or a cloud provider
    5. **Git sync**: `Ctrl+Shift+C`, `Ctrl+Enter`, `Ctrl+Shift+Enter`, with a tip about setting it up in Settings → Git sync…
    6. **Quick switcher and search box**
    7. **Mouse**: the existing mouse table as rows without keys
  - A footer line says "Full guide: docs/user-guide in the Knowmon repository" (plain text, no link).
  - On macOS, `Ctrl` shows as `⌘`, using the existing `splitKeys` / `isMacPlatform` from `lib/shortcutHints.ts`. Where the doc lists a different Mac key (redo, fold), the row carries a `mac` override.
  - The filter shows "No matches" when nothing is left. Everything is React elements, never inserted HTML.
- **Data**: `src/renderer/src/lib/help.ts` (pure) holds `HELP_SECTIONS: HelpSection[]`, where a section is `{ id, title, tips: string[], rows: { keys?: string; mac?: string; label: string }[] }`. It reuses `ShortcutHint`'s key format (`'Ctrl+Shift+F'`; alternatives written as separate key strings joined by `/` at display). `filterHelp(sections, query)` returns the sections with only the matching rows. A section whose title or tips match keeps all its rows, and empty sections are dropped.
- **Icon**: `HelpIcon` in `components/icons.tsx` (a circle with a question mark, same line style as the others, so `icons.test.ts` covers it automatically).

## Keeping it in sync with the docs

`lib/help.test.ts` reads `docs/user-guide/shortcuts.md` and checks that every key combination in `HELP_SECTIONS` appears in the doc as a backticked key. Adding a shortcut to the pop-up without documenting it then fails the test. It also checks `filterHelp`: matching by key, by label, by section title, case-insensitivity, and no matches.

## Files

- New: `src/renderer/src/lib/help.ts`, `src/renderer/src/lib/help.test.ts`, `src/renderer/src/components/HelpDialog.tsx`
- Changed:
  - `src/renderer/src/components/icons.tsx`: `HelpIcon`
  - `src/renderer/src/App.tsx`: the footer button, `helpOpen` state, `F1` in the global key handler (checked before the existing "needs Ctrl/Cmd" early return), and rendering the dialog
  - `src/renderer/src/assets/main.css`: `.help-dialog`, the section and row layout, reusing the existing `kbd` style
- Docs:
  - `docs/user-guide/shortcuts.md`: `F1`
  - `docs/user-guide/interface.md`: the ? button
  - `docs/architecture.md` (Renderer section): help data in `lib/help.ts`, checked against `shortcuts.md` by a test
  - `docs/roadmap.md`, `docs/dev-journal.md` (2026-12-14), `docs/testing.md` (manual rows)

## Verification

1. `npx vitest run`, `npm run typecheck` and `npm run lint` all pass.
2. Manual check with `npm run dev`:
   - Click **?** in the sidebar footer: the pop-up opens with all sections and the filter focused.
   - Type `git`: only the Git sync section is left. Type `ctrl+shift+f`: only the search row is left. Type `zzz`: "No matches".
   - `Esc` closes it. `F1` reopens it, even while typing in the editor.
   - Check it in the dark and light themes.
