import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { AppSettings } from '@shared/types'
import { translate } from '../lib/i18n'
import type { TranslationVars } from '../lib/i18n'

// 应用级上下文：页面路由、设置（含主题与语言）、翻译函数与轻量 toast 队列。
// 业务 IPC 一律由页面自行调用，这里只负责外壳层面的公共状态。

/** 四个主页面 */
export type PageKey = 'inventory' | 'import' | 'check' | 'settings'

/** toast 类型 */
export type ToastType = 'success' | 'error' | 'info'

/** toast 队列元素 */
export interface ToastItem {
  id: number
  message: string
  type: ToastType
}

/** 设置加载完成前的默认值（与主进程默认值保持一致） */
const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  language: 'zh-CN',
  showPrice: true
}

/** 单条 toast 的存活时间 */
const TOAST_DURATION = 4000
/** 同时最多展示的 toast 条数 */
const TOAST_LIMIT = 3

export interface AppContextValue {
  page: PageKey
  navigate(page: PageKey): void
  settings: AppSettings
  updateSettings(patch: Partial<AppSettings>): Promise<void>
  t: (key: string, vars?: TranslationVars) => string
  toast: { push(message: string, type?: ToastType): void }
}

const AppContext = createContext<AppContextValue | null>(null)
// toast 队列单独放一个 context，避免破坏 AppContextValue 的固定形状
const ToastQueueContext = createContext<ToastItem[]>([])

export function AppProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [page, setPage] = useState<PageKey>('inventory')
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const toastIdRef = useRef(0)
  const timersRef = useRef<number[]>([])

  // 启动时读取持久化设置；读取失败则沿用默认值，不阻塞界面
  useEffect(() => {
    let alive = true
    window.api.settings
      .get()
      .then((next) => {
        if (alive) setSettings(next)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  // 卸载时清理未触发的 toast 定时器
  useEffect(
    () => () => {
      timersRef.current.forEach((timer) => window.clearTimeout(timer))
      timersRef.current = []
    },
    []
  )

  // 主题生效：system 时跟随系统并在系统主题变化时同步
  useEffect(() => {
    const root = document.documentElement
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = (): void => {
      const resolved = settings.theme === 'system' ? (query.matches ? 'dark' : 'light') : settings.theme
      root.dataset.theme = resolved
    }
    apply()
    if (settings.theme !== 'system') return
    query.addEventListener('change', apply)
    return () => {
      query.removeEventListener('change', apply)
    }
  }, [settings.theme])

  // html lang 跟随界面语言，便于字体回退与无障碍
  useEffect(() => {
    document.documentElement.lang = settings.language
  }, [settings.language])

  const navigate = useCallback((next: PageKey): void => {
    setPage(next)
  }, [])

  // 先本地生效再落库，保证切换主题/语言时无延迟
  const updateSettings = useCallback(async (patch: Partial<AppSettings>): Promise<void> => {
    setSettings((prev) => ({ ...prev, ...patch }))
    try {
      const next = await window.api.settings.update(patch)
      setSettings(next)
    } catch {
      // 落库失败时回读数据库，避免界面状态与持久化结果长期不一致
      const current = await window.api.settings.get().catch(() => DEFAULT_SETTINGS)
      setSettings(current)
    }
  }, [])

  const pushToast = useCallback((message: string, type: ToastType = 'info'): void => {
    toastIdRef.current += 1
    const id = toastIdRef.current
    setToasts((prev) => [...prev, { id, message, type }].slice(-TOAST_LIMIT))
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id))
      timersRef.current = timersRef.current.filter((item) => item !== timer)
    }, TOAST_DURATION)
    timersRef.current.push(timer)
  }, [])

  const t = useCallback(
    (key: string, vars?: TranslationVars): string => translate(settings.language, key, vars),
    [settings.language]
  )

  const value = useMemo<AppContextValue>(
    () => ({
      page,
      navigate,
      settings,
      updateSettings,
      t,
      toast: { push: pushToast }
    }),
    [page, navigate, settings, updateSettings, t, pushToast]
  )

  return (
    <AppContext.Provider value={value}>
      <ToastQueueContext.Provider value={toasts}>{children}</ToastQueueContext.Provider>
    </AppContext.Provider>
  )
}

/** 读取应用上下文（必须在 AppProvider 内使用） */
export function useApp(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp 必须在 AppProvider 内使用')
  return context
}

/** 读取 toast 队列（供 ToastViewport 消费） */
export function useToastQueue(): ToastItem[] {
  return useContext(ToastQueueContext)
}
