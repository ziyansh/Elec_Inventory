import type { ThemeMode } from '@shared/types'
import { useApp } from '../../store/AppContext'

// 主题三选一：卡片式单选，点击即时生效，预览色块只用中性色以保证两种主题下都清晰。

/** 深色预览的底色（近黑） */
const DARK_PREVIEW = '#0d1014'
/** 浅色预览的底色（白灰） */
const LIGHT_PREVIEW = '#eceef2'
/** 系统预览：左上深、右下浅，表示半黑半白 */
const SYSTEM_PREVIEW = `linear-gradient(135deg, ${DARK_PREVIEW} 0 50%, ${LIGHT_PREVIEW} 50% 100%)`

interface ThemeOption {
  value: ThemeMode
  labelKey: string
  preview: string
}

const THEME_OPTIONS: ThemeOption[] = [
  { value: 'system', labelKey: 'theme.system', preview: SYSTEM_PREVIEW },
  { value: 'light', labelKey: 'theme.light', preview: LIGHT_PREVIEW },
  { value: 'dark', labelKey: 'theme.dark', preview: DARK_PREVIEW }
]

export interface ThemeSelectorProps {
  value: ThemeMode
  onChange(theme: ThemeMode): void
}

export default function ThemeSelector({ value, onChange }: ThemeSelectorProps): React.JSX.Element {
  const { t } = useApp()

  return (
    <div role="radiogroup" aria-label={t('theme.label')} className="grid grid-cols-3 gap-3">
      {THEME_OPTIONS.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={`flex flex-col gap-2 rounded-[10px] border p-2.5 text-left transition-colors ${
              selected
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <span
              aria-hidden="true"
              className="block h-12 w-full rounded-[6px] border border-[var(--border)]"
              style={{ background: option.preview }}
            />
            <span
              className={`text-[12.5px] ${
                selected ? 'font-medium text-[var(--accent)]' : 'text-[var(--text-muted)]'
              }`}
            >
              {t(option.labelKey)}
            </span>
          </button>
        )
      })}
    </div>
  )
}
