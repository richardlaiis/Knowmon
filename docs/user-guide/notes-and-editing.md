# Notes and Editing

## Notes are files

Every `.md` file in your vault is a note, and **the file name is the note's title**. `Books/Atomic Habits.md` is titled "Atomic Habits".

That means you can:

- Edit notes in any other editor; Knowmon notices and updates.
- Add, move, or delete notes from your file manager or terminal; the file tree follows.
- Back up or sync the whole folder however you like — git, cloud drives, anything.

## Managing notes and folders

### Create

- The "New note" and "New folder" icons at the top of the left sidebar create items at the vault root.
- Right-click a folder in the file tree → **New note** / **New folder** to create inside it.

A name box appears in the file tree. The item is only created when you press `Enter` (or click elsewhere); `Esc` or an empty name cancels. Two notes in the same folder can't share a name (ignoring case).

> You can also write a `[[link]]` to a note that doesn't exist yet and `Ctrl`+click it. See [Links](links.md).

### Rename

Right-click → **Rename**. `Enter` confirms, `Esc` cancels. If the note is open, its tab stays open with the cursor and undo history intact, and its edit history follows the new name.

> **Heads up**: renaming does **not** rewrite `[[Old name]]` links in other notes. After a rename, links to the old name point to a note that doesn't exist.

### Move

Drag a note or folder onto another folder. Drop it on empty space in the file tree to move it to the root.

### Delete

Right-click → **Delete**. After you confirm, the file goes to your **system trash**, so you can restore it from there.

## Autosave

Knowmon saves about 0.5 seconds after you stop typing; `Ctrl+S` saves immediately. It also saves before you switch or close a tab, rename, delete, or switch vaults — you won't lose work.

### When a note changes outside Knowmon

If you edit an open note in another editor:

- **No** unsaved changes in Knowmon → the tab simply reloads with the new version.
- **You were typing too** → a bar appears above the note asking you to choose **Load external version** or **Keep my version**.

## Live preview

By default the editor uses **live preview**: Markdown symbols are hidden and you see formatted text. When the cursor reaches an element, its raw syntax appears so you can edit it.

- **Inline elements** (bold, italic, strikethrough, inline code, links, wikilinks): raw syntax shows when the cursor touches the element.
- **Block markers** (`#` for headings, `>` for quotes, list bullets, horizontal rules): raw syntax shows on the line the cursor is on.

Press `Ctrl+E` or the **Live preview / Source** button at the top right to switch to **source mode** and see plain Markdown. This preference is remembered.

### Supported Markdown

| Element         | Syntax                             | Notes                                |
| --------------- | ---------------------------------- | ------------------------------------ |
| Headings        | `# Title`, `## Subtitle` …         | Six levels                           |
| Bold / italic   | `**bold**`, `*italic*`             |                                      |
| Strikethrough   | `~~gone~~`                         |                                      |
| Inline code     | `` `code` ``                       |                                      |
| Link            | `[text](https://example.com)`      | `Ctrl`+click to open in your browser |
| Wikilink        | `[[Note name]]`                    | See [Links](links.md)                |
| Lists           | `- item`, `1. item`                |                                      |
| Tasks           | `- [ ] to do`, `- [x] done`        | Click the checkbox to toggle         |
| Quote           | `> quote`                          |                                      |
| Horizontal rule | `---`                              |                                      |
| Code block      | ` ```python ` … ` ``` `            | Syntax highlighted by language       |
| Image           | `![caption](attachments/pic.png)`  | See "Images" below                   |
| PDF             | `![](attachments/paper.pdf)`       | See "PDFs" below                     |
| Frontmatter     | A `---` block at the top           | See [Properties](properties.md)      |
| Table           | `\| col \| col \|` + separator row | See "Tables" below                   |
| Math            | `$x^2$`, `$$ … $$`                 | See "Math" below                     |

HTML is shown as plain text, not rendered.

