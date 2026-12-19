import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Plus, Search } from '../icons'
import { useApp } from '../../store/AppContext'
import type { SelectOption } from './Select'

/** 下拉面板的固定定位信息（用 portal 渲染，避免被弹窗滚动容器裁切） */
interface PanelRect {
  left: number
  top: number
  width: number
  maxHeight: number
}

export interface ComboboxProps {
  label?: string
  value: string
  options: SelectOption[]
  onChange(value: string): void
  /** 搜索无结果时的“新增 {input}”动作；不传则不显示新增入口 */
  onCreate?(value: string): void
  placeholder?: string
  disabled?: boolean
  error?: string
}

/**
 * 可搜索下拉：点击后清空搜索词并聚焦输入框，输入时过滤选项；
 * 空搜索词显示全部；关闭时若未选择则恢复打开前的搜索词（选中值不变）。
 */
export default function Combobox({
  label,
  value,
  options,
  onChange,
  onCreate,
  placeholder,
  disabled = false,
  error
}: ComboboxProps): React.JSX.Element {
  const { t } = useApp()
  const autoId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  // 打开前的搜索词：关闭时若没有新选择则恢复
  const [savedQuery, setSavedQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [panelRect, setPanelRect] = useState<PanelRect | null>(null)

  const selectedLabel = options.find((option) => option.value === value)?.label ?? value

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    if (keyword === '') return options
    return options.filter((option) => option.label.toLowerCase().includes(keyword))
  }, [options, query])

  // 打开后计算并跟踪下拉面板位置；窗口滚动/缩放时同步
  useEffect(() => {
    if (!open) return
    const updateRect = (): void => {
      const rect = rootRef.current?.getBoundingClientRect()
      if (!rect) return
      const below = window.innerHeight - rect.bottom
      const maxHeight = Math.min(260, Math.max(120, below - 12))
      // 下方空间不足时向上展开
      const top = below < 150 ? Math.max(8, rect.top - maxHeight - 4) : rect.bottom + 4
      setPanelRect({ left: rect.left, top, width: rect.width, maxHeight })
    }
    updateRect()
    inputRef.current?.focus()
    window.addEventListener('resize', updateRect)
    window.addEventListener('scroll', updateRect, true)
    return () => {
      window.removeEventListener('resize', updateRect)
      window.removeEventListener('scroll', updateRect, true)
    }
  }, [open])

  useEffect(() => {
    setActiveIndex(0)
  }, [query])

  // 点击组件或下拉面板外部关闭（不改变已选值）
  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent): void => {
      const target = event.target as Node
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return
      closeAndRestore()
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
    // 仅在打开期间监听外部点击
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const openList = (): void => {
    if (disabled) return
    setSavedQuery(query)
    setQuery('')
    setOpen(true)
  }

  const closeAndRestore = (): void => {
    setQuery(savedQuery)
    setOpen(false)
  }

  const select = (next: string): void => {
    onChange(next)
    setOpen(false)
    setQuery('')
  }

  /** 无搜索结果时由用户输入创建一个新选项 */
  const createFromQuery = (): void => {
    const next = query.trim()
    if (next === '' || !onCreate) return
    onCreate(next)
    setOpen(false)
    setQuery('')
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeAndRestore()
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((prev) => Math.min(prev + 1, filtered.length - 1))
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((prev) => Math.max(prev - 1, 0))
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      const option = filtered[activeIndex]
      if (option && !option.disabled) select(option.value)
    }
  }

  return (
    <div ref={rootRef} className="relative flex flex-col gap-1.5">
      {label && (
        <label htmlFor={autoId} className="text-[13px] text-[var(--text-muted)]">
          {label}
        </label>
      )}

      <div
        className={`relative flex h-9 items-center rounded-[10px] border bg-[var(--bg-elevated)] transition-colors ${
          error ? 'border-[var(--danger)]' : 'border-[var(--border-strong)]'
        } ${open ? 'border-[var(--accent)]' : ''}`}
      >
        {open ? (
          <>
            <Search size={14} className="ml-3 shrink-0 text-[var(--text-faint)]" />
            <input
              ref={inputRef}
              id={autoId}
              value={query}
              placeholder={selectedLabel || placeholder}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleKeyDown}
              className="h-full min-w-0 flex-1 bg-transparent px-2 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-faint)]"
            />
          </>
        ) : (
          <button
            type="button"
            id={autoId}
            disabled={disabled}
            onClick={openList}
            className={`flex h-full w-full items-center gap-2 pl-3 pr-8 text-left text-sm outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
              selectedLabel ? 'text-[var(--text)]' : 'text-[var(--text-faint)]'
            }`}
          >
            <span className="min-w-0 flex-1 truncate">{selectedLabel || placeholder}</span>
          </button>
        )}
        <ChevronDown
          size={14}
          className="pointer-events-none absolute right-2.5 text-[var(--text-faint)]"
        />
      </div>

      {open &&
        panelRect &&
        createPortal(
          <div
            ref={panelRef}
            style={{
              left: panelRect.left,
              top: panelRect.top,
              width: panelRect.width,
              maxHeight: panelRect.maxHeight
            }}
            className="fixed z-[72] overflow-y-auto rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1 shadow-[var(--shadow)]"
          >
            {filtered.length === 0 && (
              <>
                <p className="px-2.5 py-2 text-[12px] text-[var(--text-faint)]">
                  {t('common.noOptions')}
                </p>
                {onCreate && query.trim() !== '' && (
                  <>
                    <div className="mx-1 my-1 h-px bg-[var(--border)]" />
                    <button
                      type="button"
                      onClick={createFromQuery}
                      className="flex w-full items-center gap-1.5 rounded-[7px] px-2.5 py-1.5 text-left text-[13px] text-[var(--accent)] transition-colors hover:bg-[var(--bg-subtle)]"
                    >
                      <Plus size={13} className="shrink-0" />
                      <span className="min-w-0 flex-1 truncate">
                        {t('common.createOption', { value: query.trim() })}
                      </span>
                    </button>
                  </>
                )}
              </>
            )}
            {filtered.map((option, index) => {
              const selected = option.value === value
              const active = index === activeIndex
              return (
                <button
                  key={option.value}
                  type="button"
                  disabled={option.disabled}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => select(option.value)}
                  className={`flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    active ? 'bg-[var(--bg-subtle)]' : ''
                  } ${selected ? 'text-[var(--accent)]' : 'text-[var(--text)]'}`}
                >
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  {selected && <Check size={13} className="shrink-0" />}
                </button>
              )
            })}
          </div>,
          document.body
        )}

      {error && <p className="text-[12px] text-[var(--danger)]">{error}</p>}
    </div>
  )
}
