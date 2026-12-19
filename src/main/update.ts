import { app, BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'
import { CHANNELS } from '../shared/channels'
import type { UpdateStatus } from '../shared/types'

// 自动更新：打包后通过 electron-builder 的 publish 配置（GitHub Releases）检查更新。
// 开发模式下不检查；启动 15 秒后静默检查一次，设置页也可手动触发。

let status: UpdateStatus = { state: 'idle' }

/** 把最新状态推给所有窗口 */
function publish(next: UpdateStatus): void {
  status = next
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(CHANNELS.UPDATE_STATUS, status)
  }
}

/** 读取当前更新状态（渲染层初次挂载时用） */
export function getUpdateStatus(): UpdateStatus {
  return status
}

/** 初始化自动更新（应用 ready 后调用一次） */
export function initAutoUpdate(): void {
  if (!app.isPackaged) {
    status = { state: 'idle', message: '开发模式不检查更新' }
    return
  }

  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('checking-for-update', () => publish({ state: 'checking' }))
  autoUpdater.on('update-available', (info) => publish({ state: 'available', version: info.version }))
  autoUpdater.on('update-not-available', () => publish({ state: 'not-available' }))
  autoUpdater.on('download-progress', (progress) =>
    publish({ state: 'downloading', percent: Math.round(progress.percent) })
  )
  autoUpdater.on('update-downloaded', (info) => publish({ state: 'downloaded', version: info.version }))
  autoUpdater.on('error', (error) => publish({ state: 'error', message: error.message }))

  // 启动后延迟检查，避免和首屏加载抢资源
  setTimeout(() => {
    void checkForUpdates()
  }, 15_000)
}

/** 检查更新：错误不抛出，转成状态给界面 */
export async function checkForUpdates(): Promise<UpdateStatus> {
  if (!app.isPackaged) return { state: 'idle', message: '开发模式不检查更新' }
  publish({ state: 'checking' })
  try {
    await autoUpdater.checkForUpdates()
  } catch (error) {
    publish({ state: 'error', message: (error as Error).message })
  }
  return status
}

/** 下载已发现的更新 */
export async function downloadUpdate(): Promise<void> {
  if (!app.isPackaged) return
  try {
    await autoUpdater.downloadUpdate()
  } catch (error) {
    publish({ state: 'error', message: (error as Error).message })
  }
}

/** 退出并安装已下载的更新 */
export function quitAndInstall(): void {
  if (!app.isPackaged) return
  autoUpdater.quitAndInstall()
}
