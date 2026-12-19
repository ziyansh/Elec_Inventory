import { ipcMain } from 'electron'
import { CHANNELS } from '../../shared/channels'
import type { UpdateStatus } from '../../shared/types'
import { checkForUpdates, downloadUpdate, getUpdateStatus, quitAndInstall } from '../update'

/** 自动更新 IPC：检查 / 下载 / 安装 / 当前状态 */
export function registerUpdateIpc(): void {
  ipcMain.handle(CHANNELS.UPDATE_CHECK, (): Promise<UpdateStatus> => checkForUpdates())
  ipcMain.handle(CHANNELS.UPDATE_DOWNLOAD, (): Promise<void> => downloadUpdate())
  ipcMain.handle(CHANNELS.UPDATE_INSTALL, (): void => quitAndInstall())
  ipcMain.handle(CHANNELS.UPDATE_GET_STATUS, (): UpdateStatus => getUpdateStatus())
}
