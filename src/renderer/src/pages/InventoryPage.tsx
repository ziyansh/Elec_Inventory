import { useCallback, useEffect, useRef, useState } from 'react'
import type { InventoryStats, Item, ItemInput, ItemSort, StockAdjustment } from '@shared/types'
import { Plus, Search, Upload } from '../components/icons'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import Modal from '../components/ui/Modal'
import Select from '../components/ui/Select'
import AdjustStockModal from '../features/inventory/AdjustStockModal'
import InventoryFilters from '../features/inventory/InventoryFilters'
import type { CategoryFilter, SubcategoryFilter } from '../features/inventory/InventoryFilters'
import InventoryTable from '../features/inventory/InventoryTable'
import ItemDetailDrawer from '../features/inventory/ItemDetailDrawer'
import ItemFormModal from '../features/inventory/ItemFormModal'
import { formatQuantity } from '../lib/format'
import { useApp } from '../store/AppContext'

/** 搜索输入防抖时间（毫秒） */
const SEARCH_DEBOUNCE = 200

/** 取可展示的错误文案：去掉 Electron IPC 包装的前缀 */
function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error)
  return raw
    .replace(/^Error invoking remote method '[^']*':\s*/, '')
    .replace(/^Error:\s*/, '')
}

/** 库存页：筛选 / 搜索 / 增删改 / 详情抽屉 */
export default function InventoryPage(): React.JSX.Element {
  const { t, navigate, toast } = useApp()
  const pushToast = toast.push

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<CategoryFilter>('ALL')
  const [subcategory, setSubcategory] = useState<SubcategoryFilter>('ALL')
  const [sort, setSort] = useState<ItemSort>('updated')

  const [items, setItems] = useState<Item[]>([])
  const [stats, setStats] = useState<InventoryStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Item | null>(null)
  const [detailId, setDetailId] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<Item | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [adjusting, setAdjusting] = useState<Item | null>(null)

  // 请求序号：只接受最后一次请求的结果，避免快速切换筛选时的竞态
  const requestSeq = useRef(0)

  // 搜索输入防抖后再触发列表请求
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput), SEARCH_DEBOUNCE)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const loadStats = useCallback(async (): Promise<void> => {
    try {
      setStats(await window.api.inventory.stats())
    } catch {
      // 统计失败不影响列表可用性，保留上一次的计数
    }
  }, [])

  const loadList = useCallback(async (): Promise<void> => {
    const seq = requestSeq.current + 1
    requestSeq.current = seq
    setLoading(true)
    try {
      const next = await window.api.inventory.list({ search, category, subcategory, sort })
      if (seq !== requestSeq.current) return
      setItems(next)
      setError(null)
    } catch (err) {
      if (seq !== requestSeq.current) return
      const message = errorMessage(err)
      setError(message)
      pushToast(message, 'error')
    } finally {
      if (seq === requestSeq.current) setLoading(false)
    }
  }, [search, category, subcategory, sort, pushToast])

  // 任一筛选变化都会重新请求列表
  useEffect(() => {
    void loadList()
  }, [loadList])

  useEffect(() => {
    void loadStats()
  }, [loadStats])

  const openCreate = useCallback((): void => {
    setEditing(null)
    setFormOpen(true)
  }, [])

  const openEdit = useCallback((item: Item): void => {
    setEditing(item)
    setFormOpen(true)
  }, [])

  // 新增 / 编辑提交：成功后关闭弹窗并刷新列表与计数
  const handleSubmit = useCallback(
    async (input: ItemInput): Promise<boolean> => {
      try {
        if (editing) {
          await window.api.inventory.update(editing.id, input)
          pushToast(t('inventory.toast.updated'), 'success')
        } else {
          await window.api.inventory.create(input)
          pushToast(t('inventory.toast.created'), 'success')
        }
        setFormOpen(false)
        setEditing(null)
        await Promise.all([loadList(), loadStats()])
        return true
      } catch (err) {
        pushToast(errorMessage(err), 'error')
        return false
      }
    },
    [editing, loadList, loadStats, pushToast, t]
  )

  const handleConfirmDelete = useCallback(async (): Promise<void> => {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await window.api.inventory.remove(deleting.id)
      pushToast(t('inventory.toast.removed'), 'success')
      if (detailId === deleting.id) setDetailId(null)
      setDeleting(null)
      await Promise.all([loadList(), loadStats()])
    } catch (err) {
      pushToast(errorMessage(err), 'error')
    } finally {
      setDeleteBusy(false)
    }
  }, [deleting, detailId, loadList, loadStats, pushToast, t])

  // 快捷调整库存：成功后关闭弹窗并刷新列表与计数
  const handleAdjust = useCallback(
    async (adjustment: StockAdjustment): Promise<boolean> => {
      if (!adjusting) return false
      try {
        await window.api.inventory.adjust(adjusting.id, adjustment)
        pushToast(t('inventory.toast.adjusted'), 'success')
        setAdjusting(null)
        await Promise.all([loadList(), loadStats()])
        return true
      } catch (err) {
        pushToast(errorMessage(err), 'error')
        return false
      }
    },
    [adjusting, loadList, loadStats, pushToast, t]
  )

  // 抽屉内容始终取列表中的最新对象，编辑后自动同步
  const detailItem = detailId === null ? null : (items.find((item) => item.id === detailId) ?? null)
  const filtered = search.trim() !== '' || category !== 'ALL' || subcategory !== 'ALL'

  const sortOptions = [
    { value: 'updated', label: t('inventory.sort.updated') },
    { value: 'quantity', label: t('inventory.sort.quantity') },
    { value: 'name', label: t('inventory.sort.name') }
  ]

  return (
    <div className="flex h-[calc(100vh-44px)] flex-col gap-4 p-5">
      {/* 工具栏 */}
      <header className="flex shrink-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[15px] font-semibold text-[var(--text)]">{t('inventory.title')}</h1>
          <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
            {t('inventory.summary', {
              items: stats?.totalItems ?? 0,
              quantity: formatQuantity(stats?.totalQuantity ?? 0)
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-[230px]">
            <Input
              value={searchInput}
              prefix={<Search size={14} />}
              placeholder={t('inventory.search.placeholder')}
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </div>
          <div className="w-[132px]">
            <Select
              value={sort}
              options={sortOptions}
              aria-label={t('inventory.sort.label')}
              onChange={(event) => setSort(event.target.value as ItemSort)}
            />
          </div>
          <Button variant="secondary" icon={<Upload size={14} />} onClick={() => navigate('import')}>
            {t('inventory.action.import')}
          </Button>
          <Button variant="primary" icon={<Plus size={14} />} onClick={openCreate}>
            {t('actions.add')}
          </Button>
        </div>
      </header>

      {/* 主体：左侧筛选 + 右侧表格 */}
      <div className="flex min-h-0 flex-1 gap-4">
        <InventoryFilters
          stats={stats}
          category={category}
          subcategory={subcategory}
          onCategoryChange={setCategory}
          onSubcategoryChange={setSubcategory}
        />

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)]">
          <InventoryTable
            items={items}
            loading={loading}
            error={error}
            filtered={filtered}
            onRetry={() => void loadList()}
            onSelect={(item) => setDetailId(item.id)}
            onEdit={openEdit}
            onDelete={setDeleting}
            onAdjust={setAdjusting}
            onAdd={openCreate}
            onImport={() => navigate('import')}
          />
        </div>
      </div>

      <ItemFormModal
        open={formOpen}
        item={editing}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
        onSubmit={handleSubmit}
      />

      <ItemDetailDrawer
        open={detailItem !== null}
        item={detailItem}
        onClose={() => setDetailId(null)}
        onEdit={openEdit}
        onDelete={setDeleting}
        onAdjust={setAdjusting}
      />

      <AdjustStockModal
        open={adjusting !== null}
        item={adjusting}
        onClose={() => setAdjusting(null)}
        onSubmit={handleAdjust}
      />

      {/* 删除二次确认 */}
      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        width={400}
        title={t('inventory.delete.title')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)} disabled={deleteBusy}>
              {t('actions.cancel')}
            </Button>
            <Button variant="danger" loading={deleteBusy} onClick={() => void handleConfirmDelete()}>
              {t('actions.delete')}
            </Button>
          </>
        }
      >
        <p className="text-[13px] leading-6 text-[var(--text-muted)]">
          {t('inventory.delete.message', { name: deleting?.name ?? '' })}
        </p>
      </Modal>
    </div>
  )
}
