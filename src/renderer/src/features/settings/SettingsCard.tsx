import type { ReactNode } from 'react'

// 设置页的卡片式分区：统一圆角、边框与内边距，避免每个分区各写一套样式。

export interface SettingsCardProps {
  title: string
  description?: string
  children: ReactNode
}

/** 卡片容器：标题 + 可选说明 + 内容区 */
export default function SettingsCard({
  title,
  description,
  children
}: SettingsCardProps): React.JSX.Element {
  return (
    <section className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
      <h2 className="text-[13px] font-semibold text-[var(--text)]">{title}</h2>
      {description && (
        <p className="mt-1 text-[12.5px] leading-5 text-[var(--text-muted)]">{description}</p>
      )}
      <div className="mt-4 flex flex-col gap-4">{children}</div>
    </section>
  )
}

export interface SettingsRowProps {
  label: string
  /** 标签下方的灰色补充说明 */
  hint?: string
  children: ReactNode
}

/** 单行设置项：左侧标签（可带说明），右侧控件 */
export function SettingsRow({ label, hint, children }: SettingsRowProps): React.JSX.Element {
  return (
    <div className="flex items-start justify-between gap-6">
      <div className="min-w-0">
        <p className="text-[13px] text-[var(--text)]">{label}</p>
        {hint && <p className="mt-0.5 text-[12px] leading-4 text-[var(--text-muted)]">{hint}</p>}
      </div>
      <div className="shrink-0 pt-0.5">{children}</div>
    </div>
  )
}