### Tables

GFM tables are supported. The second line is the separator row; use `:` to set alignment (`:--` left, `:-:` center, `--:` right).

```markdown
| Name  | Count |
| :---- | ----: |
| Apple |     3 |
```

When the cursor is outside the table, it's shown as a table, with bold, code, links and wikilinks rendered inside cells; wide tables scroll sideways. Click a cell (or move into the table with the arrow keys) and the whole table turns back into Markdown with the cursor in that cell, so you edit the raw text. `Ctrl`+click a link or wikilink in a table to open it.

To use `|` inside a cell, write `\|`. This includes a wikilink's display text: `[[Note\|shown text]]`. Tables inside quotes (`>`) or lists are not rendered.

### Math

LaTeX math is rendered with KaTeX.

```markdown
Inline: $E = mc^2$

$$
\int_0^1 x^2 \, dx = \frac{1}{3}
$$
```

- **Inline** math goes between single dollar signs. To keep prices as text, the opening `$` can't be followed by a space, and the next `$` closes it only if it isn't preceded by a space or followed by a digit, so `It costs $5 and $10` isn't math. Write `\$` for a literal dollar sign.
- A **block** starts with a line beginning with `$$` and ends at the next line ending with `$$`. `$$ x^2 $$` on its own line is a one-line block. A block can't contain blank lines; if it isn't closed before one, it's shown as text.
- Like other elements, math shows its source while the cursor is on it. Inside a block, a preview of the formula appears below the source while you edit.
- Math works in headings, lists, quotes and table cells (in a table, write `|` as `\|`, and use `\Vert` for ‖). It isn't rendered in code or in source mode (`Ctrl+E`).
- If the TeX has an error, it's shown in red; hover over it to see the message.

### Code blocks

When the cursor is outside a code block, its ` ``` ` fences are hidden and the language name appears in the top-right corner. Most common languages are highlighted (each one loads the first time it appears); unknown languages show as plain text.

````markdown
```python
def greet(name):
    return f"Hello, {name}"
