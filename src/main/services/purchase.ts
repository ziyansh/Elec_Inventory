import { getDatabase } from '../db'
import { OTHER_CATEGORY } from '../../shared/constants'
import type { ComponentKind, ImportSummary, PurchaseLine } from '../../shared/types'

// 采购入库服务：只消费已解析好的 PurchaseLine，不依赖 BOM 解析器。
// 同一次导入内相同商品编号（或无数值时相同名称+封装）先合并，再写入条目、流水与价格历史。

/** 合并后的入库行（同一器件汇总为一条） */
interface AggregatedLine {
  supplierCode: string | null
  kind: ComponentKind
  name: string | null
  mpn: string | null
  brand: string | null
  package: string | null
  value: string | null
  params: string | null
  category: string | null
  subcategory: string | null
  link: string | null
  quantity: number
  /** 本次涉及的不同单价（各自写一条价格记录） */
  prices: number[]
}

/** 已存在条目的必要字段（用于"仅补空"判断） */
interface ExistingRow {
  id: number
  name: string
  mpn: string | null
  brand: string | null
  package: string | null
  value: string | null
  params: string | null
  category: string | null
  subcategory: string | null
  link: string | null
  quantity: number
  unit_price: number | null
}

/** 合并字段：优先保留已有非空值，否则用新值补齐（兼容旧数据里缺失的字段） */
function pickText(
  current: string | null | undefined,
  next: string | null | undefined
): string | null {
  if (current != null && current.trim() !== '') return current
  if (next == null) return current ?? null
  const trimmed = next.trim()
  return trimmed === '' ? (current ?? null) : trimmed
}

/** 是否为空文本（null / undefined / 空白串） */
function isBlank(text: string | null | undefined): boolean {
  return text == null || text.trim() === ''
}

/**
 * 确认导入采购行。
 * 仅处理 imported === true、商品编号形如 C123、数量为正的行；其余计入 skipped。
 */
