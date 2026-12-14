// Renders each card in cards.html to cards/<id>.png at 1920 × 1080, with the project's Electron.
// Usage (from the repository root): npx electron Reports/demo/edit/render-cards.cjs title problem ...
const { app, BrowserWindow } = require('electron')
const fs = require('fs')
const path = require('path')

app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.disableHardwareAcceleration()

const ids = process.argv.slice(1).filter((a) => !a.startsWith('-') && !a.includes('/') && !a.endsWith('.cjs'))
const outDir = path.join(__dirname, 'cards')

app.whenReady().then(async () => {
  try {
    fs.mkdirSync(outDir, { recursive: true })
    const win = new BrowserWindow({
      show: false,
      width: 1920,
      height: 1080,
      useContentSize: true,
      webPreferences: { offscreen: true }
    })
    for (const id of ids) {
      // A query (not a #hash) so every card is a full page load
      await win.loadFile(path.join(__dirname, 'cards.html'), { query: { card: id } })
      await win.webContents.executeJavaScript(
        'document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))'
      )
      const img = (await win.webContents.capturePage()).resize({ width: 1920, height: 1080, quality: 'best' })
      fs.writeFileSync(path.join(outDir, `${id}.png`), img.toPNG())
      console.log(`card ${id}`)
    }
  } catch (err) {
    console.error(err)
    process.exitCode = 1
  } finally {
    app.quit()
  }
})
