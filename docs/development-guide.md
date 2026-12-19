# Elec Inventory 开发文档

本文档面向二次开发与维护者，记录当前代码的事实约定。所有命令、路径、字段名与 IPC 通道名均与仓库代码一致，改动代码时请同步更新本文档。

- 项目定位：本地离线的电子元器件库存 + BOM（物料清单）核对桌面工具
- 技术栈：Electron 38 / React 19 / TypeScript 5 / Tailwind CSS 3 / framer-motion / better-sqlite3 / SheetJS（xlsx）/ electron-vite / electron-builder
- 版本：0.1.0（见 `package.json`）

---

## 1. 架构总览

应用是标准的 Electron 三层结构，**主进程负责全部数据与文件能力，渲染层不直接接触 Node 与文件系统**。

### 1.1 主进程（`src/main`）

职责：

- 应用生命周期与窗口（`src/main/index.ts`）：创建 1360×860、最小 1080×700 的无边框窗口（`frame: false`），`ready-to-show` 后再显示；`maximize` / `unmaximize` 事件向渲染层推送最大化状态；外部链接交给系统浏览器（`setWindowOpenHandler` 返回 `deny`）。
- 数据持久化（`src/main/db`）：SQLite 连接、迁移、条目仓储、设置读写。
- BOM 解析与匹配（`src/main/bom`）：Excel 解析、元件类型识别、元件值归一化、候选打分。
- 采购入库（`src/main/services/purchase.ts`）：把解析好的采购行写成条目 + 价格历史 + 库存流水。
- IPC 注册（`src/main/ipc`）：每个子模块一个文件，`registerIpcHandlers()` 统一注册。

启动顺序固定：`app.whenReady()` → `initDatabase()` → `registerIpcHandlers()` → `createWindow()`。数据库必须先于 IPC 就绪。

开发环境通过环境变量 `ELECTRON_RENDERER_URL` 加载 dev server，否则加载 `out/renderer/index.html`；`__dirname` 是 `out/main`，因此 preload 路径为 `../preload/index.js`。

### 1.2 预加载脚本（`src/preload`）

职责：唯一的进程间桥。

- `src/preload/index.ts` 用 `contextBridge.exposeInMainWorld('api', api)` 暴露形状固定的 `window.api`，按 `inventory` / `bom` / `purchase` / `settings` / `app` / `window` 六个域分组。
- `src/preload/index.d.ts` 声明 `PreloadApi` 接口并挂到 `Window`，**这是渲染层唯一可见的契约**，修改字段属于破坏性变更。
- 窗口按钮与最大化状态通过 `ipcRenderer.send` / `ipcRenderer.on` 走事件通道；`onMaximizedChange` 返回取消订阅函数，供组件卸载时调用。
- 拖拽文件时渲染层拿不到真实路径，由 `webUtils.getPathForFile(file)` 在主进程侧能力中解析。

`webPreferences`：`contextIsolation: true`、`nodeIntegration: false`、`sandbox: false`（需要 preload 内 `require` Electron 模块）。

### 1.3 渲染层（`src/renderer`）

React 19 函数组件 + Tailwind 原子类 + framer-motion 动画，无路由库、无状态库、无 i18n 库。

- `src/renderer/src/store/AppContext.tsx`：应用级唯一上下文，持有当前页面、设置（主题 / 语言 / 价格显示）、翻译函数 `t` 与 toast 队列。业务 IPC 一律由页面自己调用，上下文只管外壳公共状态。
- `src/renderer/src/App.tsx`：`AppProvider` → `AppShell` → `PageRouter`，页面切换 160ms 淡入 + 8px 位移（尊重 `prefers-reduced-motion`）。
- 四个页面：`pages/InventoryPage.tsx`、`pages/ImportPage.tsx`、`pages/CheckPage.tsx`、`pages/SettingsPage.tsx`，页面内部用 `idle / parsing / ready / error / done` 之类的局部状态机。
- `features/` 按业务域拆分（`inventory` / `import` / `check` / `settings`），`components/ui` 是通用控件，`components/layout` 是外壳（标题栏 / 侧边栏），`lib/` 放 i18n 与格式化工具。

### 1.4 三层职责边界

| 层 | 可以做 | 不可以做 |
| --- | --- | --- |
| 主进程 | SQLite 读写、文件读取、Excel 解析、匹配打分、窗口控制 | 直接操作 DOM、渲染界面 |
| preload | 暴露固定形状的 `window.api`、转发 IPC | 承载业务规则、访问数据库 |
| 渲染层 | 界面、交互、本地状态、本地重算（改选 / 忽略后的状态） | 直接 `require`、读文件、拼 SQL |

渲染层唯一的“业务”逻辑在 `src/renderer/src/features/check/recompute.ts`：改选条目或忽略后的状态重算，判定口径与主进程 `bom/matcher.ts` 保持一致，避免两处显示不一致。

---

## 2. 目录结构

```
Elec_Inventory/
├─ src/
│  ├─ main/                        # 主进程（Node 环境）
│  │  ├─ index.ts                  # 应用入口：窗口创建、生命周期、dev/prod 加载分支
│  │  ├─ db/
│  │  │  ├─ index.ts               # 连接单例、PRAGMA、schema_meta 迁移
│  │  │  ├─ items.ts               # 条目/价格/流水的全部 SQL（唯一映射出口）
│  │  │  └─ settings.ts            # settings 表单行 JSON 读写与枚举收敛
│  │  ├─ bom/
│  │  │  ├─ parser.ts              # 立创 BOM 报价单解析（.xls/.xlsx）
│  │  │  ├─ kinds.ts               # 元件类型识别（C/R/L/D/LED/OTHER）
│  │  │  ├─ values.ts              # 元件值归一化与等价比较
│  │  │  └─ matcher.ts             # 候选打分、自动选中、缺口统计、关键字检索
│  │  ├─ services/purchase.ts      # 采购入库事务（合并 + 写流水 + 写价格）
│  │  └─ ipc/                      # IPC 注册（每个域一个文件）index/inventory/bom/purchase/settings/app/window
│  ├─ preload/
│  │  ├─ index.ts                  # contextBridge 契约实现
│  │  └─ index.d.ts                # PreloadApi 类型声明（渲染层可见的唯一契约）
│  ├─ shared/
│  │  ├─ channels.ts               # IPC 通道常量 CHANNELS
│  │  └─ types.ts                  # 前后端共享数据结构（禁止随意改字段名）
│  └─ renderer/
│     ├─ index.html                # 渲染层入口 HTML
│     └─ src/
│        ├─ main.tsx               # React 挂载
│        ├─ App.tsx                # 页面路由与动画
│        ├─ pages/                 # 四个页面（库存 / 采购导入 / BOM 核对 / 设置）
│        ├─ features/              # 业务域组件：inventory / import / check / settings
│        ├─ components/ui/         # 通用控件（Button/Modal/Drawer/Toast/…）
│        ├─ components/layout/     # 外壳：AppShell / Sidebar / TitleBar
│        ├─ components/icons.tsx   # 内联 SVG 图标
│        ├─ lib/                   # i18n.ts、format.ts
│        ├─ store/AppContext.tsx   # 应用上下文（页面 / 设置 / toast）
│        ├─ locales/               # zh-CN 与 en-US 词典（按命名空间分文件）
│        └─ styles/index.css       # Tailwind 入口 + 主题 CSS 变量
├─ tests/                          # vitest：bom / matcher / db / scaffold
├─ scripts/smoke-electron.cjs      # Electron 冒烟脚本（better-sqlite3 + xlsx）
├─ electron.vite.config.ts         # 三段构建配置与路径别名
├─ electron-builder.yml            # 打包配置
├─ tsconfig.json / tsconfig.node.json / tsconfig.web.json   # Node 侧与 Web 侧两套类型工程
├─ tailwind.config.js / postcss.config.js
├─ Reference_doc/                  # 参考资料（立创 BOM 样例等），只读
└─ docs/                           # 开发文档（本文件）
```

