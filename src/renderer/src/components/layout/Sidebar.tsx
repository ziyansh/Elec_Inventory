import { useEffect, useState } from 'react'
import { useApp } from '../../store/AppContext'
import type { PageKey } from '../../store/AppContext'
import { Box, ClipboardCheck, Settings, Upload } from '../icons'
import type { IconProps } from '../icons'

interface NavItem {
  key: PageKey
  labelKey: string
  icon: (props: IconProps) => React.JSX.Element
}

const NAV_ITEMS: NavItem[] = [
  { key: 'inventory', labelKey: 'nav.inventory', icon: Box },
  { key: 'import', labelKey: 'nav.import', icon: Upload },
  { key: 'check', labelKey: 'nav.check', icon: ClipboardCheck },
  { key: 'settings', labelKey: 'nav.settings', icon: Settings }
]

export default function Sidebar(): React.JSX.Element {
  const { page, navigate, t } = useApp()
  const [version, setVersion] = useState('0.1.0')

  // 底部版本号取自主进程（与 package.json 一致），读取失败时保留兜底值
  useEffect(() => {
    let alive = true
    window.api.app
      .info()
      .then((info) => {
        if (alive) setVersion(info.version)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  return (
    <aside className="flex w-[220px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg)]">
      <nav className="flex flex-col gap-1 px-2.5 py-3">
        {NAV_ITEMS.map((item) => {
          const active = item.key === page
          const ItemIcon = item.icon
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => navigate(item.key)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex h-9 items-center gap-2.5 rounded-[9px] px-3 text-[13px] transition-colors ${
                active
                  ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text)]'
              }`}
            >
              {active && (
                <span className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-r bg-[var(--accent)]" />
              )}
              <ItemIcon size={16} className="shrink-0" />
              <span className="truncate">{t(item.labelKey)}</span>
            </button>
          )
        })}
      </nav>

      <div className="mt-auto border-t border-[var(--border)] px-4 py-3 text-[11px] text-[var(--text-faint)]">
        v{version}
      </div>
    </aside>
  )
}
