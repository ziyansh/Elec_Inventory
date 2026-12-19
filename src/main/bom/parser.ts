// 立创商城 BOM 报价单解析：读取 .xls/.xlsx，按表头字段名取值（不写死列号），
// 输出原始需求行与订单满足行，供后续需求核对（Task 4）与采购入库使用。
import path from 'node:path'
import * as XLSX from 'xlsx'
import type { BomMeta, BomParseResult, DemandLine, PurchaseLine } from '../../shared/types'
import { OTHER_CATEGORY } from '../../shared/constants'
import { inferSubcategory } from './subcategory'
import { detectKind } from './kinds'

// 已知表头名（规范化后用于定位表头行与建立“字段名 → 列索引”映射）
const HEADER_NAMES = [
  '原始型号',
  '原始品牌',
  'Footprint',
  'Comment',
  'Supplier Part',
  'No.',
  'Quantity',
  'Designator',
  'Value',
  '备损量',
  '匹配结果',
  '商品名称',
  '型号',
  '品牌',
  '封装',
  '参数',
  '目录',
  '商品编号',
  '商品链接',
  '渠道',
  '交期',
  'MOQ',
  'MPQ',
  '库存',
  '购买数量',
  '单价(RMB)',
  '关税税率',
  '小计(RMB)',
  '备注'
]

/**
 * 表头别名：不要求文件来自立创商城，只要列名能对应到这些字段即可解析。
 * 取值时先找规范名，再按别名顺序回退；LCSC 报价单里同名的 Footprint / 封装 仍各自精确命中。
 */
const HEADER_ALIASES: Record<string, string[]> = {
  'No.': ['序号', '编号', '行号', 'No'],
  Footprint: ['封装', '需求封装', 'Package', 'Footprint(封装)'],
  Comment: ['注释', '说明', '备注'],
  'Supplier Part': ['供应商编号', '商品编号', 'C编码', 'LCSC Part'],
  Value: ['值', '需求值', '需求参数', '参数值'],
  Quantity: ['数量', '需求数量', '用量'],
  Designator: ['位号', '器件位号'],
  原始型号: ['原型号', '原始MPN'],
  原始品牌: ['原品牌'],
  备损量: ['备损', '备损数量'],
  '匹配结果': ['匹配状态'],
  商品名称: ['名称', '商品名', '物料名称', '器件名称'],
  型号: ['MPN', 'Manufacturer Part Number', '厂商型号'],
  品牌: ['厂商', '制造商', 'Brand', 'Manufacturer'],
  封装: ['Package', 'Footprint'],
  参数: ['规格', '规格参数', '参数描述', '描述'],
  目录: ['分类', '类别', 'Category'],
  商品编号: ['供应商编号', 'C编码', 'LCSC Part', 'Supplier Part'],
  商品链接: ['链接', 'URL', '商品URL'],
  购买数量: ['采购数量', '购买量', '采购量'],
  '单价(RMB)': ['单价', '价格', 'Unit Price'],
  '小计(RMB)': ['小计', '金额', 'Subtotal']
}

/** 表头行搜索范围（工作表前 N 行） */
const HEADER_SEARCH_ROWS = 40
/** 命中多少个已知表头才认定为表头行 */
const MIN_HEADER_HITS = 3

/**
 * 采购区字段：用于判断一行是否“整行采购字段全空”。
 * “匹配结果”也计入——无法匹配的行必须保留下来，才能给出跳过原因提示。
 */
const PURCHASE_FIELDS = [
  '匹配结果',
  '商品名称',
  '型号',
  '品牌',
  '封装',
  '参数',
  '目录',
  '商品编号',
  '商品链接',
  '渠道',
  '交期',
  'MOQ',
  'MPQ',
  '库存',
  '购买数量',
  '单价(RMB)',
  '关税税率',
  '小计(RMB)',
  '备注'
]

