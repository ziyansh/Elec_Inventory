// BOM 核对的本地重算：改选条目 / 忽略后在这里同步状态与摘要。
// 判定口径与主进程 bom/matcher.ts 保持一致，避免两处显示不一致。
import type {
  DemandCheckLine,
  DemandCheckSummary,
  DemandLine,
  Item,
  MatchCandidate
} from '@shared/types'

/** 实际需求数量 = 原始需求数量 + 备损量 */
export function requiredQuantityOf(line: DemandLine): number {
  return Math.max(0, line.quantity) + Math.max(0, line.spareQuantity ?? 0)
}

/** 封装是否等价：与 matcher.ts 同口径（去空格转大写，包含且长度差 ≤ 4） */
export function isSamePackageValue(
  left: string | null | undefined,
  right: string | null | undefined
): boolean {
  const a = (left ?? '').replace(/\s+/g, '').toUpperCase()
  const b = (right ?? '').replace(/\s+/g, '').toUpperCase()
  if (a === '' || b === '') return false
  if (a === b) return true
  const contained = a.includes(b) || b.includes(a)
  return contained && Math.abs(a.length - b.length) <= 4
}

/** 取当前选中的库存条目：手动改选的条目会被并入候选，因此必然能取到 */
export function selectedItemOf(line: DemandCheckLine): Item | null {
  if (line.selectedItemId === null) return null
  return line.candidates.find((candidate) => candidate.item.id === line.selectedItemId)?.item ?? null
}

/** 把条目并入候选列表（同 id 去重），保证表格与详情能展示名称与商品编号 */
function withCandidate(line: DemandCheckLine, item: Item): MatchCandidate[] {
  if (line.candidates.some((candidate) => candidate.item.id === item.id)) return line.candidates
  // 手动选择的条目没有服务端打分，这里记 0 分，仅用于展示
  return [...line.candidates, { item, score: 0 }]
}

/**
 * 按选中条目重算一行：无选中 → missing（库存 0、缺口 = 实际需求数量）；
 * 库存 >= 需求 → sufficient；否则 insufficient。最终仍会由 reallocate 统一分配库存。
 */
export function applySelection(line: DemandCheckLine, item: Item | null): DemandCheckLine {
  const required = requiredQuantityOf(line)
  if (!item) {
    return {
      ...line,
      selectedItemId: null,
      manualMatched: false,
      status: 'missing',
      stockQuantity: 0,
      shortage: required
    }
  }

  const enough = item.quantity >= required
  return {
    ...line,
    candidates: withCandidate(line, item),
    selectedItemId: item.id,
    manualMatched: false,
    status: enough ? 'sufficient' : 'insufficient',
    stockQuantity: item.quantity,
    shortage: enough ? 0 : required - item.quantity
  }
}

/** 取消匹配：清空选中条目并回落到缺失，保留候选列表以便再次选择 */
export function clearMatch(line: DemandCheckLine): DemandCheckLine {
  return applySelection(line, null)
}

/** 忽略该行：缺口按 0 计，保留当前选中条目以便取消忽略时恢复 */
export function ignoreLine(line: DemandCheckLine): DemandCheckLine {
  return { ...line, status: 'ignored', shortage: 0 }
}

/**
 * 按行顺序分配库存：同一库存条目被多行选中时，先满足靠前的行，
 * 靠后的行使用剩余库存判定，从而实时反映“合计需求是否超过库存”。
 */
export function reallocate(lines: DemandCheckLine[]): DemandCheckLine[] {
  const used = new Map<number, number>()

  return lines.map((line) => {
    if (line.status === 'ignored') return { ...line, shortage: 0 }

    const required = requiredQuantityOf(line)
    const item = selectedItemOf(line)
    if (!item) {
      return { ...line, status: 'missing', stockQuantity: 0, shortage: required }
    }

    // 人工匹配：直接视为通过全部检查，不占库存、不显示缺口与警告
    if (line.manualMatched) {
      return { ...line, status: 'sufficient', stockQuantity: item.quantity, shortage: 0 }
    }

    const consumed = used.get(item.id) ?? 0
    const available = Math.max(0, item.quantity - consumed)
    const taken = Math.min(required, available)
    used.set(item.id, consumed + taken)

    const shortage = required - taken
    return {
      ...line,
      status: shortage > 0 ? 'insufficient' : 'sufficient',
      stockQuantity: item.quantity,
      shortage
    }
  })
}

/** 汇总：总缺口只累加非忽略行的缺口 */
export function summarize(lines: DemandCheckLine[]): DemandCheckSummary {
  const summary: DemandCheckSummary = {
    total: lines.length,
    sufficient: 0,
    insufficient: 0,
    missing: 0,
    ignored: 0,
    totalShortage: 0
  }

  for (const line of lines) {
    summary[line.status] += 1
    if (line.status !== 'ignored') summary.totalShortage += line.shortage
  }

  return summary
}
