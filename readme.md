# Elec Inventory
[English](readme_en.md)

本地优先、完全离线的电子元器件库存与 BOM（物料清单）核对桌面工具。

技术栈：Electron 38 · React 19 · TypeScript 5 · Tailwind CSS 3 · framer-motion · better-sqlite3（SQLite + WAL）· SheetJS（xlsx）· electron-vite · electron-builder

## 功能特性

- **库存管理** —— 支持新增、编辑、删除；防抖模糊搜索覆盖名称、型号、商品编号、封装、元件值、参数与目录；可按元件类型（电容 / 电阻 / 电感 / 二极管 / 发光二极管 / 其他）与目录筛选；支持按最近更新、数量、名称三种排序；顶部实时统计条目数与总数量；详情抽屉展示价格历史与库存流水。
- **采购单导入** —— 拖入立创商城 BOM 报价单，逐行预览并勾选，只导入选中的行。同一文件内相同商品编号自动合并，多档单价全部写入价格历史，库存中已存在的条目按数量累加而不是覆盖。
- **BOM 需求核对** —— 读取同一份报价单的需求区，逐行与库存比对。候选按规则打分，高于置信阈值时自动选中，每行都可以手动改选或忽略，缺口摘要即时重算。
- **主题与语言** —— 跟随系统 / 浅色 / 深色三态主题（跟随系统时随操作系统实时切换），界面支持简体中文与英文，价格显示可开关。
- **离线本地数据** —— 全部数据存放在系统用户数据目录下的单个 SQLite 文件，无需账号、无同步、无遥测，也不依赖网络。

## BOM 文件支持

- 支持格式：立创商城 BOM 报价单，`.xls` 与 `.xlsx`。
- 列按表头**名称**识别而非列序，因此列顺序调整或多出无关列都不影响解析（表头行在每张工作表的前 40 行内搜索，至少命中 3 个已知列名才会认定）。
- **原始需求区**（`No.`、`Footprint`、`Comment`、`Supplier Part`、`Value`、`Designator`、`Quantity`、`原始型号`、`原始品牌`）用于 BOM 需求核对。
- **订单满足区**（`匹配结果`、`商品名称`、`型号`、`品牌`、`封装`、`参数`、`目录`、`商品编号`、`商品链接`、`渠道`、`交期`、`MOQ`、`MPQ`、`库存`、`购买数量`、`单价(RMB)`、`关税税率`、`小计(RMB)`、`备注`）用于采购入库。
- 立创未能匹配的行（`匹配结果` 为 `无法匹配`）不会被导入，并会给出警告提示；对应的需求行仍会列出，便于人工处理。
- 只有带合法商品编号（`C` 开头加数字）且购买数量大于 0 的采购行才可导入，否则保留在预览中并标注跳过原因。

## 快速开始

环境要求：Node.js 22 或更高版本、npm。

```bash
npm install
npm run dev
```

如果 Electron 二进制下载缓慢或被阻断，先切换镜像再安装：

```powershell
# Windows PowerShell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
npm install
```

```bash
# macOS / Linux
export ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
npm install
```

## 构建

```bash
npm run build:win   # Windows：NSIS 安装包（x64）
npm run build:mac   # macOS：dmg（arm64 + x64）
```

- `npm run build` 只负责把主进程 / 预加载 / 渲染层编译到 `out/`，打包需要执行 `build:*` 脚本。
- macOS 安装包**必须在 macOS 主机**上产出——`dmg` 无法从 Windows 交叉构建。
- 安装包输出到 `release/`，文件名规则为 `${productName}-${version}-${os}-${arch}.${ext}`。

## 数据位置

| 平台 | 数据库文件 |
| --- | --- |
| Windows | `%APPDATA%\elec-inventory\elec-inventory.db` |
| macOS | `~/Library/Application Support/elec-inventory/elec-inventory.db` |

设置页会展示该路径与当前文件大小，可直接打开所在目录做备份。

## 开发命令

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 以开发模式启动 electron-vite，带 HMR |
| `npm run dev:debug` | 快速调试：独立数据目录 `.debug/data`（初始为空，不导入样例数据）、自动打开 DevTools（F12 切换） |
| `npm run build` | 编译主进程 / 预加载 / 渲染层到 `out/` |
| `npm run typecheck` | 同时检查 Node 侧与 Web 侧两个 TypeScript 工程 |
| `npm test` | 运行 vitest 用例（BOM 解析、元件值归一化、类型识别、匹配引擎、数据库层） |
| `npm run smoke` | 以 Electron 主进程身份做冒烟验证：better-sqlite3 与 xlsx 读取样例报价单 |
| `npm run build:win` | 构建并打包 Windows NSIS 安装包 |
| `npm run build:mac` | 构建并打包 macOS dmg（仅限 macOS 主机） |
| `scripts\quick-debug.cmd` | 双击即可调试（等价 `npm run dev:debug`）；`--reset` 先清空调试数据 |
| `scripts\quick-package.cmd` | 双击即可打包 Windows 安装包；`--clean` 清旧产物、`--official` 改用官方源 |

