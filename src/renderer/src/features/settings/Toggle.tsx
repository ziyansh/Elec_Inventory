import { motion, useReducedMotion } from 'framer-motion'

// 自绘开关：原生 button + role="switch"，滑块用 spring 动画，开启色取 --accent。

export interface ToggleProps {
  checked: boolean
  onChange(checked: boolean): void
  /** 无障碍名称 */
  label: string
}

/** 开关轨道内宽 44px、滑块 18px、左右各留 3px，因此滑动距离为 20px */
const KNOB_TRAVEL = 20

export default function Toggle({ checked, onChange, label }: ToggleProps): React.JSX.Element {
  const reduceMotion = useReducedMotion()

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`flex h-6 w-11 shrink-0 items-center rounded-full border p-[3px] transition-colors ${
        checked
          ? 'border-transparent bg-[var(--accent)]'
          : 'border-[var(--border-strong)] bg-[var(--bg-subtle)]'
      }`}
    >
      <motion.span
        aria-hidden="true"
        className="block h-[18px] w-[18px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.35)]"
        animate={{ x: checked ? KNOB_TRAVEL : 0 }}
        transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 550, damping: 32 }}
      />
    </button>
  )
}
