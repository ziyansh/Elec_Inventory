import type { ComponentKind, Item } from '@shared/types'
import { OTHER_CATEGORY } from '@shared/constants'
import { AlertTriangle, ArrowUpDown, Box, Edit, Plus, Refresh, Trash, Upload } from '../../components/icons'
import Badge from '../../components/ui/Badge'
import type { BadgeTone } from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import EmptyState from '../../components/ui/EmptyState'
import IconButton from '../../components/ui/IconButton'
import Skeleton from '../../components/ui/Skeleton'
import { EMPTY_TEXT, formatDateTime, formatPrice, formatQuantity } from '../../lib/format'
import { useApp } from '../../store/AppContext'

/** 元件类型 → 徽标配色 */
export const KIND_TONE: Record<ComponentKind, BadgeTone> = {
  C: 'accent',
  R: 'success',
  L: 'warning',
  D: 'danger',
  LED: 'warning',
  OTHER: 'neutral'
}

/** 加载态骨架行数 */
const SKELETON_ROWS = 6

const CELL_CLASS = 'px-3 py-2.5 align-middle'
const HEAD_CLASS =
  'sticky top-0 z-10 whitespace-nowrap border-b border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2.5 text-[12px] font-medium text-[var(--text-muted)]'

export interface InventoryTableProps {
  items: Item[]
  loading: boolean
  error: string | null
  /** 是否处于筛选状态（用于区分两种空状态） */
  filtered: boolean
  onRetry(): void
  onSelect(item: Item): void
  onEdit(item: Item): void
  onDelete(item: Item): void
  onAdjust(item: Item): void
  onAdd(): void
  onImport(): void
}

