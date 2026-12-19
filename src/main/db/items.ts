import { getDatabase } from './index'
import { OTHER_CATEGORY } from '../../shared/constants'
import type {
  ComponentKind,
  InventoryStats,
  Item,
  ItemFilter,
  ItemInput,
  ItemSort,
  MovementReason,
  PriceRecord,
  StockAdjustment,
  StockMovement
} from '../../shared/types'

// 条目仓储：数据库行（snake_case）与共享类型（camelCase）之间的唯一映射出口。
// 所有 SQL 均使用参数绑定，禁止拼接用户输入。

/** items 表原始行结构 */
interface ItemRow {
  id: number
  supplier_code: string | null
  kind: string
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
  note: string | null
  created_at: string
  updated_at: string
}

/** price_history 表原始行结构 */
interface PriceRow {
  id: number
  item_id: number
  unit_price: number
  quantity: number
  remaining: number | null
  purchased_at: string
  source: string
}

/** stock_movements 表原始行结构 */
interface MovementRow {
  id: number
  item_id: number
  delta: number
  reason: string
  note: string | null
  created_at: string
}

/** 六种元件类型，统计时用于补零 */
const KINDS: ComponentKind[] = ['C', 'R', 'L', 'D', 'LED', 'OTHER']

/** 全文搜索覆盖的列（全部转小写后模糊匹配） */
const SEARCH_COLUMNS = ['name', 'mpn', 'supplier_code', 'package', 'value', 'params', 'category', 'subcategory']

/** 排序方式到 ORDER BY 片段的映射，统一追加 id 作为稳定次序 */
const ORDER_BY: Record<ItemSort, string> = {
  updated: 'updated_at DESC, id DESC',
  quantity: 'quantity DESC, id ASC',
  name: 'name COLLATE NOCASE ASC, id ASC'
}

