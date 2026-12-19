import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { IpcRendererEvent } from 'electron'
import { CHANNELS } from '../shared/channels'
import type {
  AppInfo,
  AppSettings,
  BomParseResult,
  DemandCheckResult,
  DemandLine,
  ImportSummary,
  InventoryStats,
  Item,
  ItemFilter,
  ItemInput,
  MatchCandidate,
  PriceRecord,
  PurchaseLine,
  StockAdjustment,
  StockMovement,
  UpdateStatus
} from '../shared/types'

// 预加载脚本：通过 contextBridge 暴露形状固定的 window.api
// 契约声明见 ./index.d.ts（渲染层从这里拿到类型）
const api = {
  inventory: {
    list: (filter?: ItemFilter): Promise<Item[]> =>
      ipcRenderer.invoke(CHANNELS.INVENTORY_LIST, filter),
    stats: (): Promise<InventoryStats> => ipcRenderer.invoke(CHANNELS.INVENTORY_STATS),
    get: (id: number): Promise<Item | null> => ipcRenderer.invoke(CHANNELS.INVENTORY_GET, id),
    create: (input: ItemInput): Promise<Item> => ipcRenderer.invoke(CHANNELS.INVENTORY_CREATE, input),
    update: (id: number, input: ItemInput): Promise<Item> =>
      ipcRenderer.invoke(CHANNELS.INVENTORY_UPDATE, id, input),
    remove: (id: number): Promise<void> => ipcRenderer.invoke(CHANNELS.INVENTORY_REMOVE, id),
    priceHistory: (id: number): Promise<PriceRecord[]> =>
      ipcRenderer.invoke(CHANNELS.INVENTORY_PRICE_HISTORY, id),
    movements: (id: number): Promise<StockMovement[]> =>
      ipcRenderer.invoke(CHANNELS.INVENTORY_MOVEMENTS, id),
    adjust: (id: number, adjustment: StockAdjustment): Promise<Item> =>
      ipcRenderer.invoke(CHANNELS.INVENTORY_ADJUST, id, adjustment)
  },
  bom: {
    parseFile: (filePath: string): Promise<BomParseResult> =>
      ipcRenderer.invoke(CHANNELS.BOM_PARSE, filePath),
    check: (lines: DemandLine[]): Promise<DemandCheckResult> =>
      ipcRenderer.invoke(CHANNELS.BOM_CHECK, lines),
    candidates: (line: DemandLine, search: string): Promise<MatchCandidate[]> =>
      ipcRenderer.invoke(CHANNELS.BOM_CANDIDATES, line, search)
  },
  purchase: {
    commit: (lines: PurchaseLine[]): Promise<ImportSummary> =>
      ipcRenderer.invoke(CHANNELS.PURCHASE_COMMIT, lines)
  },
  settings: {
    get: (): Promise<AppSettings> => ipcRenderer.invoke(CHANNELS.SETTINGS_GET),
    update: (patch: Partial<AppSettings>): Promise<AppSettings> =>
      ipcRenderer.invoke(CHANNELS.SETTINGS_UPDATE, patch)
  },
  app: {
    info: (): Promise<AppInfo> => ipcRenderer.invoke(CHANNELS.APP_INFO),
    openDataDir: (): Promise<void> => ipcRenderer.invoke(CHANNELS.APP_OPEN_DATA_DIR),
    // 拖拽文件时，渲染层无法直接拿到真实路径，需由主进程侧能力解析
    getPathForFile: (file: File): string => webUtils.getPathForFile(file)
  },
  update: {
    getStatus: (): Promise<UpdateStatus> => ipcRenderer.invoke(CHANNELS.UPDATE_GET_STATUS),
    check: (): Promise<UpdateStatus> => ipcRenderer.invoke(CHANNELS.UPDATE_CHECK),
    download: (): Promise<void> => ipcRenderer.invoke(CHANNELS.UPDATE_DOWNLOAD),
    install: (): Promise<void> => ipcRenderer.invoke(CHANNELS.UPDATE_INSTALL),
    onStatus: (cb: (status: UpdateStatus) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, status: UpdateStatus): void => cb(status)
      ipcRenderer.on(CHANNELS.UPDATE_STATUS, listener)
      return () => {
        ipcRenderer.removeListener(CHANNELS.UPDATE_STATUS, listener)
      }
    }
  },
  window: {
    minimize: (): void => {
      ipcRenderer.send(CHANNELS.WIN_MINIMIZE)
    },
    toggleMaximize: (): void => {
      ipcRenderer.send(CHANNELS.WIN_TOGGLE_MAXIMIZE)
    },
    close: (): void => {
      ipcRenderer.send(CHANNELS.WIN_CLOSE)
    },
    onMaximizedChange: (cb: (max: boolean) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, max: boolean): void => cb(max)
      ipcRenderer.on(CHANNELS.WIN_MAXIMIZED_CHANGED, listener)
      // 返回取消监听函数，供组件卸载时调用
      return () => {
        ipcRenderer.removeListener(CHANNELS.WIN_MAXIMIZED_CHANGED, listener)
      }
    }
  }
}

contextBridge.exposeInMainWorld('api', api)
