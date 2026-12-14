// Content of the help pop-up (? in the sidebar footer, F1): usage tips and shortcuts by feature, and the filter.
// Every key combination here must also be in docs/user-guide/shortcuts.md (checked by help.test.ts).
import { splitKeys } from './shortcutHints'

export interface HelpRow {
  /** Key combinations, alternatives separated by ' / ' ('F3 / Shift+F3'); absent for mouse actions */
  keys?: string
  /** What macOS uses instead, written with Cmd ('Cmd+Shift+Z'); Ctrl stays Ctrl here */
  mac?: string
  label: string
}

export interface HelpSection {
  id: string
  title: string
  tips: string[]
  rows: HelpRow[]
}

export const HELP_SECTIONS: readonly HelpSection[] = [
  {
    id: 'navigation',
    title: 'Getting around',
    tips: [
      'Notes open in tabs; the left sidebar has the file tree and search, the right panel has backlinks, links, the local graph and AI.',
      'Shortcuts below work everywhere, including inside the editor.'
    ],
    rows: [
      { keys: 'Ctrl+O', label: 'Quick switcher: open a note by name' },
      { keys: 'Ctrl+T', label: 'Quick switcher, open in a new tab' },
      { keys: 'Ctrl+Shift+F', label: 'Search all notes' },
      { keys: 'Ctrl+G', label: 'Graph tab' },
      { keys: 'Ctrl+Shift+T', label: 'Timeline tab' },
      { keys: 'Ctrl+W', label: 'Close the current tab' },
      {
        keys: 'Ctrl+Tab / Ctrl+Shift+Tab',
        mac: 'Ctrl+Tab / Ctrl+Shift+Tab',
        label: 'Next / previous tab'
      },
      { keys: 'Ctrl+B', label: 'Toggle the left sidebar' },
      { keys: 'Ctrl+Alt+B', label: 'Toggle the right panel' },
      { keys: 'Ctrl+E', label: 'Toggle live preview / source mode' },
      { keys: 'Ctrl+P', label: 'Export the current note or graph to PDF' },
      { keys: 'F1', label: 'Open this help' },
      { keys: 'F11', label: 'Full screen' }
    ]
  },
  {
    id: 'writing',
    title: 'Writing notes',
    tips: [
      'Notes save automatically half a second after you stop typing.',
      'Link notes with [[note name]]; embed an image or PDF with ![[file name]].'
    ],
    rows: [
      { keys: 'Ctrl+S', label: 'Save now' },
      { label: 'Type [[ for note name suggestions (↑ ↓ to choose, Enter to insert)' },
      { keys: 'Ctrl+Space', label: 'Show suggestions manually' },
      { label: 'Ctrl+click a [[link]]: open it (creates the note if missing)' },
      { label: 'Ctrl+Shift+click a [[link]]: open it in a new tab' },
      { label: 'Ctrl+click an external link: open it in your browser' },
      { keys: 'Ctrl+V', label: 'Paste an image, saved next to the note' },
      { label: 'Click a checkbox to toggle - [ ] / - [x]' }
    ]
  },
  {
    id: 'editing',
    title: 'Editing text',
    tips: ['Find next is F3: Ctrl+G opens the graph instead.'],
    rows: [
      { keys: 'Ctrl+Z', label: 'Undo' },
      { keys: 'Ctrl+Y / Ctrl+Shift+Z', mac: 'Cmd+Shift+Z', label: 'Redo' },
      { keys: 'Ctrl+F', label: 'Find and replace in the note' },
      { keys: 'F3 / Shift+F3', label: 'Find next / previous' },
      { keys: 'Ctrl+D', label: 'Select the next occurrence' },
      { keys: 'Alt+↑ / Alt+↓', label: 'Move line up / down' },
      { keys: 'Shift+Alt+↑ / Shift+Alt+↓', label: 'Duplicate line up / down' },
      { keys: 'Ctrl+Shift+K', label: 'Delete line' },
      { keys: 'Ctrl+] / Ctrl+[', label: 'Indent / outdent' },
      {
        keys: 'Ctrl+Shift+[ / Ctrl+Shift+]',
        mac: 'Cmd+Alt+[ / Cmd+Alt+]',
        label: 'Fold / unfold'
      },
      { keys: 'Ctrl+/', label: 'Toggle comment' }
    ]
  },
  {
    id: 'ai',
    title: 'AI',
    tips: [
      'AI is optional: it needs a running Ollama or a cloud provider (Settings → AI…).',
      'Summaries use the selected text when there is a selection.'
    ],
    rows: [
      { keys: 'Ctrl+Shift+S', label: 'Summarize the current note or the selection' },
      { keys: 'Ctrl+Shift+A', label: 'Open Chat and focus the input' },
      { keys: 'Ctrl+Shift+G', label: 'Open the Agent and focus the input' },
      { keys: 'Enter', label: 'Send (Chat and Agent input)' },
      { keys: 'Shift+Enter', label: 'New line (Chat and Agent input)' }
    ]
  },
  {
    id: 'git',
    title: 'Git sync',
    tips: [
      'Set it up once in Settings → Git sync… with an empty remote repository.',
      'Pushing uses your own SSH key or git credential helper.'
    ],
    rows: [
      { keys: 'Ctrl+Shift+C', label: 'Open the Git sync dialog' },
      { keys: 'Ctrl+Enter', label: 'Commit (in the dialog)' },
      { keys: 'Ctrl+Shift+Enter', label: 'Commit and push (in the dialog)' }
    ]
  },
  {
    id: 'switcher',
    title: 'Quick switcher and search box',
    tips: ['Hybrid search finds notes by meaning; press Enter to run it.'],
    rows: [
      { keys: '↑ / ↓', label: 'Choose a result (also Ctrl+N / Ctrl+P)' },
      { keys: 'Enter', label: 'Open the chosen result' },
      { keys: 'Ctrl+Enter', label: 'Open in a new tab' },
      { keys: 'Esc', label: 'Close the Quick switcher / clear the search box' }
    ]
  },
  {
    id: 'mouse',
    title: 'Mouse',
    tips: [],
    rows: [
      { label: 'Ctrl+click or middle-click a note anywhere: open it in a new tab' },
      { label: 'Right-click the file tree: new note, new folder, rename, delete, add file' },
      { label: 'Drag a note or folder in the file tree: move it' },
      { label: 'Middle-click a tab: close it; drag a tab: reorder' },
      { label: 'Drag a divider between panels: resize; double-click: reset' },
      { label: 'Graph: scroll to zoom, drag the background to pan, drag a node to move it' }
    ]
  }
]