路径别名（见 `electron.vite.config.ts`）：`@shared` → `src/shared`（三层共用），`@renderer` → `src/renderer/src`（仅渲染层）。

---

## 3. 数据模型

数据库：单个 SQLite 文件 `elec-inventory.db`，位于 `app.getPath('userData')`。打开连接后立即执行：

- `PRAGMA journal_mode = WAL`（并发读性能更好，同时会生成 `-wal` / `-shm` 旁路文件）
- `PRAGMA foreign_keys = ON`（保证 `ON DELETE CASCADE` 生效）

所有 SQL 使用参数绑定，禁止拼接用户输入。

### 3.1 `items`（库存条目）

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `id` | INTEGER PK AUTOINCREMENT | 主键 |
| `supplier_code` | TEXT UNIQUE | 商品编号（立创 C 编号，如 `C29277`），**业务唯一键**；写入前统一去空格并转大写，空串视为 `NULL` |
| `kind` | TEXT NOT NULL DEFAULT 'OTHER' | 元件类型，取值 `C` `R` `L` `D` `LED` `OTHER` |
| `name` | TEXT NOT NULL | 名称（必填，去首尾空格后不能为空） |
| `mpn` | TEXT | 型号 MPN |
| `brand` | TEXT | 品牌 |
| `package` | TEXT | 封装，如 `0603`、`SOP-8` |
| `value` | TEXT | 元件值，如 `100nF`、`10kΩ`；BOM 匹配的核心字段 |
| `params` | TEXT | 供应商完整参数描述 |
| `category` | TEXT | 目录，如 `电容`、`电阻` |
| `link` | TEXT | 商品链接 |
| `quantity` | INTEGER NOT NULL DEFAULT 0 | 库存数量（非负整数） |
| `unit_price` | REAL | 条目上的当前单价（可空，可为多档价格中的首个） |
| `note` | TEXT | 备注 |
| `created_at` / `updated_at` | TEXT NOT NULL | ISO 时间字符串 |

`supplier_code` 唯一约束是 `TEXT UNIQUE` 且可空，SQLite 允许存在多个 `NULL`，因此“无编号”的条目可以有多条；重复编号写入时仓储层捕获 `SQLITE_CONSTRAINT*` 并抛出 `商品编号已存在：Cxxxx`。

### 3.2 `price_history`（采购价格历史）

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `id` | INTEGER PK | 主键 |
| `item_id` | INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE | 所属条目，条目删除时级联清理 |
| `unit_price` | REAL NOT NULL | 单价 |
| `quantity` | INTEGER NOT NULL | 该次采购数量 |
| `remaining` | INTEGER | 该价格批次的剩余可出库数量；纯价格变更记录为 0，旧库升级时按 `quantity` 初始化 |
| `purchased_at` | TEXT NOT NULL | 采购时间（ISO） |
| `source` | TEXT NOT NULL | 来源：`bom_import`（采购单导入）/ `manual`（手动新增或编辑） |

查询按 `purchased_at DESC, id DESC` 返回，**首条即最新**；详情抽屉按单价聚合后，把“最新”徽标打在最新记录对应的单价上。

出库（快捷调整出库、手动编辑减少数量）按 `unit_price ASC, id ASC` 依次扣减 `remaining > 0` 的批次，即**最便宜的批次优先消耗**；扣减明细会追加到流水备注，如 `手动出库（0.1×1、0.2×1）`。

### 3.3 `stock_movements`（库存流水）

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `id` | INTEGER PK | 主键 |
| `item_id` | INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE | 所属条目，条目删除时级联清理 |
| `delta` | INTEGER NOT NULL | 变动量（正数入库、负数出库） |
| `reason` | TEXT NOT NULL | 原因：`bom_import`（采购单导入）/ `manual_add`（手动新增）/ `manual_adjust`（手动编辑） |
| `note` | TEXT | 备注，当前固定为 `采购单导入` / `手动新增` / `手动编辑` |
| `created_at` | TEXT NOT NULL | 发生时间（ISO） |

### 3.4 `settings`（应用设置）

`key TEXT PRIMARY KEY, value TEXT NOT NULL` 的键值表，实际只存一行：`key = 'app_settings'`，`value` 是 `AppSettings` 的 JSON。读取时做枚举收敛，非法值回落默认：

| 设置项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `theme` | `'system' \| 'light' \| 'dark'` | `system` | 主题三态 |
| `language` | `'zh-CN' \| 'en-US'` | `zh-CN` | 界面语言 |
| `showPrice` | boolean | `true` | 是否展示价格相关列与金额 |

记录缺失或 JSON 解析失败时返回默认值；更新为“先合并再写回”，返回最新完整设置。

### 3.5 `schema_meta`（迁移元信息）

`key TEXT PRIMARY KEY, value TEXT NOT NULL`，只存一条 `schema_version`。

迁移机制：

- `MIGRATIONS` 是函数数组，**下标 i 表示“把库升到版本 i+1”**，只允许在末尾追加，不允许修改已发布项。
- `migrate()` 先建 `schema_meta`，读出当前版本（无记录视为 0），然后顺序执行未应用项，每一项单独一个事务，并把新版本号写回 `schema_meta`；单项失败只回滚该项。
- 当前共三个版本：v1 建全部表，并对早期没有 `items.value` 列的旧库执行 `ALTER TABLE items ADD COLUMN value TEXT`；v2 为 `items` 补 `subcategory` 列；v3 为 `price_history` 补 `remaining` 列，并把旧记录的 `remaining` 初始化为 `quantity`。

---

## 4. IPC 契约

通道常量集中在 `src/shared/channels.ts`（`CHANNELS`），主进程 handler 与 preload 调用方共用同一份定义。`Promise` 返回的通道走 `ipcRenderer.invoke`，无返回值的事件通道走 `ipcRenderer.send`。

