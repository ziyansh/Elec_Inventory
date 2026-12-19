import { app, ipcMain, shell } from 'electron'
import { statSync } from 'node:fs'
import { dirname } from 'node:path'
import { CHANNELS } from '../../shared/channels'
import { getDatabasePath } from '../db'
import type { AppInfo } from '../../shared/types'

export function registerAppIpc(): void {
  ipcMain.handle(CHANNELS.APP_INFO, (): AppInfo => {
    const dbPath = getDatabasePath()
    let dbSizeBytes = 0
    try {
      // WAL 模式下新写入的数据可能还在 -wal 文件里，统计时一并计入
      dbSizeBytes = statSync(dbPath).size
      try {
        dbSizeBytes += statSync(`${dbPath}-wal`).size
      } catch {
        // 没有 -wal 文件说明已 checkpoint 或尚未写入
      }
    } catch {
      // 数据库文件尚未创建时按 0 处理
      dbSizeBytes = 0
    }
    return {
      version: app.getVersion(),
      dbPath,
      dbSizeBytes,
      platform: process.platform
    }
  })

  ipcMain.handle(CHANNELS.APP_OPEN_DATA_DIR, async (): Promise<void> => {
    // 打开数据库所在目录，方便用户备份/查看本地数据
    const error = await shell.openPath(dirname(getDatabasePath()))
    if (error) throw new Error(error)
  })
}
