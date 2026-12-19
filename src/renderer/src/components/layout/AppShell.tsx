import type { ReactNode } from 'react'
import Sidebar from './Sidebar'
import TitleBar from './TitleBar'

export interface AppShellProps {
  children: ReactNode
}

/** 桌面外壳：标题栏 + 左侧导航 + 可独立滚动的内容区 */
export default function AppShell({ children }: AppShellProps): React.JSX.Element {
  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="min-w-0 flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  )
}
