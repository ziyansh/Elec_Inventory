import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import type { InventoryStats } from '@shared/types'
import { OTHER_CATEGORY } from '@shared/constants'
import { ChevronDown, ChevronRight } from '../../components/icons'
import { categoryHue } from '../../components/ui/CategoryBadge'
import { useApp } from '../../store/AppContext'

/** 目录（大类）筛选值：'ALL' 表示全部，空串表示未分类 */
export type CategoryFilter = string | 'ALL'
/** 类型（小类）筛选值：'ALL' 表示不限，空串表示未分类 */
export type SubcategoryFilter = string | 'ALL'

const ROW_CLASS =
  'flex w-full items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-left text-[13px] transition-colors'
const ACTIVE_CLASS = 'bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
const IDLE_CLASS =
  'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text)]'

interface RowProps {
  active: boolean
  label: string
  count: number
  /** 子级缩进（小类行） */
  indent?: boolean
  onClick(): void
}

/** 不含展开箭头的行：全部目录行与小类行共用 */
function FilterRow({ active, label, count, indent = false, onClick }: RowProps): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`${ROW_CLASS} ${active ? ACTIVE_CLASS : IDLE_CLASS} ${indent ? 'pl-7 text-[12.5px]' : ''}`}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-faint)]">{count}</span>
    </button>
  )
}

export interface InventoryFiltersProps {
  stats: InventoryStats | null
  category: CategoryFilter
  subcategory: SubcategoryFilter
  onCategoryChange(category: CategoryFilter): void
  onSubcategoryChange(subcategory: SubcategoryFilter): void
}

/** 左侧筛选面板：单棵“目录 → 类型”树（计数来自 stats） */
export default function InventoryFilters({
  stats,
  category,
  subcategory,
  onCategoryChange,
  onSubcategoryChange
}: InventoryFiltersProps): React.JSX.Element {
  const { t } = useApp()
  const total = stats?.totalItems ?? 0
  const categories = stats?.categories ?? []

  // 展开的大类：同一时间只展开一个，默认展开当前选中的大类
  const [expanded, setExpanded] = useState<string | null>(() =>
    category === 'ALL' ? null : category
  )

  // 外部（如页面重置）切换目录时，同步展开对应大类
  useEffect(() => {
    if (category !== 'ALL') setExpanded(category)
  }, [category])

  /** 点击大类行：选中该大类并展开；再次点击已选中的大类则收起 */
  const selectCategory = (name: string): void => {
    if (category === name) {
      setExpanded((prev) => (prev === name ? null : name))
      return
    }
    setExpanded(name)
    onCategoryChange(name)
    // 切换大类后清空小类，避免出现“新大类 + 旧小类”的组合
    onSubcategoryChange('ALL')
  }

  /** 点击“全部目录”：清空两级筛选 */
  const selectAll = (): void => {
    setExpanded(null)
    onCategoryChange('ALL')
    onSubcategoryChange('ALL')
  }

  // 历史空值统一显示为“其它”，与统计口径保持一致
  const displayName = (name: string): string => (name === '' ? OTHER_CATEGORY : name)

  return (
    <aside className="flex w-[184px] shrink-0 flex-col gap-5 overflow-y-auto pr-1">
      <section>
        <p className="mb-1.5 px-2.5 text-[11px] font-medium uppercase tracking-wide text-[var(--text-faint)]">
          {t('inventory.filters.category')}
        </p>
        <div className="flex flex-col gap-0.5">
          <FilterRow
            active={category === 'ALL'}
            label={t('inventory.filters.categoryAll')}
            count={total}
            onClick={selectAll}
          />

          {categories.map((entry) => {
            const open = expanded === entry.name
            const selected = category === entry.name
            return (
              <div key={entry.name || '__uncategorized__'} className="flex flex-col gap-0.5">
                <button
                  type="button"
                  onClick={() => selectCategory(entry.name)}
                  aria-pressed={selected}
                  aria-expanded={open}
                  className={`${ROW_CLASS} ${selected ? ACTIVE_CLASS : IDLE_CLASS}`}
                >
                  {entry.subcategories.length > 0 ? (
                    open ? (
                      <ChevronDown size={13} className="shrink-0" />
                    ) : (
                      <ChevronRight size={13} className="shrink-0" />
                    )
                  ) : (
                    // 没有小类时留出与箭头等宽的空位，保持名称左对齐
                    <span className="w-[13px] shrink-0" />
                  )}
                  {/* 目录色点：与名称前徽标使用同一色相，“其它”保持灰色 */}
                  {entry.name === '' || entry.name === OTHER_CATEGORY ? (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--text-faint)]" />
                  ) : (
                    <span
                      className="category-dot h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ '--category-hue': String(categoryHue(entry.name)) } as CSSProperties}
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate">{displayName(entry.name)}</span>
                  <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-faint)]">
                    {entry.count}
                  </span>
                </button>

                {open &&
                  entry.subcategories.map((sub) => (
                    <FilterRow
                      key={sub.name || '__uncategorized__'}
                      active={selected && subcategory === sub.name}
                      label={displayName(sub.name)}
                      count={sub.count}
                      indent
                      onClick={() => {
                        onCategoryChange(entry.name)
                        onSubcategoryChange(sub.name)
                      }}
                    />
                  ))}
              </div>
            )
          })}
        </div>
      </section>
    </aside>
  )
}
