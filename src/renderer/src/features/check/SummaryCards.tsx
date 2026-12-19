import { motion, useReducedMotion } from 'framer-motion'
import type { DemandCheckSummary } from '@shared/types'
import Skeleton from '../../components/ui/Skeleton'
import { formatQuantity } from '../../lib/format'
import { useApp } from '../../store/AppContext'

interface SummaryCardProps {
  label: string
  value: number
  /** 数值的颜色类，例如 text-[var(--success)] */
  tone: string
}

/** 单张摘要卡：数值变化时做一次轻微的缩放淡入，避免过度动效 */
function SummaryCard({ label, value, tone }: SummaryCardProps): React.JSX.Element {
  const reduceMotion = useReducedMotion()

  return (
    <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3">
      <p className="truncate text-[11px] text-[var(--text-faint)]">{label}</p>
      <motion.p
        key={value}
        initial={reduceMotion ? false : { opacity: 0.35, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
        className={`mt-1 text-[22px] font-semibold leading-7 tabular-nums ${tone}`}
      >
        {formatQuantity(value)}
      </motion.p>
    </div>
  )
}

export interface SummaryCardsProps {
  summary: DemandCheckSummary
}

/** 核对摘要：需求种类 / 充足 / 不足 / 缺失 / 总缺口（窄屏自动换行） */
export default function SummaryCards({ summary }: SummaryCardsProps): React.JSX.Element {
  const { t } = useApp()

  return (
    <div className="grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <SummaryCard label={t('check.summary.total')} value={summary.total} tone="text-[var(--text)]" />
      <SummaryCard
        label={t('check.summary.sufficient')}
        value={summary.sufficient}
        tone="text-[var(--success)]"
      />
      <SummaryCard
        label={t('check.summary.insufficient')}
        value={summary.insufficient}
        tone="text-[var(--warning)]"
      />
      <SummaryCard label={t('check.summary.missing')} value={summary.missing} tone="text-[var(--danger)]" />
      <SummaryCard
        label={t('check.summary.shortage')}
        value={summary.totalShortage}
        tone="text-[var(--danger)]"
      />
    </div>
  )
}

/** 加载态：与摘要卡同尺寸的骨架 */
export function SummaryCardsSkeleton(): React.JSX.Element {
  return (
    <div className="grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {Array.from({ length: 5 }, (_, index) => (
        <div
          key={index}
          className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3"
        >
          <Skeleton width="55%" height={10} />
          <Skeleton width="40%" height={22} className="mt-2" />
        </div>
      ))}
    </div>
  )
}
