import { getDatabase } from './index'
import type { AppSettings, Language, ThemeMode } from '../../shared/types'

// 设置持久化：settings 表以单行 JSON 存储（key = 'app_settings'）。
// 读取时校验枚举取值，避免历史数据或手改 JSON 造成非法状态。

const SETTINGS_KEY = 'app_settings'

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  language: 'zh-CN',
  showPrice: true
}

const THEMES: ThemeMode[] = ['system', 'light', 'dark']
const LANGUAGES: Language[] = ['zh-CN', 'en-US']

/** 把任意对象收敛成合法的 AppSettings，非法字段回落默认值 */
function normalize(raw: Partial<AppSettings> | null | undefined): AppSettings {
  const merged: AppSettings = { ...DEFAULT_SETTINGS, ...(raw ?? {}) }
  return {
    theme: THEMES.includes(merged.theme) ? merged.theme : DEFAULT_SETTINGS.theme,
    language: LANGUAGES.includes(merged.language) ? merged.language : DEFAULT_SETTINGS.language,
    showPrice: typeof merged.showPrice === 'boolean' ? merged.showPrice : DEFAULT_SETTINGS.showPrice
  }
}

/** 读取设置（无记录 / 解析失败均返回默认值） */
export function getSettings(): AppSettings {
  const row = getDatabase().prepare('SELECT value FROM settings WHERE key = ?').get(SETTINGS_KEY) as
    | { value: string }
    | undefined
  if (!row) return { ...DEFAULT_SETTINGS }
  try {
    return normalize(JSON.parse(row.value) as Partial<AppSettings>)
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

/** 局部更新设置：合并后持久化并返回最新完整设置 */
export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const next = normalize({ ...getSettings(), ...patch })
  getDatabase()
    .prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    )
    .run(SETTINGS_KEY, JSON.stringify(next))
  return next
}
