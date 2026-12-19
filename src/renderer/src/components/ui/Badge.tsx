import type { CSSProperties, ReactNode } from 'react'

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger'

export interface BadgeProps {
  tone?: BadgeTone
  children: ReactNode
  className?: string
  style?: CSSProperties
}

const TONE_CLASS: Record<BadgeTone, string> = {
  neutral:
    'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-muted)]',
  accent: 'border-transparent bg-[var(--accent-soft)] text-[var(--accent)]',
  success: 'border-transparent bg-[var(--success-soft)] text-[var(--success)]',
  warning: 'border-transparent bg-[var(--warning-soft)] text-[var(--warning)]',
  danger: 'border-transparent bg-[var(--danger-soft)] text-[var(--danger)]'
}

/** 状态标签：细边框 + 柔和底色 */
export default function Badge({
  tone = 'neutral',
  children,
  className = '',
  style
}: BadgeProps): React.JSX.Element {
  return (
    <span
      style={style}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 ${TONE_CLASS[tone]} ${className}`}
    >
      {children}
    </span>
  )
}
