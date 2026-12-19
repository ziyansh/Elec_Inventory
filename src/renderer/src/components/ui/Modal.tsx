import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

export interface ModalProps {
  open: boolean
  onClose(): void
  title?: ReactNode
  children: ReactNode
  /** 底部操作区，通常放取消 / 确认按钮 */
  footer?: ReactNode
  /** 弹窗最大宽度（px） */
  width?: number
}

/** 居中弹窗：遮罩点击或 Esc 关闭 */
export default function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  width = 440
}: ModalProps): React.JSX.Element {
  const reduceMotion = useReducedMotion()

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
        // 弹窗层级固定高于抽屉（抽屉 z-50），保证从抽屉里打开的弹窗能盖住抽屉
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-6">
          <motion.div
            className="absolute inset-0 z-[70] bg-black/45"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            className="relative z-[71] flex max-h-full w-full flex-col overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)] shadow-[var(--shadow)]"
            style={{ maxWidth: width }}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            {title && (
              <header className="border-b border-[var(--border)] px-4 py-3 text-sm font-semibold text-[var(--text)]">
                {title}
              </header>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
            {footer && (
              <footer className="flex items-center justify-end gap-2 border-t border-[var(--border)] px-4 py-3">
                {footer}
              </footer>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
