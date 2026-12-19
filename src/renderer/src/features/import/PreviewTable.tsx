import type { PurchaseLine } from '@shared/types'
import Badge from '../../components/ui/Badge'
import type { BadgeTone } from '../../components/ui/Badge'
import Checkbox from '../../components/ui/Checkbox'
import { EMPTY_TEXT, formatPrice, formatQuantity } from '../../lib/format'
import { useApp } from '../../store/AppContext'

// 导入预览表：首列勾选（不可导入行禁用），表头 sticky，数量 / 单价右对齐。

const CELL_CLASS = 'px-3 py-2.5 align-middle'
const HEAD_CLASS =
  'sticky top-0 z-10 whitespace-nowrap border-b border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2.5 text-[12px] font-medium text-[var(--text-muted)]'

/** 执行状态 → 徽标配色与文案键 */
const ACTION_TONE: Record<'create' | 'update' | 'skip', BadgeTone> = {
  create: 'success',
  update: 'accent',
  skip: 'danger'
}
const ACTION_KEY: Record<'create' | 'update' | 'skip', string> = {
  create: 'importBom.action.create',
  update: 'importBom.action.update',
  skip: 'importBom.action.skip'
}

export interface PreviewTableProps {
  lines: PurchaseLine[]
  selected: Set<number>
  showPrice: boolean
  onToggle(rowIndex: number, checked: boolean): void
  onToggleAll(checked: boolean): void
}

/** 采购行预览表格 */
export default function PreviewTable({
  lines,
  selected,
  showPrice,
  onToggle,
  onToggleAll
}: PreviewTableProps): React.JSX.Element {
  const { t } = useApp()
  const importable = lines.filter((line) => line.imported)
  const selectedCount = importable.filter((line) => selected.has(line.rowIndex)).length
  const allSelected = importable.length > 0 && selectedCount === importable.length

  return (
    <div className="selectable min-h-0 flex-1 overflow-auto">
      <table className="w-full min-w-[1060px] border-collapse text-left text-[13px]">
        <thead>
          <tr>
            <th className={`${HEAD_CLASS} w-10`}>
              <span title={allSelected ? t('importBom.actions.clear') : t('importBom.actions.selectAll')}>
                <Checkbox
                  checked={allSelected}
                  disabled={importable.length === 0}
                  onChange={onToggleAll}
                />
              </span>
            </th>
            <th className={HEAD_CLASS}>{t('importBom.table.code')}</th>
            <th className={HEAD_CLASS}>{t('importBom.table.name')}</th>
            <th className={HEAD_CLASS}>{t('importBom.table.mpn')}</th>
            <th className={HEAD_CLASS}>{t('importBom.table.package')}</th>
            <th className={HEAD_CLASS}>{t('importBom.table.value')}</th>
            <th className={HEAD_CLASS}>{t('importBom.table.category')}</th>
            <th className={`${HEAD_CLASS} text-right`}>{t('importBom.table.quantity')}</th>
            {showPrice && <th className={`${HEAD_CLASS} text-right`}>{t('importBom.table.price')}</th>}
            <th className={`${HEAD_CLASS} whitespace-nowrap`}>{t('importBom.table.action')}</th>
            <th className={HEAD_CLASS}>{t('importBom.table.note')}</th>
          </tr>
        </thead>

        <tbody>
          {lines.map((line) => (
            <tr
              key={line.rowIndex}
              className={`border-b border-[var(--border)] transition-colors last:border-0 ${
                line.imported ? 'hover:bg-[var(--bg-subtle)]' : 'opacity-50'
              }`}
            >
              <td className={CELL_CLASS}>
                <Checkbox
                  checked={line.imported && selected.has(line.rowIndex)}
                  disabled={!line.imported}
                  onChange={(checked) => onToggle(line.rowIndex, checked)}
                />
              </td>
              <td className={`${CELL_CLASS} whitespace-nowrap font-medium tabular-nums text-[var(--text)]`}>
                {line.supplierCode ?? EMPTY_TEXT}
              </td>
              <td className={`${CELL_CLASS} max-w-[260px]`}>
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[var(--text)]" title={line.name ?? undefined}>
                    {line.name ?? EMPTY_TEXT}
                  </span>
                  {line.mergedCount > 1 && (
                    <Badge tone="neutral" className="shrink-0">
                      <span title={t('importBom.table.merged', { count: line.mergedCount })}>
                        ×{line.mergedCount}
                      </span>
                    </Badge>
                  )}
                </div>
              </td>
              <td className={`${CELL_CLASS} max-w-[170px] text-[var(--text-muted)]`}>
                <div className="truncate" title={line.mpn ?? undefined}>
                  {line.mpn ?? EMPTY_TEXT}
                </div>
              </td>
              <td className={`${CELL_CLASS} whitespace-nowrap text-[var(--text-muted)]`}>
                {line.package ?? EMPTY_TEXT}
              </td>
              <td className={`${CELL_CLASS} whitespace-nowrap text-[var(--text-muted)]`}>
                {line.value ?? EMPTY_TEXT}
              </td>
              <td className={`${CELL_CLASS} max-w-[140px] text-[var(--text-muted)]`}>
                <div className="truncate">{line.category ?? EMPTY_TEXT}</div>
              </td>
              <td className={`${CELL_CLASS} whitespace-nowrap text-right font-semibold tabular-nums text-[var(--text)]`}>
                {formatQuantity(line.quantity)}
              </td>
              {showPrice && (
                <td className={`${CELL_CLASS} whitespace-nowrap text-right tabular-nums text-[var(--text-muted)]`}>
                  {formatPrice(line.unitPrice, showPrice)}
                </td>
              )}
              <td className={`${CELL_CLASS} whitespace-nowrap`}>
                {(() => {
                  const action = line.action ?? (line.imported ? 'create' : 'skip')
                  return <Badge tone={ACTION_TONE[action]}>{t(ACTION_KEY[action])}</Badge>
                })()}
              </td>
              <td className={`${CELL_CLASS} text-[12px] text-[var(--text-muted)]`}>
                {line.skipReason ?? EMPTY_TEXT}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