| 通道 | 入参 | 返回 | 主进程实现 | 委托到 |
| --- | --- | --- | --- | --- |
| `inventory:list` | `filter?: ItemFilter` | `Item[]` | `src/main/ipc/inventory.ts` | `db/items.ts` → `listItems` |
| `inventory:stats` | — | `InventoryStats` | `src/main/ipc/inventory.ts` | `db/items.ts` → `getStats` |
| `inventory:get` | `id: number` | `Item \| null` | `src/main/ipc/inventory.ts` | `db/items.ts` → `getItem` |
| `inventory:create` | `input: ItemInput` | `Item` | `src/main/ipc/inventory.ts` | `db/items.ts` → `createItem` |
| `inventory:update` | `id: number, input: ItemInput` | `Item` | `src/main/ipc/inventory.ts` | `db/items.ts` → `updateItem` |
| `inventory:remove` | `id: number` | `void` | `src/main/ipc/inventory.ts` | `db/items.ts` → `removeItem` |
| `inventory:priceHistory` | `id: number` | `PriceRecord[]` | `src/main/ipc/inventory.ts` | `db/items.ts` → `getPriceHistory` |
| `inventory:movements` | `id: number` | `StockMovement[]` | `src/main/ipc/inventory.ts` | `db/items.ts` → `getMovements` |
| `bom:parse` | `filePath: string` | `BomParseResult` | `src/main/ipc/bom.ts` | `bom/parser.ts` → `parseBomFile` |
| `bom:check` | `lines: DemandLine[]` | `DemandCheckResult` | `src/main/ipc/bom.ts` | `bom/matcher.ts` → `analyzeDemand` + `db/items.ts` → `listItems({})` |
| `bom:candidates` | `line: DemandLine, search: string` | `MatchCandidate[]` | `src/main/ipc/bom.ts` | `bom/matcher.ts` → `searchCandidates` |
| `purchase:commit` | `lines: PurchaseLine[]` | `ImportSummary` | `src/main/ipc/purchase.ts` | `services/purchase.ts` → `commitPurchase` |
| `settings:get` | — | `AppSettings` | `src/main/ipc/settings.ts` | `db/settings.ts` → `getSettings` |
| `settings:update` | `patch: Partial<AppSettings>` | `AppSettings` | `src/main/ipc/settings.ts` | `db/settings.ts` → `updateSettings` |
| `app:info` | — | `AppInfo`（版本 / 数据库路径 / 大小 / 平台） | `src/main/ipc/app.ts` | `db/index.ts` → `getDatabasePath` |
| `app:openDataDir` | — | `void` | `src/main/ipc/app.ts` | `shell.openPath(dirname(dbPath))` |
| `window:minimize` | — | 无（`send`） | `src/main/ipc/window.ts` | 事件来源窗口 `minimize()` |
| `window:toggleMaximize` | — | 无（`send`） | `src/main/ipc/window.ts` | 已最大化则还原，否则最大化 |
| `window:close` | — | 无（`send`） | `src/main/ipc/window.ts` | 事件来源窗口 `close()` |
| `window:maximizedChanged` | — | 主进程 → 渲染层推送 `boolean` | `src/main/index.ts`（`maximize` / `unmaximize` 事件） | preload `window.onMaximizedChange` |

约定与细节：

- `purchase:commit` 在注册前先 `ipcMain.removeHandler`，避免重复注册抛错。
- `bom:check` 每次都用 `listItems({})` 取库存全量，不做增量缓存。
- `bom:candidates` 的 `search` 为空串时退化为该行的自动候选。
- handler 抛出的错误会原样透传到渲染层，渲染层用正则剥掉 `Error invoking remote method '...': ` 前缀后展示。
- 通道值唯一性由 `tests/scaffold.test.ts` 守护。

---

## 5. BOM 字段映射

解析器不依赖列序，而是先定位表头行，再建立“规范化表头名 → 列索引”的映射（同名取首次出现）。规范化规则：去掉所有空白（含全角空格）、全角括号转半角。

**不限定立创报价单**：表头支持常见别名（如 `序号` → `No.`、`封装` → `Footprint`、`值/需求参数` → `Value`、`数量/需求数量` → `Quantity`、`位号` → `Designator`、`名称` → `商品名称`、`供应商编号` → `Supplier Part` / `商品编号` 等），只要前 40 行内命中 ≥ 3 个已知字段，且存在有效数量（`Quantity > 0`），即可解析出需求行。

### 5.1 原始需求区（9 列）

| 中文 / 原表头 | 含义 | 在本项目中的用途 |
| --- | --- | --- |
| `No.` | 行号 / 序号 | 写入 `DemandLine.no`，仅作参考展示 |
| `原始型号` | 立创匹配前的原始型号 | 写入 `DemandLine.originalMpn`，在核对展开明细中展示并可直接编辑 |
| `原始品牌` | 立创匹配前的原始品牌 | 写入 `DemandLine.originalBrand`，在核对展开明细中展示并可直接编辑 |
| `Footprint` | 封装 | 写入 `DemandLine.footprint`；类型识别的第一线索；匹配时与库存 `package` 比较 |
| `Comment` | 原理图 Comment（常与 Value 相同） | 写入 `DemandLine.comment`，仅展示，不参与匹配 |
| `Supplier Part` | 供应商编号（立创 C 编号） | 写入 `DemandLine.supplierPart`；与库存商品编号精确相等时得 100 分 |
| `Value` | 元件值（如 `22uF`、`499R`） | 写入 `DemandLine.value`；界面显示为“需求参数”，值归一化匹配，或直接与库存型号相等（85 分） |
| `Designator` | 位号（如 `C1,C2`） | 写入 `DemandLine.designators`，仅展示，不参与匹配 |
| `Quantity` | 需求数量 | 写入 `DemandLine.quantity`（取整）；缺口计算基准 |

需求行读取原始需求区的 `备损量` 列（存在时）；该列缺失或为空时按 0 处理，**不使用购买数量推断**。核对表需求数量按“单套用量 + 备损量”展示，备损量为 0 时只显示单套用量；实际库存校验使用 `需求数量 + 备损量`。

需求行的类型识别只使用 `footprint` 与 `value`（`detectKind({ footprint, value })`）。

需求行还会读取同一行里属于订单满足区的 `匹配结果`、`商品编号`、`商品名称`，分别写入 `DemandLine.matchStatus` / `matchedSupplierCode` / `matchedName`：`matchedSupplierCode` 参与 100 分的编号匹配与 `无法匹配` 警告统计，`matchedName` 仅展示。

### 5.2 订单满足区（19 列）

