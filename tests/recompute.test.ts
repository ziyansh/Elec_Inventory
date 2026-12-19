import { describe, expect, it } from 'vitest'
import {
  isSamePackageValue,
  reallocate,
  requiredQuantityOf
} from '../src/renderer/src/features/check/recompute'
import type { DemandCheckLine, Item } from '../src/shared/types'

/** 构造库存条目，只覆盖关心的字段 */
function makeItem(patch: Partial<Item> = {}): Item {
  return {
    id: 1,
    supplierCode: 'C1000',
    kind: 'C',
    name: '贴片电容 100nF',
    mpn: 'CL10B104KB8NNNC',
    brand: 'Samsung',
    package: '0603',
    value: '100nF',
    params: null,
    category: '电容',
    subcategory: '贴片电容(MLCC)',
    link: null,
    quantity: 100,
    unitPrice: 0.1,
    note: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...patch
  }
}

/** 构造已选中的核对行 */
function makeLine(item: Item, patch: Partial<DemandCheckLine> = {}): DemandCheckLine {
  return {
    rowIndex: 1,
    no: '1',
    footprint: '0603',
    comment: null,
    value: '100nF',
    supplierPart: null,
    quantity: 1,
    designators: 'C1',
    kind: 'C',
    matchStatus: null,
    matchedSupplierCode: null,
    matchedName: null,
    candidates: [{ item, score: 90 }],
    selectedItemId: item.id,
    status: 'sufficient',
    stockQuantity: item.quantity,
    shortage: 0,
    ...patch
  }
}

describe('核对重算', () => {
  it('实际需求数量 = 需求数量 + 备损量', () => {
    const line = makeLine(makeItem(), { quantity: 5, spareQuantity: 2 })
    expect(requiredQuantityOf(line)).toBe(7)
  })

  it('同一库存条目被多行选中时按行顺序分配库存', () => {
    const shared = makeItem({ id: 9, quantity: 5 })
    const lines = [
      makeLine(shared, { rowIndex: 1, quantity: 3 }),
      makeLine(shared, { rowIndex: 2, quantity: 3 })
    ]

    const result = reallocate(lines)
    expect(result[0]).toMatchObject({ status: 'sufficient', shortage: 0 })
    expect(result[1]).toMatchObject({ status: 'insufficient', shortage: 1 })
  })

  it('备损量也参与合计库存判断', () => {
    const shared = makeItem({ id: 10, quantity: 5 })
    const lines = [
      makeLine(shared, { rowIndex: 1, quantity: 3, spareQuantity: 1 }),
      makeLine(shared, { rowIndex: 2, quantity: 2, spareQuantity: 1 })
    ]

    const result = reallocate(lines)
    expect(result[0]).toMatchObject({ status: 'sufficient', shortage: 0 })
    // 第一行实际需要 4（3+1），库存剩 1；第二行需要 3，缺 2
    expect(result[1]).toMatchObject({ status: 'insufficient', shortage: 2 })
  })

  it('忽略行不占用库存', () => {
    const shared = makeItem({ id: 11, quantity: 5 })
    const lines = [
      makeLine(shared, { rowIndex: 1, quantity: 5, status: 'ignored', shortage: 0 }),
      makeLine(shared, { rowIndex: 2, quantity: 5 })
    ]

    const result = reallocate(lines)
    expect(result[1]).toMatchObject({ status: 'sufficient', shortage: 0 })
  })

  it('人工匹配直接通过检查，且不占用库存', () => {
    const shared = makeItem({ id: 12, quantity: 5 })
    const lines = [
      makeLine(shared, { rowIndex: 1, quantity: 10, manualMatched: true }),
      makeLine(shared, { rowIndex: 2, quantity: 5 })
    ]

    const result = reallocate(lines)
    expect(result[0]).toMatchObject({ status: 'sufficient', shortage: 0 })
    // 人工匹配不消耗库存，第二行仍拿到完整库存
    expect(result[1]).toMatchObject({ status: 'sufficient', shortage: 0 })
  })

  it('封装等价判断与匹配引擎同口径', () => {
    expect(isSamePackageValue('C0603', '0603')).toBe(true)
    expect(isSamePackageValue('0603', '0603-2P')).toBe(true)
    expect(isSamePackageValue('0603', '0805')).toBe(false)
    expect(isSamePackageValue(null, '0603')).toBe(false)
  })
})
