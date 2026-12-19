import { BrowserWindow, ipcMain } from 'electron'
import { CHANNELS } from '../../shared/channels'

/** 从事件来源找到对应的窗口（避免依赖全局单例） */
function windowFromEvent(event: Electron.IpcMainEvent): BrowserWindow | null {
  return BrowserWindow.fromWebContents(event.sender)
}

export function registerWindowIpc(): void {
  ipcMain.on(CHANNELS.WIN_MINIMIZE, (event) => {
    windowFromEvent(event)?.minimize()
  })

  ipcMain.on(CHANNELS.WIN_TOGGLE_MAXIMIZE, (event) => {
    const win = windowFromEvent(event)
    if (!win) return
    if (win.isMaximized()) {
      win.unmaximize()
    } else {
      win.maximize()
    }
  })

  ipcMain.on(CHANNELS.WIN_CLOSE, (event) => {
    windowFromEvent(event)?.close()
  })
}
