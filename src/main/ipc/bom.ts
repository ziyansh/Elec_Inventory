import { ipcMain } from 'electron'
import { CHANNELS } from '../../shared/channels'
import type { BomParseResult, DemandCheckResult, DemandLine, MatchCandidate } from '../../shared/types'
import { analyzeDemand, searchCandidates } from '../bom/matcher'
import { detectKind } from '../bom/kinds'
import { parseBomFile } from '../bom/parser'
import { listItems } from '../db/items'
import { annotatePurchaseActions } from '../services/purchase'

// BOM IPC：解析文件、需求核对、候选检索。采购导入见 purchase.ts
export function registerBomIpc(): void {
  // 解析失败（文件损坏、表头无法识别）直接抛出，由渲染层提示用户
  ipcMain.handle(CHANNELS.BOM_PARSE, (_event, filePath: string): BomParseResult => {
    const parsed = parseBomFile(filePath)
    // 结合当前库存，给每行标注“新增器件 / 增加器件 / 无法匹配”
    return { ...parsed, purchaseLines: annotatePurchaseActions(parsed.purchaseLines) }
  })

  // 需求核对：每次核对都取最新库存全量，匹配与统计见 bom/matcher.ts
  // 渲染层修改需求封装/参数后也会调用本通道，因此这里按最新字段重算元件类型
  ipcMain.handle(CHANNELS.BOM_CHECK, (_event, lines: DemandLine[]): DemandCheckResult => {
    const normalized = lines.map((line) => ({
      ...line,
      kind: detectKind({ footprint: line.footprint, value: line.value })
    }))
    return analyzeDemand(normalized, listItems({}))
  })

  // 候选检索：人工改选库存条目时使用，search 为空则返回自动候选
  ipcMain.handle(
    CHANNELS.BOM_CANDIDATES,
    (_event, line: DemandLine, search: string): MatchCandidate[] => {
      return searchCandidates(line, listItems({}), search ?? '')
    }
  )
}
