import { useId } from 'react'
import type { SelectHTMLAttributes } from 'react'
import { ChevronDown } from '../icons'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
  /** 选项列表；也可直接传 children（<option>） */
  options?: SelectOption[]
  className?: string
}

export default function Select({
  label,
  error,
  options,
  className = '',
  id,
  children,
  ...rest
}: SelectProps): React.JSX.Element {
  const autoId = useId()
  const selectId = id ?? autoId
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={selectId} className="text-[13px] text-[var(--text-muted)]">
          {label}
        </label>
      )}
      <div
        className={`relative flex items-center rounded-[10px] border bg-[var(--bg-elevated)] transition-colors focus-within:border-[var(--accent)] ${
          error ? 'border-[var(--danger)]' : 'border-[var(--border-strong)]'
        }`}
      >
        <select
          id={selectId}
          className={`h-9 w-full cursor-pointer appearance-none bg-transparent pl-3 pr-8 text-sm text-[var(--text)] outline-none disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
          {...rest}
        >
          {options
            ? options.map((option) => (
                <option key={option.value} value={option.value} disabled={option.disabled}>
                  {option.label}
                </option>
              ))
            : children}
        </select>
        <ChevronDown
          size={14}
          className="pointer-events-none absolute right-2.5 text-[var(--text-faint)]"
        />
      </div>
      {error && <p className="text-[12px] text-[var(--danger)]">{error}</p>}
    </div>
  )
}
