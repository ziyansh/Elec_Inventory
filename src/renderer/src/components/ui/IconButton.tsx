import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type IconButtonVariant = 'ghost' | 'secondary' | 'danger'

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** 无障碍名称，同时作为 title 提示 */
  label: string
  size?: 'sm' | 'md'
  variant?: IconButtonVariant
  children: ReactNode
}

const VARIANT_CLASS: Record<IconButtonVariant, string> = {
  ghost:
    'border border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text)]',
  secondary:
    'border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text)]',
  danger:
    'border border-transparent text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]'
}

const SIZE_CLASS: Record<'sm' | 'md', string> = {
  sm: 'h-7 w-7 rounded-[7px]',
  md: 'h-8 w-8 rounded-[9px]'
}

export default function IconButton({
  label,
  size = 'md',
  variant = 'ghost',
  className = '',
  children,
  type = 'button',
  ...rest
}: IconButtonProps): React.JSX.Element {
  return (
    <button
      type={type}
      title={label}
      aria-label={label}
      className={`inline-flex items-center justify-center transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${VARIANT_CLASS[variant]} ${SIZE_CLASS[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}
