# Notes and Editing

## Notes are files

Every `.md` file in your vault is a note, and **the file name is the note's title**. `Books/Atomic Habits.md` is titled "Atomic Habits".

That means you can:

- Edit notes in any other editor; Knowmon notices and updates.
- Add, move, or delete notes from your file manager or terminal; the file tree follows.
- Back up or sync the whole folder however you like — git, cloud drives, anything.

## Managing notes and folders

### Create

- The "New note" and "New folder" icons at the top of the left sidebar create items at the vault root. The "Add file" icon next to them copies existing Markdown notes, PDFs or images from your computer into the vault (see [Interface](interface.md#adding-files-from-your-computer)).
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
| Image           | `![[pic.png]]`                     | See "Images" below                   |
| PDF             | `![[paper.pdf]]`                   | See "PDFs" below                     |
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

Links to web pages and email addresses use standard Markdown:

```markdown
[Obsidian's website](https://obsidian.md)
[Email me](mailto:someone@example.com)
```

- When the cursor isn't on the link, only its text is shown ("Obsidian's website"), styled as a link; move the cursor onto it to edit the `[text](address)` syntax.
- To avoid accidental clicks while typing, a link opens only with **`Ctrl`+click**, in your system browser.
- Only `http`, `https` and `mailto` addresses open. Others, such as `file://` or a path on your computer, don't.
- A bare address (`https://obsidian.md` on its own, or in `<…>`) isn't clickable. Write it as `[text](address)`; the text can be the address itself.

**Links between notes** use `[[ ]]`, not Markdown links:

```markdown
[[Deep Work]]
[[Deep Work|this book]]
[[paper.pdf]]
```

The first links to the note "Deep Work". The second shows "this book" but opens the same note, and the third opens the PDF in a tab. Typing `[[` suggests notes and PDFs. See [Links](links.md) for how they work. A Markdown link to a note, such as `[text](Other note.md)`, isn't opened by Knowmon; use `[[Other note]]` instead.

## Images

Images (and PDFs) are embedded with `![[file name]]`, the same syntax as Obsidian. The file is found **by name anywhere in the vault**, the same way `[[links]]` find notes, so you don't need to know which folder it's in or write a path.

### Adding images

- **Paste**: take a screenshot and press `Ctrl+V` in a note.
- **Drag in**: drag an image file from your file manager into the editor.
- **Insert file**: click **Insert file** above the note and pick one or more images (or PDFs).
- **Add file** (the icon at the top of the sidebar): copies images into the current note's folder without inserting anything; embed them afterwards with `![[name]]`.

Each image is saved in the same folder as the note, and an embed is inserted at the cursor:

```markdown
![[Pasted image 20261020143015.png]]
```

- Pasted screenshots are named `Pasted image YYYYMMDDHHmmss.png`; dragged files keep their names (characters that would break the embed, such as `#`, `|`, `[` and `]`, become `-`).
- If the name is taken, a number is added — existing files are **never overwritten**. If another image elsewhere in the vault has the same name, the embed includes part of the folder so it points to the right one.
- Each file can be up to 50 MB.
- If the clipboard also holds text, it's pasted as text.

### Embedding an image that's already in the vault

If the image is already in the vault, for example in a folder brought over from Obsidian or copied there with your file manager, you don't need to add it again:

1. Type `![[` where the image should go.
2. Keep typing part of its name; the suggestions list the vault's images (marked **IMG**) first.
3. Pick one: `![[circuit.png]]` is inserted and the image appears.

You can also type the whole embed yourself, e.g. `![[circuit.png]]`. Images in hidden folders (whose names start with `.`) aren't found.

### Writing embeds

| You write                       | Result                                                              |
| ------------------------------- | ------------------------------------------------------------------- |
| `![[circuit.png]]`              | The image, wherever `circuit.png` is in the vault                   |
| `![[Lab 3/circuit.png]]`        | Use part of the path when two images share a name                   |
| `![[circuit.png\|300]]`         | 300 pixels wide (`\|300x200` sets the height too)                   |
| `![[circuit.png\|center]]`      | On its own line, centered (`\|left` and `\|right` work too)         |
| `![[circuit.png\|50%]]`         | On its own line, half the note's width (any 1–100 %)                |
| `![[circuit.png\|center\|60%]]` | Both, in any order                                                  |
| `![[circuit.png\|Figure 1]]`    | "Figure 1" as the caption (shown on hover)                          |
| `![[slides.pdf]]`               | The PDF preview (see "PDFs" below)                                  |
| `![[slides.pdf#page=5]]`        | The PDF preview, starting at page 5                                 |
| `![[Some note]]`                | A normal link to the note (embedding a note's text isn't supported) |

- An image with an alignment or a percentage width gets its own line; text doesn't flow beside it. Without either, it sits in the line like a word, as before.
- Names are matched case-insensitively; if two files have the same name, the one with the shorter path wins.
- A missing file shows a red "Image not found".
- Typing `![[` suggests the vault's images first (marked **IMG**), then notes and PDFs.
- Moving an image to another folder doesn't break its embeds, as long as its name stays unique.
- Web images (`https://…`) aren't shown.
- Standard Markdown image syntax, `![caption](path)`, **isn't shown as an image**: it stays as plain text. Rewrite it as `![[file name]]`.

### Layout toolbar

Hover over an image to show a small toolbar on it:

| Button           | Does                                                  |
| ---------------- | ----------------------------------------------------- |
| ⇤ ↔ ⇥            | Align left, center or right                           |
| 25% 50% 75% 100% | Width as a share of the note's width                  |
| ↺                | Reset: back to the image's own size, in the text line |

The buttons rewrite the embed for you (for example to `![[circuit.png|center|50%]]`), so you can also see and edit the result in the text. `Ctrl+Z` undoes a click. The caption and the rest of the embed are kept. Obsidian ignores the alignment and percentage options, so the notes still open there (at the image's normal size).

When the cursor isn't on the embed, the syntax is replaced by the image; when it is, you see both. Source mode doesn't show images. Embeds are included when you export a note to PDF.

## PDFs

### Adding a PDF

To add a PDF to the vault on its own, click the **Add file** icon at the top of the sidebar (it copies into the folder of the current note or PDF), or right-click a folder in the file tree (or empty space in the tree, for the vault root) and choose **Add file…**. Both accept PDFs, Markdown (`.md`) files and images; files are copied into that folder (a number is added if the name is taken; nothing is overwritten). A `.md` file becomes a normal note: it's indexed, searchable and linkable, and its history starts when you add it. If you add a single note or PDF, it opens in a new tab.

To add a PDF and show it in a note at the same time, click **Insert file** above the note and pick one or more files (PDFs or images) in the dialog. Each file is copied into the note's folder, with the same naming rules as images (a number is added if the name is taken, at most 50 MB per file), and an embed is inserted at the cursor:

```markdown
![[My paper.pdf]]
```

Pasting or dragging files into the editor still works for images only.

### Previewing

- **In the note**: the embed becomes a scrollable preview of the PDF's pages, fitted to the note's width, with the file name and page count above it. Click the file name to see the raw syntax, as with images. **Open** shows the PDF in its own tab (`Ctrl`+click: in a new tab).
- **In a tab**: PDFs are listed in the file tree with their `.pdf` extension. Clicking one opens it in a tab, like a note (`Ctrl`+click or middle click for a new tab). The bar above the pages shows the current page and has zoom out (−), zoom in (+) and **Fit width**. You can select and copy the text of the PDF.
- Pages are always shown as white paper, also in the dark theme.
- PDFs are found by name like images (see "Writing embeds" above). `![[slides.pdf#page=5]]` opens the preview at page 5. A missing file shows a red "PDF not found".
- You can rename, move and delete PDFs in the file tree; renaming keeps the `.pdf` extension. Moving a PDF doesn't break its embeds; renaming it does, so update `![[…]]` in your notes.
- When you export a note to PDF, an embedded PDF appears as a small "PDF: name.pdf" box, not as its pages.

### Embedding or linking a PDF you already have

- **Preview**: type `![[` and pick the PDF (marked **PDF**) to insert `![[paper.pdf]]`; the preview shows up. Add `#page=5` to start at page 5: `![[paper.pdf#page=5]]`.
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
