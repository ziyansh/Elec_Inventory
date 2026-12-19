import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { CATEGORIES, subcategoriesOf } from '@shared/catalog'
import { OTHER_CATEGORY } from '@shared/constants'
import type { ComponentKind, Item, ItemInput } from '@shared/types'
import Input from '../../components/ui/Input'
import Modal from '../../components/ui/Modal'
import Button from '../../components/ui/Button'
import Combobox from '../../components/ui/Combobox'
import { useApp } from '../../store/AppContext'

/** 表单内部状态：数值字段用字符串保存，便于识别“空”与非法输入 */
interface FormState {
  name: string
  supplierCode: string
  mpn: string
  brand: string
  package: string
  value: string
  /** 目录（立创大类），空串表示未分类 */
  category: string
  /** 类型（立创小类），空串表示未分类 */
  subcategory: string
  link: string
  quantity: string
  unitPrice: string
  note: string
}

/** 字段错误信息 */
interface FormErrors {
  name?: string
  quantity?: string
  unitPrice?: string
}

/** 编辑时预填、新增时清空 */
function toFormState(item: Item | null): FormState {
  return {
    name: item?.name ?? '',
    supplierCode: item?.supplierCode ?? '',
    mpn: item?.mpn ?? '',
    brand: item?.brand ?? '',
    package: item?.package ?? '',
    value: item?.value ?? '',
    category: item?.category ?? '',
    subcategory: item?.subcategory ?? '',
    link: item?.link ?? '',
    quantity: item ? String(item.quantity) : '',
    unitPrice: item?.unitPrice == null ? '' : String(item.unitPrice),
    note: item?.note ?? ''
  }
}

