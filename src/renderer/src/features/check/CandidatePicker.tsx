import { useEffect, useRef, useState } from 'react'
import type { DemandCheckLine, Item, MatchCandidate } from '@shared/types'
import { Check, Search } from '../../components/icons'
import Input from '../../components/ui/Input'
import Skeleton from '../../components/ui/Skeleton'
import { EMPTY_TEXT, formatPrice, formatQuantity } from '../../lib/format'
import { useApp } from '../../store/AppContext'

/** 输入防抖时间（毫秒） */
const SEARCH_DEBOUNCE = 250

/** 取可展示的错误文案：去掉 Electron IPC 包装的前缀 */
function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error)
  return raw
    .replace(/^Error invoking remote method '[^']*':\s*/, '')
    .replace(/^Error:\s*/, '')
}

export interface CandidatePickerProps {
  line: DemandCheckLine
  onSelect(item: Item): void
}

/** 匹配库存条目选择器：可搜索候选列表 + 当前选中高亮 */
export default function CandidatePicker({ line, onSelect }: CandidatePickerProps): React.JSX.Element {
  const { t, settings, toast } = useApp()
  const showPrice = settings.showPrice
  const pushToast = toast.push

  const [query, setQuery] = useState('')
  // null 表示未搜索，直接展示服务端给的自动候选
  const [results, setResults] = useState<MatchCandidate[] | null>(null)
  const [loading, setLoading] = useState(false)
  // 请求序号：只接受最后一次搜索的结果
  const requestSeq = useRef(0)

  useEffect(() => {
    const keyword = query.trim()
    if (keyword === '') {
      requestSeq.current += 1
      setResults(null)
      setLoading(false)
      return
    }

    const seq = requestSeq.current + 1
    requestSeq.current = seq
    setLoading(true)

    const timer = window.setTimeout(() => {
      window.api.bom
        .candidates(line, keyword)
        .then((next) => {
          if (seq !== requestSeq.current) return
          setResults(next)
        })
        .catch((error: unknown) => {
          if (seq !== requestSeq.current) return
          setResults([])
          pushToast(errorMessage(error), 'error')
        })
        .finally(() => {
          if (seq === requestSeq.current) setLoading(false)
        })
    }, SEARCH_DEBOUNCE)

    return () => window.clearTimeout(timer)
  }, [query, line, pushToast])

  const candidates = results ?? line.candidates

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Input
        value={query}
        prefix={<Search size={14} />}
        placeholder={t('check.detail.searchPlaceholder')}
        onChange={(event) => setQuery(event.target.value)}
      />

      <p className="text-[11px] text-[var(--text-faint)]">
        {query.trim() === '' ? t('check.detail.searchDefaultHint') : t('check.detail.pickTitle')}
      </p>

      <div className="max-h-[220px] overflow-y-auto rounded-[10px] border border-[var(--border)] bg-[var(--bg-elevated)] p-1">
        {loading &&
          Array.from({ length: 3 }, (_, index) => (
            <div key={`skeleton-${index}`} className="px-2.5 py-2">
              <Skeleton width="60%" height={12} />
              <Skeleton width="40%" height={10} className="mt-1.5" />
            </div>
          ))}

        {!loading && candidates.length === 0 && (
          <p className="px-2.5 py-3 text-[12px] text-[var(--text-faint)]">{t('check.detail.searchEmpty')}</p>
        )}

        {!loading &&
          candidates.map(({ item }) => {
            const selected = item.id === line.selectedItemId
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item)}
                aria-pressed={selected}
                className={`flex w-full items-start gap-3 rounded-[8px] border px-2.5 py-2 text-left transition-colors ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-transparent hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[13px] text-[var(--text)]">{item.name}</span>
                    {selected && <Check size={13} className="shrink-0 text-[var(--accent)]" />}
                  </div>
                  <div className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-[var(--text-faint)]">
                    <span className="truncate">{item.mpn || EMPTY_TEXT}</span>
                    <span>{item.package || EMPTY_TEXT}</span>
                    {item.brand && <span className="truncate">{item.brand}</span>}
                    {item.supplierCode && <span>{item.supplierCode}</span>}
                  </div>
                </div>
                <div className="shrink-0 text-right text-[11px]">
                  <div className="tabular-nums text-[var(--text-muted)]">
                    {t('check.table.stock')} {formatQuantity(item.quantity)}
                  </div>
                  {showPrice && (
                    <div className="tabular-nums text-[var(--text-faint)]">
                      {formatPrice(item.unitPrice, showPrice)}
                    </div>
                  )}
                </div>
              </button>
            )
          })}
      </div>
    </div>
  )
}