export function commitPurchase(lines: PurchaseLine[]): ImportSummary {
  const database = getDatabase()
  let skipped = 0
  let totalQuantity = 0
  let totalCost = 0

  const aggregated = new Map<string, AggregatedLine>()

  for (const line of lines) {
    const supplierCode = (line.supplierCode ?? '').trim().toUpperCase()
    const name = (line.name ?? '').trim()
    if (line.imported !== true || !(line.quantity > 0) || (supplierCode === '' && name === '')) {
      skipped += 1
      continue
    }

    totalQuantity += line.quantity
    totalCost += line.quantity * (line.unitPrice ?? 0)

    // 有编号按编号合并；无编号按“名称 + 封装”合并
    const key =
      supplierCode !== ''
        ? `code:${supplierCode}`
        : `name:${name.toLowerCase()}|${(line.package ?? '').toLowerCase()}`
    const existing = aggregated.get(key)
    if (!existing) {
      const subcategory = line.subcategory ?? null
      aggregated.set(key, {
        supplierCode: supplierCode === '' ? null : supplierCode,
        kind: line.kind,
        name: line.name,
        mpn: line.mpn,
        brand: line.brand,
        package: line.package,
        value: line.value,
        params: line.params,
        // 目录与类型都缺失时归入“其它”
        category: line.category ?? (isBlank(subcategory) ? OTHER_CATEGORY : null),
        subcategory,
        link: line.link,
        quantity: line.quantity,
        prices: line.unitPrice === null ? [] : [line.unitPrice]
      })
      continue
    }

    // 同一文件内重复商品：数量累加，字段补空，单价各自保留
    existing.quantity += line.quantity
    existing.name = pickText(existing.name, line.name)
    existing.mpn = pickText(existing.mpn, line.mpn)
    existing.brand = pickText(existing.brand, line.brand)
    existing.package = pickText(existing.package, line.package)
    existing.value = pickText(existing.value, line.value)
    existing.params = pickText(existing.params, line.params)
    existing.category = pickText(existing.category, line.category)
    existing.subcategory = pickText(existing.subcategory, line.subcategory)
    existing.link = pickText(existing.link, line.link)
    if (line.unitPrice !== null && !existing.prices.includes(line.unitPrice)) {
      existing.prices.push(line.unitPrice)
    }
  }

  const findExisting = database.prepare('SELECT * FROM items WHERE supplier_code = ?')
  // 无商品编号的行按“名称 + 封装”判定是否为同一器件
  const findExistingByName = database.prepare(
    "SELECT * FROM items WHERE lower(name) = lower(?) AND COALESCE(package, '') = COALESCE(?, '') ORDER BY id LIMIT 1"
  )
  const insertItem = database.prepare(`
    INSERT INTO items (
      supplier_code, kind, name, mpn, brand, package, value, params, category, subcategory, link,
      quantity, unit_price, note, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
  `)
  const updateItemStmt = database.prepare(`
    UPDATE items SET
      quantity = ?, unit_price = ?, name = ?, mpn = ?, brand = ?, package = ?, value = ?,
      params = ?, category = ?, subcategory = ?, link = ?, updated_at = ?
    WHERE id = ?
  `)
  const insertMovement = database.prepare(
    'INSERT INTO stock_movements (item_id, delta, reason, note, created_at) VALUES (?, ?, ?, ?, ?)'
  )
  const insertPrice = database.prepare(
    'INSERT INTO price_history (item_id, unit_price, quantity, remaining, purchased_at, source) VALUES (?, ?, ?, ?, ?, ?)'
  )

  let created = 0
  let updated = 0

  // 整个导入过程一个事务：中途出错则全部回滚，避免半成品数据
  const run = database.transaction((): void => {
    for (const entry of aggregated.values()) {
      const now = new Date().toISOString()
      // 合并后若有多个单价，条目单价取首个（与"字段取首个非空"保持一致）
      const price = entry.prices.length > 0 ? entry.prices[0] : null
      const row = (
        entry.supplierCode
          ? findExisting.get(entry.supplierCode)
          : findExistingByName.get(entry.name ?? '', entry.package ?? '')
      ) as ExistingRow | undefined

      if (row) {
        updateItemStmt.run(
          row.quantity + entry.quantity,
          price ?? row.unit_price,
          isBlank(row.name) ? (entry.name ?? row.name) : row.name,
          pickText(row.mpn, entry.mpn),
          pickText(row.brand, entry.brand),
          pickText(row.package, entry.package),
          pickText(row.value, entry.value),
          pickText(row.params, entry.params),
          pickText(row.category, entry.category),
          pickText(row.subcategory, entry.subcategory),
          pickText(row.link, entry.link),
          now,
          row.id
        )
        insertMovement.run(row.id, entry.quantity, 'bom_import', '采购单导入', now)
        entry.prices.forEach((unitPrice, index) => {
          // 首个单价批次形成可出库数量；同次出现的其他单价只作为价格记录
          insertPrice.run(
            row.id,
            unitPrice,
            entry.quantity,
            index === 0 ? entry.quantity : 0,
            now,
            'bom_import'
          )
        })
        updated += 1
        continue
      }

      // 新条目：BOM 报价单里名称可能缺失，用商品编号兜底以满足 NOT NULL 约束
      const info = insertItem.run(
        entry.supplierCode,
        entry.kind,
        isBlank(entry.name) ? entry.supplierCode : entry.name,
        entry.mpn,
        entry.brand,
        entry.package,
        entry.value,
        entry.params,
        entry.category,
        entry.subcategory,
        entry.link,
        entry.quantity,
        price,
        now,
        now
      )
      const newId = Number(info.lastInsertRowid)
      insertMovement.run(newId, entry.quantity, 'bom_import', '采购单导入', now)
      entry.prices.forEach((unitPrice, index) => {
        insertPrice.run(
          newId,
          unitPrice,
          entry.quantity,
          index === 0 ? entry.quantity : 0,
          now,
          'bom_import'
        )
      })
      created += 1
    }
  })

  run()

  return {
    created,
    updated,
    skipped,
    totalQuantity,
    // 金额保留两位小数，避免浮点累加出现长尾
    totalCost: Math.round(totalCost * 100) / 100
  }
}

/**
 * 预览阶段标注每行的执行状态：
 * create = 新增器件（库存中没有），update = 增加器件（按编号或名称+封装命中已有条目），skip = 无法匹配。
 */
export function annotatePurchaseActions(lines: PurchaseLine[]): PurchaseLine[] {
  const database = getDatabase()
  const byCode = database.prepare('SELECT id FROM items WHERE supplier_code = ?')
  const byName = database.prepare(
    "SELECT id FROM items WHERE lower(name) = lower(?) AND COALESCE(package, '') = COALESCE(?, '') ORDER BY id LIMIT 1"
  )

  return lines.map((line) => {
    if (!line.imported) return { ...line, action: 'skip' as const }
    const existing = line.supplierCode
      ? byCode.get(line.supplierCode)
      : byName.get(line.name ?? '', line.package ?? '')
    return { ...line, action: existing ? ('update' as const) : ('create' as const) }
  })
}
