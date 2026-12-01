import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { autoUpdater } from 'electron-updater'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'

const ALLOWED_WA_PREFIX = /^https:\/\/wa\.me\/\d{10,15}(\?.*)?$/i

let mainWin: BrowserWindow | null = null
let updateHandlersRegistered = false

function sendUpdateStatus(payload: {
  status: 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'not-available' | 'error'
  version?: string
  percent?: number
  message?: string
}) {
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send('ecnos:update-status', payload)
  }
}

function setupAutoUpdater() {
  if (updateHandlersRegistered) return
  updateHandlersRegistered = true

  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true

  const customFeedUrl = process.env.ECNOS_UPDATE_URL?.trim()
  if (customFeedUrl) {
    autoUpdater.setFeedURL({ provider: 'generic', url: customFeedUrl })
  }

  autoUpdater.on('checking-for-update', () => {
    sendUpdateStatus({ status: 'checking' })
  })

  autoUpdater.on('update-available', info => {
    sendUpdateStatus({ status: 'available', version: info.version })
  })

  autoUpdater.on('download-progress', progress => {
    sendUpdateStatus({
      status: 'downloading',
      percent: Math.min(100, Math.max(0, Math.round(progress.percent))),
    })
  })

  autoUpdater.on('update-downloaded', info => {
    sendUpdateStatus({ status: 'downloaded', version: info.version, percent: 100 })
  })

  autoUpdater.on('update-not-available', info => {
    sendUpdateStatus({ status: 'not-available', version: info.version })
  })

  autoUpdater.on('error', err => {
    sendUpdateStatus({
      status: 'error',
      message: err instanceof Error ? err.message : 'Falha ao verificar atualizações.',
    })
  })
}

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: 'EcnosAudience',
    icon: path.join(__dirname, '../build/icon.png'),
    backgroundColor: '#f8fafc',
    autoHideMenuBar: true,
    webPreferences: {
      // Hardening obrigatório de segurança Electron
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  })

  mainWin = win

  // Bloqueia navegação ou abertura de janelas externas não autorizadas
  win.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env.VITE_DEV_SERVER_URL
    if (devUrl && url.startsWith(devUrl)) return
    if (url.startsWith('file://')) return
    event.preventDefault()
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (ALLOWED_WA_PREFIX.test(url)) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  win.webContents.once('did-finish-load', () => {
    if (!app.isPackaged) return
    setTimeout(() => {
      void autoUpdater.checkForUpdates().catch(() => {})
    }, 5_000)
  })

  const devUrl = process.env.VITE_DEV_SERVER_URL
  if (devUrl) {
    void win.loadURL(devUrl)
  } else {
    void win.loadFile(path.join(__dirname, '../dist/index.html'))
  }

  return win
}

ipcMain.handle('ecnos:get-app-version', () => app.getVersion())

ipcMain.handle('ecnos:check-for-updates', async () => {
  if (!app.isPackaged) {
    return { ok: false, error: 'Disponível apenas no aplicativo instalado.' }
  }
  try {
    await autoUpdater.checkForUpdates()
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível verificar atualizações.',
    }
  }
})

ipcMain.handle('ecnos:restart-to-update', () => {
  autoUpdater.quitAndInstall(false, true)
})

ipcMain.handle('ecnos:open-wa-link', async (_event, rawUrl: unknown) => {
  if (typeof rawUrl !== 'string' || !ALLOWED_WA_PREFIX.test(rawUrl.trim())) {
    return { ok: false, error: 'Link externo bloqueado por segurança (apenas https://wa.me/<numero>).' }
  }
  await shell.openExternal(rawUrl.trim())
  return { ok: true }
})

ipcMain.handle('ecnos:export-pdf', async (event, suggestedName: unknown) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  if (!win) return { ok: false, error: 'Janela não encontrada' }

  const safeBase =
    typeof suggestedName === 'string' && suggestedName.trim()
      ? suggestedName.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 80)
      : `ecnos-audience-relatorio-${new Date().toISOString().slice(0, 10)}.pdf`

  const defaultPath = path.join(app.getPath('downloads'), safeBase.endsWith('.pdf') ? safeBase : `${safeBase}.pdf`)
  const chosen = await dialog.showSaveDialog(win, {
    title: 'Salvar Relatório em PDF',
    defaultPath,
    filters: [{ name: 'Documento PDF', extensions: ['pdf'] }],
  })

  if (chosen.canceled || !chosen.filePath) {
    return { ok: false, canceled: true }
  }

  const pdfBuffer = await win.webContents.printToPDF({
    printBackground: true,
    pageSize: 'A4',
    margins: {
      top: 0.4,
      bottom: 0.4,
      left: 0.4,
      right: 0.4,
    },
  })

  await writeFile(chosen.filePath, pdfBuffer)
  return { ok: true, filePath: chosen.filePath }
})

app.whenReady().then(() => {
  setupAutoUpdater()
  createMainWindow()

  if (app.isPackaged) {
    setInterval(() => {
      void autoUpdater.checkForUpdates().catch(() => {})
    }, 4 * 3_600_000)
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