// 参数列里的值：如 “容值：22uF”“阻值：499Ω”
const PARAM_VALUE_RE = /(容值|阻值|电感值|阻抗)\s*[：:]\s*([^\s，,；]+)/
// 商品名称里的值：如 “22uF ±20% 10V” → 22uF，“厚膜电阻 5.1kΩ ±5%” → 5.1kΩ
// 用 (?![A-Za-z]) 代替 \b：Ω、µ 不是 \w 字符，\b 在此类文本中不成立
const NAME_VALUE_RE = /(\d+(?:\.\d+)?\s*(?:p|n|u|µ|μ|m|k|K|M)?\s*(?:F|Ω|R|H))(?![A-Za-z])/

/** 表头规范化：去空白/换行、全角括号转半角 */
function normalizeHeader(text: string): string {
  return text.replace(/[\s\u3000]+/g, '').replace(/（/g, '(').replace(/）/g, ')')
}

const KNOWN_HEADERS = new Set(
  [
    ...HEADER_NAMES,
    ...Object.values(HEADER_ALIASES).flat()
  ].map(normalizeHeader)
)

/** 单元格转文本（去首尾空白），空值返回空串 */
function toText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

/** 单元格转可空文本 */
function toNullableText(value: unknown): string | null {
  const text = toText(value)
  return text === '' ? null : text
}

/** 单元格转数字；无法解析（如“需询价”）返回 null */
function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const text = toText(value).replace(/[,\s￥$]/g, '')
  if (text === '') return null
  const num = Number(text)
  return Number.isFinite(num) ? num : null
}

/** 商品编号规范化：去空格转大写，必须形如 C123 才有效 */
function normalizeSupplierCode(value: unknown): string | null {
  const text = toText(value).replace(/\s+/g, '').toUpperCase()
  return /^C\d+$/.test(text) ? text : null
}

/** 建立“规范化表头 → 列索引”映射，同名取首次出现 */
function buildHeaderMap(row: unknown[]): Map<string, number> {
  const map = new Map<string, number>()
  row.forEach((cell, index) => {
    const key = normalizeHeader(toText(cell))
    if (!key || !KNOWN_HEADERS.has(key)) return
    if (!map.has(key)) map.set(key, index)
  })
  return map
}

/** 在前 N 行内定位表头行 */
function locateHeader(rows: unknown[][]): { rowIndex: number; map: Map<string, number> } | null {
  const limit = Math.min(rows.length, HEADER_SEARCH_ROWS)
  for (let r = 0; r < limit; r++) {
    const map = buildHeaderMap(rows[r] ?? [])
    if (map.size >= MIN_HEADER_HITS) return { rowIndex: r, map }
  }
  return null
}

/** 按字段名取值：规范名优先，找不到时按别名回退 */
function pick(row: unknown[], map: Map<string, number>, name: string): unknown {
  const candidates = [name, ...(HEADER_ALIASES[name] ?? [])]
  for (const candidate of candidates) {
    const index = map.get(normalizeHeader(candidate))
    if (index !== undefined) return row[index] ?? null
  }
  return null
}

/** 从表头上方的单元格文本中提取报价单元信息 */
function extractMeta(rows: unknown[][], headerRow: number, filePath: string): BomMeta {
  const texts: string[] = []
  for (let r = 0; r < headerRow; r++) {
    for (const cell of rows[r] ?? []) {
      const text = toText(cell)
      if (text) texts.push(text)
    }
  }
  const find = (pattern: RegExp): string | null => {
    for (const text of texts) {
      const matched = pattern.exec(text)
      if (matched) return matched[1].trim()
    }
    return null
  }
  const sets = find(/采购套数[：:]\s*(\d+)/)
  return {
    bomNo: find(/BOM配单编号[：:]\s*([A-Za-z0-9]+)/),
    bomName: find(/BOM名称[：:]\s*(.+)/),
    uploadedAt: find(/上传时间[：:]\s*([\d\-: ]+)/),
    purchaseSets: sets === null ? null : Number.parseInt(sets, 10),
    fileName: path.basename(filePath)
  }
}