| 中文 / 原表头 | 含义 | 在本项目中的用途 |
| --- | --- | --- |
| `匹配结果` | 立创给出的匹配状态：`系统匹配` / `待确认` / `无法匹配` | 写入 `matchStatus`；参与“整行采购字段是否为空”判定与警告统计；预览表按此值显示成功 / 警告 / 危险三色徽标 |
| `商品名称` | 立创商品名 | 写入 `name`；名称中提取元件值作为兜底 |
| `型号` | 商品 MPN | 写入 `mpn` |
| `品牌` | 品牌 | 写入 `brand` |
| `封装` | 封装 | 写入 `package`；采购行类型识别的第一线索 |
| `参数` | 供应商完整参数描述 | 写入 `params`；优先从这里提取元件值 |
| `目录` | 立创目录（如 `电容`、`磁珠/滤波器/EMI优化`） | 写入 `category`；类型识别第二线索、库存目录筛选 |
| `商品编号` | 立创 C 编号 | 写入 `supplierCode`（必须形如 `C` + 数字才有效）；入库唯一键与导入资格 |
| `商品链接` | 商品页链接 | 写入 `link` |
| `渠道` | 供应商渠道 | 未入库，仅用于判定行是否为空 |
| `交期` | 交期 | 未入库，仅用于判定行是否为空 |
| `MOQ` | 最小起订量 | 未入库，仅用于判定行是否为空 |
| `MPQ` | 最小包装量 | 未入库，仅用于判定行是否为空 |
| `库存` | 立创库存 | 未入库，仅用于判定行是否为空 |
| `购买数量` | 本次购买数量 | 写入 `quantity`（取整）；**直接作为入库数量** |
| `单价(RMB)` | 单价 | 写入 `unitPrice`；无法解析（如 `需询价`）时为 `null` |
| `关税税率` | 关税率 | 未入库，仅用于判定行是否为空 |
| `小计(RMB)` | 小计金额 | 写入 `subtotal` |
| `备注` | 备注 | 未入库，仅用于判定行是否为空 |

表头定位：在每张工作表的前 40 行内逐行尝试，命中 ≥ 3 个已知列名即认定为表头行；取第一张能识别出表头的工作表（跳过说明页）。找不到表头时抛错 `未识别到 BOM 表头，请确认文件包含 No./Footprint/Value/Quantity（或 序号/封装/值/数量）等列`。

报价单元信息从表头上方的单元格文本中用正则提取：`BOM配单编号`、`BOM名称`、`上传时间`、`采购套数`，加上文件名（`path.basename`）。

---

## 6. 解析与识别规则

### 6.1 元件类型识别（`src/main/bom/kinds.ts`）

优先级从高到低，**命中即返回**：

1. `Footprint` 前缀（最可靠）：
   - `LED` 开头 → `LED`
   - `C` + 数字 → `C`；`R` + 数字 → `R`；`L` + 数字 → `L`；`D` + 数字 → `D`
   - 包含 `SOD`、以 `DO-` 开头、或 `SMA` / `SMB` / `SMC` 开头 → `D`
2. 立创目录（非空即定论，未列出的目录一律 `OTHER`）：含 `电容` → `C`；含 `电阻` → `R`；匹配 `电感|线圈|变压器` → `L`；含 `光电器件` → `LED`；其余 → `OTHER`
3. 值后缀兜底（用于无封装前缀、只有 Value 的需求行）：`数字+前缀+F` → `C`；`数字+前缀+(R|Ω|OHM)` → `R`；`数字+前缀+H` → `L`

已知既有约定（非缺陷）：

- `0603` 磁珠常写成 `L0603`（对应 L3 位号），会先命中 `L` 前缀而被判为电感，与立创目录“磁珠/滤波器/EMI优化”不一致。
- `SMA-TH_...` 之类射频座也会按 `SM[ABC]` 规则归入二极管。

### 6.2 元件值归一化（`src/main/bom/values.ts`）

先把文本清洗为可比较形式：全角括号转半角、`Ω`（U+2126 / U+03A9）统一、`µ` / `μ` 统一成 `u`、去掉所有空白、去掉 `±20%` 之类容差与 `± < > ≤ ≥ =` 符号。

单位族由类型决定：`C` → `F`、`R` → `Ω`、`L` → `H`；`D` / `LED` / `OTHER` 无法归一化，返回 `null`。

前缀倍率（`PREFIX_EXPONENT`）：`p` = 1e-12、`n` = 1e-9、`u` = 1e-6、`m` = 1e-3、`k` = 1e3、`K` = 1e3、`M` = 1e6。**`m` 与 `M` 大小写敏感**，不能忽略大小写匹配。

示例（均已由测试覆盖）：

| 输入 | 归一化结果 | 说明 |
| --- | --- | --- |
| `1uF` / `1000nF` | `1e-6` F / `1e-6` F | 两者 `isSameValue` 判定相等 |
| `22uF` | `22e-6` F | |
| `499R` | `499` Ω | `R` 后缀等价于 `Ω` |
| `0R` | `0` Ω | 0 值也参与比较 |
| `500mΩ` | `0.5` Ω | `m` = 1e-3 |
| `10kΩ` / `1K` | `1e4` Ω / `1e3` Ω | 允许省略单位、只写前缀（仅电阻） |
| `1mH` / `1MH` | `1e-3` H / `1e6` H | 大小写不同结果不同 |
| `需询价` / 纯数字 `100` | `null` | 无法解析；任一方向为 `null` 时 `isSameValue` 返回 `false` |

等价判定：同一单位族且相对误差 ≤ 1e-6。`formatValue` 仅用于展示，返回去首尾空白的原文。

### 6.3 需求行与采购行

- 需求行：`Quantity` 非数字或 ≤ 0 的行直接跳过；`quantity` 向下取整。
- 采购行：19 个采购字段全空的行跳过（`匹配结果` 也计入，保证无法匹配的行能被保留并给出原因）。
- 采购行若没有有效编号：各自保留（便于逐行提示原因）；同编号行合并成一条，数量累加、`mergedCount` 累加、后续行的非空值补齐首行的空值（首个非空优先）。
- 合并后重算导入资格：`imported = supplierCode !== null && quantity > 0`；`skipReason` 为 `缺少商品编号` 或 `购买数量无效`。
- 同编号但单价不同时追加警告 `商品 Cxxxx 存在多个单价（a / b），已取首个`，条目单价取首个。
- 需求区 `匹配结果` 为 `无法匹配` 的行数 > 0 时追加警告 `有 N 行需求未能匹配到商品（无法匹配），请人工处理`。

**匹配状态的三种取值**（`系统匹配` / `待确认` / `无法匹配`）只影响展示与导入资格，不做额外业务分支：

- `系统匹配`：正常行，编号 + 数量有效即默认可导入。
- `待确认`：**不特殊剔除**。只要带合法商品编号与购买数量就同样默认为可导入（预览表给警告色徽标提示人工复核）；这类行的单价常为 `需询价`，解析为 `null`，入库时已有条目保留原单价、新条目单价为空，且不写价格记录，金额按 0 计入 `totalCost`。
- `无法匹配`：没有商品编号，`imported = false`，`skipReason = '缺少商品编号'`；需求行仍会列出（可通过手动改选库存条目来补全核对），并计入警告。

元件值提取顺序（采购行）：先看 `参数`（正则 `(容值|阻值|电感值|阻抗)：值`），再看 `商品名称`（正则 `数字+前缀+(F|Ω|R|H)`）；都没有则 `value` 为 `null`。

---

## 7. 匹配引擎（`src/main/bom/matcher.ts`）

一行需求取所有命中规则中的**最高分**作为候选分数。

