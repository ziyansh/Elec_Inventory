export interface SkeletonProps {
  width?: number | string
  height?: number | string
  className?: string
}

/** 骨架块：加载占位，宽度/高度可传数值（px）或 CSS 字符串 */
export default function Skeleton({
  width = '100%',
  height = 12,
  className = ''
}: SkeletonProps): React.JSX.Element {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-[6px] bg-[var(--bg-subtle)] ${className}`}
      style={{ width, height }}
    />
  )
}
