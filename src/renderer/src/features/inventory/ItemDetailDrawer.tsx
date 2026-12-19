import { useEffect, useMemo, useState } from 'react'
import type { Item, MovementReason, PriceRecord, StockMovement } from '@shared/types'
import { OTHER_CATEGORY } from '@shared/constants'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Drawer from '../../components/ui/Drawer'
import Skeleton from '../../components/ui/Skeleton'
import { AlertTriangle, ArrowUpDown, Edit, Link as LinkIcon, Trash } from '../../components/icons'
import { EMPTY_TEXT, formatDate, formatDateTime, formatPrice, formatQuantity } from '../../lib/format'
import { useApp } from '../../store/AppContext'
import { KIND_TONE } from './InventoryTable'

/** 流水原因 → 文案键 */
const REASON_KEY: Record<MovementReason, string> = {
  bom_import: 'inventory.movement.reason.bom_import',
  manual_add: 'inventory.movement.reason.manual_add',
  manual_adjust: 'inventory.movement.reason.manual_adjust'
}

/** 同一单价的聚合结果 */
interface PriceGroup {
  unitPrice: number
  /** 出现次数 */
  count: number
  /** 累计购买数量 */
  quantity: number
  /** 最近购买时间（ISO） */
  latestAt: string
}

/** 按单价聚合并按最近购买时间倒序 */
function groupPrices(records: PriceRecord[]): PriceGroup[] {
  const groups = new Map<number, PriceGroup>()
  for (const record of records) {
    const existing = groups.get(record.unitPrice)
    if (existing) {
      existing.count += 1
      existing.quantity += record.quantity
      if (record.purchasedAt > existing.latestAt) existing.latestAt = record.purchasedAt
    } else {
      groups.set(record.unitPrice, {
        unitPrice: record.unitPrice,
        count: 1,
        quantity: record.quantity,
        latestAt: record.purchasedAt
      })
    }
  }
  return [...groups.values()].sort((a, b) => b.latestAt.localeCompare(a.latestAt))
}

/** 信息网格中的一项 */
function InfoCell({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-[var(--text-faint)]">{label}</dt>
      <dd className="mt-0.5 break-words text-[13px] text-[var(--text)]">{value}</dd>
    </div>
  )
}

/** 区块标题 */
function SectionTitle({ children }: { children: string }): React.JSX.Element {
  return <p className="mb-2 text-[12px] font-medium text-[var(--text)]">{children}</p>
}

export interface ItemDetailDrawerProps {
  open: boolean
  item: Item | null
  onClose(): void
  /** 只读模式：从 BOM 核对页查看库存详情时隐藏编辑 / 删除 / 调整按钮 */
  readOnly?: boolean
  onEdit?(item: Item): void
  onDelete?(item: Item): void
  onAdjust?(item: Item): void
}

