import { Fragment, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import type { DemandCheckLine, DemandLine, Item, LineStatus } from '@shared/types'
import {
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Edit,
  Info,
  Refresh,
  X
} from '../../components/icons'
import Badge from '../../components/ui/Badge'
import type { BadgeTone } from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import EmptyState from '../../components/ui/EmptyState'
import { EMPTY_TEXT, formatQuantity } from '../../lib/format'
import { useApp } from '../../store/AppContext'
import CandidatePicker from './CandidatePicker'
import {
  isSamePackageValue,
  requiredQuantityOf,
  selectedItemOf,
  summarize
} from './recompute'

/** 行状态 → 徽标色调（人工匹配在选中条目上单独覆盖为强调色） */
const STATUS_TONE: Record<LineStatus, BadgeTone> = {
  sufficient: 'success',
  insufficient: 'warning',
  missing: 'danger',
  ignored: 'neutral'
}

/** 顶部筛选值：all 表示不筛选 */
type FilterKey = 'all' | LineStatus

/** 筛选页签顺序 */
const FILTER_ORDER: FilterKey[] = ['all', 'missing', 'insufficient', 'sufficient', 'ignored']

const COLUMN_COUNT = 10
const CELL_CLASS = 'px-3 py-2.5 align-middle'
const HEAD_CLASS =
  'sticky top-0 z-10 whitespace-nowrap border-b border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-[12px] font-medium text-[var(--text-muted)]'

/** 数字展示：最多两位小数，去掉多余的 0 */
function formatAmount(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)))
}

/** 需求数量展示为“单套用量+备损量”；备损量为 0 时只显示单套用量 */
function demandQuantityText(line: DemandLine, purchaseSets: number): string {
  const perSet = purchaseSets > 0 ? line.quantity / purchaseSets : line.quantity
  const spare = Math.max(0, line.spareQuantity ?? 0)
  return spare > 0 ? `${formatAmount(perSet)}+${spare}` : formatAmount(perSet)
}

/** 展开区左侧的只读信息项 */
function InfoCell({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-[var(--text-faint)]">{label}</dt>
      <dd className="mt-0.5 break-words text-[13px] text-[var(--text)]">{value}</dd>
    </div>
  )
}

interface EditableCellProps {
  label: string
  value: string
  /** 数字输入：使用 inputMode=decimal，提交时由调用方校验 */
  numeric?: boolean
  onCommit(next: string): void
}

/** 可编辑信息项：双击文字或点击小铅笔图标进入编辑，Enter / 失焦提交，Esc 取消 */
function EditableCell({ label, value, numeric = false, onCommit }: EditableCellProps): React.JSX.Element {
  const { t } = useApp()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const cancelled = useRef(false)

  const start = (): void => {
    cancelled.current = false
    setDraft(value)
    setEditing(true)
  }

  const commit = (): void => {
    if (cancelled.current) {
      cancelled.current = false
      return
    }
    setEditing(false)
    if (draft !== value) onCommit(draft)
  }

  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1 text-[11px] text-[var(--text-faint)]">
        <span className="truncate">{label}</span>
        {!editing && (
          <button
            type="button"
            onClick={start}
            title={t('check.detail.editHint')}
            className="shrink-0 rounded p-0.5 text-[var(--text-faint)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--accent)]"
          >
            <Edit size={11} />
          </button>
        )}
      </dt>
      <dd className="mt-0.5 min-h-[20px] break-words text-[13px] text-[var(--text)]">
        {editing ? (
          <input
            autoFocus
            value={draft}
            inputMode={numeric ? 'decimal' : undefined}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                event.currentTarget.blur()
              }
              if (event.key === 'Escape') {
                event.preventDefault()
                cancelled.current = true
                setEditing(false)
              }
            }}
            className="w-full rounded-[6px] border border-[var(--accent)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[13px] text-[var(--text)] outline-none"
          />
        ) : (
          <span
            onDoubleClick={start}
            title={t('check.detail.editHint')}
            className="cursor-text"
          >
            {value || EMPTY_TEXT}
          </span>
        )}
      </dd>
    </div>
  )
}

