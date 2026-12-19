import { useCallback, useMemo, useRef, useState } from 'react'
import type { BomParseResult, ImportSummary, PurchaseLine } from '@shared/types'
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Info,
  Refresh
} from '../components/icons'
import Button from '../components/ui/Button'
import EmptyState from '../components/ui/EmptyState'
import Spinner from '../components/ui/Spinner'
import DropZone from '../features/import/DropZone'
import ImportResult from '../features/import/ImportResult'
import PreviewTable from '../features/import/PreviewTable'
import { EMPTY_TEXT, formatPrice, formatQuantity } from '../lib/format'
import { useApp } from '../store/AppContext'

// 采购导入页：选择 / 拖入报价单 → 主进程解析 → 勾选预览 → 确认入库 → 结果摘要。
// 库存是否存在只有主进程知道，因此导入说明列只展示解析器给出的 skipReason，不做推断。

/** 页面状态机 */
type Phase = 'idle' | 'parsing' | 'error' | 'preview' | 'done'

/** 取可展示的错误文案：去掉 Electron IPC 包装的前缀 */
function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error)
  return raw.replace(/^Error invoking remote method '[^']*':\s*/, '').replace(/^Error:\s*/, '')
}

/** 元信息卡中的一项 */
function MetaCell({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="min-w-0">
      <p className="text-[11px] text-[var(--text-faint)]">{label}</p>
      <p className="mt-0.5 truncate text-[13px] text-[var(--text)]" title={value}>
        {value}
      </p>
    </div>
  )
}

