import { describe, expect, it } from 'vitest'
import {
  analyzeDemand,
  buildCandidates,
  scoreCandidate,
  searchCandidates
} from '../src/main/bom/matcher'
import type { DemandLine, Item } from '../src/shared/types'

// 匹配引擎用例：全部使用内存中的 Item 数组，不依赖数据库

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
    subcategory: null,
    link: null,
    quantity: 100,
    unitPrice: 0.1,
    note: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...patch
  }
}

/** 构造需求行，只覆盖关心的字段 */
function makeLine(patch: Partial<DemandLine> = {}): DemandLine {
  return {
    rowIndex: 1,
    no: '1',
    footprint: '0603',
    comment: null,
    value: '100nF',
    supplierPart: null,
    quantity: 10,
    designators: 'C1',
    kind: 'C',
    matchStatus: null,
    matchedSupplierCode: null,
    matchedName: null,
    ...patch
  }
}

describe('候选打分', () => {
  it('商品编号精确匹配得 100 分并被自动选中', () => {
    const item = makeItem({
      id: 11,
      supplierCode: 'C29277',
      kind: 'C',
      value: '22uF',
      package: '0805',
      quantity: 50
    })
    // 需求行只有 Supplier Part，没有 Footprint/Value
    const line = makeLine({ footprint: null, value: null, supplierPart: 'c29277', quantity: 10 })

    expect(scoreCandidate(line, item)).toBe(100)

    const result = analyzeDemand([line], [item])
    expect(result.lines[0].selectedItemId).toBe(11)
    expect(result.lines[0].status).toBe('sufficient')
    expect(result.lines[0].shortage).toBe(0)
  })

  it('同类型 + 值 + 封装匹配得 90 分，状态充足', () => {
    const item = makeItem({ id: 1, kind: 'C', package: '0603', value: '100nF', quantity: 100 })
    // 封装写成 C0603（带类型前缀），依靠"包含"判定视作 0603
    const line = makeLine({ footprint: 'C0603', value: '100nF', quantity: 10 })

    expect(scoreCandidate(line, item)).toBe(90)

    const result = analyzeDemand([line], [item])
    expect(result.lines[0]).toMatchObject({
      selectedItemId: 1,
      status: 'sufficient',
      stockQuantity: 100,
      shortage: 0
    })
  })

  it('值等价：需求 1uF 命中库存 1000nF（同封装，得 90 分）', () => {
    const equivalent = makeItem({ id: 2, kind: 'C', package: '0603', value: '1000nF', quantity: 20 })
    // 同为 0603 但值不同的条目只能拿到"同类型 + 封装"的 60 分
    const different = makeItem({ id: 3, kind: 'C', package: '0603', value: '100nF', quantity: 20 })
    const line = makeLine({ footprint: '0603', value: '1uF', quantity: 5 })

    expect(scoreCandidate(line, equivalent)).toBe(90)
    expect(scoreCandidate(line, different)).toBe(60)

    const result = analyzeDemand([line], [equivalent, different])
    expect(result.lines[0].selectedItemId).toBe(2)
    expect(result.lines[0].candidates.map((candidate) => candidate.item.id)).toEqual([2, 3])
  })

  it('对接商品编号（matchedSupplierCode）同样按编号命中', () => {
    const item = makeItem({ id: 4, supplierCode: 'C19077497', kind: 'D', package: 'SOD-123FL' })
    const line = makeLine({
      footprint: 'SOD-123FL_L2.7-W1.8',
      value: null,
      kind: 'D',
      matchedSupplierCode: 'C19077497'
    })
    expect(scoreCandidate(line, item)).toBe(100)
  })

  it('OTHER 行按型号命中得 85 分，完全无关条目得兜底 10 分', () => {
    const led = makeItem({
      id: 5,
      supplierCode: null,
      kind: 'OTHER',
      name: '磁珠 0603 600Ω',
      mpn: 'WLBD1608HCU601TH',
      package: '0603',
      value: null
    })
    const line = makeLine({ kind: 'OTHER', footprint: null, value: 'WLBD1608HCU601TH' })
    expect(scoreCandidate(line, led)).toBe(85)

    const unrelated = makeItem({ id: 6, kind: 'R', name: '电阻', mpn: 'RC0603', value: '10kΩ' })
    expect(scoreCandidate(line, unrelated)).toBe(10)
  })

  it('不同 kind 不互相匹配', () => {
    const resistor = makeItem({
      id: 7,
      supplierCode: 'C2001',
      kind: 'R',
      name: '贴片电阻 10kΩ',
      mpn: 'RC0603FR-0710KL',
      package: '0603',
      value: '10kΩ'
    })
    const line = makeLine({ footprint: 'C0603', value: '100nF', kind: 'C' })

    expect(scoreCandidate(line, resistor)).toBe(0)
    expect(buildCandidates(line, [resistor])).toEqual([])
  })
})