/** 行 → Item */
function mapItemRow(row: ItemRow): Item {
  return {
    id: row.id,
    supplierCode: row.supplier_code,
    kind: row.kind as ComponentKind,
    name: row.name,
    mpn: row.mpn,
    brand: row.brand,
    package: row.package,
    value: row.value,
    params: row.params,
    category: row.category,
    subcategory: row.subcategory,
    link: row.link,
    quantity: row.quantity,
    unitPrice: row.unit_price,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

/** 商品编号归一化：去空格 + 转大写，空串视为无编号 */
function normalizeSupplierCode(input?: string | null): string | null {
  if (input == null) return null
  const normalized = input.trim().toUpperCase()
  return normalized === '' ? null : normalized
}

/** 是否唯一约束冲突（商品编号重复） */
function isConstraintViolation(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code
  return typeof code === 'string' && code.startsWith('SQLITE_CONSTRAINT')
}

/** 校验并返回去空格后的名称 / 数量 */
function normalizeNameAndQuantity(input: ItemInput): { name: string; quantity: number } {
  const name = (input.name ?? '').trim()
  if (!name) throw new Error('名称不能为空')
  const { quantity } = input
  if (!Number.isInteger(quantity) || quantity < 0) throw new Error('数量必须为非负整数')
  return { name, quantity }
}

/** 写一条库存流水 */
function insertMovement(
  id: number,
  delta: number,
  reason: MovementReason,
  note: string,
  at: string
): void {
  getDatabase()
    .prepare(
      'INSERT INTO stock_movements (item_id, delta, reason, note, created_at) VALUES (?, ?, ?, ?, ?)'
    )
    .run(id, delta, reason, note, at)
}

/** 写一条价格记录；remaining 表示该批次剩余可出库数量（纯价格变更记录传 0） */
function insertPrice(
  id: number,
  unitPrice: number,
  quantity: number,
  source: 'bom_import' | 'manual',
  at: string,
  remaining: number | null = quantity
): void {
  getDatabase()
    .prepare(
      'INSERT INTO price_history (item_id, unit_price, quantity, remaining, purchased_at, source) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(id, unitPrice, quantity, remaining, at, source)
}

/** 价格展示：最多 4 位小数，去掉尾零 */
function formatPriceValue(value: number): string {
  return String(Number(value.toFixed(4)))
}

/**
 * 出库扣减：按单价从低到高消耗各价格批次的剩余数量。
 * 返回扣减明细（如 "0.1×1、0.2×1"）与实际有批次可扣的数量。
 */
function consumeLots(itemId: number, amount: number): { breakdown: string; consumed: number } {
  if (amount <= 0) return { breakdown: '', consumed: 0 }
  const rows = getDatabase()
    .prepare(
      `SELECT id, unit_price, remaining FROM price_history
       WHERE item_id = ? AND remaining IS NOT NULL AND remaining > 0
       ORDER BY unit_price ASC, id ASC`
    )
    .all(itemId) as { id: number; unit_price: number; remaining: number }[]

  const update = getDatabase().prepare(
    'UPDATE price_history SET remaining = remaining - ? WHERE id = ?'
  )
  let left = amount
  const parts: string[] = []
  for (const row of rows) {
    if (left <= 0) break
    const take = Math.min(left, row.remaining)
    if (take <= 0) continue
    update.run(take, row.id)
    left -= take
    parts.push(`${formatPriceValue(row.unit_price)}×${take}`)
  }
  return { breakdown: parts.join('、'), consumed: amount - left }
}

/** 最近一条价格记录（无记录时返回 null） */
function getLatestPrice(id: number): number | null {
  const row = getDatabase()
    .prepare('SELECT unit_price FROM price_history WHERE item_id = ? ORDER BY purchased_at DESC, id DESC LIMIT 1')
    .get(id) as { unit_price: number } | undefined
  return row ? row.unit_price : null
}

/** 列表查询（搜索 / 类型 / 目录 / 排序可组合） */
export function listItems(filter: ItemFilter = {}): Item[] {
  const where: string[] = []
  const params: unknown[] = []

  const keyword = filter.search?.trim().toLowerCase()
  if (keyword) {
    where.push(`(${SEARCH_COLUMNS.map((column) => `lower(coalesce(${column}, '')) LIKE ?`).join(' OR ')})`)
    for (const _column of SEARCH_COLUMNS) params.push(`%${keyword}%`)
  }

  if (filter.kind && filter.kind !== 'ALL') {
    where.push('kind = ?')
    params.push(filter.kind)
  }

  if (filter.category !== undefined && filter.category !== 'ALL') {
    if (filter.category === '') {
      // 空字符串表示"未分类"
      where.push("(category IS NULL OR category = '')")
    } else if (filter.category === OTHER_CATEGORY) {
      // “其它”同时包含显式归类与历史未分类数据
      where.push("(category = ? OR category IS NULL OR category = '')")
      params.push(OTHER_CATEGORY)
    } else {
      where.push('category = ?')
      params.push(filter.category)
    }
  }

  if (filter.subcategory !== undefined && filter.subcategory !== 'ALL') {
    if (filter.subcategory === '') {
      where.push("(subcategory IS NULL OR subcategory = '')")
    } else if (filter.subcategory === OTHER_CATEGORY) {
      where.push("(subcategory = ? OR subcategory IS NULL OR subcategory = '')")
      params.push(OTHER_CATEGORY)
    } else {
      where.push('subcategory = ?')
      params.push(filter.subcategory)
    }
  }

  const orderBy = ORDER_BY[filter.sort ?? 'updated']
  const sql = `SELECT * FROM items${where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY ${orderBy}`
  const rows = getDatabase()
    .prepare(sql)
    .all(...params) as ItemRow[]
  return rows.map(mapItemRow)
}

/** 单条详情 */
export function getItem(id: number): Item | null {
  const row = getDatabase().prepare('SELECT * FROM items WHERE id = ?').get(id) as ItemRow | undefined
  return row ? mapItemRow(row) : null
}

/** 新建条目：写入条目本体，并按需补流水与价格记录 */
export function createItem(input: ItemInput): Item {
  const { name, quantity } = normalizeNameAndQuantity(input)
  const supplierCode = normalizeSupplierCode(input.supplierCode)
  const unitPrice = input.unitPrice ?? null
  const now = new Date().toISOString()
  const database = getDatabase()

  const insert = database.prepare(`
    INSERT INTO items (
      supplier_code, kind, name, mpn, brand, package, value, params, category, subcategory, link,
      quantity, unit_price, note, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  // 整体包在事务里：条目、流水、价格记录要么全成功要么全回滚
  const run = database.transaction((): number => {
    let newId: number
    try {
      const info = insert.run(
        supplierCode,
        input.kind,
        name,
        input.mpn ?? null,
        input.brand ?? null,
        input.package ?? null,
        input.value ?? null,
        input.params ?? null,
        input.category ?? null,
        input.subcategory ?? null,
        input.link ?? null,
        quantity,
        unitPrice,
        input.note ?? null,
        now,
        now
      )
      newId = Number(info.lastInsertRowid)
    } catch (error) {
      if (supplierCode !== null && isConstraintViolation(error)) {
        throw new Error(`商品编号已存在：${supplierCode}`)
      }
      throw error
    }
    if (quantity > 0) insertMovement(newId, quantity, 'manual_add', '手动新增', now)
    if (unitPrice !== null) insertPrice(newId, unitPrice, quantity, 'manual', now)
    return newId
  })

  const id = run()
  const created = getItem(id)
  if (!created) throw new Error('条目创建失败')
  return created
}

/** 更新条目：字段全量覆盖，数量/单价变化时追加流水与价格记录 */
export function updateItem(id: number, input: ItemInput): Item {
  const existing = getItem(id)
  if (!existing) throw new Error('条目不存在')
  const { name, quantity } = normalizeNameAndQuantity(input)
  const supplierCode = normalizeSupplierCode(input.supplierCode)
  const unitPrice = input.unitPrice ?? null
  const now = new Date().toISOString()
  const database = getDatabase()

  const delta = quantity - existing.quantity
  // 单价有值且与条目当前单价不同时，才考虑追加价格记录
  const priceChanged = unitPrice !== null && unitPrice !== existing.unitPrice

  const update = database.prepare(`
    UPDATE items SET
      supplier_code = ?, kind = ?, name = ?, mpn = ?, brand = ?, package = ?, value = ?,
      params = ?, category = ?, subcategory = ?, link = ?, quantity = ?, unit_price = ?, note = ?, updated_at = ?
    WHERE id = ?
  `)

  const run = database.transaction((): void => {
    try {
      update.run(
        supplierCode,
        input.kind,
        name,
        input.mpn ?? null,
        input.brand ?? null,
        input.package ?? null,
        input.value ?? null,
        input.params ?? null,
        input.category ?? null,
        input.subcategory ?? null,
        input.link ?? null,
        quantity,
        unitPrice,
        input.note ?? null,
        now,
        id
      )
    } catch (error) {
      if (supplierCode !== null && isConstraintViolation(error)) {
        throw new Error(`商品编号已存在：${supplierCode}`)
      }
      throw error
    }
    if (delta !== 0) {
      if (delta < 0) {
        // 手动减少库存同样按“最便宜批次优先”扣减
        const { breakdown } = consumeLots(id, -delta)
        insertMovement(id, delta, 'manual_adjust', breakdown ? `手动编辑（${breakdown}）` : '手动编辑', now)
      } else {
        insertMovement(id, delta, 'manual_adjust', '手动编辑', now)
      }
    }
    // 与最近一条价格记录相同则视为未变化，不重复记录；纯价格变更不产生可出库批次
    if (priceChanged && getLatestPrice(id) !== unitPrice) {
      insertPrice(id, unitPrice, quantity, 'manual', now, 0)
    }
  })

  run()
  const updated = getItem(id)
  if (!updated) throw new Error('条目更新失败')
  return updated
}

/** 删除条目（价格记录与流水由外键级联删除），不存在时静默返回 */
export function removeItem(id: number): void {
  getDatabase().prepare('DELETE FROM items WHERE id = ?').run(id)
}

/** 统计概要：条目数、总数量、各类型条目数、目录分布 */
export function getStats(): InventoryStats {
  const database = getDatabase()
  const totals = database
    .prepare('SELECT COUNT(*) AS total_items, COALESCE(SUM(quantity), 0) AS total_quantity FROM items')
    .get() as { total_items: number; total_quantity: number }

  const byKind = KINDS.reduce(
    (acc, kind) => {
      acc[kind] = 0
      return acc
    },
    {} as Record<ComponentKind, number>
  )
  const kindRows = database.prepare('SELECT kind, COUNT(*) AS count FROM items GROUP BY kind').all() as {
    kind: string
    count: number
  }[]
  for (const row of kindRows) {
    if (row.kind in byKind) byKind[row.kind as ComponentKind] = row.count
  }

  const categoryRows = database
    .prepare(
      `SELECT CASE WHEN category IS NULL OR category = '' THEN ? ELSE category END AS name,
              COUNT(*) AS count
       FROM items
       GROUP BY CASE WHEN category IS NULL OR category = '' THEN ? ELSE category END
       ORDER BY count DESC, name ASC`
    )
    .all(OTHER_CATEGORY, OTHER_CATEGORY) as { name: string; count: number }[]

  const subcategoryRows = database
    .prepare(
      `SELECT CASE WHEN category IS NULL OR category = '' THEN ? ELSE category END AS category,
              CASE WHEN subcategory IS NULL OR subcategory = '' THEN ? ELSE subcategory END AS name,
              COUNT(*) AS count
       FROM items
       GROUP BY
         CASE WHEN category IS NULL OR category = '' THEN ? ELSE category END,
         CASE WHEN subcategory IS NULL OR subcategory = '' THEN ? ELSE subcategory END
       ORDER BY count DESC, name ASC`
    )
    .all(OTHER_CATEGORY, OTHER_CATEGORY, OTHER_CATEGORY, OTHER_CATEGORY) as {
    category: string
    name: string
    count: number
  }[]

  const categories = categoryRows.map((row) => ({
    name: row.name,
    count: row.count,
    subcategories: subcategoryRows
      .filter((sub) => sub.category === row.name)
      .map((sub) => ({ name: sub.name, count: sub.count }))
  }))

  return {
    totalItems: totals.total_items,
    totalQuantity: totals.total_quantity,
    byKind,
    categories
  }
}

/**
 * 快捷调整库存：delta（入库/出库，可正可负）或 set（直接设为目标数量）。
 * 入库时可带本次进货单价，会写入价格历史并更新条目单价。
 */
export function adjustStock(id: number, adjustment: StockAdjustment): Item {
  const existing = getItem(id)
  if (!existing) throw new Error('条目不存在')
  const { mode, value } = adjustment
  if (!Number.isInteger(value)) throw new Error('数量必须为整数')
  if (mode === 'delta' && value === 0) throw new Error('调整数量不能为 0')
  if (mode === 'set' && value < 0) throw new Error('数量必须为非负整数')

  const target = mode === 'delta' ? existing.quantity + value : value
  if (target < 0) throw new Error('出库数量不能超过当前库存')
  const delta = target - existing.quantity

  const unitPrice = adjustment.unitPrice ?? null
  if (unitPrice !== null && (!Number.isFinite(unitPrice) || unitPrice < 0)) {
    throw new Error('单价必须为非负数')
  }
  if (delta === 0 && unitPrice === null) return existing

  const now = new Date().toISOString()
  // 备注留空时按模式给一个可读的默认说明，流水里能看出是哪种操作
  const note =
    adjustment.note?.trim() ||
    (mode === 'set' ? '手动调整（设为）' : delta > 0 ? '手动入库' : '手动出库')

  const database = getDatabase()
  database.transaction(() => {
    database
      .prepare('UPDATE items SET quantity = ?, unit_price = ?, updated_at = ? WHERE id = ?')
      .run(target, unitPrice ?? existing.unitPrice, now, id)
    if (delta !== 0) {
      // 出库按单价从低到高扣减，并把扣减明细写入流水备注
      let movementNote = note
      if (delta < 0) {
        const { breakdown } = consumeLots(id, -delta)
        if (breakdown !== '') movementNote = `${note}（${breakdown}）`
      }
      insertMovement(id, delta, 'manual_adjust', movementNote, now)
    }
    if (unitPrice !== null) {
      // 价格记录的数量取本次变化量；只有净增才形成可出库批次
      insertPrice(id, unitPrice, Math.abs(delta) || target, 'manual', now, delta > 0 ? delta : 0)
    }
  })()

  const updated = getItem(id)
  if (!updated) throw new Error('库存调整失败')
  return updated
}

/** 价格历史（新的在前） */
export function getPriceHistory(itemId: number): PriceRecord[] {
  const rows = getDatabase()
    .prepare('SELECT * FROM price_history WHERE item_id = ? ORDER BY purchased_at DESC, id DESC')
    .all(itemId) as PriceRow[]
  return rows.map((row) => ({
    id: row.id,
    itemId: row.item_id,
    unitPrice: row.unit_price,
    quantity: row.quantity,
    remaining: row.remaining,
    purchasedAt: row.purchased_at,
    source: row.source as PriceRecord['source']
  }))
}

/** 库存流水（新的在前） */
export function getMovements(itemId: number): StockMovement[] {
  const rows = getDatabase()
    .prepare('SELECT * FROM stock_movements WHERE item_id = ? ORDER BY created_at DESC, id DESC')
    .all(itemId) as MovementRow[]
  return rows.map((row) => ({
    id: row.id,
    itemId: row.item_id,
    delta: row.delta,
    reason: row.reason as MovementReason,
    note: row.note,
    createdAt: row.created_at
  }))
}
