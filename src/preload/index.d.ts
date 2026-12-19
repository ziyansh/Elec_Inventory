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

// window.api 的固定形状（IPC 契约），与 ../preload/index.ts 的实现保持一致。
// 渲染层直接依赖此类型，任何字段变动都属于破坏性变更。
export interface PreloadApi {
  inventory: {
    list(filter?: ItemFilter): Promise<Item[]>
    stats(): Promise<InventoryStats>
    get(id: number): Promise<Item | null>
    create(input: ItemInput): Promise<Item>
    update(id: number, input: ItemInput): Promise<Item>
    remove(id: number): Promise<void>
    priceHistory(id: number): Promise<PriceRecord[]>
    movements(id: number): Promise<StockMovement[]>
    adjust(id: number, adjustment: StockAdjustment): Promise<Item>
  }
  bom: {
    parseFile(filePath: string): Promise<BomParseResult>
    check(lines: DemandLine[]): Promise<DemandCheckResult>
    candidates(line: DemandLine, search: string): Promise<MatchCandidate[]>
  }
  purchase: {
    commit(lines: PurchaseLine[]): Promise<ImportSummary>
  }
  settings: {
    get(): Promise<AppSettings>
    update(patch: Partial<AppSettings>): Promise<AppSettings>
  }
  app: {
    info(): Promise<AppInfo>
    openDataDir(): Promise<void>
    getPathForFile(file: File): string
  }
  update: {
    getStatus(): Promise<UpdateStatus>
    check(): Promise<UpdateStatus>
    download(): Promise<void>
    install(): Promise<void>
    onStatus(cb: (status: UpdateStatus) => void): () => void
  }
  window: {
    minimize(): void
    toggleMaximize(): void
    close(): void
    onMaximizedChange(cb: (max: boolean) => void): () => void
  }
}

declare global {
  interface Window {
    api: PreloadApi
  }
}
