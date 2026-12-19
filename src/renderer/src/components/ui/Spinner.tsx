/** 加载指示器：纯 SVG 旋转，颜色跟随 currentColor */
export interface SpinnerProps {
  size?: number
  className?: string
}

export default function Spinner({ size = 16, className = '' }: SpinnerProps): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      className={`animate-spin ${className}`}
      role="status"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" opacity={0.25} />
      <path d="M21 12a9 9 0 0 0-9-9" />
    </svg>
  )
}