/** Key combinations of a row as shown: alternatives, each split into keys (Ctrl → ⌘ on a Mac, Cmd → ⌘ in Mac overrides) */
export function rowKeys(row: HelpRow, mac: boolean): string[][] {
  const source = mac && row.mac ? row.mac : row.keys
  if (!source) return []
  return source
    .split(' / ')
    .map((combo) =>
      mac && row.mac
        ? splitKeys(combo, false).map((k) => (k === 'Cmd' ? '⌘' : k))
        : splitKeys(combo, mac)
    )
}

/** Every key combination of a row (both platforms), for checking against the docs */
export function rowCombos(row: HelpRow): { combo: string; mac: boolean }[] {
  const split = (s: string | undefined, mac: boolean): { combo: string; mac: boolean }[] =>
    s ? s.split(' / ').map((combo) => ({ combo: combo.trim(), mac })) : []
  return [...split(row.keys, false), ...split(row.mac, true)]
}

/**
 * The sections matching a filter (case-insensitive). A section whose title matches is kept whole;
 * otherwise only its matching tips and rows (by label or keys) are kept, and empty sections are dropped.
 */
export function filterHelp(sections: readonly HelpSection[], query: string): HelpSection[] {
  const q = query.trim().toLowerCase()
  if (!q) return [...sections]
  const has = (s: string | undefined): boolean => !!s && s.toLowerCase().includes(q)
  return sections.flatMap((s) => {
    if (has(s.title)) return [s]
    const tips = s.tips.filter(has)
    const rows = s.rows.filter((r) => has(r.label) || has(r.keys) || has(r.mac))
    return tips.length || rows.length ? [{ ...s, tips, rows }] : []
  })
}
