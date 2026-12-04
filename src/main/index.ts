import {
  app,
  BrowserWindow,
  Menu,
  protocol,
  shell,
  type MenuItemConstructorOptions
} from 'electron'
import { dirname, join } from 'path'
import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { ASSET_SCHEME, PDFJS_ASSET_ORIGIN } from '../shared/assets'
import { closeVault, currentVaultRoot, registerIpc } from './ipc'
import { assetResponse, pdfjsAssetResponse } from './vault/assets'

// Settings and localStorage always live in <appData>/knowmon: by default this follows productName, which would become Knowmon in the packaged app, separate from the development build
app.setPath('userData', join(app.getPath('appData'), 'knowmon'))

// Images and PDFs in notes are read through knowmon-asset://vault/<path>, serving only those files inside the current vault,
// and pdf.js's data files through knowmon-asset://pdfjs/… (must be registered before ready).
// corsEnabled: pdf.js reads PDFs and its data files with fetch/XHR from the page's origin
protocol.registerSchemesAsPrivileged([
  {
    scheme: ASSET_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
  }
])

/** The pdfjs-dist package folder (inside app.asar when packaged; Electron's fs reads it there) */
const pdfjsDir = dirname(require.resolve('pdfjs-dist/package.json'))

/**
 * The application menu. Electron's default menu binds Ctrl/Cmd+W to closing the window;
 * this custom menu removes it so the renderer can use Ctrl/Cmd+W to close tabs.
 */
function buildMenu(): Menu {
  const template: MenuItemConstructorOptions[] = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' as const }] : []),
    {
      label: 'File',
      submenu: [
        process.platform === 'darwin' ? { role: 'hide' as const } : { role: 'quit' as const }
      ]
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        ...(is.dev ? [{ role: 'reload' as const }, { role: 'toggleDevTools' as const }] : []),
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }] }
  ]
  return Menu.buildFromTemplate(template)
}

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false,
    autoHideMenuBar: true,
    title: 'Knowmon',
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow.show())

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.knowmon.app')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  Menu.setApplicationMenu(buildMenu())
  protocol.handle(ASSET_SCHEME, (req) =>
    req.url.startsWith(PDFJS_ASSET_ORIGIN)
      ? pdfjsAssetResponse(pdfjsDir, req.url)
      : assetResponse(currentVaultRoot(), req.url)
  )

  const ctx = { settingsDir: app.getPath('userData') }
  registerIpc(ctx)
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('will-quit', () => {
  void closeVault()
})
