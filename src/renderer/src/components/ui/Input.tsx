import { useId } from 'react'
import type { InputHTMLAttributes, ReactNode } from 'react'

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'prefix'> {
  label?: string
  error?: string
  /** 输入框内左侧的前缀图标或装饰 */
  prefix?: ReactNode
  className?: string
}

export default function Input({
  label,
  error,
  prefix,
  className = '',
  id,
  ...rest
}: InputProps): React.JSX.Element {
  const autoId = useId()
  const inputId = id ?? autoId
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-[13px] text-[var(--text-muted)]">
          {label}
        </label>
      )}
      <div
        className={`flex items-center gap-2 rounded-[10px] border bg-[var(--bg-elevated)] px-3 transition-colors focus-within:border-[var(--accent)] ${
          error ? 'border-[var(--danger)]' : 'border-[var(--border-strong)]'
        }`}
      >
        {prefix && <span className="shrink-0 text-[var(--text-faint)]">{prefix}</span>}
        <input
          id={inputId}
          className={`h-9 min-w-0 flex-1 bg-transparent text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-faint)] disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
          {...rest}
        />
      </div>
      {error && <p className="text-[12px] text-[var(--danger)]">{error}</p>}
    </div>
  )
}
