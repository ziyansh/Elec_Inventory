import { registerAppIpc } from './app'
import { registerBomIpc } from './bom'
import { registerInventoryIpc } from './inventory'
import { registerPurchaseIpc } from './purchase'
import { registerSettingsIpc } from './settings'
import { registerUpdateIpc } from './update'
import { registerWindowIpc } from './window'

/**
 * 统一注册所有 IPC handler。
 * 各子模块文件名与导出名是固定契约，后续任务只在内部替换实现。
 */
export function registerIpcHandlers(): void {
  registerInventoryIpc()
  registerSettingsIpc()
  registerBomIpc()
  registerPurchaseIpc()
  registerAppIpc()
  registerUpdateIpc()
  registerWindowIpc()
}