/** 采购导入页 */
export default function ImportPage(): React.JSX.Element {
  const { t, settings, navigate, toast } = useApp()
  const pushToast = toast.push
  const showPrice = settings.showPrice

  const [phase, setPhase] = useState<Phase>('idle')
  const [result, setResult] = useState<BomParseResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState<ImportSummary | null>(null)
  /** 已勾选的采购行（按 rowIndex 记录，商品编号可能为空） */
  const [selected, setSelected] = useState<Set<number>>(() => new Set())
  const [submitting, setSubmitting] = useState(false)
  const [warningsOpen, setWarningsOpen] = useState(true)

  // 最近一次的文件：解析失败后「重试」时复用
  const lastFileRef = useRef<File | null>(null)
  // 请求序号：重建解析时不接受旧结果
  const requestSeq = useRef(0)

  const reset = useCallback((): void => {
    requestSeq.current += 1
    lastFileRef.current = null
    setPhase('idle')
    setResult(null)
    setError(null)
    setSummary(null)
    setSelected(new Set())
    setSubmitting(false)
    setWarningsOpen(true)
  }, [])

  // 解析文件：拖拽与选择文件都走这里
  const parseFile = useCallback(
    async (file: File): Promise<void> => {
      lastFileRef.current = file
      const seq = requestSeq.current + 1
      requestSeq.current = seq
      setPhase('parsing')
      setError(null)
      try {
        const filePath = window.api.app.getPathForFile(file)
        if (!filePath) throw new Error(t('importBom.error.noPath'))
        const parsed = await window.api.bom.parseFile(filePath)
        if (seq !== requestSeq.current) return
        setResult(parsed)
        // 默认勾选所有可导入行
        setSelected(
          new Set(parsed.purchaseLines.filter((line) => line.imported).map((line) => line.rowIndex))
        )
        setPhase('preview')
      } catch (err) {
        if (seq !== requestSeq.current) return
        setError(errorMessage(err))
        setPhase('error')
      }
    },
    [t]
  )

  const retry = useCallback((): void => {
    const file = lastFileRef.current
    if (file) {
      void parseFile(file)
      return
    }
    setPhase('idle')
  }, [parseFile])

  const purchaseLines = useMemo<PurchaseLine[]>(() => result?.purchaseLines ?? [], [result])
  const importableLines = useMemo(
    () => purchaseLines.filter((line) => line.imported),
    [purchaseLines]
  )
  const skippedLines = purchaseLines.length - importableLines.length

  // 统计条：只汇总可导入行
  const stats = useMemo(() => {
    let quantity = 0
    let cost = 0
    for (const line of importableLines) {
      quantity += line.quantity
      cost += line.quantity * (line.unitPrice ?? 0)
    }
    return { quantity, cost }
  }, [importableLines])

  const selectedLines = useMemo(
    () => importableLines.filter((line) => selected.has(line.rowIndex)),
    [importableLines, selected]
  )

  // 底部操作条：只汇总已勾选行
  const selectedStats = useMemo(() => {
    let quantity = 0
    let cost = 0
    for (const line of selectedLines) {
      quantity += line.quantity
      cost += line.quantity * (line.unitPrice ?? 0)
    }
    return { quantity, cost }
  }, [selectedLines])

  const handleToggle = useCallback((rowIndex: number, checked: boolean): void => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) next.add(rowIndex)
      else next.delete(rowIndex)
      return next
    })
  }, [])

  const handleToggleAll = useCallback(
    (checked: boolean): void => {
      setSelected(checked ? new Set(importableLines.map((line) => line.rowIndex)) : new Set())
    },
    [importableLines]
  )

  const handleConfirm = useCallback(async (): Promise<void> => {
    if (selectedLines.length === 0) return
    setSubmitting(true)
    try {
      const next = await window.api.purchase.commit(selectedLines)
      setSummary(next)
      setPhase('done')
    } catch (err) {
      // 失败时保留预览与勾选，允许直接重试
      pushToast(errorMessage(err), 'error')
    } finally {
      setSubmitting(false)
    }
  }, [selectedLines, pushToast])

  return (
    <div className="flex h-[calc(100vh-44px)] flex-col gap-4 p-5">
      <header className="shrink-0">
        <h1 className="text-[15px] font-semibold text-[var(--text)]">{t('importBom.title')}</h1>
        <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">{t('importBom.subtitle')}</p>
      </header>

      {/* 空闲：拖拽区 */}
      {phase === 'idle' && (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <DropZone onFile={(file) => void parseFile(file)} />
        </div>
      )}

      {/* 解析中 */}
      {phase === 'parsing' && (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <div className="flex flex-col items-center gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)] px-10 py-10">
            <Spinner size={20} className="text-[var(--accent)]" />
            <p className="text-[13px] text-[var(--text-muted)]">{t('importBom.parsing')}</p>
          </div>
        </div>
      )}

      {/* 解析失败 */}
      {phase === 'error' && (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <div className="w-full max-w-[520px] rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)] p-6 text-center">
            <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-[12px] bg-[var(--danger-soft)] text-[var(--danger)]">
              <AlertTriangle size={22} />
            </span>
            <p className="text-sm font-medium text-[var(--text)]">{t('importBom.error.title')}</p>
            <p className="mt-1.5 break-words text-[12.5px] leading-5 text-[var(--text-muted)]">
              {error}
            </p>
            <div className="mt-5 flex items-center justify-center gap-2">
              <Button variant="ghost" onClick={reset}>
                {t('importBom.actions.reselect')}
              </Button>
              <Button variant="primary" icon={<Refresh size={14} />} onClick={retry}>
                {t('importBom.error.retry')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 预览 */}
      {phase === 'preview' && result && (
        <>
          <section className="shrink-0 rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-6 gap-y-2 md:grid-cols-3 lg:grid-cols-5">
                <MetaCell label={t('importBom.preview.meta.fileName')} value={result.meta.fileName} />
                <MetaCell
                  label={t('importBom.preview.meta.bomNo')}
                  value={result.meta.bomNo ?? EMPTY_TEXT}
                />
                <MetaCell
                  label={t('importBom.preview.meta.bomName')}
                  value={result.meta.bomName ?? EMPTY_TEXT}
                />
                <MetaCell
                  label={t('importBom.preview.meta.uploadedAt')}
                  value={result.meta.uploadedAt ?? EMPTY_TEXT}
                />
                <MetaCell
                  label={t('importBom.preview.meta.purchaseSets')}
                  value={
                    result.meta.purchaseSets === null
                      ? EMPTY_TEXT
                      : t('importBom.preview.meta.sets', { count: result.meta.purchaseSets })
                  }
                />
              </div>
              <Button
                variant="ghost"
                size="sm"
                icon={<Refresh size={13} />}
                disabled={submitting}
                onClick={reset}
              >
                {t('importBom.actions.reselect')}
              </Button>
            </div>
          </section>

          {purchaseLines.length === 0 ? (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)]">
              <EmptyState
                icon={<ClipboardCheck size={20} />}
                title={t('importBom.empty.title')}
                description={t('importBom.empty.description')}
                action={
                  <Button
                    variant="secondary"
                    icon={<ClipboardCheck size={14} />}
                    onClick={() => navigate('check')}
                  >
                    {t('importBom.empty.action')}
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              {/* 统计条 */}
              <section className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-2.5 text-[12.5px]">
                <span className="font-medium tabular-nums text-[var(--text)]">
                  {t('importBom.preview.stats.importable', { count: importableLines.length })}
                </span>
                <span className="tabular-nums text-[var(--text-muted)]">
                  {t('importBom.preview.stats.skipped', { count: skippedLines })}
                </span>
                <span className="tabular-nums text-[var(--text-muted)]">
                  {t('importBom.preview.stats.quantity', {
                    quantity: formatQuantity(stats.quantity)
                  })}
                </span>
                {showPrice && (
                  <span className="tabular-nums text-[var(--text-muted)]">
                    {t('importBom.preview.stats.amount', {
                      amount: formatPrice(stats.cost, showPrice)
                    })}
                  </span>
                )}
              </section>

              {/* 解析器提示：可折叠 */}
              {result.warnings.length > 0 && (
                <section className="shrink-0 rounded-[10px] border border-[var(--border)] bg-[var(--warning-soft)] px-3 py-2">
                  <button
                    type="button"
                    onClick={() => setWarningsOpen((prev) => !prev)}
                    className="flex w-full items-center gap-2 text-left text-[12.5px] font-medium text-[var(--warning)]"
                  >
                    <Info size={14} />
                    <span className="flex-1">
                      {t('importBom.preview.warnings', { count: result.warnings.length })}
                    </span>
                    {warningsOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                  {warningsOpen && (
                    <ul className="mt-1.5 flex flex-col gap-1 pl-6 text-[12px] leading-4 text-[var(--text-muted)]">
                      {result.warnings.map((warning) => (
                        <li key={warning} className="break-words">
                          {warning}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {/* 预览表 */}
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)]">
                <PreviewTable
                  lines={purchaseLines}
                  selected={selected}
                  showPrice={showPrice}
                  onToggle={handleToggle}
                  onToggleAll={handleToggleAll}
                />
              </div>

              {/* 底部操作条 */}
              <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]">
                  <span className="font-medium tabular-nums text-[var(--text)]">
                    {t('importBom.bar.selected', { count: selectedLines.length })}
                  </span>
                  <span className="tabular-nums text-[var(--text-muted)]">
                    {t('importBom.bar.quantity', {
                      quantity: formatQuantity(selectedStats.quantity)
                    })}
                  </span>
                  {showPrice && (
                    <span className="tabular-nums text-[var(--text-muted)]">
                      {t('importBom.bar.amount', {
                        amount: formatPrice(selectedStats.cost, showPrice)
                      })}
                    </span>
                  )}
                  {importableLines.length === 0 && (
                    <span className="text-[var(--danger)]">{t('importBom.actions.noneHint')}</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" disabled={submitting} onClick={reset}>
                    {t('importBom.actions.cancel')}
                  </Button>
                  <Button
                    variant="primary"
                    loading={submitting}
                    disabled={selectedLines.length === 0}
                    onClick={() => void handleConfirm()}
                  >
                    {t('importBom.actions.confirm')}
                  </Button>
                </div>
              </footer>
            </>
          )}
        </>
      )}

      {/* 结果摘要 */}
      {phase === 'done' && summary && (
        <ImportResult
          summary={summary}
          fileName={result?.meta.fileName ?? ''}
          showPrice={showPrice}
          onViewInventory={() => navigate('inventory')}
          onContinue={reset}
        />
      )}
    </div>
  )
}
