import { app, BrowserWindow, ipcMain } from 'electron'
import updaterPkg from 'electron-updater'
import { IPC } from '@shared/ipc'
import type { UpdateStatus } from '@shared/models'

const { autoUpdater } = updaterPkg

const SIX_HOURS = 6 * 60 * 60 * 1000

/**
 * Wire up in-app update against the GitHub Releases feed (configured in electron-builder.yml).
 * Only active in packaged builds. Checks on launch and every 6 hours. Downloads are NOT automatic:
 * the renderer is notified when a version is available and the user chooses to download, then install.
 *
 * Note: macOS will only *install* updates if the app is signed + notarized; unsigned mac builds
 * surface "available/downloaded" but can't apply. Windows works unsigned (with a SmartScreen prompt).
 */
export function initAutoUpdater(win: BrowserWindow): void {
  if (!app.isPackaged) return

  const send = (status: UpdateStatus): void => {
    if (!win.isDestroyed()) win.webContents.send(IPC.updateStatus, status)
  }

  // Ask before downloading: surface "available", download only on user request.
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('update-available', (info) => send({ state: 'available', version: info.version }))
  autoUpdater.on('update-not-available', () => send({ state: 'none' }))
  autoUpdater.on('download-progress', (p) => send({ state: 'downloading', percent: Math.round(p.percent) }))
  autoUpdater.on('update-downloaded', (info) => send({ state: 'ready', version: info.version }))
  autoUpdater.on('error', (err) => send({ state: 'error', message: err == null ? 'unknown' : String(err.message ?? err) }))

  ipcMain.handle(IPC.updateDownload, () => autoUpdater.downloadUpdate().then(() => undefined).catch(() => undefined))
  ipcMain.handle(IPC.updateInstall, () => autoUpdater.quitAndInstall())
  ipcMain.handle(IPC.updateCheck, () => autoUpdater.checkForUpdates().then(() => undefined).catch(() => undefined))

  autoUpdater.checkForUpdates().catch(() => undefined)
  setInterval(() => autoUpdater.checkForUpdates().catch(() => undefined), SIX_HOURS)
}
