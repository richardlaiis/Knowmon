// Renders poster.html to an A1 landscape PDF (841 × 594 mm) with the project's Electron.
// Run from the repository root:  npx electron Reports/poster/render.cjs
// Output: Reports/poster/Knowmon-poster.pdf
const { app, BrowserWindow } = require('electron')
const fs = require('fs')
const path = require('path')

const html = path.join(__dirname, 'poster.html')
const out = path.join(__dirname, 'Knowmon-poster.pdf')

app.disableHardwareAcceleration()

app.whenReady().then(async () => {
  try {
    // 841 mm at 96 dpi ≈ 3179 px; the window size only affects layout before printing.
    const win = new BrowserWindow({ show: false, width: 3179, height: 2245 })
    await win.loadFile(html)
    await win.webContents.executeJavaScript(
      'document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))'
    )
    const pdf = await win.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
      margins: { marginType: 'none' }
    })
    fs.writeFileSync(out, pdf)
    console.log(`Wrote ${out}`)
  } catch (err) {
    console.error(err)
    process.exitCode = 1
  } finally {
    app.quit()
  }
})
