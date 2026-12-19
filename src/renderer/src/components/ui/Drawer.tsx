import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useApp } from '../../store/AppContext'
import { X } from '../icons'
import IconButton from './IconButton'

export interface DrawerProps {
  open: boolean
  onClose(): void
  title?: ReactNode
  children: ReactNode
  /** 底部操作区（可选） */
  footer?: ReactNode
  /** 抽屉宽度（px） */
  width?: number
}

/** 右侧滑出抽屉：遮罩点击或 Esc 关闭，动效为 spring */
export default function Drawer({
  open,
  onClose,
  title,
  children,
  footer,
  width = 420
}: DrawerProps): React.JSX.Element {
  const reduceMotion = useReducedMotion()
  const { t } = useApp()

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.div
            className="absolute inset-0 bg-black/45"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            className="absolute right-0 top-0 flex h-full flex-col border-l border-[var(--border)] bg-[var(--bg-elevated)] shadow-[var(--shadow)]"
            style={{ width }}
            initial={reduceMotion ? { opacity: 0 } : { x: '100%' }}
            animate={reduceMotion ? { opacity: 1 } : { x: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          >
            <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] px-4">
              <div className="min-w-0 truncate text-sm font-semibold text-[var(--text)]">{title}</div>
              <IconButton label={t('actions.close')} size="sm" onClick={onClose}>
                <X size={15} />
              </IconButton>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
            {footer && (
              <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--border)] px-4 py-3">
                {footer}
              </footer>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  )
}
