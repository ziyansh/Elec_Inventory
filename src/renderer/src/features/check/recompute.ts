// BOM 核对的本地重算：改选条目 / 忽略后在这里同步状态与摘要。
// 判定口径与主进程 bom/matcher.ts 保持一致，避免两处显示不一致。
import type { DemandCheckLine, DemandCheckSummary, Item, MatchCandidate } from '@shared/types'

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
 * 按选中条目重算一行：无选中 → missing（库存 0、缺口 = 需求数量）；
 * 库存 >= 需求 → sufficient；否则 insufficient。与主进程 matcher 口径一致。
 */
export function applySelection(line: DemandCheckLine, item: Item | null): DemandCheckLine {
  if (!item) {
    return {
      ...line,
      selectedItemId: null,
      status: 'missing',
      stockQuantity: 0,
      shortage: line.quantity
    }
  }

  const enough = item.quantity >= line.quantity
  return {
    ...line,
    candidates: withCandidate(line, item),
    selectedItemId: item.id,
    status: enough ? 'sufficient' : 'insufficient',
    stockQuantity: item.quantity,
    shortage: enough ? 0 : line.quantity - item.quantity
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
