import { ipcMain } from 'electron'
import { CHANNELS } from '../../shared/channels'
import { getSettings, updateSettings } from '../db/settings'
import type { AppSettings } from '../../shared/types'

// 设置 IPC：读写逻辑在 db/settings，这里只负责通道注册
export function registerSettingsIpc(): void {
  ipcMain.handle(CHANNELS.SETTINGS_GET, (): AppSettings => {
    return getSettings()
  })

  ipcMain.handle(CHANNELS.SETTINGS_UPDATE, (_event, patch: Partial<AppSettings>): AppSettings => {
    return updateSettings(patch)
  })
}
