# Interface Tour

Once a vault is open, the Knowmon window has three columns:

```
┌──────────────┬──────────────────────────────────┬──────────────────┐
│ Left sidebar │ Tab bar                          │ Right panel      │
│              ├──────────────────────────────────┤                  │
│ Logo + vault │                                  │ Backlinks        │
│ Files Search │   Editor / Graph / Timeline      │ Local graph      │
│   + 3 icons  │                                  │ Hybrid links     │
│              │                                  │ AI               │
│              │                                  │                  │
│ File tree    │                                  │                  │
│ or results   │                                  │                  │
│              │                                  │                  │
│ ⚙ AI status  │                                  │                  │
└──────────────┴──────────────────────────────────┴──────────────────┘
```

Drag the dividers between columns to resize them; **double-click a divider** to restore its default width. Both side columns can be hidden (`Ctrl+B`, `Ctrl+Alt+B`, or the buttons at either end of the tab bar). Widths and visibility are remembered.

## Left sidebar

### Header

| Element                             | What it does                                                      |
| ----------------------------------- | ----------------------------------------------------------------- |
| Logo and vault name                 | Hover to see the full path; click to switch to another vault      |
| New note icon                       | Create a note at the vault root                                   |
| New folder icon                     | Create a folder at the vault root                                 |
| Add file icon (arrow out of a tray) | Add Markdown notes, PDFs or images from your computer (see below) |
| Moon / sun icon                     | Switch between dark and light themes                              |

### Adding files from your computer

Click the **Add file** icon (a page with an arrow) at the top of the sidebar and pick one or more Markdown notes (`.md`), PDFs or images. They're copied into the folder of the note or PDF in the current tab, or the vault root when the current tab is the graph or timeline; hover the icon to see where they'll go. To pick the folder yourself, right-click it in the file tree and choose **Add file…**.

- A `.md` file becomes a normal note (indexed, searchable, linkable). A PDF appears in the file tree.
- An image appears in the file tree; embed it in a note with `![[name.png]]`.
- If you add a single file, it opens in a new tab.
- A number is added if a name is taken — nothing is overwritten. Each file can be up to 50 MB.

### Navigation buttons

**Files** and **Search** switch what the sidebar shows. The three icons on the right open things in the main area; hover any of them to see its name and shortcut.

| Button                       | What it does                                                         |
| ---------------------------- | -------------------------------------------------------------------- |
| **Files**                    | Show the file tree                                                   |
| **Search**                   | Show the search panel (`Ctrl+Shift+F`) — see [Search](search.md)     |
| Graph icon (linked dots)     | Open the graph tab (`Ctrl+G`) — see [Graph](graph.md)                |
| Timeline icon (dots on line) | Open the timeline tab (`Ctrl+Shift+T`) — see [Time context](time.md) |
| Arrow icon                   | Open the Quick switcher (`Ctrl+O`)                                   |

When the sidebar is very narrow, **Files** and **Search** show only their icons. The right panel's tabs do the same: at its usual width only the active tab shows its name, and when very narrow all of them are icons (hover for the name).

### File tree

- Folders come first. Notes (`.md`), PDFs and images are listed, each with its own icon; other files aren't shown (though folders holding them are).
- **Click an image** to open it in its own tab. It fits the window; **100%** shows it at its actual size (scroll to see the rest) and **Fit** goes back. The bar above shows its size in pixels.
- Files and folders whose names start with `.` (like `.git`, `.obsidian`, `.knowmon`) are hidden.
- **Right-click** for New note, New folder, Add file… (all inside the folder you clicked), Rename, and Delete.
- **Drag** a note or folder onto another folder to move it; drop on empty space to move it to the root. Hover over a collapsed folder for about 0.6 seconds while dragging and it opens.

### Settings

The gear icon in the bottom-left corner opens a small menu:

| Item              | Opens                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------- |
| **Time & links…** | Session length, semantic links and other time settings — see [Time context](time.md)                          |
| **AI…**           | Chat provider, Ollama address and models — see [Setting up local AI](ai-setup.md) (greyed out while checking) |
| **Git sync…**     | Commit and push the vault — see [Git sync](git-sync.md)                                                       |

The same dialogs also open from the **Settings** buttons in the graph and timeline toolbars and in the AI tab.

### Help

The **?** button next to the gear (or `F1`) opens a pop-up with short usage tips and the keyboard shortcuts, grouped by feature. Type in its filter box to narrow it down, for example `git` or `ctrl+shift`. On macOS the keys are shown with `⌘`. `Esc` closes it.

### AI status

The bottom of the sidebar shows the status of local AI. Click it to open the AI tab.

| Shows                   | Meaning                                                       |
| ----------------------- | ------------------------------------------------------------- |
| AI: checking…           | Checking for Ollama                                           |
| AI offline              | Can't reach Ollama; nothing else is affected                  |
| Indexing 12/40          | Building the semantic index in the background                 |
| AI ready                | All set                                                       |
| AI: needs attention     | Something's wrong, such as a missing model; hover for details |
| Agent: confirm a change | The Agent is waiting for you to approve a change              |

## Center: tabs and the main area

The main area holds tabs of three kinds:

- **Note**: one editor per note. A note only ever has one tab; opening it again switches to that tab.
- **Graph**: the whole-vault graph. At most one.
- **Timeline**: browse notes by time. At most one.

### How notes open

**Clicking** a note in the file tree, search results, backlinks, graph, or timeline **replaces the current tab**. **`Ctrl`+click** (or middle-click) **opens it in a new tab**. Newly created notes always open in a new tab.

This keeps tabs from piling up while you browse; open a new tab on purpose when you want to compare.

### Tab bar

| Action                        | Result                   |
| ----------------------------- | ------------------------ |
| Drag a tab                    | Reorder                  |
| Middle-click a tab / `Ctrl+W` | Close                    |
| Right-click a tab             | Close / Close others     |
| `Ctrl+Tab` / `Ctrl+Shift+Tab` | Next / previous tab      |
| "+" button / `Ctrl+T`         | Open a note in a new tab |

Tabs are remembered: close Knowmon, reopen the same vault, and your tabs are back (each vault keeps its own set).

### Note tab header

| Button                    | What it does                                                       |
| ------------------------- | ------------------------------------------------------------------ |
| **Summarize**             | Summarize this note (or the selected text) with AI, `Ctrl+Shift+S` |
| **Live preview / Source** | Toggle live preview and source mode, `Ctrl+E`                      |

## Right panel

The right panel follows the **current note tab**. It has four tabs:

| Tab              | Contents                                                                                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Backlinks**    | Notes that link here, with the line containing each link. See [Links](links.md)                                                                                       |
| **Local graph**  | A small graph centered on the current note. See [Graph](graph.md)                                                                                                     |
| **Hybrid links** | The note's previous / next, notes from the same day, the 3 most similar notes, and the notes written together with it. See [Time context](time.md#hybrid-links-panel) |
| **AI**           | Chat, Agent, Summary, plus AI status and settings. See [Summary and Chat](summary-and-chat.md) and [Agent](agent.md)                                                  |

When the current tab is the graph or timeline, Backlinks, Local graph and Hybrid links show "No note is open in this tab."

## Themes

Knowmon has two themes: a warm off-white light theme and a deep dark theme (with Nord colors for code). Switch with the moon / sun icon at the top left. Your choice is remembered, and the graph follows it.

## Menu bar

The menu bar is hidden by default. Press `Alt` to show it.
