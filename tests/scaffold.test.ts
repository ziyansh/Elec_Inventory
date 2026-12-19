import { describe, expect, it } from 'vitest'
import { CHANNELS } from '../src/shared/channels'
import type { ComponentKind, InventoryStats } from '../src/shared/types'

// 脚手架占位测试：锁定共享契约中的通道字符串与类型取值，防止后续任务意外改名
describe('IPC 通道契约', () => {
  it('通道字符串与约定一致', () => {
    expect(CHANNELS.INVENTORY_LIST).toBe('inventory:list')
    expect(CHANNELS.INVENTORY_PRICE_HISTORY).toBe('inventory:priceHistory')
    expect(CHANNELS.BOM_PARSE).toBe('bom:parse')
    expect(CHANNELS.PURCHASE_COMMIT).toBe('purchase:commit')
    expect(CHANNELS.WIN_MAXIMIZED_CHANGED).toBe('window:maximizedChanged')
  })

  it('通道值唯一', () => {
    const values = Object.values(CHANNELS)
    expect(new Set(values).size).toBe(values.length)
  })
})

describe('共享类型', () => {
  it('元件类型覆盖基础品类', () => {
    const kinds: ComponentKind[] = ['C', 'R', 'L', 'D', 'LED', 'OTHER']
    expect(kinds).toHaveLength(6)
  })

  it('统计结构可构造', () => {
    const stats: InventoryStats = {
      totalItems: 0,
      totalQuantity: 0,
      byKind: { C: 0, R: 0, L: 0, D: 0, LED: 0, OTHER: 0 },
      categories: []
    }
    expect(stats.byKind.OTHER).toBe(0)
  })
})