```
````

### External links

To avoid accidental clicks while typing, external links open only with **`Ctrl`+click**, in your system browser. Only `http`, `https`, and `mailto` links are allowed.

## Images

### Adding images

- **Paste**: take a screenshot and press `Ctrl+V` in a note.
- **Drag in**: drag an image file from your file manager into the editor.

The image is saved to an `attachments/` folder at the vault root, and image syntax is inserted at the cursor:

```markdown
![](<attachments/Pasted image 20261020143015.png>)
```

- The path is relative to the current note; it's wrapped in `< >` when the file name has spaces or parentheses.
- Pasted screenshots are named `Pasted image YYYYMMDDHHmmss.png`; dragged files keep their names.
- If the name is taken, a number is added — existing files are **never overwritten**.
- Each file can be up to 50 MB.
- If the clipboard also holds text, it's pasted as text.

### Image path rules

Knowmon supports only standard Markdown, `![caption](path)`, and the path must be **relative to the folder the note is in**:

| You write                                         | Shown?                               |
| ------------------------------------------------- | ------------------------------------ |
| `![](attachments/a.png)` (note at the root)       | ✓                                    |
| `![](../attachments/a.png)` (note in a subfolder) | ✓                                    |
| `![](<my image.png>)` or `![](my%20image.png)`    | ✓ either works for names with spaces |
| `![](https://example.com/a.png)`                  | ✗ web images aren't shown            |
| `![](/home/me/a.png)`                             | ✗ absolute paths aren't supported    |
| `![[a.png]]`                                      | ✗ wikilink embeds aren't supported   |

If the file can't be found, you'll see a red "Image not found".

> **Tip**: if you move images out of `attachments` yourself, update the paths in your notes.

When the cursor isn't on the image's line, the syntax is replaced by the image; when it is, you see both. Source mode doesn't show images.

## PDFs

### Adding a PDF

To add a PDF to the vault on its own, right-click a folder in the file tree (or empty space in the tree, for the vault root) and choose **Add file…**. Pick one or more PDFs or Markdown (`.md`) files: they're copied into that folder (a number is added if the name is taken; nothing is overwritten). A `.md` file becomes a normal note: it's indexed, searchable and linkable, and its history starts when you add it. If you add a single file, it opens in a new tab.

To add a PDF and show it in a note at the same time, click **Insert file** above the note and pick one or more files (PDFs or images) in the dialog. Each file is copied to the `attachments/` folder at the vault root, with the same naming rules as images (a number is added if the name is taken, at most 50 MB per file), and an embed is inserted at the cursor:

```markdown
![](<../attachments/My paper.pdf>)
```

Pasting or dragging files into the editor still works for images only.

### Previewing

- **In the note**: the embed becomes a scrollable preview of the PDF's pages, fitted to the note's width, with the file name and page count above it. Click the file name to see the raw syntax, as with images. **Open** shows the PDF in its own tab (`Ctrl`+click: in a new tab).
- **In a tab**: PDFs are listed in the file tree with their `.pdf` extension. Clicking one opens it in a tab, like a note (`Ctrl`+click or middle click for a new tab). The bar above the pages shows the current page and has zoom out (−), zoom in (+) and **Fit width**. You can select and copy the text of the PDF.
- Pages are always shown as white paper, also in the dark theme.
- Paths follow the same rules as images (relative to the note). A missing file shows a red "PDF not found".
- You can rename, move and delete PDFs in the file tree; renaming keeps the `.pdf` extension. Notes that embed a PDF aren't updated when it moves, so update their paths yourself.
- When you export a note to PDF, an embedded PDF appears as a small "PDF: name.pdf" box, not as its pages.

### Linking to a PDF you already have

- **Preview**: type `![](` and a list of the vault's PDFs appears; choosing one fills in the path relative to the note, e.g. `![](../attachments/paper.pdf)`, and the preview shows up.
- **Link**: type `[[` and pick a PDF (marked **PDF**) to insert `[[paper.pdf]]`; `Ctrl`+click it to open the PDF in a tab. See [Links](links.md).

PDF text isn't searched or used by the AI features yet.

## Exporting to PDF

Click **Export PDF** above a note, or press `Ctrl+P`, then choose where to save it. The PDF contains what's in the editor right now, including edits that haven't been saved yet.

- The PDF always uses the light colors on white paper, even with the dark theme.
- Headings, lists, task boxes, tables, code (with syntax colors), math and images are rendered as in live preview. The frontmatter is left out.
- The note's name becomes the title, unless the note already starts with a `# Heading`.
- `[[Wikilinks]]` become colored text (they can't link to other notes inside a PDF); external links stay clickable.
- Pages are A4, or US Letter when your system's region is the US, Canada, Mexico or the Philippines, and are numbered at the bottom.

To export the graph instead, see [Graph](graph.md#exporting-to-pdf).

## Editing tips

A few handy editor commands (full list in [Keyboard shortcuts](shortcuts.md)):

| Shortcut                        | Action                                                              |
| ------------------------------- | ------------------------------------------------------------------- |
| `Ctrl+F`                        | Find and replace in the note; `F3` / `Shift+F3` for next / previous |
| `Ctrl+D`                        | Select the next occurrence (multiple cursors)                       |
| `Alt+↑` / `Alt+↓`               | Move the line up / down                                             |
| `Shift+Alt+↑` / `Shift+Alt+↓`   | Duplicate the line                                                  |
| `Ctrl+Shift+K`                  | Delete the line                                                     |
| `Ctrl+Shift+[` / `Ctrl+Shift+]` | Fold / unfold a heading, list, or code block                        |

> In many editors `Ctrl+G` means "find next". In Knowmon it opens the graph, so use `F3` instead.
