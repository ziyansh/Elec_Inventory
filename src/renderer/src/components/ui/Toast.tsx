import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import type { ReactNode } from 'react'
import { useToastQueue } from '../../store/AppContext'
import type { ToastType } from '../../store/AppContext'
import { AlertTriangle, Check, Info } from '../icons'

const TONE: Record<ToastType, { icon: ReactNode; className: string }> = {
  success: { icon: <Check size={15} />, className: 'text-[var(--success)]' },
  error: { icon: <AlertTriangle size={15} />, className: 'text-[var(--danger)]' },
  info: { icon: <Info size={15} />, className: 'text-[var(--accent)]' }
}

/** 右下角 toast 容器：从右侧滑入，队列由 AppContext 维护 */
export default function ToastViewport(): React.JSX.Element {
  const toasts = useToastQueue()
  const reduceMotion = useReducedMotion()

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[80] flex w-[320px] flex-col gap-2">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 32 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 32 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            role="status"
            className="pointer-events-auto flex items-start gap-2.5 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2.5 shadow-[var(--shadow)]"
          >
            <span className={`mt-0.5 shrink-0 ${TONE[toast.type].className}`}>
              {TONE[toast.type].icon}
            </span>
            <p className="text-[13px] leading-5 text-[var(--text)]">{toast.message}</p>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