/** 提取采购行的元件值：先看参数列，再看商品名称 */
function extractValue(params: string | null, name: string | null): string | null {
  if (params) {
    const fromParams = PARAM_VALUE_RE.exec(params)
    if (fromParams) return fromParams[2].trim()
  }
  if (name) {
    const fromName = NAME_VALUE_RE.exec(name)
    if (fromName) return fromName[1].trim()
  }
  return null
}

/** 解析需求行：Quantity 非数字或 <= 0 的行跳过 */
function parseDemandLines(
  rows: unknown[][],
  headerRow: number,
  map: Map<string, number>
): DemandLine[] {
  const lines: DemandLine[] = []
  for (let r = headerRow + 1; r < rows.length; r++) {
    const row = rows[r] ?? []
    const quantity = toNumber(pick(row, map, 'Quantity'))
    if (quantity === null || quantity <= 0) continue
    const footprint = toNullableText(pick(row, map, 'Footprint'))
    const value = toNullableText(pick(row, map, 'Value'))
    // 备损量以报价单实际列为准；没有该列或未填写时按 0 处理，不做推断
    const spare = toNumber(pick(row, map, '备损量'))
    lines.push({
      rowIndex: r,
      no: toNullableText(pick(row, map, 'No.')),
      footprint,
      comment: toNullableText(pick(row, map, 'Comment')),
      value,
      supplierPart: toNullableText(pick(row, map, 'Supplier Part')),
      quantity: Math.trunc(quantity),
      spareQuantity: spare === null ? 0 : Math.max(0, Math.trunc(spare)),
      designators: toNullableText(pick(row, map, 'Designator')),
      kind: detectKind({ footprint, value }),
      matchStatus: toNullableText(pick(row, map, '匹配结果')),
      matchedSupplierCode: normalizeSupplierCode(pick(row, map, '商品编号')),
      matchedName: toNullableText(pick(row, map, '商品名称')),
      // 原始需求区的两列（部分报价单为空），用于展开明细展示与编辑
      originalMpn: toNullableText(pick(row, map, '原始型号')),
      originalBrand: toNullableText(pick(row, map, '原始品牌'))
    })
  }
  return lines
}

/** 解析采购行，并按商品编号合并同编号行 */
function parsePurchaseLines(
  rows: unknown[][],
  headerRow: number,
  map: Map<string, number>,
  warnings: string[]
): PurchaseLine[] {
  const lines: PurchaseLine[] = []
  const byCode = new Map<string, PurchaseLine>()

  for (let r = headerRow + 1; r < rows.length; r++) {
    const row = rows[r] ?? []
    const hasPurchaseData = PURCHASE_FIELDS.some((field) => toText(pick(row, map, field)) !== '')
    if (!hasPurchaseData) continue

    const supplierCode = normalizeSupplierCode(pick(row, map, '商品编号'))
    const purchased = toNumber(pick(row, map, '购买数量'))
    const name = toNullableText(pick(row, map, '商品名称'))
    const params = toNullableText(pick(row, map, '参数'))
    const category = toNullableText(pick(row, map, '目录'))
    const packageName = toNullableText(pick(row, map, '封装'))
    const value = extractValue(params, name)
    const subcategory = inferSubcategory({ category, name, params, package: packageName, value })
    const line: PurchaseLine = {
      rowIndex: r,
      supplierCode,
      name,
      mpn: toNullableText(pick(row, map, '型号')),
      brand: toNullableText(pick(row, map, '品牌')),
      package: packageName,
      value,
      params,
      // 目录与类型都识别失败时统一归入“其它”
      category: category ?? (subcategory === null ? OTHER_CATEGORY : null),
      subcategory,
      link: toNullableText(pick(row, map, '商品链接')),
      quantity: purchased === null ? 0 : Math.trunc(purchased),
      unitPrice: toNumber(pick(row, map, '单价(RMB)')),
      subtotal: toNumber(pick(row, map, '小计(RMB)')),
      kind: detectKind({
        footprint: toNullableText(pick(row, map, 'Footprint')),
        value,
        category,
        name
      }),
      matchStatus: toNullableText(pick(row, map, '匹配结果')),
      imported: false,
      skipReason: null,
      mergedCount: 1
    }

    // 无编号的行各自保留（便于逐行提示原因）；同编号行合并成一条
    if (!supplierCode) {
      lines.push(line)
      continue
    }
    const existing = byCode.get(supplierCode)
    if (!existing) {
      byCode.set(supplierCode, line)
      lines.push(line)
      continue
    }
    existing.quantity += line.quantity
    existing.mergedCount += 1
    fillMissing(existing, line)
    if (
      existing.unitPrice !== null &&
      line.unitPrice !== null &&
      Math.abs(existing.unitPrice - line.unitPrice) > 1e-9
    ) {
      warnings.push(
        `商品 ${supplierCode} 存在多个单价（${existing.unitPrice} / ${line.unitPrice}），已取首个`
      )
    }
  }

  // 合并后重算导入状态：没有商品编号但填写了名称的行也允许导入（按名称+封装归并）
  for (const line of lines) {
    const hasName = line.name !== null && line.name.trim() !== ''
    line.imported = line.quantity > 0 && (line.supplierCode !== null || hasName)
    line.skipReason =
      line.quantity <= 0
        ? '购买数量无效'
        : line.imported
          ? null
          : '缺少商品编号与商品名称'
  }
  return lines
}

