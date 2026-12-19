import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import * as XLSX from 'xlsx'
import { beforeAll, describe, expect, it } from 'vitest'
import { detectKind } from '../src/main/bom/kinds'
import { parseBomFile } from '../src/main/bom/parser'
import { isSameValue, normalizeValue } from '../src/main/bom/values'
import type { BomParseResult, ComponentKind } from '../src/shared/types'

// 真实样例（只读）：单工作表 50 行 × 28 列，第 6 行为表头，数据行 44 条
const SAMPLE_PATH = path.resolve(process.cwd(), 'Reference_doc/BOM参考示例/BOM报价单.xls')

/** 断言归一化数值（用相对误差比较，避免浮点误差干扰） */
function expectBase(kind: ComponentKind, raw: string, expected: number): void {
  const normalized = normalizeValue(kind, raw)
  expect(normalized, `${raw} 应能解析`).not.toBeNull()
  expect(normalized!.base / expected).toBeCloseTo(1, 9)
}

describe('BOM 报价单解析', () => {
  let result: BomParseResult

  beforeAll(() => {
    result = parseBomFile(SAMPLE_PATH)
  })

  it('解析报价单元信息', () => {
    expect(result.meta.bomNo).toBe('BOM261215000783')
    expect(result.meta.purchaseSets).toBe(1)
    expect(result.meta.bomName).toBeTruthy()
    expect(result.meta.uploadedAt).toBeTruthy()
    expect(result.meta.fileName).toBe('BOM报价单.xls')
  })

  it('需求行与采购行数量正确', () => {
    expect(result.demandLines).toHaveLength(44)
    expect(result.purchaseLines).toHaveLength(44)
    expect(result.purchaseLines.filter((line) => line.imported)).toHaveLength(38)
    expect(
      result.purchaseLines.filter((line) => line.skipReason === '购买数量无效')
    ).toHaveLength(6)
  })

  it('电容行字段完整（C29277）', () => {
    const line = result.purchaseLines.find((item) => item.supplierCode === 'C29277')
    expect(line).toBeDefined()
    expect(line!.quantity).toBe(10)
    expect(line!.unitPrice).toBe(0.157)
    expect(line!.kind).toBe('C')
    expect(line!.category).toBe('电容')
    expect(line!.package).toBe('0805')
    expect(line!.value).toContain('22uF')
  })

  it('SOD 封装识别为二极管（C19077497）', () => {
    const line = result.purchaseLines.find((item) => item.supplierCode === 'C19077497')
    expect(line!.kind).toBe('D')
  })

  it('发光二极管行存在（C5349940）', () => {
    const line = result.purchaseLines.find((item) => item.supplierCode === 'C5349940')
    expect(line!.kind).toBe('LED')
  })

  it('需询价的商品单价为 null（C19702）', () => {
    const line = result.purchaseLines.find((item) => item.supplierCode === 'C19702')
    expect(line!.quantity).toBe(20)
    expect(line!.unitPrice).toBeNull()
    expect(line!.subtotal).toBeNull()
  })

  it('待确认状态采购行有 4 条', () => {
    expect(result.purchaseLines.filter((line) => line.matchStatus === '待确认')).toHaveLength(4)
  })

  it('无法匹配的行给出 warnings 提示', () => {
    expect(result.demandLines.filter((line) => line.matchStatus === '无法匹配')).toHaveLength(6)
    expect(result.warnings.length).toBeGreaterThan(0)
    expect(result.warnings.some((text) => text.includes('无法匹配'))).toBe(true)
  })

  it('需求行带上原始型号/品牌；没有备损量列时按 0', () => {
    const first = result.demandLines.find((line) => line.no === '1')
    expect(first).toBeDefined()
    expect(first!.quantity).toBe(5)
    // 样例报价单没有“备损量”列，按 0 处理，不用购买数量推断
    expect(first!.spareQuantity).toBe(0)
    // 原始型号/品牌列也为空
    expect(first!.originalMpn).toBeNull()
    expect(first!.originalBrand).toBeNull()

    const second = result.demandLines.find((line) => line.no === '2')
    expect(second!.quantity).toBe(2)
    expect(second!.spareQuantity).toBe(0)
  })
})