## 文档

开发文档（中文）：[docs/development-guide.md](docs/development-guide.md) —— 架构、目录结构、数据模型、IPC 契约、BOM 字段映射、匹配规则与术语表。

## 许可证

Apache License 2.0，见 [LICENSE](LICENSE)。项目名称 "Elec-Inventory" 为 BI4AUB 的商标，Apache-2.0 仅授予源代码许可，不授予任何商标许可，详见 [NOTICE](NOTICE)。

# Changelog

# v0.1.1

- 库存名称前的徽标改为显示分类：优先小类（类型，如“磁珠”），缺失时用大类（目录，如“通信接口芯片”）；目录与类型都识别失败时归入“其它”。
- 目录 / 类型选择改为可搜索下拉：点击清空搜索词、输入即时过滤、空词显示全部、未选择关闭时恢复原值；同时修复深色主题下下拉列表白底浅字的问题。
- 采购导入预览与 BOM 核对表格内容支持选中复制。
- BOM 核对表列名调整为编号 / 需求封装 / 需求参数 / 需求数量 / 位号 / 匹配条目 / 库存 / 状态 / 缺口；需求数量按“单套用量+备损量”展示。
- BOM 核对支持同一库存条目的多行需求合计分配，实时反映合计数量是否超过库存；封装不一致时给出“封装不符”提示；新增“人工匹配”状态与按钮。
- BOM 展开明细可查看并直接修改原型号、原品牌、原封装、需求参数、原C编码、单套用量、备损量（双击文字或点击小图标）；新增库存详情入口，并在匹配条目中补充品牌与型号展示。
- Windows 安装包命名统一为 `Elec-Inventory-x.x.x-win-x64-Installer.exe`，`.blockmap` 与 `latest.yml` 同步使用该名称，避免自动更新地址不一致。
- v0.1.1 hotfix1：目录徽标与筛选圆点按目录生成专属颜色（“其它”保持灰色）；搜索无结果时可“新增{输入}”自定义目录/类型；备损量改为只读取报价单“备损量”列（缺失按 0，不再用购买数量推断），数量显示省略“+0”；人工匹配后直接通过检查并清除缺口/封装提示；匹配条目的 C 编码与型号合并到同一行；表头支持常见别名，非立创 BOM 只要列名可识别且有有效数量也能解析；安装包文件名支持 `0.1.1hotfix1` 这类版本后缀。

# v0.1.0

- 库存 CRUD 与目录筛选：防抖模糊搜索、目录/类型两级筛选、三种排序、统计计数，以及含价格历史与库存流水的详情抽屉。
- 目录（立创大类）→ 类型（立创小类）两级浏览：侧栏可折叠，小类由商品名称/参数/封装关键字自动推断，也可手工修改。
- 快捷调整库存：详情抽屉与列表操作列均可入库/出库/直接设为，入库时可顺带记录本次单价。
- 出库按最便宜批次优先：价格历史记录每个批次的剩余数量，出库（含手动编辑减少数量）从单价最低的批次开始扣减，流水备注写明扣减明细（如 `0.1×1、0.2×1`）。
- 采购单导入并含多档价格：无 C 编码但有名称的器件也可导入（按名称+封装归并），预览列显示执行状态（新增器件 / 增加器件 / 无法匹配）；逐行勾选、同编号合并、仅补齐空字段、每行写入价格历史与库存流水。
- BOM 需求核对：优先匹配同目录库存，按打分给出候选、逐行手动改选、取消匹配或忽略行，缺口摘要实时重算。
- 设置页提供 GitHub 仓库入口，并内置基于 GitHub Releases 的自动更新（启动静默检查 + 手动检查/下载/安装）。
- 主题三态（跟随系统 / 浅色 / 深色）与中英双语界面，价格显示可开关。
- Windows NSIS 打包（x64）已验证；macOS dmg 目标已在构建配置中预留。
- 自定义卸载程序：卸载前明确声明会删除全部本地数据（库存、价格历史、流水、设置），确认后才执行；已注册到控制面板与开始菜单的卸载入口，静默卸载（`/S`）跳过确认。
- 首个可用版本