/** 库存表格：表头 sticky，行点击打开详情，行内提供调整 / 编辑 / 删除 */
export default function InventoryTable({
  items,
  loading,
  error,
  filtered,
  onRetry,
  onSelect,
  onEdit,
  onDelete,
  onAdjust,
  onAdd,
  onImport
}: InventoryTableProps): React.JSX.Element {
  const { t, settings } = useApp()
  const showPrice = settings.showPrice
  // 隐藏价格时整列不渲染
  const columnCount = showPrice ? 11 : 10

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <table className="w-full min-w-[1000px] border-collapse text-left text-[13px]">
        <thead>
          <tr>
            <th className={HEAD_CLASS}>{t('inventory.table.name')}</th>
            <th className={HEAD_CLASS}>{t('inventory.table.supplierCode')}</th>
            <th className={HEAD_CLASS}>{t('inventory.table.mpn')}</th>
            <th className={HEAD_CLASS}>{t('inventory.table.package')}</th>
            <th className={HEAD_CLASS}>{t('inventory.table.value')}</th>
            <th className={HEAD_CLASS}>{t('inventory.table.type')}</th>
            <th className={HEAD_CLASS}>{t('inventory.table.category')}</th>
            <th className={`${HEAD_CLASS} text-right`}>{t('inventory.table.quantity')}</th>
            {showPrice && (
              <th className={`${HEAD_CLASS} text-right`}>{t('inventory.table.price')}</th>
            )}
            <th className={HEAD_CLASS}>{t('inventory.table.updatedAt')}</th>
            <th className={`${HEAD_CLASS} sticky right-0 z-20 text-right`}>
              {t('inventory.table.actions')}
            </th>
          </tr>
        </thead>

        <tbody>
          {/* 加载中：6 行骨架 */}
          {loading &&
            Array.from({ length: SKELETON_ROWS }, (_, index) => (
              <tr key={`skeleton-${index}`} className="border-b border-[var(--border)]">
                <td colSpan={columnCount} className="px-3 py-3">
                  <div className="flex items-center gap-3">
                    <Skeleton width={44} height={18} />
                    <Skeleton width="28%" height={12} />
                    <Skeleton width="16%" height={12} />
                    <Skeleton width="10%" height={12} />
                  </div>
                </td>
              </tr>
            ))}

          {/* 加载失败：保留可重试的提示，不白屏 */}
          {!loading && error && (
            <tr>
              <td colSpan={columnCount}>
                <EmptyState
                  icon={<AlertTriangle size={20} />}
                  title={t('inventory.error.title')}
                  description={error}
                  action={
                    <Button variant="secondary" size="sm" icon={<Refresh size={13} />} onClick={onRetry}>
                      {t('inventory.action.retry')}
                    </Button>
                  }
                />
              </td>
            </tr>
          )}

          {/* 空状态：区分“完全没有库存”与“筛选无结果” */}
          {!loading && !error && items.length === 0 && (
            <tr>
              <td colSpan={columnCount}>
                {filtered ? (
                  <EmptyState
                    icon={<Box size={20} />}
                    title={t('inventory.table.filterEmpty.title')}
                    description={t('inventory.table.filterEmpty.description')}
                  />
                ) : (
                  <EmptyState
                    icon={<Box size={20} />}
                    title={t('inventory.table.empty.title')}
                    description={t('inventory.table.empty.description')}
                    action={
                      <div className="flex items-center gap-2">
                        <Button variant="secondary" icon={<Upload size={14} />} onClick={onImport}>
                          {t('inventory.action.import')}
                        </Button>
                        <Button variant="primary" icon={<Plus size={14} />} onClick={onAdd}>
                          {t('actions.add')}
                        </Button>
                      </div>
                    }
                  />
                )}
              </td>
            </tr>
          )}

          {!loading &&
            items.map((item) => (
              <tr
                key={item.id}
                onClick={() => onSelect(item)}
                className="group cursor-pointer border-b border-[var(--border)] transition-colors last:border-0 hover:bg-[var(--bg-subtle)]"
              >
                <td className={`${CELL_CLASS} max-w-[220px]`}>
                  <div className="flex items-center gap-1.5">
                    {/* 名称前徽标显示分类：优先小类（类型），缺失时用大类（目录） */}
                    <Badge
                      tone={KIND_TONE[item.kind]}
                      className="max-w-[120px] shrink-0 truncate text-[10px]"
                    >
                      {item.subcategory || item.category || OTHER_CATEGORY}
                    </Badge>
                    <span className="min-w-0 truncate font-medium text-[var(--text)]">{item.name}</span>
                  </div>
                </td>
                <td className={`${CELL_CLASS} whitespace-nowrap font-mono text-[12px] text-[var(--text-muted)]`}>
                  {item.supplierCode || EMPTY_TEXT}
                </td>
                <td className={`${CELL_CLASS} max-w-[140px] text-[var(--text-muted)]`}>
                  <div className="truncate">{item.mpn || EMPTY_TEXT}</div>
                </td>
                <td className={`${CELL_CLASS} whitespace-nowrap text-[var(--text-muted)]`}>
                  {item.package || EMPTY_TEXT}
                </td>
                <td className={`${CELL_CLASS} whitespace-nowrap text-[var(--text-muted)]`}>
                  {item.value || EMPTY_TEXT}
                </td>
                <td className={`${CELL_CLASS} max-w-[140px] text-[var(--text-muted)]`}>
                  <div className="truncate">{item.subcategory || EMPTY_TEXT}</div>
                </td>
                <td className={`${CELL_CLASS} max-w-[120px] text-[var(--text-muted)]`}>
                  <div className="truncate">{item.category || OTHER_CATEGORY}</div>
                </td>
                <td className={`${CELL_CLASS} whitespace-nowrap text-right font-semibold tabular-nums text-[var(--text)]`}>
                  {formatQuantity(item.quantity)}
                </td>
                {showPrice && (
                  <td className={`${CELL_CLASS} whitespace-nowrap text-right tabular-nums text-[var(--text-muted)]`}>
                    {formatPrice(item.unitPrice, showPrice)}
                  </td>
                )}
                <td className={`${CELL_CLASS} whitespace-nowrap text-[12px] text-[var(--text-faint)]`}>
                  {formatDateTime(item.updatedAt)}
                </td>
                <td className={`${CELL_CLASS} sticky right-0 border-l border-[var(--border)] bg-[var(--bg)] text-right group-hover:bg-[var(--bg-subtle)]`}>
                  <div className="flex items-center justify-end gap-1">
                    <IconButton
                      label={t('inventory.adjust.title')}
                      size="sm"
                      onClick={(event) => {
                        event.stopPropagation()
                        onAdjust(item)
                      }}
                    >
                      <ArrowUpDown size={14} />
                    </IconButton>
                    <IconButton
                      label={t('actions.edit')}
                      size="sm"
                      onClick={(event) => {
                        event.stopPropagation()
                        onEdit(item)
                      }}
                    >
                      <Edit size={14} />
                    </IconButton>
                    <IconButton
                      label={t('actions.delete')}
                      size="sm"
                      variant="danger"
                      onClick={(event) => {
                        event.stopPropagation()
                        onDelete(item)
                      }}
                    >
                      <Trash size={14} />
                    </IconButton>
                  </div>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  )
}
