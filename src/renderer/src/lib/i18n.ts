import type { Language } from '@shared/types'
import zhCommon from '../locales/zh-CN/common'
import zhInventory from '../locales/zh-CN/inventory'
import zhImportBom from '../locales/zh-CN/importBom'
import zhCheck from '../locales/zh-CN/check'
import zhSettings from '../locales/zh-CN/settings'
import enCommon from '../locales/en-US/common'
import enInventory from '../locales/en-US/inventory'
import enImportBom from '../locales/en-US/importBom'
import enCheck from '../locales/en-US/check'
import enSettings from '../locales/en-US/settings'

// 轻量 i18n：按“命名空间 + 键”组织词典，不引入第三方库。
// 约定：
//   1. 键的第一个点号前若为已注册命名空间（inventory/importBom/check/settings/common），
//      则该段视为命名空间，其余部分为词典内的键，例如 t('inventory.title')。
//   2. 否则整个键都在 common 命名空间中查找，例如 t('nav.inventory')、t('value.kind.C')。
//   3. 当前语言缺失时回落到 zh-CN，仍然缺失则原样返回 key。
//   4. 支持 {name} 形式的插值：t('x.y', { count: 3 })。
export type TranslationVars = Record<string, string | number>
export type Translator = (key: string, vars?: TranslationVars) => string

type NamespaceDictionary = Record<string, string>
type Dictionary = Record<string, NamespaceDictionary>

const zhCN: Dictionary = {
  common: zhCommon,
  inventory: zhInventory,
  importBom: zhImportBom,
  check: zhCheck,
  settings: zhSettings
}

const enUS: Dictionary = {
  common: enCommon,
  inventory: enInventory,
  importBom: enImportBom,
  check: enCheck,
  settings: enSettings
}

const DICTIONARIES: Record<Language, Dictionary> = {
  'zh-CN': zhCN,
  'en-US': enUS
}

// 命名空间列表以 zh-CN 为准（双语词典必须保持键一致）
const NAMESPACES = new Set(Object.keys(zhCN))

/** 在单个词典中解析键，找不到返回 undefined */
function lookup(dictionary: Dictionary, key: string): string | undefined {
  const dotIndex = key.indexOf('.')
  if (dotIndex > 0) {
    const namespace = key.slice(0, dotIndex)
    if (NAMESPACES.has(namespace)) {
      const found = dictionary[namespace]?.[key.slice(dotIndex + 1)]
      if (found) return found
    }
  }
  return dictionary.common?.[key]
}

/** 把模板里的 {placeholder} 替换为实际值 */
function interpolate(template: string, vars: TranslationVars): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name]
    return value === undefined ? match : String(value)
  })
}

/** 翻译函数：当前语言 → zh-CN → 原 key */
export function translate(language: Language, key: string, vars?: TranslationVars): string {
  const text = lookup(DICTIONARIES[language], key) ?? lookup(zhCN, key) ?? key
  return vars ? interpolate(text, vars) : text
}