| 分值 | 规则 | 常量 |
| --- | --- | --- |
| 100 | 商品编号精确相等：`Supplier Part` 或报价单已匹配的 `商品编号` 与库存 `supplierCode` 相同（去空格、忽略大小写） | `SCORE_SUPPLIER_CODE` |
| 90 | 同类型 + 值归一化相等 + 封装等价 | `SCORE_KIND_VALUE_PACKAGE` |
| 85 | 需求行 `Value` 直接等于库存 `mpn`（BOM 的 Value 列有时放型号） | `SCORE_MPN` |
| 75 | 同类型 + 值归一化相等 | `SCORE_KIND_VALUE` |
| 60 | 同类型 + 封装等价（值无法确认相等时） | `SCORE_KIND_PACKAGE` |
| 20 | 仅同类型 | `SCORE_KIND` |
| 10 | 兜底：`OTHER` 行未命中任何规则；关键字检索命中的手动候选 | `SCORE_FALLBACK` |
| 0 | 未命中，不入候选 | — |

- **自动选中阈值 75**（`AUTO_SELECT_SCORE`）：候选首项分数 ≥ 75 才自动选中，否则该行进入 `missing`。
- 封装等价：去空格转大写后相等，或一方包含另一方且长度差 ≤ 4（`PACKAGE_LENGTH_TOLERANCE`），用于吸收 `0603` / `C0603` / `0603-2P` 之类写法差异。
- 候选上限：自动候选 8 条（`CANDIDATE_LIMIT`），关键字检索 20 条；排序为分数降序，同分按库存条目 `updatedAt` 降序。
- 取值池：`OTHER` 行取库存全集；其余行按“同类型 ∪ 编号命中 ∪ 型号命中”取并集（编号与型号命中不受类型限制，避免类型识别偏差导致漏配）。

**状态口径**（`LineStatus`）：

| 状态 | 判定 | 缺口 |
| --- | --- | --- |
| `sufficient` | 已选中且 `需求数量 ≤ 库存数量` | 0 |
| `insufficient` | 已选中且 `需求数量 > 库存数量` | 需求数量 − 库存数量 |
| `missing` | 没有分数 ≥ 75 的候选 | 全部需求数量 |
| `ignored` | 用户在界面上忽略该行 | 0（不计入总缺口） |

主进程 `analyzeDemand` 不产生 `ignored`（恒为 0），忽略由渲染层 `features/check/recompute.ts` 本地标记；两处判定口径保持一致：`applySelection` 无选中 → `missing`，库存 ≥ 需求 → `sufficient`，否则 `insufficient`。`summarize` 统计各状态条数，`totalShortage` 只累加非忽略行。

---

## 8. 入库语义（`src/main/services/purchase.ts`）

只消费已解析好的 `PurchaseLine`，不依赖解析器。

准入条件（不满足则计入 `skipped`）：`imported === true`、`quantity > 0`，且商品编号与商品名称至少填了一个（无编号时按“名称 + 封装”归并）。

写库规则：

1. 同一次导入内先按商品编号合并：数量累加、字段首个非空优先、不同单价各自保留成多条价格记录。
2. 已存在条目（按 `supplier_code` 查）：
   - `quantity = 原有数量 + 本次数量`（**累加，不覆盖**）
   - `unit_price` 取本次首个单价；本次无单价则保留原 `unit_price`
   - 文本字段只补空，不覆盖已有非空值（`pickText`）
   - 写一条库存流水：`delta = +本次数量`、`reason = 'bom_import'`、`note = '采购单导入'`
   - 每个不同单价各写一条价格记录：`source = 'bom_import'`、`quantity = 本次合并数量`
3. 新条目：名称缺失时用商品编号兜底（满足 `name NOT NULL`），`note` 写 `NULL`，其余同上。
4. 整个导入过程包在一个事务里，中途出错全部回滚。
5. 返回 `ImportSummary`：`created` / `updated` / `skipped` / `totalQuantity` / `totalCost`；`totalCost = Σ(quantity × (unitPrice ?? 0))`，结果四舍五入到 2 位小数。

其他写入语义（`src/main/db/items.ts`）：

- 手动新增：`quantity > 0` 时写流水 `manual_add` / `手动新增`；`unitPrice` 非空时写价格记录 `source = 'manual'`（同时生成可出库批次）。
- 手动编辑：`delta !== 0` 时写流水 `manual_adjust` / `手动编辑`；数量减少时按最便宜批次优先扣减并把明细追加到备注；单价变化且与最近一条价格记录不同时才追加价格记录（避免重复，`remaining = 0`，不形成可出库批次）。
- 快捷出库：同样按 `unit_price ASC, id ASC` 扣减批次，流水备注形如 `手动出库（0.1×1、0.2×1）`；入库带单价时该批次 `remaining = 本次入库数量`。
- 删除条目：直接 `DELETE FROM items`，价格记录与流水由外键级联删除；条目不存在时静默返回。

**购买数量直接入库**：报价单里的 `购买数量` 已经是本次实际采购量，入库时不再乘以“采购套数”。`meta.purchaseSets`（采购套数）只在导入预览与核对页头部展示，不参与任何计算。

价格历史的“最新”标注：查询按 `purchased_at DESC, id DESC`，详情抽屉取首条单价作为最新价，并在按单价聚合的列表里给该单价打 `最新` 徽标。

---

## 9. 主题与 i18n

### 9.1 主题令牌（`src/renderer/src/styles/index.css`）

`data-theme` 挂在 `<html>` 上，由 `AppContext` 里的 effect 写入：`system` 时读 `matchMedia('(prefers-color-scheme: dark)')` 并监听变化，其余直接使用设置值。`:root` 默认即深色，`[data-theme='light']` 覆盖。

令牌清单（全部通过 Tailwind 任意值引用，如 `bg-[var(--bg-elevated)]`）：

| 令牌 | 用途 |
| --- | --- |
| `--bg` | 页面背景 |
| `--bg-elevated` | 卡片 / 表格 / 弹层背景 |
| `--bg-subtle` | 次级填充（标签、输入框内嵌块） |
| `--border` / `--border-strong` | 边框 / 强调边框（滚动条滑块） |
| `--text` / `--text-muted` / `--text-faint` | 主文本 / 次文本 / 弱化文本 |
| `--accent` / `--accent-hover` / `--accent-soft` | 主色 / 悬停 / 半透明底 |
| `--success` / `--success-soft` | 成功 / 充足状态 |
| `--warning` / `--warning-soft` | 警告 / 待确认状态 |
| `--danger` / `--danger-strong` / `--danger-soft` | 危险 / 删除 / 不足与缺失状态 |
| `--shadow` | 弹层阴影 |

新增颜色时两套主题都要补齐同名令牌，否则切换主题会露出未定义变量。主题切换只过渡 `background-color` / `color` / `border-color`（120ms），并在 `prefers-reduced-motion` 下关闭。

### 9.2 i18n 约定（`src/renderer/src/lib/i18n.ts`）

- 五个命名空间：`common`、`inventory`、`importBom`、`check`、`settings`，每种语言一个目录（`locales/zh-CN`、`locales/en-US`），每个命名空间一个文件，默认导出 `Record<string, string>`。
- 键解析：`t('inventory.title')`——第一个点号前若是已注册命名空间，则在该词典里查剩余部分；否则整串在 `common` 里查（如 `t('nav.inventory')`、`t('value.kind.C')`）。
- 回落顺序：当前语言 → `zh-CN` → 原样返回 key。
- 插值：`t('x.y', { count: 3 })` 会把模板里的 `{count}` 替换为实际值。
- 命名空间集合以 `zh-CN` 为准（`NAMESPACES = new Set(Object.keys(zhCN))`），**双语词典的键必须保持一致**。

