import Database from 'better-sqlite3'
import { existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { closeDatabase, initDatabase } from '../src/main/db'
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
} from '../src/main/db/items'
import { getSettings, updateSettings } from '../src/main/db/settings'
import { commitPurchase } from '../src/main/services/purchase'
import type { ItemInput, PurchaseLine } from '../src/shared/types'

// 每个用例使用独立的临时数据库文件，结束后连同 wal/shm 一起清理
let dbPath = ''

beforeEach(() => {
  dbPath = join(tmpdir(), `elec-inventory-test-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.db`)
  initDatabase(dbPath)
})

afterEach(() => {
  closeDatabase()
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${dbPath}${suffix}`
    if (existsSync(file)) rmSync(file, { force: true })
  }
})

/** 等待若干毫秒，保证 ISO 时间戳（毫秒精度）产生先后差异 */
function sleep(ms = 5): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 构造条目入参，只覆盖关心的字段 */
function itemInput(patch: Partial<ItemInput> = {}): ItemInput {
  return {
    supplierCode: 'C1001',
    kind: 'C',
    name: '贴片电容 100nF',
    mpn: 'CL10B104KB8NNNC',
    brand: 'Samsung',
    package: '0603',
    value: '100nF',
    params: '耐压 50V 精度 10%',
    category: '电容',
    link: 'https://item.szlcsc.com/1001.html',
    quantity: 100,
    unitPrice: 0.5,
    note: null,
    ...patch
  }
}

/** 构造采购行，只覆盖关心的字段 */
function purchaseLine(patch: Partial<PurchaseLine> = {}): PurchaseLine {
  return {
    rowIndex: 1,
    supplierCode: 'C1001',
    name: '贴片电容 100nF',
    mpn: 'CL10B104KB8NNNC',
    brand: 'Samsung',
    package: '0603',
    value: '100nF',
    params: '耐压 50V',
    category: '电容',
    link: null,
    quantity: 10,
    unitPrice: 0.5,
    subtotal: 5,
    kind: 'C',
    matchStatus: 'matched',
    imported: true,
    skipReason: null,
    mergedCount: 1,
    ...patch
  }
}

describe('条目新增', () => {
  it('写入条目同时生成库存流水与价格记录', () => {
    const item = createItem(itemInput())

    expect(item.id).toBeGreaterThan(0)
    expect(item.supplierCode).toBe('C1001')
    expect(item.kind).toBe('C')
    expect(item.value).toBe('100nF')
    expect(item.quantity).toBe(100)
    expect(item.unitPrice).toBe(0.5)
    expect(Number.isNaN(Date.parse(item.createdAt))).toBe(false)

    const movements = getMovements(item.id)
    expect(movements).toHaveLength(1)
    expect(movements[0]).toMatchObject({ delta: 100, reason: 'manual_add', note: '手动新增' })

    const prices = getPriceHistory(item.id)
    expect(prices).toHaveLength(1)
    expect(prices[0]).toMatchObject({ unitPrice: 0.5, quantity: 100, source: 'manual' })
  })

  it('数量为 0 时不写流水，无单价时不写价格记录', () => {
    const item = createItem(itemInput({ quantity: 0, unitPrice: null }))
    expect(getMovements(item.id)).toHaveLength(0)
    expect(getPriceHistory(item.id)).toHaveLength(0)
  })

  it('名称空白与非法数量被拒绝', () => {
    expect(() => createItem(itemInput({ name: '   ' }))).toThrow('名称不能为空')
    expect(() => createItem(itemInput({ quantity: -1 }))).toThrow('数量必须为非负整数')
    expect(() => createItem(itemInput({ quantity: 1.5 }))).toThrow('数量必须为非负整数')
  })

  it('商品编号去空格转大写，重复时给出明确错误', () => {
    const item = createItem(itemInput({ supplierCode: '  c2002 ', name: '电阻 10kΩ' }))
    expect(item.supplierCode).toBe('C2002')

    expect(() => createItem(itemInput({ supplierCode: 'c2002', name: '另一个电阻' }))).toThrow(
      '商品编号已存在：C2002'
    )

    // 空字符串视为无编号，允许多条
    const noCode = createItem(itemInput({ supplierCode: '   ', name: '无编号元件' }))
    expect(noCode.supplierCode).toBeNull()
  })
})

describe('条目查询', () => {
  beforeEach(() => {
    createItem(itemInput({ supplierCode: 'C1001', kind: 'C', name: '贴片电容 100nF', category: '电容' }))
    createItem(
      itemInput({
        supplierCode: 'C2002',
        kind: 'R',
        name: '贴片电阻 10kΩ',
        mpn: 'RC0603FR-0710KL',
        package: '0603',
        value: '10kΩ',
        params: '精度 1%',
        category: '电阻',
        quantity: 200
      })
    )
    createItem(itemInput({ supplierCode: 'C3003', kind: 'L', name: '功率电感 10uH', package: '0805', category: null, quantity: 50 }))
  })

  it('按名称、编号、封装模糊搜索（不区分大小写）', () => {
    expect(listItems({ search: '电容' }).map((item) => item.supplierCode)).toEqual(['C1001'])
    expect(listItems({ search: 'c2002' }).map((item) => item.supplierCode)).toEqual(['C2002'])
    expect(listItems({ search: '0805' }).map((item) => item.supplierCode)).toEqual(['C3003'])
    expect(listItems({ search: 'rc0603fr' }).map((item) => item.supplierCode)).toEqual(['C2002'])
    expect(listItems({ search: '' })).toHaveLength(3)
  })

  it('按类型与目录筛选，空目录表示未分类', () => {
    expect(listItems({ kind: 'R' }).map((item) => item.supplierCode)).toEqual(['C2002'])
    expect(listItems({ kind: 'ALL' })).toHaveLength(3)
    expect(listItems({ category: '电容' }).map((item) => item.supplierCode)).toEqual(['C1001'])
    expect(listItems({ category: '' }).map((item) => item.supplierCode)).toEqual(['C3003'])
    expect(listItems({ category: 'ALL' })).toHaveLength(3)
  })

  it('支持按数量、名称、更新时间排序', () => {
    expect(listItems({ sort: 'quantity' }).map((item) => item.supplierCode)).toEqual([
      'C2002',
      'C1001',
      'C3003'
    ])
    expect(listItems({ sort: 'name' }).map((item) => item.name)).toEqual([
      '功率电感 10uH',
      '贴片电容 100nF',
      '贴片电阻 10kΩ'
    ])
    // 默认排序为最近更新：刚插入的 C3003 在最前
    expect(listItems()[0].supplierCode).toBe('C3003')
  })

  it('按 id 读取单条，不存在时返回 null', () => {
    const item = listItems({ kind: 'R' })[0]
    expect(getItem(item.id)?.supplierCode).toBe('C2002')
    expect(getItem(99999)).toBeNull()
  })
})

describe('条目更新', () => {
  it('数量变化写入 delta 正确的调整流水', async () => {
    const item = createItem(itemInput({ quantity: 100 }))
    await sleep()
    const updated = updateItem(item.id, itemInput({ quantity: 80 }))

    expect(updated.quantity).toBe(80)
    expect(updated.updatedAt > item.updatedAt).toBe(true)
    const movements = getMovements(item.id)
    expect(movements).toHaveLength(2)
    expect(movements[0]).toMatchObject({ delta: -20, reason: 'manual_adjust' })
    expect(movements[0].note).toContain('手动编辑')
    expect(movements[1]).toMatchObject({ delta: 100, reason: 'manual_add' })
  })

  it('数量不变时不写流水', () => {
    const item = createItem(itemInput({ quantity: 100 }))
    updateItem(item.id, itemInput({ quantity: 100, note: '仅改备注' }))
    expect(getMovements(item.id)).toHaveLength(1)
  })

  it('单价变化追加价格记录，相同单价不重复追加', async () => {
    const item = createItem(itemInput({ unitPrice: 0.5 }))
    await sleep()
    updateItem(item.id, itemInput({ unitPrice: 0.6, quantity: 100 }))
    await sleep()
    updateItem(item.id, itemInput({ unitPrice: 0.6, quantity: 100 }))

    const prices = getPriceHistory(item.id)
    expect(prices).toHaveLength(2)
    expect(prices[0]).toMatchObject({ unitPrice: 0.6, source: 'manual' })
    expect(prices[1]).toMatchObject({ unitPrice: 0.5 })
  })

  it('更新不存在的条目报错', () => {
    expect(() => updateItem(99999, itemInput())).toThrow('条目不存在')
  })

  it('删除后级联清理价格记录与流水', () => {
    const item = createItem(itemInput())
    expect(getPriceHistory(item.id)).toHaveLength(1)
    expect(getMovements(item.id)).toHaveLength(1)

    removeItem(item.id)
    expect(getItem(item.id)).toBeNull()
    expect(getPriceHistory(item.id)).toHaveLength(0)
    expect(getMovements(item.id)).toHaveLength(0)

    // 重复删除静默通过
    expect(() => removeItem(item.id)).not.toThrow()
  })
})

describe('统计概要', () => {
  it('统计条目数、总数量、类型分布与目录分布', () => {
    createItem(itemInput({ supplierCode: 'C1', kind: 'C', category: '电容', quantity: 10 }))
    createItem(itemInput({ supplierCode: 'C2', kind: 'C', category: '电容', quantity: 20 }))
    createItem(itemInput({ supplierCode: 'C3', kind: 'R', category: '电阻', quantity: 5 }))
    createItem(itemInput({ supplierCode: 'C4', kind: 'OTHER', category: null, quantity: 1 }))

    const stats = getStats()
    expect(stats.totalItems).toBe(4)
    expect(stats.totalQuantity).toBe(36)
    expect(stats.byKind).toEqual({ C: 2, R: 1, L: 0, D: 0, LED: 0, OTHER: 1 })
    expect(stats.categories).toEqual([
      { name: '电容', count: 2, subcategories: [{ name: '其它', count: 2 }] },
      { name: '其它', count: 1, subcategories: [{ name: '其它', count: 1 }] },
      { name: '电阻', count: 1, subcategories: [{ name: '其它', count: 1 }] }
    ])
  })

  it('空库返回全零', () => {
    const stats = getStats()
    expect(stats.totalItems).toBe(0)
    expect(stats.totalQuantity).toBe(0)
    expect(stats.categories).toEqual([])
  })
})

describe('类型筛选与快捷调整库存', () => {
  it('按小类筛选，并支持入库/设为/超量出库校验', () => {
    const cap = createItem(
      itemInput({
        supplierCode: 'C10',
        kind: 'C',
        name: '贴片电容 100nF',
        category: '电容',
        subcategory: '贴片电容(MLCC)',
        quantity: 10
      })
    )
    createItem(
      itemInput({
        supplierCode: 'C11',
        kind: 'C',
        name: '直插铝电解电容 10uF',
        category: '电容',
        subcategory: '直插铝电解电容',
        quantity: 5
      })
    )

    expect(listItems({ category: '电容', subcategory: '贴片电容(MLCC)' }).map((item) => item.supplierCode)).toEqual(['C10'])

    const inbound = adjustStock(cap.id, { mode: 'delta', value: 5, unitPrice: 0.02, note: '补货' })
    expect(inbound.quantity).toBe(15)
    expect(inbound.unitPrice).toBe(0.02)
    expect(getMovements(cap.id)[0]).toMatchObject({ delta: 5, reason: 'manual_adjust', note: '补货' })
    expect(getPriceHistory(cap.id)[0]).toMatchObject({ unitPrice: 0.02, quantity: 5 })

    const target = adjustStock(cap.id, { mode: 'set', value: 3 })
    expect(target.quantity).toBe(3)
    expect(() => adjustStock(cap.id, { mode: 'delta', value: -10 })).toThrow()
  })

  it('出库按最便宜的价格批次优先扣减', () => {
    const item = createItem(
      itemInput({ supplierCode: 'C20', kind: 'C', name: '混价电容', quantity: 1, unitPrice: 0.1 })
    )
    adjustStock(item.id, { mode: 'delta', value: 10, unitPrice: 0.2 })
    const after = adjustStock(item.id, { mode: 'delta', value: -2 })

    expect(after.quantity).toBe(9)
    const movement = getMovements(item.id)[0]
    expect(movement.delta).toBe(-2)
    expect(movement.note).toContain('0.1×1')
    expect(movement.note).toContain('0.2×1')

    const lots = getPriceHistory(item.id)
    expect(lots.map((lot) => [lot.unitPrice, lot.remaining]).sort()).toEqual([
      [0.1, 0],
      [0.2, 9]
    ])
  })
})

describe('应用设置', () => {
  it('无记录时返回默认值', () => {
    expect(getSettings()).toEqual({ theme: 'system', language: 'zh-CN', showPrice: true })
  })

  it('更新后持久化并只覆盖传入字段', () => {
    const next = updateSettings({ theme: 'dark' })
    expect(next).toEqual({ theme: 'dark', language: 'zh-CN', showPrice: true })
    expect(getSettings()).toEqual(next)

    const updated = updateSettings({ language: 'en-US', showPrice: false })
    expect(updated).toEqual({ theme: 'dark', language: 'en-US', showPrice: false })
    expect(getSettings()).toEqual(updated)
  })

  it('非法枚举值回落到默认值', () => {
    const next = updateSettings({ theme: 'neon' as never, language: 'ja-JP' as never })
    expect(next.theme).toBe('system')
    expect(next.language).toBe('zh-CN')
  })
})

describe('采购入库', () => {
  it('新建与更新混合导入，计数与金额正确', () => {
    const existing = createItem(itemInput({ supplierCode: 'C1001', quantity: 10, unitPrice: 0.5, note: null }))

    const summary = commitPurchase([
      purchaseLine({ rowIndex: 1, supplierCode: 'C1001', quantity: 5, unitPrice: 1.2 }),
      purchaseLine({ rowIndex: 2, supplierCode: 'C9999', name: '新建电感', kind: 'L', value: '10uH', quantity: 20, unitPrice: 0.3 }),
      // 以下三行应计入 skipped
      purchaseLine({ rowIndex: 3, supplierCode: 'C8888', imported: false }),
      purchaseLine({ rowIndex: 4, supplierCode: null, name: null }),
      purchaseLine({ rowIndex: 5, supplierCode: 'C7777', quantity: 0 })
    ])

    expect(summary).toEqual({ created: 1, updated: 1, skipped: 3, totalQuantity: 25, totalCost: 12 })

    // 已存在条目：数量累加，单价更新，流水按本次数量记
    const updatedItem = getItem(existing.id)
    expect(updatedItem?.quantity).toBe(15)
    expect(updatedItem?.unitPrice).toBe(1.2)
    const movements = getMovements(existing.id)
    expect(movements[0]).toMatchObject({ delta: 5, reason: 'bom_import', note: '采购单导入' })
    // 原有手动价格 + 本次导入价格
    const prices = getPriceHistory(existing.id)
    expect(prices).toHaveLength(2)
    expect(prices[0]).toMatchObject({ unitPrice: 1.2, quantity: 5, source: 'bom_import' })

    // 新条目：按 VIP 行内容创建，带一条流水与一条价格记录
    const created = listItems({ kind: 'L' })[0]
    expect(created).toMatchObject({ supplierCode: 'C9999', name: '新建电感', value: '10uH', quantity: 20, unitPrice: 0.3, category: '电容' })
    expect(getMovements(created.id)[0]).toMatchObject({ delta: 20, reason: 'bom_import' })
    expect(getPriceHistory(created.id)).toHaveLength(1)
  })

  it('仅补齐原有空字段，不覆盖已有值', () => {
    const existing = createItem(
      itemInput({ supplierCode: 'C1001', name: '已有名称', mpn: 'OLD-MPN', brand: null, category: '电容', quantity: 1 })
    )

    commitPurchase([
      purchaseLine({ supplierCode: 'C1001', name: '新名称', mpn: 'NEW-MPN', brand: 'Yageo', quantity: 2, unitPrice: null })
    ])

    const item = getItem(existing.id)
    expect(item).toMatchObject({ name: '已有名称', mpn: 'OLD-MPN', brand: 'Yageo', category: '电容', quantity: 3 })
    // 本次无单价时保留原单价
    expect(item?.unitPrice).toBe(0.5)
    expect(getPriceHistory(existing.id)).toHaveLength(1)
  })

  it('同一编号的多行先合并：数量相加、单价各写一条价格记录', () => {
    const summary = commitPurchase([
      // 首行品牌为空，合并时应由第二行补上
      purchaseLine({ rowIndex: 1, supplierCode: 'C3003', name: '电感', brand: null, kind: 'L', quantity: 2, unitPrice: 1 }),
      purchaseLine({ rowIndex: 2, supplierCode: 'c3003', name: null, brand: 'Sunlord', quantity: 3, unitPrice: 1.2 })
    ])

    expect(summary).toMatchObject({ created: 1, updated: 0, skipped: 0, totalQuantity: 5 })
    expect(summary.totalCost).toBe(5.6)

    const items = listItems({ search: 'C3003' })
    expect(items).toHaveLength(1)
    const [item] = items
    expect(item).toMatchObject({ supplierCode: 'C3003', name: '电感', brand: 'Sunlord', quantity: 5, unitPrice: 1 })

    const prices = getPriceHistory(item.id)
    expect(prices.map((record) => record.unitPrice).sort()).toEqual([1, 1.2])
    expect(prices.every((record) => record.quantity === 5 && record.source === 'bom_import')).toBe(true)
    expect(getMovements(item.id)).toHaveLength(1)
  })

  it('无有效行时不产生任何写入', () => {
    const summary = commitPurchase([
      purchaseLine({ imported: false }),
      purchaseLine({ supplierCode: null, name: null })
    ])
    expect(summary).toEqual({ created: 0, updated: 0, skipped: 2, totalQuantity: 0, totalCost: 0 })
    expect(listItems()).toHaveLength(0)
  })

  it('没有商品编号但有名称的行也能导入，并按名称+封装归并', () => {
    const summary = commitPurchase([
      purchaseLine({ supplierCode: null, name: '自制连接线', package: '2P', quantity: 3, unitPrice: 2 }),
      purchaseLine({ rowIndex: 2, supplierCode: null, name: '自制连接线', package: '2P', quantity: 4, unitPrice: 2 })
    ])
    expect(summary).toMatchObject({ created: 1, skipped: 0, totalQuantity: 7 })
    const items = listItems({ search: '自制连接线' })
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ supplierCode: null, name: '自制连接线', quantity: 7 })
  })
})

describe('数据库迁移', () => {
  it('v2 旧库升级到 v3 时补齐价格批次剩余量', () => {
    closeDatabase()
    // 重建为 v2 形态：price_history 没有 remaining 列
    for (const suffix of ['', '-wal', '-shm']) {
      const file = `${dbPath}${suffix}`
      if (existsSync(file)) rmSync(file, { force: true })
    }
    const legacy = new Database(dbPath)
    legacy.exec(`
      CREATE TABLE schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE price_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id INTEGER NOT NULL,
        unit_price REAL NOT NULL,
        quantity INTEGER NOT NULL,
        purchased_at TEXT NOT NULL,
        source TEXT NOT NULL
      );
    `)
    legacy.prepare("INSERT INTO schema_meta (key, value) VALUES ('schema_version', '2')").run()
    legacy
      .prepare(
        "INSERT INTO price_history (item_id, unit_price, quantity, purchased_at, source) VALUES (1, 0.1, 7, '2026-01-01T00:00:00.000Z', 'manual')"
      )
      .run()
    legacy.close()

    // 初始化时自动升级到最新版本，旧记录按当时进货数量作为批次剩余
    const migrated = initDatabase(dbPath)
    expect(migrated.prepare("SELECT value FROM schema_meta WHERE key = 'schema_version'").get()).toEqual({
      value: '3'
    })
    expect(migrated.prepare('SELECT remaining FROM price_history').get()).toEqual({ remaining: 7 })
  })
})
