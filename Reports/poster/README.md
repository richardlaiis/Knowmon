# Knowmon poster (115-1 NTU Challengers, project outcome 2)

A1 landscape (841 × 594 mm) learning-outcome poster.

- `poster.html`: the poster. All text, layout and colors are here.
- `assets/`: logo, screenshots and the GitHub QR code.
- `render.cjs`: prints `poster.html` to `Knowmon-poster.pdf` with the project's Electron.

## Editing

1. Edit the text in `poster.html` (each section is marked with a comment, e.g. `<!-- 04 Impact -->`). Sizes are in `mm`, so they match the printed poster.
2. From the repository root, run:

   ```sh
   npx electron Reports/poster/render.cjs
   ```

3. Open `Reports/poster/Knowmon-poster.pdf` and check that nothing overlaps the dark conclusion band at the bottom. If a column gets too long, shorten its text or reduce `.small` in the `<style>` block.

You can also open `poster.html` in a browser to preview it, but only the rendered PDF shows the exact A1 page.

To change the QR code target, regenerate `assets/github-qr.svg` with any QR generator (SVG, no margin).
