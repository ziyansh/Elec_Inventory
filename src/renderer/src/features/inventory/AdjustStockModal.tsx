import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Item, StockAdjustment } from '@shared/types'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Modal from '../../components/ui/Modal'
import { EMPTY_TEXT, formatQuantity } from '../../lib/format'
import { useApp } from '../../store/AppContext'

/** 调整方式：入库 / 出库 / 设为 */
type AdjustMode = 'in' | 'out' | 'set'

const MODE_ORDER: AdjustMode[] = ['in', 'out', 'set']

interface FormErrors {
  quantity?: string
  unitPrice?: string
}

export interface AdjustStockModalProps {
  open: boolean
  /** 目标条目；为 null 时弹窗不展示内容 */
  item: Item | null
  onClose(): void
  /** 由页面执行 adjust，返回 true 表示成功（页面负责关闭弹窗） */
  onSubmit(adjustment: StockAdjustment): Promise<boolean>
}

/** 快捷调整库存弹窗：入库 / 出库按增量，设为按目标数量 */
export default function AdjustStockModal({
  open,
  item,
  onClose,
  onSubmit
}: AdjustStockModalProps): React.JSX.Element {
  const { t } = useApp()
  const [mode, setMode] = useState<AdjustMode>('in')
  const [quantityText, setQuantityText] = useState('')
  const [priceText, setPriceText] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)

  // 每次打开（或切换条目）时重置表单
  useEffect(() => {
    if (!open) return
    setMode('in')
    setQuantityText('')
    setPriceText('')
    setNote('')
    setErrors({})
  }, [open, item])

  const current = item?.quantity ?? 0
  const parsed = /^\d+$/.test(quantityText.trim()) ? Number(quantityText.trim()) : null
  // 调整后数量预览：出库超过库存时会出现负数，由预览与校验共同提示
  const after =
    parsed === null
      ? null
      : mode === 'in'
        ? current + parsed
        : mode === 'out'
          ? current - parsed
          : parsed

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const text = quantityText.trim()
    const priceTrimmed = priceText.trim()
    const price = priceTrimmed === '' ? null : Number(priceTrimmed)

    const nextErrors: FormErrors = {}
    if (!/^\d+$/.test(text)) {
      nextErrors.quantity = t(
        mode === 'set'
          ? 'inventory.validation.adjustQuantityNonNegative'
          : 'inventory.validation.adjustQuantityPositive'
      )
    } else if (mode !== 'set' && Number(text) === 0) {
      nextErrors.quantity = t('inventory.validation.adjustQuantityPositive')
    } else if (mode === 'out' && Number(text) > current) {
      nextErrors.quantity = t('inventory.validation.adjustExceedStock')
    }
    // 本次单价只在入库时填写
    if (mode === 'in' && priceTrimmed !== '' && (price === null || !Number.isFinite(price) || price < 0)) {
      nextErrors.unitPrice = t('inventory.validation.unitPriceInvalid')
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    const adjustment: StockAdjustment = {
      mode: mode === 'set' ? 'set' : 'delta',
      // 出库用负数增量；入库用正数增量
      value: mode === 'out' ? -Number(text) : Number(text),
      unitPrice: mode === 'in' ? price : null,
      note: note.trim() === '' ? null : note.trim()
    }

    setSaving(true)
    try {
      await onSubmit(adjustment)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      width={460}
      title={item ? `${t('inventory.adjust.title')} · ${item.name}` : t('inventory.adjust.title')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            {t('actions.cancel')}
          </Button>
          <Button variant="primary" type="submit" form="inventory-adjust-form" loading={saving}>
            {t('inventory.adjust.submit')}
          </Button>
        </>
      }
    >
      <form id="inventory-adjust-form" className="flex flex-col gap-3" onSubmit={(event) => void handleSubmit(event)}>
        {/* 顶部预览：当前数量 → 调整后数量 */}
        <div className="flex items-center gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-[var(--text-faint)]">{t('inventory.adjust.current')}</p>
            <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-[var(--text)]">
              {formatQuantity(current)}
            </p>
          </div>
          <span className="shrink-0 text-[var(--text-faint)]">→</span>
          <div className="min-w-0 flex-1 text-right">
            <p className="text-[11px] text-[var(--text-faint)]">{t('inventory.adjust.after')}</p>
            <p
              className={`mt-0.5 text-[15px] font-semibold tabular-nums ${
                after !== null && after < 0 ? 'text-[var(--danger)]' : 'text-[var(--accent)]'
              }`}
            >
              {after === null ? EMPTY_TEXT : formatQuantity(after)}
            </p>
          </div>
        </div>

        {/* 三选一模式 */}
        <div className="grid grid-cols-3 gap-1 rounded-[10px] border border-[var(--border-strong)] p-1">
          {MODE_ORDER.map((nextMode) => (
            <button
              key={nextMode}
              type="button"
              aria-pressed={mode === nextMode}
              onClick={() => {
                setMode(nextMode)
                setErrors({})
              }}
              className={`h-8 rounded-[8px] text-[13px] font-medium transition-colors ${
                mode === nextMode
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text)]'
              }`}
            >
              {t(`inventory.adjust.mode.${nextMode}`)}
            </button>
          ))}
        </div>

        <Input
          label={t('inventory.adjust.quantity')}
          value={quantityText}
          inputMode="numeric"
          autoFocus
          error={errors.quantity}
          onChange={(event) => setQuantityText(event.target.value)}
        />

        {mode === 'in' && (
          <Input
            label={t('inventory.adjust.unitPrice')}
            value={priceText}
            inputMode="decimal"
            error={errors.unitPrice}
            onChange={(event) => setPriceText(event.target.value)}
          />
        )}

        <Input
          label={t('inventory.adjust.note')}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </form>
    </Modal>
  )
}