新增一种语言的步骤：

1. 在 `src/renderer/src/locales/<lang>/` 下新建 `common.ts`、`inventory.ts`、`importBom.ts`、`check.ts`、`settings.ts`，键与 `zh-CN` 完全对齐。
2. 在 `src/renderer/src/lib/i18n.ts` 里 import 这五个文件，加入新的 `Dictionary` 并注册到 `DICTIONARIES`。
3. 在 `src/shared/types.ts` 的 `Language` 联合类型里加入新语言代码。
4. 在 `src/main/db/settings.ts` 的 `LANGUAGES` 合法值数组里加入同一代码（否则持久化时会被收敛回默认值）。
5. 在 `src/renderer/src/pages/SettingsPage.tsx` 的 `languageOptions` 中加入下拉选项，并补齐该语言下 `language.*` 的显示名称。
6. 与该语言无关的文案（如窗口按钮、状态标签）要检查是否漏了 namespace 前缀。

---

## 10. macOS 预留说明

平台差异集中在主进程，渲染层不含任何 Windows 专属 API（无注册表、无盘符硬编码、无 `win32` 分支）：

| 差异点 | 处理位置 | 现状 |
| --- | --- | --- |
| 窗口标题栏 | `src/main/index.ts` | `process.platform === 'darwin'` 时加 `titleBarStyle: 'hiddenInset'`，为交通灯按钮留出内凹区域；窗口仍为 `frame: false` 自绘 |
| 最大化状态推送 | `src/main/index.ts` | `maximize` / `unmaximize` 事件通道两边都有，渲染层不区分平台 |
| 应用生命周期 | `src/main/index.ts` | `window-all-closed` 时非 darwin 才退出；`activate` 时无窗口则重建 |
| 数据路径 | `src/main/db/index.ts` | 统一使用 `app.getPath('userData')`，macOS 上即 `~/Library/Application Support/elec-inventory/` |
| 打包目标 | `electron-builder.yml` | `mac.target = dmg`，架构 `arm64` + `x64`，`category: public.app-category.utilities` |

注意：`dmg` 必须在 macOS 主机上执行 `npm run build:mac` 才能产出，Windows 上无法交叉构建，也未配置签名与公证（`identity` 未指定，默认不签名）。

---

## 11. 开发与验证

### 11.1 命令

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | electron-vite 开发模式（主进程 / preload 改动会重启，渲染层 HMR） |
| `npm run dev:debug` | 快速调试入口：使用独立数据目录 `.debug/data`（初始为空，不导入样例数据，不污染正式库存），启动时自动打开 DevTools；`F12` / `Ctrl+Shift+I` 切换。加 `-- --reset` 可清空调试数据后重启 |
| `npm run build` | 编译到 `out/`（main / preload / renderer 三段） |
| `npm run typecheck` | `tsc --noEmit` 分别检查 `tsconfig.node.json` 与 `tsconfig.web.json` |
| `npm test` | `vitest run`，运行 `tests/` 下全部用例 |
| `npm run smoke` | `electron scripts/smoke-electron.cjs`：不创建窗口，验证 better-sqlite3 在 Electron ABI 下可读写、xlsx 能解析 `Reference_doc/BOM参考示例/BOM报价单.xls` 并定位关键表头列 |
| `npm run build:win` | `electron-vite build` + `electron-builder --win`，产物在 `release/` |
| `npm run build:mac` | 同上，目标 dmg（需 macOS 主机） |
| `scripts\quick-debug.cmd` | 双击可用的调试入口：内部调用 `npm run dev:debug`，`--reset` 先清空 `.debug/` |
| `scripts\quick-package.cmd` | 双击可用的打包入口：默认设置 npmmirror 镜像并执行 `--publish never`；`--clean` 先删 `release/`，`--official` 使用官方源 |

两个 `.cmd` 为纯 ASCII 输出：Windows 批处理在 UTF-8 中文下会被 cmd 解析器截断（实测会出现命令被吞字符），因此提示信息使用英文，中文说明以本表为准。

`postinstall` 执行 `electron-builder install-app-deps`，失败时打印说明并继续：better-sqlite3 13 自带 N-API 预编译二进制，与 Electron ABI 无关，因此 `electron-builder.yml` 中 `npmRebuild: false` 且不需要 MSVC 工具链。

### 11.2 测试覆盖

| 文件 | 覆盖内容 |
| --- | --- |
| `tests/bom.test.ts` | 用真实样例报价单验证：报价单元信息、需求行 / 采购行数量、典型行字段（如 C29277 电容）、`SOD` 封装识别、`需询价` 单价为 `null`、待确认行数量、`无法匹配` 警告；元件值归一化（含 `1uF` = `1000nF`）；元件类型识别三层优先级 |
| `tests/matcher.test.ts` | 候选打分（100 / 90 / 85 / 75 / 60 / 20 / 10）、`1uF` 命中 `1000nF`、不同类型不互配、候选排序与截断、自动选中阈值 75、缺口与状态统计、关键字检索 |
| `tests/db.test.ts` | 条目新增（含流水与价格副作用）、校验与唯一编号冲突、搜索 / 筛选 / 排序、更新时的 delta 流水与价格记录去重、删除级联、统计概要（含空目录合并到“其它”）、设置默认值与非法枚举回落、采购入库（新建 + 更新混合、只补空、同编号合并与多档价格、无有效行不写入）、v2→v3 迁移 |
| `tests/recompute.test.ts` | BOM 核对本地重算：实际需求 = 需求数量 + 备损量、同一库存条目的多行顺序分配与缺口、忽略行不占库存、封装等价判断 |
| `tests/scaffold.test.ts` | IPC 通道字符串与唯一性、共享类型结构 |

### 11.3 打包配置要点（`electron-builder.yml`）

- `appId: com.bi4aub.elec-inventory`、`productName: Elec Inventory`
- `directories.output: release`、`directories.buildResources: build`
- `files: out/**、package.json`
- `npmRebuild: false`（原因见文件内中文注释：N-API 预编译二进制，无需 node-gyp）
- `artifactName`：macOS 等平台用 `Elec-Inventory-${version}-${os}-${arch}-Installer.${ext}`；Windows 用 `win.artifactName: Elec-Inventory-${env.BUILD_VERSION}-${os}-${arch}-Installer.${ext}`，由 `scripts/package-win.mjs` 读取 `package.json` 的 `buildVersion` 注入 `BUILD_VERSION`（支持 `0.1.1hotfix1` 这类后缀），安装包与 `latest.yml` 的 url 完全一致
  - 以 0.1.1 hotfix1 为例，产物为 `release/Elec-Inventory-0.1.1hotfix1-win-x64-Installer.exe`、同名 `.blockmap` 与 `latest.yml`；上传 GitHub Releases 时保持该文件名不变
  - 应用自身版本（`package.json.version`、`latest.yml.version`）仍为 `0.1.1`，文件名里的 hotfix 后缀只用于区分构建；若 0.1.1 已经发布过，hotfix 需要升到 0.1.2 才能被自动更新识别
  - 旧版本残留的文件不再使用，打包前可直接清空 `release/`
