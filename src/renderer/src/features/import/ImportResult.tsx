import type { ImportSummary } from '@shared/types'
import { Check } from '../../components/icons'
import Button from '../../components/ui/Button'
import { formatPrice, formatQuantity } from '../../lib/format'
import { useApp } from '../../store/AppContext'

// 入库结果：展示主进程返回的 ImportSummary，由用户自行决定跳转或继续导入。

export interface ImportResultProps {
  summary: ImportSummary
  fileName: string
  showPrice: boolean
  onViewInventory(): void
  onContinue(): void
}

/** 结果卡片中的一项数字 */
function StatCell({ text }: { text: string }): React.JSX.Element {
  return (
    <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2.5 text-center">
      <p className="text-[13px] font-medium tabular-nums text-[var(--text)]">{text}</p>
    </div>
  )
}

/** 采购导入完成后的摘要卡片 */
export default function ImportResult({
  summary,
  fileName,
  showPrice,
  onViewInventory,
  onContinue
}: ImportResultProps): React.JSX.Element {
  const { t } = useApp()

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center">
      <div className="w-full max-w-[560px] rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)] p-6">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[var(--success-soft)] text-[var(--success)]">
            <Check size={24} />
          </span>
          <p className="mt-4 text-sm font-medium text-[var(--text)]">{t('importBom.result.title')}</p>
          <p
            className="mt-1 max-w-full truncate text-[12.5px] text-[var(--text-muted)]"
            title={fileName}
          >
            {fileName}
          </p>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <StatCell text={t('importBom.result.created', { count: summary.created })} />
          <StatCell text={t('importBom.result.updated', { count: summary.updated })} />
          <StatCell text={t('importBom.result.skipped', { count: summary.skipped })} />
          <StatCell
            text={t('importBom.result.quantity', { quantity: formatQuantity(summary.totalQuantity) })}
          />
          {showPrice && (
            <StatCell
              text={t('importBom.result.amount', { amount: formatPrice(summary.totalCost, showPrice) })}
            />
          )}
        </div>

        <p className="mt-4 text-center text-[12px] text-[var(--text-muted)]">
          {t('importBom.result.subtitle')}
        </p>

        <div className="mt-5 flex items-center justify-center gap-2">
          <Button variant="secondary" onClick={onContinue}>
            {t('importBom.result.continue')}
          </Button>
          <Button variant="primary" onClick={onViewInventory}>
            {t('importBom.result.viewInventory')}
          </Button>
        </div>
      </div>
    </div>
  )
}