/** 合并同行时用后续行的非空值补首个行的空值（首个非空优先） */
function fillMissing(target: PurchaseLine, source: PurchaseLine): void {
  if (target.name === null) target.name = source.name
  if (target.mpn === null) target.mpn = source.mpn
  if (target.brand === null) target.brand = source.brand
  if (target.package === null) target.package = source.package
  if (target.value === null) target.value = source.value
  if (target.params === null) target.params = source.params
  if (target.category === null) target.category = source.category
  if (target.subcategory === null) target.subcategory = source.subcategory
  if (target.link === null) target.link = source.link
  if (target.unitPrice === null) target.unitPrice = source.unitPrice
  if (target.subtotal === null) target.subtotal = source.subtotal
  if (target.matchStatus === null) target.matchStatus = source.matchStatus
}

/**
 * 解析立创商城 BOM 报价单（同步读取，支持 .xls / .xlsx）。
 * 找不到表头时抛错，交由 IPC 层透出给界面。
 */
export function parseBomFile(filePath: string): BomParseResult {
  const workbook = XLSX.readFile(filePath)

  let rows: unknown[][] | null = null
  let headerRow = -1
  let headerMap: Map<string, number> | null = null
  // 取第一个能识别出表头的工作表（跳过说明页/空页）
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName]
    if (!sheet) continue
    const candidate = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      raw: true,
      defval: null,
      blankrows: true
    }) as unknown[][]
    const located = locateHeader(candidate)
    if (located) {
      rows = candidate
      headerRow = located.rowIndex
      headerMap = located.map
      break
    }
  }
  if (!rows || !headerMap) {
    throw new Error('未识别到 BOM 表头，请确认文件包含 No./Footprint/Value/Quantity（或 序号/封装/值/数量）等列')
  }

  const meta = extractMeta(rows, headerRow, filePath)
  const demandLines = parseDemandLines(rows, headerRow, headerMap)
  const warnings: string[] = []
  const purchaseLines = parsePurchaseLines(rows, headerRow, headerMap, warnings)

  // 把同行匹配结果的目录/类型带到需求行上，供核对时优先匹配同目录库存
  const purchaseByRow = new Map(purchaseLines.map((line) => [line.rowIndex, line]))
  for (const line of demandLines) {
    const matched = purchaseByRow.get(line.rowIndex)
    line.matchedCategory = matched?.category ?? null
    line.matchedSubcategory = matched?.subcategory ?? null
  }

  const unmatched = demandLines.filter((line) => line.matchStatus === '无法匹配').length
  if (unmatched > 0) {
    warnings.push(`有 ${unmatched} 行需求未能匹配到商品（无法匹配），请人工处理`)
  }

  return { meta, demandLines, purchaseLines, warnings }
}
