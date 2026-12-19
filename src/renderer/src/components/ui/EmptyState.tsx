import type { ReactNode } from 'react'

export interface EmptyStateProps {
  /** 顶部图标（通常来自 components/icons） */
  icon?: ReactNode
  title: ReactNode
  description?: ReactNode
  /** 可选的操作区，例如“新增”按钮 */
  action?: ReactNode
  className?: string
}

/** 空状态：图标 + 标题 + 描述 + 可选操作 */
export default function EmptyState({
  icon,
  title,
  description,
  action,
  className = ''
}: EmptyStateProps): React.JSX.Element {
  return (
    <div className={`flex flex-col items-center justify-center px-6 py-14 text-center ${className}`}>
      {icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-faint)]">
          {icon}
        </div>
      )}
      <p className="text-sm font-medium text-[var(--text)]">{title}</p>
      {description && (
        <p className="mt-1.5 max-w-sm text-[13px] leading-5 text-[var(--text-muted)]">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
