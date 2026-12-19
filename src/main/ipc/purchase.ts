import { ipcMain } from 'electron'
import { CHANNELS } from '../../shared/channels'
import { commitPurchase } from '../services/purchase'
import type { ImportSummary, PurchaseLine } from '../../shared/types'

// 采购单 IPC：确认导入。入库规则见 services/purchase.ts
export function registerPurchaseIpc(): void {
  // bom.ts 脚手架阶段注册过同通道的空实现，这里先移除再接管，避免重复注册报错
  ipcMain.removeHandler(CHANNELS.PURCHASE_COMMIT)
  ipcMain.handle(CHANNELS.PURCHASE_COMMIT, (_event, lines: PurchaseLine[]): ImportSummary => {
    return commitPurchase(lines)
  })
}