- Windows：`nsis` 目标、`x64`；`oneClick: false`、`allowToChangeInstallationDirectory: true`
- 卸载：`nsis.include: uninstaller.nsh`（路径相对 `buildResources`，实际文件是 `build/uninstaller.nsh`）+ `deleteAppDataOnUninstall: true`
  - `build/uninstaller.nsh` 定义 `customUnInit` 宏；electron-builder 把该宏插入 `un.onInit`，因此卸载程序一启动（双击或控制面板调用）就先弹确认框，再进入标准卸载页面
  - 交互卸载：MessageBox 声明将删除库存条目、价格历史、库存流水、主题/语言设置；选择"否"直接 `Quit`（程序与数据都不动），选择"是"继续标准卸载流程
  - 静默卸载（`/S`，例如 `QuietUninstallString` 或自动化脚本）：跳过确认框，直接清理
  - 数据清理：由 `deleteAppDataOnUninstall: true` 完成，实测会删除 `$APPDATA\elec-inventory`（数据库、缓存与设置）
  - 控制面板注册：electron-builder 在安装时写入 `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\<hash>`，`DisplayName` 形如 `Elec Inventory 0.1.0`，`UninstallString` 指向 `$INSTDIR\Uninstall Elec Inventory.exe /currentuser`；开始菜单卸载快捷方式走同一个 exe
- macOS：`dmg` 目标、`arm64` + `x64`

环境注意事项（实测）：

- 当前未配置应用图标（`build/` 下无图标资源），打包时使用 Electron 默认图标并给出提示 `default Electron icon is used`；也未配置代码签名证书，签名步骤会跳过。
- 若环境变量 `CI=true`（IDE / CI 环境常见），electron-builder 会默认触发隐式发布（publish），在没有 `GH_TOKEN` 时报错 `GitHub Personal Access Token is not set`。使用 `npm run build:win` 或 `node scripts/package-win.mjs` 会自动追加 `--publish never`。
- 下载 Electron / NSIS 等二进制若遇到 `unable to verify the first certificate`，通常是链路上的 TLS 代理导致：可设置国内镜像（`ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/`、`ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/`），并用 `node --use-system-ca node_modules/electron-builder/cli.js --win` 走系统证书库。

---

## 12. 已知限制与非目标

当前版本（0.1.0）的明确边界，属于设计取舍而非待修 bug：

- **不做芯片 / IC 的器件族识别**：`OTHER` 类只靠商品编号、型号相等或兜底分参与匹配，不会按型号族（如 `LM358` 系列）推断。
- **BOM 核对结果不持久化**：核对结果只存在 `CheckPage` 的组件状态里，切换文件或刷新即丢失；数据库中没有核对结果表。
- **仅支持立创商城报价单格式**：其他供应商或自定义 BOM 模板无法解析（表头识别依赖固定的中文列名集合）。
- **导入预览不预判新建 / 累加**：库存里是否已有该商品只有主进程知道，界面只展示解析器给出的 `skipReason`，实际是新建还是累加在提交后才在 `ImportSummary` 里体现。
- **类型识别的两处既有约定**：`L0603` 磁珠判为电感、`SMA-TH_*` 射频座判为二极管（见 6.1）。
- **价格取首个而非加权**：同编号多档单价时条目单价取首个，价格历史里各自保留。
- **无云同步、无低库存告警、无条码扫描、无多仓库**：均未实现，也不在本版本目标内。

---

## 13. 关键术语表

| 中文 | 英文 / 原文 | 说明 |
| --- | --- | --- |
| 封装 | Footprint | 原理图 / PCB 上的元件封装标识，如 `0603`、`SOD-123`；BOM 需求区的列名即 `Footprint` |
| 元件值 | Value | BOM 需求区的 `Value` 列，如 `22uF`、`499R`；库存条目同名同义字段用于匹配 |
| 位号 | Designator | PCB 上的元件编号，如 `C1,C2`、`R10`；仅展示 |
| 供应商编号 | Supplier Part | BOM 需求区的列名，内容为立创商品编号（`C` + 数字） |
| 注释 | Comment | BOM 需求区的 `Comment` 列，常与 Value 相同；仅展示 |
| 序号 | No. | BOM 需求区的行号列；仅展示 |
| 数量 | Quantity | 需求数量（需求区）或购买数量（订单满足区），解析时向下取整 |
| 购买数量 | Purchased Quantity | 订单满足区的 `购买数量` 列，**入库数量直接取该值，不再乘采购套数** |
| 目录 | Category | 立创的商品分类，如 `电容`、`电阻`、`磁珠/滤波器/EMI优化`；用于类型识别与库存筛选 |
| 封装（库存字段） | Package | 库存条目里的封装字段，与需求行 `Footprint` 比较 |
| 商品编号 | Supplier Code | 立创 `C` 编号（如 `C29277`），**组件编号以立创商城 `C` 开头**，是库存条目的业务唯一键 |
| 型号 | MPN（Manufacturer Part Number） | 厂商型号；`Value` 列有时直接放型号，此时按 85 分命中 |
| 参数 | Parameters | 供应商的完整参数描述，如 `容值：22uF 精度：±20%`；用于提取元件值 |
| 系统匹配 | Matched by system | `匹配结果` 的原值之一，表示立创已正常匹配（另两个值为 `待确认`、`无法匹配`） |
| 待确认 | To be confirmed | `匹配结果` 为 `待确认` 的行，报价单里需要人工复核 |
| 无法匹配 | Unmatched | `匹配结果` 为 `无法匹配` 的行，缺少有效商品编号；有商品名称时仍可导入（按名称 + 封装归并），否则跳过 |
| 充足 | Sufficient | 已选中库存条目且库存 ≥ 需求数量 |
| 不足 | Insufficient | 已选中库存条目但库存 < 需求数量，缺口 = 需求 − 库存 |
| 缺失 | Missing | 没有分数 ≥ 75 的候选，缺口 = 全部需求数量 |
| 忽略 | Ignored | 用户主动忽略该需求行，缺口按 0 计 |
| 价格历史 | Price history | `price_history` 表，按单价记录每次采购 / 手动录入的价格，最新的在前 |
| 价格批次 | Price lot | `price_history` 的一行及其 `remaining`；出库按单价从低到高消耗 |
| 单套用量 | Qty per set | 需求行的 `Quantity ÷ 采购套数`，核对表按“单套用量+备损量”展示 |
| 备损量 | Spare quantity | 报价单原始需求区的 `备损量` 列；列缺失或为空时按 0 处理，不计入“购买数量 − 需求数量”的推断 |
| 人工匹配 | Manual match | 用户主动确认当前选中库存条目的标记；库存充足性仍按正常规则计算 |
| 其它 | Other | 目录与类型都识别失败时的兜底分类；历史空目录/空类型在统计与筛选中合并到“其它” |
| 库存流水 | Stock movements | `stock_movements` 表，记录每次库存变动（`bom_import` / `manual_add` / `manual_adjust`） |
| 采购套数 | Purchase sets | 报价单头部的 `采购套数`；**仅展示**，不参与入库数量计算 |
| 最小起订量 | MOQ（Minimum Order Quantity） | 报价单列，当前未入库 |
| 最小包装量 | MPQ（Minimum Package Quantity） | 报价单列，当前未入库 |
| 表头行 | Header row | 含列名的那一行，在前 40 行内搜索，命中 ≥ 3 个已知列名即认定 |
| 迁移版本 | Schema version | `schema_meta` 表中 `key = 'schema_version'` 的整数值，`MIGRATIONS` 下标 + 1 |

