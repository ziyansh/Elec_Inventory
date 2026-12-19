import { useCallback, useMemo, useState } from 'react'
import type { BomParseResult, DemandCheckLine, DemandCheckResult, Item } from '@shared/types'
import { AlertTriangle, ClipboardCheck, Refresh, Upload } from '../components/icons'
import Button from '../components/ui/Button'
import EmptyState from '../components/ui/EmptyState'
import Skeleton from '../components/ui/Skeleton'
import Spinner from '../components/ui/Spinner'
import DemandTable from '../features/check/DemandTable'
import DropZone from '../features/check/DropZone'
import SummaryCards, { SummaryCardsSkeleton } from '../features/check/SummaryCards'
import { applySelection, clearMatch, ignoreLine, selectedItemOf, summarize } from '../features/check/recompute'
import { EMPTY_TEXT } from '../lib/format'
import { useApp } from '../store/AppContext'

/** 页面阶段：待选择 / 解析中 / 可核对 / 无需求行 / 解析失败 */
type Phase = 'idle' | 'parsing' | 'ready' | 'empty' | 'error'

/** 加载态骨架行数 */
const SKELETON_ROWS = 8

/** 取可展示的错误文案：去掉 Electron IPC 包装的前缀 */
function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error)
  return raw
    .replace(/^Error invoking remote method '[^']*':\s*/, '')
    .replace(/^Error:\s*/, '')
}

