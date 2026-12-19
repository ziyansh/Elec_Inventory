// 前后端共享的数据结构定义（契约文件，禁止随意改名/改字段）
// 主进程、预加载脚本与渲染层都从此处引用类型，保证 IPC 契约一致。

/** 基础元件类型：电容 / 电阻 / 电感 / 二极管 / 发光二极管 / 其他 */
export type ComponentKind = 'C' | 'R' | 'L' | 'D' | 'LED' | 'OTHER'
/** 主题模式：跟随系统 / 浅色 / 深色 */
export type ThemeMode = 'system' | 'light' | 'dark'
/** 界面语言 */
export type Language = 'zh-CN' | 'en-US'

/** 库存条目（数据库行的一比一映射，时间字段为 ISO 字符串） */
export interface Item {
  id: number
  /** 商品编号（立创 C 编号），业务唯一键 */
  supplierCode: string | null
  kind: ComponentKind
  name: string
  /** 型号 MPN */
  mpn: string | null
  brand: string | null
  /** 封装，如 0603、SOP-8 */
  package: string | null
  /** 元件值，如 100nF、10kΩ（BOM 匹配使用） */
  value: string | null
  /** 供应商完整参数描述 */
  params: string | null
  /** 目录（立创大类），如 电容、电阻、连接器 */
  category: string | null
  /** 类型（立创小类），如 贴片电容(MLCC)、排针；可从商品名称/参数推断，允许手工修改 */
  subcategory: string | null
  link: string | null
  quantity: number
  unitPrice: number | null
  note: string | null
  createdAt: string
  updatedAt: string
}

/** 新建/更新库存条目的入参 */
export interface ItemInput {
  supplierCode?: string | null
  kind: ComponentKind
  name: string
  mpn?: string | null
  brand?: string | null
  package?: string | null
  value?: string | null
  params?: string | null
  category?: string | null
  subcategory?: string | null
  link?: string | null
  quantity: number
  unitPrice?: number | null
  note?: string | null
}

/** 列表排序方式：最近更新 / 数量 / 名称 */
export type ItemSort = 'updated' | 'quantity' | 'name'
/** 列表筛选条件 */
export interface ItemFilter {
  search?: string
  kind?: ComponentKind | 'ALL'
  category?: string | 'ALL'
  /** 类型（小类）筛选；仅在选定目录时使用 */
  subcategory?: string | 'ALL'
  sort?: ItemSort
}

/** 库存统计概要 */
export interface InventoryStats {
  totalItems: number
  totalQuantity: number
  byKind: Record<ComponentKind, number>
  /** 目录（大类）及其下类型（小类）的条目数 */
  categories: {
    name: string
    count: number
    subcategories: { name: string; count: number }[]
  }[]
}

/** 采购价格历史（同一商品多档价格） */
export interface PriceRecord {
  id: number
  itemId: number
  unitPrice: number
  quantity: number
  /** 该价格批次剩余可用数量（出库按价格从低到高扣减）；旧数据可能为 null */
  remaining: number | null
  purchasedAt: string
  source: 'bom_import' | 'manual'
}

/** 库存变动原因：BOM 导入 / 手动新增 / 手动调整 */
export type MovementReason = 'bom_import' | 'manual_add' | 'manual_adjust'
/** 库存流水 */
export interface StockMovement {
  id: number
  itemId: number
  delta: number
  reason: MovementReason
  note: string | null
  createdAt: string
}

/** 应用设置 */
export interface AppSettings {
  theme: ThemeMode
  language: Language
  showPrice: boolean
}

/** BOM 文件元信息（来自报价单头部） */
export interface BomMeta {
  bomNo: string | null
  bomName: string | null
  uploadedAt: string | null
  purchaseSets: number | null
  fileName: string
}

/** 原始需求行（Footprint/Value/Quantity/Designator 等），用于库存核对 */
export interface DemandLine {
  rowIndex: number
  no: string | null
  footprint: string | null
  comment: string | null
  value: string | null
  supplierPart: string | null
  quantity: number
  designators: string | null
  kind: ComponentKind
  matchStatus: string | null
  matchedSupplierCode: string | null
  matchedName: string | null
  /** BOM 原始型号列（立创匹配前的型号） */
  originalMpn?: string | null
  /** BOM 原始品牌列 */
  originalBrand?: string | null
  /** 备损量 = 购买数量 − Quantity，不小于 0 */
  spareQuantity?: number
  /** 报价单匹配结果同行的目录（大类），用于优先匹配同目录库存 */
  matchedCategory?: string | null
  /** 报价单匹配结果同行推断出的类型（小类） */
  matchedSubcategory?: string | null
}

/** 订单满足行（商品信息/购买数量/单价），用于采购入库 */
export interface PurchaseLine {
  rowIndex: number
  supplierCode: string | null
  name: string | null
  mpn: string | null
  brand: string | null
  package: string | null
  // 元件值（如 22uF、499R），用于 BOM 需求匹配；参数是供应商的完整描述
  value: string | null
  params: string | null
  category: string | null
  /** 类型（小类），由解析器根据商品名称/参数推断，可在导入后手动修改 */
  subcategory: string | null
  link: string | null
  quantity: number
  unitPrice: number | null
  subtotal: number | null
  kind: ComponentKind
  matchStatus: string | null
  imported: boolean
  skipReason: string | null
  /** 预览阶段的执行状态：新增器件 / 增加器件 / 无法匹配（由主进程结合库存判断） */
  action?: 'create' | 'update' | 'skip'
  /** 同一文件内重复商品合并的条数 */
  mergedCount: number
}

/** BOM 解析结果 */
export interface BomParseResult {
  meta: BomMeta
  demandLines: DemandLine[]
  purchaseLines: PurchaseLine[]
  warnings: string[]
}

/** 需求核对的行状态：充足 / 不足 / 缺失 / 忽略 */
export type LineStatus = 'sufficient' | 'insufficient' | 'missing' | 'ignored'
/** 匹配候选（含打分，分数越高越可信） */
export interface MatchCandidate { item: Item; score: number }
/** 参与核对的需求行（附带候选与计算结果） */
export interface DemandCheckLine extends DemandLine {
  candidates: MatchCandidate[]
  selectedItemId: number | null
  status: LineStatus
  stockQuantity: number
  shortage: number
  /** 用户点击“人工匹配”后置为 true，状态徽标显示人工匹配 */
  manualMatched?: boolean
}
/** 核对摘要统计 */
export interface DemandCheckSummary {
  total: number
  sufficient: number
  insufficient: number
  missing: number
  ignored: number
  totalShortage: number
}
/** 核对结果 */
export interface DemandCheckResult { lines: DemandCheckLine[]; summary: DemandCheckSummary }

/** 采购导入结果摘要 */
export interface ImportSummary {
  created: number
  updated: number
  skipped: number
  totalQuantity: number
  totalCost: number
}

/** 应用信息（版本、数据库位置与大小、平台） */
export interface AppInfo { version: string; dbPath: string; dbSizeBytes: number; platform: string }

/** 快捷库存调整：入库/出库（delta）或直接设为某个数量（set） */
export interface StockAdjustment {
  mode: 'delta' | 'set'
  /** delta 模式为变化量（可正可负）；set 模式为目标数量 */
  value: number
  /** 本次进货单价，仅入库时可填；填写后写入价格历史并更新条目单价 */
  unitPrice?: number | null
  note?: string | null
}

/** 自动更新状态 */
export interface UpdateStatus {
  state: 'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error'
  /** 新版本号（有可用更新时） */
  version?: string
  /** 下载进度 0-100 */
  percent?: number
  /** 错误或提示信息 */
  message?: string
}