describe('候选排序', () => {
  it('编号匹配排在值匹配之前', () => {
    const byCode = makeItem({ id: 21, supplierCode: 'C55555', kind: 'C', value: '10uF', package: '0805' })
    const byValue = makeItem({ id: 22, supplierCode: 'C66666', kind: 'C', value: '100nF', package: '0603' })
    const line = makeLine({ supplierPart: 'C55555', footprint: '0603', value: '100nF' })

    const candidates = buildCandidates(line, [byValue, byCode])
    expect(candidates.map((candidate) => [candidate.item.id, candidate.score])).toEqual([
      [21, 100],
      [22, 90]
    ])
  })

  it('同分时按库存更新时间降序', () => {
    const older = makeItem({ id: 31, value: '100nF', package: '0603', updatedAt: '2026-01-01T00:00:00.000Z' })
    const newer = makeItem({ id: 32, value: '100nF', package: '0603', updatedAt: '2026-03-01T00:00:00.000Z' })
    const line = makeLine({ footprint: '0603', value: '100nF' })

    const candidates = buildCandidates(line, [older, newer])
    expect(candidates.map((candidate) => candidate.item.id)).toEqual([32, 31])
  })

  it('截取 limit 条', () => {
    const items = [
      makeItem({ id: 41, value: '100nF' }),
      makeItem({ id: 42, value: '100nF' }),
      makeItem({ id: 43, value: '100nF' })
    ]
    expect(buildCandidates(makeLine(), items, 2)).toHaveLength(2)
    expect(buildCandidates(makeLine(), items)).toHaveLength(3)
  })
})

describe('需求核对', () => {
  const inventory: Item[] = [
    makeItem({ id: 1, kind: 'C', value: '100nF', package: '0603', quantity: 100 }),
    makeItem({ id: 2, kind: 'C', value: '22uF', package: '0805', quantity: 5 }),
    makeItem({ id: 3, kind: 'OTHER', value: null, mpn: 'WLBD1608HCU601TH', package: '0603', quantity: 30 })
  ]

  it('库存不足时给出缺口', () => {
    const line = makeLine({ footprint: '0805', value: '22uF', quantity: 11 })
    const result = analyzeDemand([line], inventory)

    expect(result.lines[0]).toMatchObject({
      selectedItemId: 2,
      status: 'insufficient',
      stockQuantity: 5,
      shortage: 6
    })
    expect(result.summary.totalShortage).toBe(6)
  })

  it('完全缺失时无候选、按需求量计缺口', () => {
    const line = makeLine({ kind: 'R', footprint: '0603', value: '10kΩ', quantity: 4 })
    const result = analyzeDemand([line], inventory)

    expect(result.lines[0].candidates).toEqual([])
    expect(result.lines[0]).toMatchObject({
      selectedItemId: null,
      status: 'missing',
      stockQuantity: 0,
      shortage: 4
    })
  })

  it('候选分数不足 75 时不自动选中', () => {
    // 同类型、同封装但值不同：只有 60 分
    const line = makeLine({ footprint: '0603', value: '10uF', quantity: 2 })
    const result = analyzeDemand([line], inventory)

    expect(result.lines[0].candidates.length).toBeGreaterThan(0)
    expect(result.lines[0].candidates[0].score).toBe(60)
    expect(result.lines[0].selectedItemId).toBeNull()
    expect(result.lines[0].status).toBe('missing')
  })

  it('summary 统计各状态数量与总缺口', () => {
    const lines = [
      makeLine({ rowIndex: 1, footprint: '0603', value: '100nF', quantity: 10 }),
      makeLine({ rowIndex: 2, footprint: '0805', value: '22uF', quantity: 8 }),
      makeLine({ rowIndex: 3, footprint: '0603', value: '1uF', quantity: 4 }),
      makeLine({ rowIndex: 4, kind: 'R', footprint: '0603', value: '10kΩ', quantity: 2 })
    ]
    const result = analyzeDemand(lines, inventory)

    expect(result.summary).toEqual({
      total: 4,
      sufficient: 1,
      insufficient: 1,
      missing: 2,
      ignored: 0,
      totalShortage: 9 // 3（22uF 缺）+ 4（1uF 缺）+ 2（电阻缺）
    })
    expect(result.lines.map((line) => line.status)).toEqual([
      'sufficient',
      'insufficient',
      'missing',
      'missing'
    ])
  })
})

describe('候选检索', () => {
  const inventory: Item[] = [
    makeItem({ id: 1, kind: 'C', name: '贴片电容 100nF', supplierCode: 'C1001', value: '100nF', package: '0603' }),
    makeItem({ id: 2, kind: 'C', name: '贴片电容 10uF', supplierCode: 'C1002', value: '10uF', package: '0805' }),
    makeItem({ id: 3, kind: 'R', name: '贴片电阻 10kΩ', supplierCode: 'R2001', value: '10kΩ', package: '0603' })
  ]
  const line = makeLine({ footprint: '0603', value: '100nF' })

  it('关键字不区分大小写过滤，命中项总可手动选择', () => {
    // 命中 R2001，但与需求行类型不同 → 打分 0，退化为兜底 10
    const resistor = searchCandidates(line, inventory, '10K')
    expect(resistor.map((candidate) => [candidate.item.id, candidate.score])).toEqual([[3, 10]])

    // 命中同类条目 → 使用真实分数（仅同类型 = 20，封装 0805 与需求 0603 不同）
    const capacitor = searchCandidates(line, inventory, '10uf')
    expect(capacitor.map((candidate) => [candidate.item.id, candidate.score])).toEqual([[2, 20]])

    expect(searchCandidates(line, inventory, '不存在的关键字')).toEqual([])
  })

  it('关键字为空串时返回自动候选', () => {
    expect(searchCandidates(line, inventory, '')).toEqual(buildCandidates(line, inventory, 20))
    expect(searchCandidates(line, inventory, '   ').map((candidate) => candidate.item.id)).toEqual([1, 2])
  })
})
