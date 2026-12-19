// 展示层格式化工具：价格 / 数量 / 时间统一在此处处理，避免各页面各写一套。

/** 空值占位符（表格里统一显示为长破折号） */
export const EMPTY_TEXT = '—'

/**
 * 格式化单价：showPrice 为 false 时（价格隐藏模式）一律返回占位符。
 * 显示时带 ¥ 前缀，最多 4 位小数，并去掉多余的 0。
 */
export function formatPrice(value: number | null | undefined, showPrice: boolean): string {
  if (!showPrice) return EMPTY_TEXT
  if (value === null || value === undefined || !Number.isFinite(value)) return EMPTY_TEXT
  const fixed = (Math.round(value * 10000) / 10000).toFixed(4)
  const trimmed = fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed
  return `¥${trimmed}`
}

/** 格式化数量：千分位分隔，最多保留 4 位小数 */
export function formatQuantity(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return EMPTY_TEXT
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(value)
}

/** 解析 ISO 时间串，非法输入返回 null */
function parseIso(iso: string | null | undefined): Date | null {
  if (!iso) return null
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/** 本地时间 YYYY-MM-DD HH:mm */
export function formatDateTime(iso: string | null | undefined): string {
  const date = parseIso(iso)
  if (!date) return EMPTY_TEXT
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** 本地日期 YYYY-MM-DD */
export function formatDate(iso: string | null | undefined): string {
  const date = parseIso(iso)
  if (!date) return EMPTY_TEXT
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