interface DemandRowProps {
  line: DemandCheckLine
  purchaseSets: number
  expanded: boolean
  onToggle(): void
  onSelect(item: Item): void
  onRestore(): void
  onClearMatch(): void
  onToggleIgnore(): void
  onManualMatch(): void
  onUpdateField(patch: Partial<DemandLine>): void
  onViewItem(item: Item): void
}

/** 单条需求行 + 可展开明细（同一时间允许多行展开） */
function DemandRow({
  line,
  purchaseSets,
  expanded,
  onToggle,
  onSelect,
  onRestore,
  onClearMatch,
  onToggleIgnore,
  onManualMatch,
  onUpdateField,
  onViewItem
}: DemandRowProps): React.JSX.Element {
  const { t } = useApp()
  const reduceMotion = useReducedMotion()
  const selected = selectedItemOf(line)
  // 忽略优先于人工匹配：忽略行不再展示人工匹配徽标
  const manual = Boolean(line.status !== 'ignored' && line.manualMatched && line.selectedItemId !== null)
  const packageMismatch =
    !manual &&
    selected !== null &&
    Boolean(line.footprint?.trim()) &&
    Boolean(selected.package?.trim()) &&
    !isSamePackageValue(line.footprint, selected.package)
  const perSet = purchaseSets > 0 ? line.quantity / purchaseSets : line.quantity
  const spare = Math.max(0, line.spareQuantity ?? 0)

  return (
    <Fragment>
      <tr
        onClick={onToggle}
        aria-expanded={expanded}
        title={expanded ? t('check.table.collapse') : t('check.table.expand')}
        className="cursor-pointer border-b border-[var(--border)] transition-colors hover:bg-[var(--bg-subtle)]"
      >
        <td className={`${CELL_CLASS} relative w-8 text-[var(--text-faint)]`}>
          {/* 缺失行左侧红色竖条提示 */}
          {line.status === 'missing' && (
            <span className="absolute inset-y-0 left-0 w-[2px] bg-[var(--danger)]" />
          )}
          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </td>
        <td className={`${CELL_CLASS} whitespace-nowrap tabular-nums text-[var(--text-muted)]`}>
          {line.no || EMPTY_TEXT}
        </td>
        <td className={`${CELL_CLASS} max-w-[180px] text-[var(--text-muted)]`}>
          <div className="truncate">{line.footprint || EMPTY_TEXT}</div>
        </td>
        <td className={`${CELL_CLASS} max-w-[160px] text-[var(--text-muted)]`}>
          <div className="truncate">{line.value || EMPTY_TEXT}</div>
        </td>
        <td className={`${CELL_CLASS} whitespace-nowrap text-right font-semibold tabular-nums text-[var(--text)]`}>
          <span title={t('check.table.requiredTotal', { count: requiredQuantityOf(line) })}>
            {demandQuantityText(line, purchaseSets)}
          </span>
        </td>
        <td className={`${CELL_CLASS} max-w-[240px] text-[12px] text-[var(--text-muted)]`}>
          <div className="truncate" title={line.designators ?? undefined}>
            {line.designators || EMPTY_TEXT}
          </div>
        </td>
        <td className={`${CELL_CLASS} max-w-[260px]`}>
          <div className="truncate text-[var(--text)]">{selected?.name ?? t('check.table.noMatch')}</div>
          {(selected?.supplierCode || selected?.mpn) && (
            <div className="flex items-center gap-2 text-[11px] text-[var(--text-faint)]">
              {selected?.supplierCode && <span className="shrink-0">{selected.supplierCode}</span>}
              {selected?.mpn && <span className="min-w-0 truncate">{selected.mpn}</span>}
            </div>
          )}
          {packageMismatch && (
            <div className="truncate text-[11px] text-[var(--warning)]">
              {t('check.table.packageMismatch')}
            </div>
          )}
        </td>
        <td className={`${CELL_CLASS} whitespace-nowrap text-right tabular-nums text-[var(--text-muted)]`}>
          {formatQuantity(line.stockQuantity)}
        </td>
        <td className={`${CELL_CLASS} whitespace-nowrap`}>
          <Badge tone={manual ? 'accent' : STATUS_TONE[line.status]}>
            {manual ? t('check.status.manual') : t(`check.status.${line.status}`)}
          </Badge>
        </td>
        <td
          className={`${CELL_CLASS} whitespace-nowrap text-right tabular-nums ${
            line.shortage > 0 ? 'font-semibold text-[var(--danger)]' : 'text-[var(--text-faint)]'
          }`}
        >
          {line.shortage > 0 ? formatQuantity(line.shortage) : EMPTY_TEXT}
        </td>
      </tr>

      {/* 明细行：始终保持 DOM，靠高度动画展开 / 收起 */}
      <tr>
        <td colSpan={COLUMN_COUNT} className="p-0">
          <AnimatePresence initial={false}>
            {expanded && (
              <motion.div
                key="detail"
                initial={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                animate={reduceMotion ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
                exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="overflow-hidden"
              >
                <div className="grid gap-4 border-b border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <EditableCell
                      label={t('check.detail.originalMpn')}
                      value={line.originalMpn ?? ''}
                      onCommit={(next) => onUpdateField({ originalMpn: next.trim() || null })}
                    />
                    <EditableCell
                      label={t('check.detail.originalBrand')}
                      value={line.originalBrand ?? ''}
                      onCommit={(next) => onUpdateField({ originalBrand: next.trim() || null })}
                    />
                    <EditableCell
                      label={t('check.detail.originalFootprint')}
                      value={line.footprint ?? ''}
                      onCommit={(next) => onUpdateField({ footprint: next.trim() || null })}
                    />
                    <EditableCell
                      label={t('check.detail.originalParam')}
                      value={line.value ?? ''}
                      onCommit={(next) => onUpdateField({ value: next.trim() || null })}
                    />
                    <EditableCell
                      label={t('check.detail.originalSupplierPart')}
                      value={line.supplierPart ?? ''}
                      onCommit={(next) => onUpdateField({ supplierPart: next.trim() || null })}
                    />
                    <EditableCell
                      label={t('check.detail.perSetQuantity')}
                      value={formatAmount(perSet)}
                      numeric
                      onCommit={(next) => {
                        const parsed = Number(next)
                        if (!Number.isFinite(parsed) || parsed < 0) return
                        onUpdateField({
                          quantity: Math.max(0, Math.round(parsed * (purchaseSets > 0 ? purchaseSets : 1)))
                        })
                      }}
                    />
                    <EditableCell
                      label={t('check.detail.spareQuantity')}
                      value={String(spare)}
                      numeric
                      onCommit={(next) => {
                        const parsed = Number(next)
                        if (!Number.isFinite(parsed) || parsed < 0) return
                        onUpdateField({ spareQuantity: Math.max(0, Math.round(parsed)) })
                      }}
                    />
                    <InfoCell label={t('check.detail.comment')} value={line.comment || EMPTY_TEXT} />
                    <InfoCell
                      label={t('check.detail.matchStatus')}
                      value={line.matchStatus || EMPTY_TEXT}
                    />
                    <InfoCell
                      label={t('check.detail.matchedName')}
                      value={line.matchedName || EMPTY_TEXT}
                    />
                  </dl>

                  <div className="flex min-w-0 flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[12px] font-medium text-[var(--text)]">
                        {t('check.detail.pickTitle')}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<Info size={13} />}
                          disabled={!selected}
                          onClick={() => selected && onViewItem(selected)}
                        >
                          {t('check.actions.viewItem')}
                        </Button>
                        <Button
                          size="sm"
                          variant={manual ? 'primary' : 'secondary'}
                          icon={<Check size={13} />}
                          disabled={!selected || manual}
                          onClick={onManualMatch}
                        >
                          {t('check.actions.manualMatch')}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<Refresh size={13} />}
                          onClick={onRestore}
                        >
                          {t('check.actions.restore')}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={line.selectedItemId === null}
                          onClick={onClearMatch}
                        >
                          {t('check.actions.clearMatch')}
                        </Button>
                        {line.status === 'ignored' ? (
                          <Button size="sm" variant="secondary" onClick={onToggleIgnore}>
                            {t('check.actions.unignore')}
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={<X size={13} />}
                            onClick={onToggleIgnore}
                          >
                            {t('check.actions.ignore')}
                          </Button>
                        )}
                      </div>
                    </div>

                    <CandidatePicker line={line} onSelect={onSelect} />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </td>
      </tr>
    </Fragment>
  )
}

export interface DemandTableProps {
  lines: DemandCheckLine[]
  /** 采购套数：用于把原始需求数量换算成单套用量 */
  purchaseSets: number
  onSelect(rowIndex: number, item: Item): void
  onRestore(rowIndex: number): void
  onClearMatch(rowIndex: number): void
  onToggleIgnore(rowIndex: number): void
  onManualMatch(rowIndex: number): void
  onUpdateField(rowIndex: number, patch: Partial<DemandLine>): void
  onViewItem(item: Item): void
}

/** 需求核对表：筛选页签 + 表头 sticky + 行展开明细 */
export default function DemandTable({
  lines,
  purchaseSets,
  onSelect,
  onRestore,
  onClearMatch,
  onToggleIgnore,
  onManualMatch,
  onUpdateField,
  onViewItem
}: DemandTableProps): React.JSX.Element {
  const { t } = useApp()
  const [filter, setFilter] = useState<FilterKey>('all')
  const [expanded, setExpanded] = useState<number[]>([])

  const summary = useMemo(() => summarize(lines), [lines])
  const visible = filter === 'all' ? lines : lines.filter((line) => line.status === filter)

  const toggle = (rowIndex: number): void => {
    setExpanded((prev) =>
      prev.includes(rowIndex) ? prev.filter((item) => item !== rowIndex) : [...prev, rowIndex]
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-[var(--border)] px-3 py-2">
        {FILTER_ORDER.map((key) => {
          const active = key === filter
          const count = key === 'all' ? summary.total : summary[key]
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(key)}
              className={`flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[12px] transition-colors ${
                active
                  ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text)]'
              }`}
            >
              {t(`check.table.filter.${key}`)}
              <span className="text-[11px] tabular-nums text-[var(--text-faint)]">{count}</span>
            </button>
          )
        })}
      </div>

      <div className="selectable min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[1080px] border-collapse text-left text-[13px]">
          <thead>
            <tr>
              <th className={`${HEAD_CLASS} w-8`}>
                <span className="sr-only">{t('check.table.expand')}</span>
              </th>
              <th className={HEAD_CLASS}>{t('check.table.no')}</th>
              <th className={HEAD_CLASS}>{t('check.table.footprint')}</th>
              <th className={HEAD_CLASS}>{t('check.table.value')}</th>
              <th className={`${HEAD_CLASS} text-right`}>{t('check.table.quantity')}</th>
              <th className={HEAD_CLASS}>{t('check.table.designator')}</th>
              <th className={HEAD_CLASS}>{t('check.table.match')}</th>
              <th className={`${HEAD_CLASS} text-right`}>{t('check.table.stock')}</th>
              <th className={HEAD_CLASS}>{t('check.table.status')}</th>
              <th className={`${HEAD_CLASS} text-right`}>{t('check.table.shortage')}</th>
            </tr>
          </thead>

          <tbody>
            {visible.length === 0 && (
              <tr>
                <td colSpan={COLUMN_COUNT}>
                  <EmptyState
                    icon={<ClipboardCheck size={20} />}
                    title={t('check.table.empty.title')}
                    description={t('check.table.empty.description')}
                  />
                </td>
              </tr>
            )}

            {visible.map((line) => (
              <DemandRow
                key={line.rowIndex}
                line={line}
                purchaseSets={purchaseSets}
                expanded={expanded.includes(line.rowIndex)}
                onToggle={() => toggle(line.rowIndex)}
                onSelect={(item) => onSelect(line.rowIndex, item)}
                onRestore={() => onRestore(line.rowIndex)}
                onClearMatch={() => onClearMatch(line.rowIndex)}
                onToggleIgnore={() => onToggleIgnore(line.rowIndex)}
                onManualMatch={() => onManualMatch(line.rowIndex)}
                onUpdateField={(patch) => onUpdateField(line.rowIndex, patch)}
                onViewItem={onViewItem}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