describe('通用 BOM 表头', () => {
  it('非立创报价单只要有可识别表头和有效数量也能解析', () => {
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ['序号', '封装', '值', '数量', '位号', '名称', '品牌', '供应商编号', '购买数量'],
        ['1', '0603', '100nF', '2', 'C1', '贴片电容', 'Samsung', 'C123', '2']
      ]),
      'BOM'
    )
    const file = path.join(tmpdir(), `generic-bom-${process.pid}-${Date.now()}.xlsx`)
    XLSX.writeFile(workbook, file)

    try {
      const parsed = parseBomFile(file)
      expect(parsed.demandLines).toHaveLength(1)
      expect(parsed.demandLines[0]).toMatchObject({
        no: '1',
        footprint: '0603',
        value: '100nF',
        quantity: 2,
        designators: 'C1',
        supplierPart: 'C123',
        kind: 'C',
        spareQuantity: 0
      })
      expect(parsed.purchaseLines[0]).toMatchObject({
        supplierCode: 'C123',
        name: '贴片电容',
        brand: 'Samsung',
        quantity: 2
      })
    } finally {
      rmSync(file, { force: true })
    }
  })
})

describe('元件值归一化', () => {
  it('电容值换算到法拉', () => {
    expectBase('C', '22uF', 2.2e-5)
    expectBase('C', '100nF', 1e-7)
    expectBase('C', '4.7uF', 4.7e-6)
  })

  it('1uF 与 1000nF 视为同一值', () => {
    expect(isSameValue('C', '1uF', '1000nF')).toBe(true)
    expect(isSameValue('C', '22uF', '10uF')).toBe(false)
  })

  it('电阻值换算到欧姆', () => {
    expect(normalizeValue('R', '499R')!.base).toBe(499)
    expect(normalizeValue('R', '0R')!.base).toBe(0)
    expect(normalizeValue('R', '1K')!.base).toBe(1000)
    expect(normalizeValue('R', '10kΩ')!.base).toBe(10000)
    expectBase('R', '500mΩ', 0.5)
    expectBase('R', '52.3Ω', 52.3)
  })

  it('电感值换算到亨利', () => {
    expectBase('L', '1uH', 1e-6)
    expectBase('L', '2.2uH', 2.2e-6)
  })

  it('无法解析的值返回 null，任一方为 null 时不相等', () => {
    expect(normalizeValue('C', 'abc')).toBeNull()
    expect(normalizeValue('OTHER', '22uF')).toBeNull()
    expect(isSameValue('C', '22uF', null)).toBe(false)
  })
})

describe('元件类型识别', () => {
  it('封装前缀优先', () => {
    expect(detectKind({ footprint: 'C0603' })).toBe('C')
    expect(detectKind({ footprint: 'R0402' })).toBe('R')
    expect(detectKind({ footprint: 'L0603' })).toBe('L')
    expect(detectKind({ footprint: 'LED-SMD_L2.0-W1.3_APTD2012SF4C' })).toBe('LED')
    expect(
      detectKind({ footprint: 'SOD-123FL_L2.7-W1.8-LS3.8-RD', category: '三极管/MOS管/晶体管' })
    ).toBe('D')
    expect(detectKind({ footprint: 'HC-49S_L11.0-W4.7-P4.88' })).toBe('OTHER')
  })

  it('目录用于无封装前缀的器件', () => {
    expect(detectKind({ category: '电容' })).toBe('C')
    expect(detectKind({ category: '电阻' })).toBe('R')
    expect(detectKind({ category: '电感/线圈/变压器' })).toBe('L')
    expect(detectKind({ category: '光电器件' })).toBe('LED')
    expect(detectKind({ category: '磁珠/滤波器/EMI优化' })).toBe('OTHER')
  })

  it('值后缀兜底', () => {
    expect(detectKind({ value: '22uF' })).toBe('C')
    expect(detectKind({ value: '499R' })).toBe('R')
    expect(detectKind({ value: '2.2uH' })).toBe('L')
    expect(detectKind({})).toBe('OTHER')
  })
})