/** 详情抽屉：基本信息 + 价格历史 + 库存流水 */
export default function ItemDetailDrawer({
  open,
  item,
  onClose,
  readOnly = false,
  onEdit,
  onDelete,
  onAdjust
}: ItemDetailDrawerProps): React.JSX.Element {
  const { t, settings } = useApp()
  const [prices, setPrices] = useState<PriceRecord[]>([])
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const itemId = item?.id ?? null

  // 打开或切换条目时并行拉取价格历史与流水
  useEffect(() => {
    if (!open || itemId === null) return
    let alive = true
    setLoading(true)
    setError(null)
    Promise.all([
      window.api.inventory.priceHistory(itemId),
      window.api.inventory.movements(itemId)
    ])
      .then(([priceRecords, movementRecords]) => {
        if (!alive) return
        setPrices(priceRecords)
        setMovements(movementRecords)
      })
      .catch((err: unknown) => {
        if (!alive) return
        setPrices([])
        setMovements([])
        setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
    // updatedAt 变化说明条目被编辑过，价格历史与流水可能新增，需要重新拉取
  }, [open, itemId, item?.updatedAt])

  const priceGroups = useMemo(() => groupPrices(prices), [prices])
  // 价格历史按时间倒序返回，首条即最新
  const latestPrice = prices[0]?.unitPrice ?? null

  return (
    <Drawer open={open} onClose={onClose} width={460} title={item?.name ?? ''} footer={
      item && !readOnly ? (
        <>
          <Button variant="primary" icon={<ArrowUpDown size={14} />} onClick={() => onAdjust?.(item)}>
            {t('inventory.adjust.title')}
          </Button>
          <Button variant="secondary" icon={<Edit size={14} />} onClick={() => onEdit?.(item)}>
            {t('actions.edit')}
          </Button>
          <Button variant="danger" icon={<Trash size={14} />} onClick={() => onDelete?.(item)}>
            {t('actions.delete')}
          </Button>
        </>
      ) : undefined
    }>
      {!item ? null : (
        <div className="flex flex-col gap-5">
          {/* 头部：分类徽标 / 商品编号 / 商品链接 */}
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={KIND_TONE[item.kind]}>
              {item.subcategory || item.category || OTHER_CATEGORY}
            </Badge>
            {item.supplierCode && (
              <span className="rounded-[6px] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
                {item.supplierCode}
              </span>
            )}
            {item.link && (
              <a
                href={item.link}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[12px] text-[var(--accent)] hover:underline"
              >
                <LinkIcon size={13} />
                {t('inventory.detail.link')}
              </a>
            )}
          </div>

          {/* 信息网格 */}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            <InfoCell label={t('inventory.detail.mpn')} value={item.mpn || EMPTY_TEXT} />
            <InfoCell label={t('inventory.detail.brand')} value={item.brand || EMPTY_TEXT} />
            <InfoCell label={t('inventory.detail.package')} value={item.package || EMPTY_TEXT} />
            <InfoCell label={t('inventory.detail.value')} value={item.value || EMPTY_TEXT} />
            <InfoCell label={t('inventory.detail.subcategory')} value={item.subcategory || EMPTY_TEXT} />
            <InfoCell
              label={t('inventory.detail.category')}
              value={item.category || OTHER_CATEGORY}
            />
            <InfoCell label={t('inventory.detail.quantity')} value={formatQuantity(item.quantity)} />
            <InfoCell
              label={t('inventory.detail.unitPrice')}
              value={formatPrice(item.unitPrice, settings.showPrice)}
            />
            <InfoCell label={t('inventory.detail.updatedAt')} value={formatDateTime(item.updatedAt)} />
            <div className="col-span-2 min-w-0">
              <dt className="text-[11px] text-[var(--text-faint)]">{t('inventory.detail.note')}</dt>
              <dd className="mt-0.5 whitespace-pre-wrap break-words text-[13px] text-[var(--text)]">
                {item.note || EMPTY_TEXT}
              </dd>
            </div>
            <div className="col-span-2 min-w-0">
              <dt className="text-[11px] text-[var(--text-faint)]">{t('inventory.detail.params')}</dt>
              <dd className="mt-0.5 whitespace-pre-wrap break-words text-[13px] text-[var(--text)]">
                {item.params || EMPTY_TEXT}
              </dd>
            </div>
          </dl>

          {/* 价格历史 */}
          <section className="border-t border-[var(--border)] pt-4">
            <SectionTitle>{t('inventory.detail.priceHistory')}</SectionTitle>
            {loading ? (
              <div className="flex flex-col gap-2">
                <Skeleton height={14} width="70%" />
                <Skeleton height={14} width="55%" />
              </div>
            ) : priceGroups.length === 0 ? (
              <p className="text-[12px] text-[var(--text-faint)]">{t('inventory.detail.priceHistory.empty')}</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {priceGroups.map((group) => (
                  <div
                    key={group.unitPrice}
                    className="rounded-[8px] border border-[var(--border)] px-2.5 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-medium tabular-nums text-[var(--text)]">
                          {formatPrice(group.unitPrice, settings.showPrice)}
                        </span>
                        {group.unitPrice === latestPrice && (
                          <Badge tone="accent">{t('inventory.detail.priceHistory.latest')}</Badge>
                        )}
                      </div>
                      <span className="text-[11px] text-[var(--text-faint)]">
                        {t('inventory.detail.priceHistory.times', { count: group.count })}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      {t('inventory.detail.priceHistory.totalQuantity', {
                        quantity: formatQuantity(group.quantity)
                      })}
                      {' · '}
                      {t('inventory.detail.priceHistory.lastAt', { date: formatDate(group.latestAt) })}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 库存流水 */}
          <section className="border-t border-[var(--border)] pt-4">
            <SectionTitle>{t('inventory.detail.movements')}</SectionTitle>
            {loading ? (
              <div className="flex flex-col gap-2">
                <Skeleton height={14} width="65%" />
                <Skeleton height={14} width="45%" />
              </div>
            ) : error ? (
              <p className="flex items-start gap-1.5 text-[12px] text-[var(--danger)]">
                <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                {t('inventory.detail.loadError')}
              </p>
            ) : movements.length === 0 ? (
              <p className="text-[12px] text-[var(--text-faint)]">{t('inventory.detail.movements.empty')}</p>
            ) : (
              <div className="flex flex-col">
                {movements.map((movement) => (
                  <div
                    key={movement.id}
                    className="flex items-center gap-2 border-b border-[var(--border)] py-1.5 text-[12px] last:border-0"
                  >
                    <span
                      className={`w-12 shrink-0 text-right font-medium tabular-nums ${
                        movement.delta > 0
                          ? 'text-[var(--success)]'
                          : movement.delta < 0
                            ? 'text-[var(--danger)]'
                            : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {movement.delta > 0 ? `+${movement.delta}` : movement.delta}
                    </span>
                    <span className="text-[var(--text-muted)]">{t(REASON_KEY[movement.reason])}</span>
                    <span className="ml-auto text-[11px] text-[var(--text-faint)]">
                      {formatDateTime(movement.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </Drawer>
  )
}