## 14. 增量说明（目录/类型、库存调整、批次出库、BOM 核对增强）

- 目录与类型：`items.category` = 立创大类（目录），`items.subcategory` = 立创小类（类型）。`src/shared/catalog.ts` 由 `Reference_doc/分类/大类.txt`、`小类.txt` 生成（56 个大类、约 3000 个小类）；`Reference_doc/` 不入库，生成文件随源码提交。
- 类型推断：`src/main/bom/subcategory.ts` 的 `inferSubcategory` 按目录分组匹配商品名称/参数/封装关键字（如 0805 + 容值 → 贴片电容(MLCC)，压差 → 线性稳压器(LDO)），无法判断时留空，用户可在编辑表单手工选择。
- 数据库迁移 v2：`MIGRATIONS[1]` 为 `items` 补 `subcategory` 列；采购入库时写入，已有条目只补空。
- 快捷调整库存：`adjustStock(id, { mode: 'delta'|'set', value, unitPrice?, note? })`；delta 为正入库、为负出库，set 直接设为目标值；写 `manual_adjust` 流水，带单价时追加 `manual` 价格记录并更新条目单价；IPC 通道 `inventory:adjust`。
- BOM 匹配优先级：候选按分数降序，同分时同目录优先、再同类型优先；存在同目录候选时不使用其他目录条目（商品编号精确命中始终保留）；`OTHER` 行缺少目录线索时不返回 10 分兜底候选，避免无关器件混入。
- 取消匹配：核对页把 `selectedItemId` 置空并按“缺失”重算，候选保留可再次选择。
- 自动更新：`src/main/update.ts` 使用 `electron-updater`，`electron-builder.yml` 的 `publish` 指向 GitHub `ziyansh/Elec_Inventory`；仅打包版生效，启动 15 秒后静默检查，设置页可手动检查/下载/安装（`autoDownload = false`）。发布更新需在 GitHub Releases 上传安装包、`latest.yml` 与 `.blockmap`，版本号递增后客户端才能发现新版本。
- 采购导入：允许没有商品编号（C 编码）但填写了名称的行；有编号按编号归并，无编号按“名称 + 封装”归并。主进程在解析后调用 `annotatePurchaseActions`，为每行标注执行状态 `create`（新增器件）/ `update`（增加器件）/ `skip`（无法匹配），预览表按此显示并禁用无法导入的行。
- 设置页“关于”提供 GitHub 仓库入口（外链交给系统浏览器打开）。
- 数据库迁移 v3：`MIGRATIONS[2]` 为 `price_history` 补 `remaining` 列；旧记录无法还原已消耗量，按当时进货数量初始化。
- 最便宜批次优先出库：`consumeLots(itemId, amount)` 按 `unit_price ASC, id ASC` 扣减各批次 `remaining`，快捷出库与手动编辑减少数量共用此规则；流水备注追加扣减明细（如 `0.1×1、0.2×1`）。同一次采购导入存在多个单价时，只有首个单价批次形成可出库剩余，其余仅作价格记录。
- 分类展示与兜底：库存名称前徽标显示 `subcategory || category || '其它'`；`OTHER_CATEGORY` 定义在 `src/shared/constants.ts`。目录与类型都识别失败时，采购导入与手动新增均写入“其它”；`getStats()` 把历史空目录/空类型合并到“其它”，筛选“其它”时同时命中空值。
- 可搜索下拉：`components/ui/Combobox.tsx` 用于目录/类型选择，打开时清空搜索词并聚焦输入框，空词展示全部，关闭未选择时恢复原状态；同时通过 `color-scheme` 与 `option` 配色修复深色主题下拉白底浅字。
- BOM 核对列与数量：列名调整为编号 / 需求封装 / 需求参数 / 需求数量 / 位号 / 匹配条目 / 库存 / 状态 / 缺口；需求数量显示 `单套用量+备损量`，实际需求为两者之和。
- 合计库存分配：`features/check/recompute.ts` 的 `reallocate()` 按行顺序扣减共享同一库存条目的需求，靠后的行如实显示分配后的缺口；每次改选、忽略、编辑需求或人工匹配后都会重新分配。
- 人工匹配：点击“人工匹配”只给当前选中行打上 `manualMatched` 标记，状态徽标显示“人工匹配”，库存充足性与缺口仍按正常规则计算。
- 封装校验：匹配条目与需求封装不同时显示“封装不符”（比较口径与 `matcher.ts` 的 `isSamePackage` 一致）。
- 需求明细编辑：展开行内的原型号、原品牌、原封装、需求参数、原C编码、单套用量、备损量支持双击文字或点击小图标编辑；修改封装/需求参数/C 编码会重新调用主进程 `bom.check` 重算类型与候选，再统一分配库存。
- 库存详情：核对展开行提供“查看库存详情”，复用 `ItemDetailDrawer` 的只读模式（`readOnly` 隐藏调整/编辑/删除）；候选条目灰字补充品牌，折叠的匹配条目补充型号。
- 复制：采购导入预览表与 BOM 核对表容器加 `selectable`，恢复文本选中能力。

### 14.1 v0.1.1 hotfix1

- 目录颜色：`components/ui/CategoryBadge.tsx` 按目录名做稳定哈希生成色相，名称前徽标与筛选面板圆点共用同一颜色；“其它”目录保持中性灰。
- 可搜索下拉新增入口：搜索无结果时展示分割线与“新增 {input}”按钮，目录/类型可创建自定义值（`Combobox.onCreate`）。
- 备损量口径修正：只读取报价单 `备损量` 列，缺失或为空按 0；需求数量显示为 `单套用量+备损量`，备损量为 0 时省略 `+0`。
- 人工匹配：`reallocate()` 对 `manualMatched` 行直接返回充足、缺口 0，且不占用库存；封装不符提示与顶部缺口告警随之消失。
- 匹配条目展示：C 编码与型号放在同一行，用间距分隔，不再各占一行。
- 通用 BOM：表头支持常见别名（序号/封装/值/数量/位号/名称/品牌/供应商编号等），只要命中 ≥ 3 个已知字段且有有效数量，即使不是立创商城报价单也能解析；错误提示改为“未识别到 BOM 表头，请确认文件包含 No./Footprint/Value/Quantity（或 序号/封装/值/数量）等列”。
- 打包版本：新增 `package.json.buildVersion`（本次为 `0.1.1hotfix1`），`scripts/package-win.mjs` 注入 `BUILD_VERSION`，使安装包文件名带上 hotfix 后缀。
