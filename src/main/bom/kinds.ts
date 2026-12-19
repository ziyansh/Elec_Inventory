// 基础元件类型识别：从 Footprint / 立创目录 / 元件值三类线索推断器件大类。
// 线索可信度：封装前缀 > 目录 > 值后缀，命中即返回，避免多重规则互相覆盖。
import type { ComponentKind } from '../../shared/types'

/** 识别入参：四个线索全部可选，缺省按空处理 */
export interface KindInput {
  footprint?: string | null
  /** 元件值（如 22uF、499R），仅作兜底线索 */
  value?: string | null
  /** 立创目录（如 电容、电阻、磁珠/滤波器/EMI优化） */
  category?: string | null
  /** 商品名称，作为上下文保留（当前规则不直接使用） */
  name?: string | null
}

export function detectKind(input: KindInput): ComponentKind {
  // 1) 封装前缀最可靠：立创的 C/R/L/D 前缀直接对应器件类型
  const footprint = (input.footprint ?? '').replace(/\s+/g, '').toUpperCase()
  if (footprint.startsWith('LED')) return 'LED'
  if (/^C\d/.test(footprint)) return 'C'
  if (/^R\d/.test(footprint)) return 'R'
  // 注意：0603 磁珠常被写成 L0603（对应 L3 位号），这里会先命中 L 前缀而判为电感，
  // 与立创目录“磁珠/滤波器/EMI优化”不一致，属可接受的既有数据约定。
  if (/^L\d/.test(footprint)) return 'L'
  if (/^D\d/.test(footprint)) return 'D'
  // 二极管类封装：SOD 系列、DO- 系列、SMA/SMB/SMC 系列（如 SMA-TH_... 射频座也按此规则归为二极管）
  if (footprint.includes('SOD') || footprint.startsWith('DO-') || /^SM[ABC]/.test(footprint)) return 'D'

  // 2) 立创目录：非空时即可定论，未列出的目录一律归入其他
  const category = (input.category ?? '').replace(/\s+/g, '')
  if (category) {
    if (category.includes('电容')) return 'C'
    if (category.includes('电阻')) return 'R'
    if (/电感|线圈|变压器/.test(category)) return 'L'
    if (category.includes('光电器件')) return 'LED'
    return 'OTHER'
  }

  // 3) 值后缀兜底：处理封装前缀缺失、只有 Value 的原始需求行
  const value = (input.value ?? '').replace(/\s+/g, '')
  if (/^[\d.]+\s*[pnuµmM]?F$/i.test(value)) return 'C'
  // 电阻：499R / 0R / 500mΩ / 10kΩ / OHM 后缀
  if (/^[\d.]+\s*[kKmM]?(R|Ω|OHM)$/i.test(value)) return 'R'
  if (/^[\d.]+\s*[pnuµmM]?H$/i.test(value)) return 'L'

  return 'OTHER'
}
