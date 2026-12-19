// IPC 通道常量：主进程 handler 与 preload 调用方共用同一份定义，避免字符串拼写漂移。

export const CHANNELS = {
  /** 库存：列表 */
  INVENTORY_LIST: 'inventory:list',
  /** 库存：统计概要 */
  INVENTORY_STATS: 'inventory:stats',
  /** 库存：单条详情 */
  INVENTORY_GET: 'inventory:get',
  /** 库存：新建 */
  INVENTORY_CREATE: 'inventory:create',
  /** 库存：更新 */
  INVENTORY_UPDATE: 'inventory:update',
  /** 库存：删除 */
  INVENTORY_REMOVE: 'inventory:remove',
  /** 库存：价格历史 */
  INVENTORY_PRICE_HISTORY: 'inventory:priceHistory',
  /** 库存：库存流水 */
  INVENTORY_MOVEMENTS: 'inventory:movements',
  /** 库存：快捷调整（入库 / 出库 / 设为） */
  INVENTORY_ADJUST: 'inventory:adjust',
  /** 更新：检查 */
  UPDATE_CHECK: 'update:check',
  /** 更新：当前状态 */
  UPDATE_GET_STATUS: 'update:getStatus',
  /** 更新：下载 */
  UPDATE_DOWNLOAD: 'update:download',
  /** 更新：退出并安装 */
  UPDATE_INSTALL: 'update:install',
  /** 更新：状态变化（主进程 → 渲染层推送） */
  UPDATE_STATUS: 'update:status',
  /** BOM：解析文件 */
  BOM_PARSE: 'bom:parse',
  /** BOM：需求核对 */
  BOM_CHECK: 'bom:check',
  /** BOM：候选列表 */
  BOM_CANDIDATES: 'bom:candidates',
  /** 采购单：确认导入 */
  PURCHASE_COMMIT: 'purchase:commit',
  /** 设置：读取 */
  SETTINGS_GET: 'settings:get',
  /** 设置：更新 */
  SETTINGS_UPDATE: 'settings:update',
  /** 应用：信息 */
  APP_INFO: 'app:info',
  /** 应用：打开数据目录 */
  APP_OPEN_DATA_DIR: 'app:openDataDir',
  /** 窗口：最小化 */
  WIN_MINIMIZE: 'window:minimize',
  /** 窗口：切换最大化 */
  WIN_TOGGLE_MAXIMIZE: 'window:toggleMaximize',
  /** 窗口：关闭 */
  WIN_CLOSE: 'window:close',
  /** 窗口：最大化状态变化（主进程 → 渲染层推送） */
  WIN_MAXIMIZED_CHANGED: 'window:maximizedChanged'
} as const

export type ChannelName = (typeof CHANNELS)[keyof typeof CHANNELS]