/** BOM 核对页：上传 BOM → 逐行核对库存 → 改选条目 / 忽略 → 摘要实时重算 */
export default function CheckPage(): React.JSX.Element {
  const { t, toast } = useApp()
  const pushToast = toast.push

  const [phase, setPhase] = useState<Phase>('idle')
  const [parsed, setParsed] = useState<BomParseResult | null>(null)
  // 服务端核对结果：作为“恢复自动匹配”的初始快照
  const [initial, setInitial] = useState<DemandCheckResult | null>(null)
  // 页面工作副本：改选 / 忽略都在本地重算后写回这里
  const [lines, setLines] = useState<DemandCheckLine[]>([])
  const [error, setError] = useState<string | null>(null)
  const [lastPath, setLastPath] = useState<string | null>(null)

  const summary = useMemo(() => summarize(lines), [lines])
  const alarmCount = summary.missing + summary.insufficient

  // 解析 + 核对：新文件会重置所有手动选择与忽略状态
  const runParse = useCallback(
    async (path: string): Promise<void> => {
      setLastPath(path)
      setPhase('parsing')
      setError(null)
      try {
        const result = await window.api.bom.parseFile(path)
        if (result.demandLines.length === 0) {
          setParsed(result)
          setInitial(null)
          setLines([])
          setPhase('empty')
          return
        }

        const checked = await window.api.bom.check(result.demandLines)
        setParsed(result)
        setInitial(checked)
        setLines(checked.lines)
        setPhase('ready')
      } catch (err) {
        const message = errorMessage(err)
        setError(message)
        setPhase('error')
        pushToast(message, 'error')
      }
    },
    [pushToast]
  )

  // 渲染层只能拿到 File，真实路径必须由预加载脚本的能力解析
  const handleFile = useCallback(
    (file: File): void => {
      const path = window.api.app.getPathForFile(file)
      if (!path) {
        pushToast(t('check.error.pathMissing'), 'error')
        return
      }
      void runParse(path)
    },
    [pushToast, runParse, t]
  )

  const reset = useCallback((): void => {
    setPhase('idle')
    setParsed(null)
    setInitial(null)
    setLines([])
    setError(null)
  }, [])

  const handleSelect = useCallback((rowIndex: number, item: Item): void => {
    setLines((prev) =>
      prev.map((line) => (line.rowIndex === rowIndex ? applySelection(line, item) : line))
    )
  }, [])

  const handleRestore = useCallback(
    (rowIndex: number): void => {
      const source = initial?.lines.find((line) => line.rowIndex === rowIndex)
      if (!source) return
      setLines((prev) => prev.map((line) => (line.rowIndex === rowIndex ? source : line)))
    },
    [initial]
  )

  // 取消匹配：清空选中条目，保留候选以便再次选择
  const handleClearMatch = useCallback((rowIndex: number): void => {
    setLines((prev) =>
      prev.map((line) => (line.rowIndex === rowIndex ? clearMatch(line) : line))
    )
  }, [])

  const handleToggleIgnore = useCallback((rowIndex: number): void => {
    setLines((prev) =>
      prev.map((line) => {
        if (line.rowIndex !== rowIndex) return line
        // 取消忽略时按当前选中条目重新判定状态
        return line.status === 'ignored' ? applySelection(line, selectedItemOf(line)) : ignoreLine(line)
      })
    )
  }, [])

  const meta = parsed?.meta ?? null
  const showToolbarActions = phase === 'ready' || phase === 'empty'

  return (
    <div className="flex h-[calc(100vh-44px)] flex-col gap-4 p-5">
      <header className="flex shrink-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[15px] font-semibold text-[var(--text)]">{t('check.title')}</h1>
          <p className="mt-0.5 truncate text-[12px] text-[var(--text-muted)]">
            {meta
              ? `${t('check.meta.bomName')} ${meta.bomName ?? meta.fileName} · ${t('check.meta.bomNo')} ${meta.bomNo ?? EMPTY_TEXT}`
              : t('check.subtitle')}
          </p>
        </div>

        {showToolbarActions && (
          <div className="flex flex-wrap items-center gap-3">
            {phase === 'ready' && alarmCount > 0 && (
              <span className="flex items-center gap-1.5 text-[12px] text-[var(--warning)]">
                <AlertTriangle size={14} />
                {t('check.hint.shortage', { count: alarmCount })}
              </span>
            )}
            <Button variant="secondary" icon={<Upload size={14} />} onClick={reset}>
              {t('check.actions.reselect')}
            </Button>
          </div>
        )}
      </header>

      {phase === 'idle' && <DropZone onFile={handleFile} />}

      {phase === 'parsing' && (
        <div className="flex min-h-0 flex-1 flex-col gap-4">
          <SummaryCardsSkeleton />
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)]">
            <div className="flex shrink-0 items-center gap-2 border-b border-[var(--border)] px-4 py-3 text-[12px] text-[var(--text-muted)]">
              <Spinner size={14} />
              {t('check.parsing')}
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-hidden p-4">
              {Array.from({ length: SKELETON_ROWS }, (_, index) => (
                <div key={index} className="flex items-center gap-4">
                  <Skeleton width={28} height={12} />
                  <Skeleton width="22%" height={12} />
                  <Skeleton width="14%" height={12} />
                  <Skeleton width="10%" height={12} />
                  <Skeleton width="18%" height={12} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {phase === 'error' && (
        <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)]">
          <EmptyState
            icon={<AlertTriangle size={20} />}
            title={t('check.error.title')}
            description={error ?? ''}
            action={
              <Button
                variant="secondary"
                icon={<Refresh size={14} />}
                onClick={() => {
                  if (lastPath) void runParse(lastPath)
                  else reset()
                }}
              >
                {t('check.error.retry')}
              </Button>
            }
          />
        </div>
      )}

      {phase === 'empty' && (
        <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)]">
          <EmptyState
            icon={<ClipboardCheck size={20} />}
            title={t('check.empty.demand.title')}
            description={t('check.empty.demand.description')}
            action={
              <Button variant="secondary" icon={<Upload size={14} />} onClick={reset}>
                {t('check.actions.reselect')}
              </Button>
            }
          />
        </div>
      )}

      {phase === 'ready' && (
        <div className="flex min-h-0 flex-1 flex-col gap-4">
          <SummaryCards summary={summary} />
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)]">
            <DemandTable
              lines={lines}
              onSelect={handleSelect}
              onRestore={handleRestore}
              onClearMatch={handleClearMatch}
              onToggleIgnore={handleToggleIgnore}
            />
          </div>
        </div>
      )}
    </div>
  )
}
