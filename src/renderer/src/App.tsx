import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import AppShell from './components/layout/AppShell'
import ToastViewport from './components/ui/Toast'
import CheckPage from './pages/CheckPage'
import ImportPage from './pages/ImportPage'
import InventoryPage from './pages/InventoryPage'
import SettingsPage from './pages/SettingsPage'
import { AppProvider, useApp } from './store/AppContext'
import type { PageKey } from './store/AppContext'

const PAGES: Record<PageKey, () => React.JSX.Element> = {
  inventory: InventoryPage,
  import: ImportPage,
  check: CheckPage,
  settings: SettingsPage
}

/** 页面路由：按 page 渲染对应页面，切换时做 160ms 淡入 + 8px 位移 */
function PageRouter(): React.JSX.Element {
  const { page } = useApp()
  const reduceMotion = useReducedMotion()
  const Page = PAGES[page]

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={page}
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
      >
        <Page />
      </motion.div>
    </AnimatePresence>
  )
}

export default function App(): React.JSX.Element {
  return (
    <AppProvider>
      <AppShell>
        <PageRouter />
      </AppShell>
      <ToastViewport />
    </AppProvider>
  )
}
