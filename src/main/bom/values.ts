// 元件值归一化：把 "22uF"、"1K"、"500mΩ" 之类的写法换算成同一单位族下的基准数值，
// 供 BOM 需求核对时做相等比较（避免 "1uF" 与 "1000nF" 被当成不同物料）。
import type { ComponentKind } from '../../shared/types'

/** 归一化后的单位族：电容法、电阻欧姆、电感亨 */
export type ValueUnit = 'F' | 'Ω' | 'H'

/** 归一化结果：base 为换算到基准单位后的数值 */
export interface NormalizedValue {
  base: number
  unit: ValueUnit
}

// 前缀倍率（10 的幂）。注意 m = 1e-3 与 M = 1e6 大小写敏感，不可用忽略大小写的方式匹配
const PREFIX_EXPONENT: Record<string, number> = {
  p: -12,
  n: -9,
  u: -6,
  m: -3,
  k: 3,
  K: 3,
  M: 6
}

/** 清洗文本：去空白、全角括号转半角、统一 Ω/µ 符号、剥离容差与比较符号 */
function clean(raw: string): string {
  return raw
    .replace(/[（]/g, '(')
    .replace(/[）]/g, ')')
    .replace(/[\u2126\u03A9]/g, 'Ω') // U+2126 OHM SIGN 与 U+03A9 希腊字母 Ω 统一
    .replace(/[\u00B5\u03BC]/g, 'u') // µ / μ 统一成 u，前缀表只需一项
    .replace(/\s+/g, '')
    .replace(/±?\d+(?:\.\d+)?%/g, '') // 容差，如 ±20%
    .replace(/[±<>≤≥=]/g, '') // 比较/范围符号
}

/** 按数值文本与前缀换算出基准单位数值 */
function toBase(numberText: string, prefix: string | undefined): number {
  const value = Number(numberText)
  const exponent = prefix ? PREFIX_EXPONENT[prefix] ?? 0 : 0
  return value * Math.pow(10, exponent)
}

/** 按器件类型决定单位族；非 C/R/L 无法归一化 */
function unitOf(kind: ComponentKind): ValueUnit | null {
  if (kind === 'C') return 'F'
  if (kind === 'R') return 'Ω'
  if (kind === 'L') return 'H'
  return null
}

/**
 * 归一化元件值。无法解析（类型无关、缺少单位、非数值）时返回 null。
 */
export function normalizeValue(
  kind: ComponentKind,
  raw: string | null | undefined
): NormalizedValue | null {
  if (!raw) return null
  const unit = unitOf(kind)
  if (!unit) return null
  const text = clean(raw)
  if (!text) return null

  if (unit === 'Ω') {
    // 电阻优先匹配带单位的写法（Ω / R / OHM，允许 p~M 前缀），R 后缀等价于 Ω
    const withUnit = /(\d+(?:\.\d+)?)([pnukKM]?)(?:Ω|R|OHM)/i.exec(text)
    if (withUnit) return { base: toBase(withUnit[1], withUnit[2]), unit }
    // 兼容省略单位、只写前缀的写法（如 1K = 1000Ω）；纯数字不猜单位，按无法解析处理
    const prefixOnly = /(\d+(?:\.\d+)?)([kKMm])/.exec(text)
    if (prefixOnly) return { base: toBase(prefixOnly[1], prefixOnly[2]), unit }
    return null
  }

  const pattern =
    unit === 'F' ? /(\d+(?:\.\d+)?)([pnukKM]?)(?:F|f)/ : /(\d+(?:\.\d+)?)([pnukKM]?)(?:H|h)/
  const matched = pattern.exec(text)
  if (!matched) return null
  return { base: toBase(matched[1], matched[2]), unit }
}

/**
 * 判断两个元件值是否等价（同一单位族，相对误差 1e-6）。
 * 任一方无法解析时返回 false。
 */
export function isSameValue(
  kind: ComponentKind,
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  const left = normalizeValue(kind, a)
  const right = normalizeValue(kind, b)
  if (!left || !right) return false
  const scale = Math.max(Math.abs(left.base), Math.abs(right.base))
  if (scale === 0) return true
  return Math.abs(left.base - right.base) / scale <= 1e-6
}

/** 仅用于界面展示：返回去掉首尾空白的原始文本，空值返回空串 */
export function formatValue(_kind: ComponentKind, raw: string | null | undefined): string {
  return (raw ?? '').trim()
}
