import { contextBridge, ipcRenderer } from 'electron'

type UpdateStatusPayload = {
  status: 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'not-available' | 'error'
  version?: string
  percent?: number
  message?: string
}

contextBridge.exposeInMainWorld('ecnosDesktop', {
  exportPdf: (suggestedName?: string): Promise<{ ok: boolean; filePath?: string; canceled?: boolean; error?: string }> =>
    ipcRenderer.invoke('ecnos:export-pdf', suggestedName),
  openExternalWaLink: (url: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('ecnos:open-wa-link', url),
  getAppVersion: (): Promise<string> => ipcRenderer.invoke('ecnos:get-app-version'),
  checkForUpdates: (): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('ecnos:check-for-updates'),
  restartToUpdate: (): Promise<void> => ipcRenderer.invoke('ecnos:restart-to-update'),
  onUpdateStatus: (callback: (state: UpdateStatusPayload) => void) => {
    const listener = (_event: unknown, payload: UpdateStatusPayload) => callback(payload)
    ipcRenderer.on('ecnos:update-status', listener)
    return () => {
      ipcRenderer.removeListener('ecnos:update-status', listener)
    }
  },
})
