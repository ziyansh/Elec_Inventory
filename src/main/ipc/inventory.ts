import { ipcMain } from 'electron'
import { CHANNELS } from '../../shared/channels'
import {
  adjustStock,
  createItem,
  getItem,
  getMovements,
  getPriceHistory,
  getStats,
  listItems,
  removeItem,
  updateItem
} from '../db/items'
import type {
  InventoryStats,
  Item,
  ItemFilter,
  ItemInput,
  PriceRecord,
  StockAdjustment,
  StockMovement
} from '../../shared/types'

// 库存 IPC：只做参数透传，业务规则集中在 db/items 仓储层。
// create/update 的校验错误直接抛给渲染层（渲染层可从 error.message 取到中文提示）。
export function registerInventoryIpc(): void {
  ipcMain.handle(CHANNELS.INVENTORY_LIST, (_event, filter?: ItemFilter): Item[] => {
    return listItems(filter)
  })

  ipcMain.handle(CHANNELS.INVENTORY_STATS, (): InventoryStats => {
    return getStats()
  })

  ipcMain.handle(CHANNELS.INVENTORY_GET, (_event, id: number): Item | null => {
    return getItem(id)
  })

  ipcMain.handle(CHANNELS.INVENTORY_CREATE, (_event, input: ItemInput): Item => {
    return createItem(input)
  })

  ipcMain.handle(CHANNELS.INVENTORY_UPDATE, (_event, id: number, input: ItemInput): Item => {
    return updateItem(id, input)
  })

  ipcMain.handle(CHANNELS.INVENTORY_REMOVE, (_event, id: number): void => {
    removeItem(id)
  })

  ipcMain.handle(CHANNELS.INVENTORY_PRICE_HISTORY, (_event, id: number): PriceRecord[] => {
    return getPriceHistory(id)
  })

  ipcMain.handle(CHANNELS.INVENTORY_MOVEMENTS, (_event, id: number): StockMovement[] => {
    return getMovements(id)
  })

  ipcMain.handle(CHANNELS.INVENTORY_ADJUST, (_event, id: number, adjustment: StockAdjustment): Item => {
    return adjustStock(id, adjustment)
  })
}
