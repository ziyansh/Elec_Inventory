import { useId } from 'react'

export interface CheckboxProps {
  checked: boolean
  onChange(checked: boolean): void
  label?: string
  disabled?: boolean
  className?: string
}

/** 受控复选框：勾选色取 --accent */
export default function Checkbox({
  checked,
  onChange,
  label,
  disabled = false,
  className = ''
}: CheckboxProps): React.JSX.Element {
  const autoId = useId()
  return (
    <label
      htmlFor={autoId}
      className={`inline-flex cursor-pointer items-center gap-2 text-sm text-[var(--text)] ${
        disabled ? 'cursor-not-allowed opacity-60' : ''
      } ${className}`}
    >
      <input
        id={autoId}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 shrink-0 cursor-pointer rounded-[4px] accent-[var(--accent)] disabled:cursor-not-allowed"
      />
      {label && <span className="select-none">{label}</span>}
    </label>
  )
}