/** 可选文本字段：去空格，空串归一为 null */
function optionalText(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

/**
 * 表单不再维护“元件大类”，新增时按目录推断：
 * 规则与主进程 detectKind 的目录分支保持一致，保证手工录入与导入数据口径相同。
 */
function kindFromCategory(category: string): ComponentKind {
  if (category === '') return 'OTHER'
  if (category.includes('电容')) return 'C'
  if (category.includes('电阻')) return 'R'
  if (category.includes('光电器件')) return 'LED'
  if (/电感|线圈|变压器/.test(category)) return 'L'
  return 'OTHER'
}

export interface ItemFormModalProps {
  open: boolean
  /** 为 null 时是新增，否则是编辑 */
  item: Item | null
  onClose(): void
  /** 由页面执行 create/update，返回 true 表示保存成功（页面负责关闭弹窗） */
  onSubmit(input: ItemInput): Promise<boolean>
}

/** 新增 / 编辑弹窗 */
export default function ItemFormModal({
  open,
  item,
  onClose,
  onSubmit
}: ItemFormModalProps): React.JSX.Element {
  const { t } = useApp()
  const [form, setForm] = useState<FormState>(() => toFormState(item))
  const [errors, setErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)

  // 每次打开（或切换编辑对象）时重置表单
  useEffect(() => {
    if (!open) return
    setForm(toFormState(item))
    setErrors({})
  }, [open, item])

  const update = <K extends keyof FormState>(key: K, value: FormState[K]): void => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  /** 切换目录：原类型不属于新目录时清空，避免出现跨目录的脏数据 */
  const changeCategory = (next: string): void => {
    setForm((prev) => ({
      ...prev,
      category: next,
      subcategory: subcategoriesOf(next).includes(prev.subcategory) ? prev.subcategory : ''
    }))
  }

  const categoryOptions = useMemo(() => {
    const options = CATEGORIES.map((name) => ({ value: name, label: name }))
    // 历史数据的目录可能不在目录清单中，补一项避免编辑时被静默改掉
    if (form.category !== '' && !CATEGORIES.includes(form.category)) {
      options.unshift({ value: form.category, label: form.category })
    }
    return options
  }, [form.category])

  const subcategoryOptions = useMemo(() => {
    const options = subcategoriesOf(form.category).map((name) => ({ value: name, label: name }))
    if (form.subcategory !== '' && !options.some((option) => option.value === form.subcategory)) {
      options.unshift({ value: form.subcategory, label: form.subcategory })
    }
    return [{ value: '', label: t('common.notSpecified') }, ...options]
  }, [form.category, form.subcategory, t])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const name = form.name.trim()
    const quantityText = form.quantity.trim()
    const priceText = form.unitPrice.trim()
    const price = priceText === '' ? null : Number(priceText)

    const nextErrors: FormErrors = {}
    if (!name) nextErrors.name = t('inventory.validation.nameRequired')
    if (!/^\d+$/.test(quantityText)) {
      nextErrors.quantity = t('inventory.validation.quantityInvalid')
    }
    if (priceText !== '' && (price === null || !Number.isFinite(price) || price < 0)) {
      nextErrors.unitPrice = t('inventory.validation.unitPriceInvalid')
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    const input: ItemInput = {
      name,
      // 编辑时沿用原有大类；新增时按目录推断
      kind: item?.kind ?? kindFromCategory(form.category),
      quantity: Number(quantityText),
      unitPrice: price,
      supplierCode: optionalText(form.supplierCode),
      mpn: optionalText(form.mpn),
      brand: optionalText(form.brand),
      package: optionalText(form.package),
      value: optionalText(form.value),
      // 新增时目录与类型都为空则归入“其它”，与导入口径一致
      category: optionalText(form.category) ?? OTHER_CATEGORY,
      subcategory: optionalText(form.subcategory),
      link: optionalText(form.link),
      note: optionalText(form.note),
      // 参数不在表单内编辑，但更新是整行覆盖，必须原样带回
      params: item?.params ?? null
    }

    setSaving(true)
    try {
      await onSubmit(input)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      width={560}
      title={item ? t('inventory.form.editTitle') : t('inventory.form.createTitle')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            {t('actions.cancel')}
          </Button>
          <Button variant="primary" type="submit" form="inventory-item-form" loading={saving}>
            {t('actions.save')}
          </Button>
        </>
      }
    >
      <form id="inventory-item-form" className="grid grid-cols-2 gap-3" onSubmit={(event) => void handleSubmit(event)}>
        <div className="col-span-2">
          <Input
            label={`${t('inventory.form.name')} *`}
            value={form.name}
            error={errors.name}
            autoFocus
            onChange={(event) => update('name', event.target.value)}
          />
        </div>

        <Input
          label={t('inventory.form.supplierCode')}
          value={form.supplierCode}
          placeholder="C12345"
          onChange={(event) => update('supplierCode', event.target.value)}
        />
        <Input
          label={t('inventory.form.mpn')}
          value={form.mpn}
          onChange={(event) => update('mpn', event.target.value)}
        />

        <Input
          label={t('inventory.form.brand')}
          value={form.brand}
          onChange={(event) => update('brand', event.target.value)}
        />
        <Input
          label={t('inventory.form.package')}
          value={form.package}
          placeholder="0603"
          onChange={(event) => update('package', event.target.value)}
        />

        <Input
          label={t('inventory.form.value')}
          value={form.value}
          placeholder="100nF"
          onChange={(event) => update('value', event.target.value)}
        />
        <Input
          label={t('inventory.form.link')}
          value={form.link}
          placeholder="https://"
          onChange={(event) => update('link', event.target.value)}
        />

        <Combobox
          label={t('inventory.form.category')}
          value={form.category}
          options={categoryOptions}
          placeholder={OTHER_CATEGORY}
          onChange={changeCategory}
          onCreate={changeCategory}
        />
        <Combobox
          label={t('inventory.form.subcategory')}
          value={form.subcategory}
          options={subcategoryOptions}
          disabled={form.category === ''}
          placeholder={t('common.notSpecified')}
          onChange={(next) => update('subcategory', next)}
          onCreate={(next) => update('subcategory', next)}
        />

        <Input
          label={`${t('inventory.form.quantity')} *`}
          value={form.quantity}
          inputMode="numeric"
          error={errors.quantity}
          onChange={(event) => update('quantity', event.target.value)}
        />
        <Input
          label={t('inventory.form.unitPrice')}
          value={form.unitPrice}
          inputMode="decimal"
          error={errors.unitPrice}
          onChange={(event) => update('unitPrice', event.target.value)}
        />

        <div className="col-span-2 flex flex-col gap-1.5">
          <label htmlFor="inventory-item-note" className="text-[13px] text-[var(--text-muted)]">
            {t('inventory.form.note')}
          </label>
          <textarea
            id="inventory-item-note"
            rows={3}
            value={form.note}
            onChange={(event) => update('note', event.target.value)}
            className="w-full resize-none rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text)] outline-none transition-colors placeholder:text-[var(--text-faint)] focus:border-[var(--accent)]"
          />
        </div>
      </form>
    </Modal>
  )
}
