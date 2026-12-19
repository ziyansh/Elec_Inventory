import { useEffect, useState } from 'react'
import { useApp } from '../../store/AppContext'
import { Logo, Minus, Restore, Square, X } from '../icons'

// 自绘标题栏：整条为拖拽区，右侧按钮区显式 no-drag，才能正常点击
const BUTTON_CLASS =
  'no-drag flex h-full w-[46px] items-center justify-center text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text)]'

export default function TitleBar(): React.JSX.Element {
  const { t } = useApp()
  const [maximized, setMaximized] = useState(false)

  // 主进程在窗口最大化 / 还原时推送状态，用于切换图标
  useEffect(() => window.api.window.onMaximizedChange(setMaximized), [])

  return (
    <header className="drag-region flex h-11 shrink-0 items-center border-b border-[var(--border)] bg-[var(--bg-elevated)]">
      <div className="flex items-center gap-2 pl-3.5">
        <Logo size={18} className="text-[var(--accent)]" />
        <span className="text-[13px] font-medium tracking-wide text-[var(--text)]">
          {t('app.name')}
        </span>
      </div>

      {/* 中间留白即为可拖拽区域 */}
      <div className="h-full flex-1" />

      <div className="flex h-full items-center">
        <button
          type="button"
          title={t('window.minimize')}
          aria-label={t('window.minimize')}
          className={BUTTON_CLASS}
          onClick={() => window.api.window.minimize()}
        >
          <Minus size={15} />
        </button>
        <button
          type="button"
          title={maximized ? t('window.restore') : t('window.maximize')}
          aria-label={maximized ? t('window.restore') : t('window.maximize')}
          className={BUTTON_CLASS}
          onClick={() => window.api.window.toggleMaximize()}
        >
          {maximized ? <Restore size={14} /> : <Square size={13} />}
        </button>
        <button
          type="button"
          title={t('window.close')}
          aria-label={t('window.close')}
          className={`${BUTTON_CLASS} hover:bg-[var(--danger-strong)] hover:text-white`}
          onClick={() => window.api.window.close()}
        >
          <X size={16} />
        </button>
      </div>
    </header>
  )
}
