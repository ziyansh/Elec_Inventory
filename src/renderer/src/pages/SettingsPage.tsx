import { useCallback, useEffect, useState } from 'react'
import type { AppInfo, AppSettings, Language, ThemeMode, UpdateStatus } from '@shared/types'
import Badge from '../components/ui/Badge'
import type { BadgeTone } from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Select from '../components/ui/Select'
import Skeleton from '../components/ui/Skeleton'
import { GitHub, Logo, Refresh } from '../components/icons'
import SettingsCard, { SettingsRow } from '../features/settings/SettingsCard'
import ThemeSelector from '../features/settings/ThemeSelector'
import Toggle from '../features/settings/Toggle'
import { EMPTY_TEXT } from '../lib/format'
import { useApp } from '../store/AppContext'

/** GitHub 仓库地址：主进程已把外链交给系统浏览器打开 */
const GITHUB_URL = 'https://github.com/ziyansh/Elec_Inventory'

/** 更新状态 → 徽标色调 */
const UPDATE_STATE_TONE: Record<UpdateStatus['state'], BadgeTone> = {
  idle: 'neutral',
  checking: 'accent',
  available: 'warning',
  'not-available': 'success',
  downloading: 'accent',
  downloaded: 'success',
  error: 'danger'
}

/** 数据库大小：不足 1 MB 用 KB，否则用 MB，统一保留 1 位小数 */
function formatDbSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / 1024).toFixed(1)} KB`
}

/** 平台名称：主进程返回的是 process.platform（Windows 上为 win32） */
function formatPlatform(platform: string): string {
  if (platform === 'win32' || platform === 'windows') return 'Windows'
  if (platform === 'darwin') return 'macOS'
  return platform
}

/**
 * 设置页：外观（主题 / 语言 / 价格显示）、数据（路径 / 大小 / 打开目录）、关于。
 * 所有选项点击即生效，没有保存按钮。
 */
export default function SettingsPage(): React.JSX.Element {
  const { t, settings, updateSettings, toast } = useApp()
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [infoFailed, setInfoFailed] = useState(false)
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({ state: 'idle' })

  // 应用信息（版本 / 数据库路径 / 大小 / 平台）：只在进入页面时读取一次
  useEffect(() => {
    let alive = true
    window.api.app
      .info()
      .then((next) => {
        if (alive) setInfo(next)
      })
      .catch(() => {
        if (alive) setInfoFailed(true)
      })
    return () => {
      alive = false
    }
  }, [])

  // 更新状态：挂载时读一次当前状态，之后跟随主进程推送
  useEffect(() => {
    let alive = true
    window.api.update
      .getStatus()
      .then((next) => {
        if (alive) setUpdateStatus(next)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  // 订阅更新推送；失败状态用 toast 提示，卸载时取消订阅
  useEffect(() => {
    const unsubscribe = window.api.update.onStatus((next) => {
      setUpdateStatus(next)
      if (next.state === 'error') toast.push(next.message ?? t('settings.update.state.error'), 'error')
    })
    return unsubscribe
  }, [toast, t])

  const applySettings = useCallback(
    async (patch: Partial<AppSettings>): Promise<void> => {
      try {
        await updateSettings(patch)
      } catch {
        toast.push(t('settings.error.save'), 'error')
      }
    },
    [updateSettings, toast, t]
  )

  const handleCopyPath = async (): Promise<void> => {
    if (!info) return
    try {
      await navigator.clipboard.writeText(info.dbPath)
      toast.push(t('settings.data.copySuccess'), 'success')
    } catch {
      toast.push(t('settings.data.copyFailure'), 'error')
    }
  }

  const handleOpenDataDir = async (): Promise<void> => {
    try {
      await window.api.app.openDataDir()
    } catch {
      toast.push(t('settings.data.openFolderFailed'), 'error')
    }
  }

  // 更新操作：IPC 抛错时统一用 toast 提示
  const handleCheckUpdate = async (): Promise<void> => {
    try {
      setUpdateStatus(await window.api.update.check())
    } catch (error) {
      toast.push(error instanceof Error ? error.message : String(error), 'error')
    }
  }

  const handleDownloadUpdate = async (): Promise<void> => {
    try {
      await window.api.update.download()
    } catch (error) {
      toast.push(error instanceof Error ? error.message : String(error), 'error')
    }
  }

  const handleInstallUpdate = async (): Promise<void> => {
    try {
      await window.api.update.install()
    } catch (error) {
      toast.push(error instanceof Error ? error.message : String(error), 'error')
    }
  }

  const themeOptions = [
    { value: 'system', label: t('theme.system') },
    { value: 'light', label: t('theme.light') },
    { value: 'dark', label: t('theme.dark') }
  ]

  const languageOptions = [
    { value: 'zh-CN', label: t('language.zhCN') },
    { value: 'en-US', label: t('language.enUS') }
  ]

  // 信息尚未返回且没有失败时显示骨架占位
  const infoPending = info === null && !infoFailed
  const dbPathText = info ? info.dbPath : EMPTY_TEXT
  const dbSizeText = info ? formatDbSize(info.dbSizeBytes) : EMPTY_TEXT
  const versionText = info ? `v${info.version}` : EMPTY_TEXT
  // 状态徽标后的补充信息：下载中显示百分比，否则有版本号时显示版本
  const updateDetail =
    updateStatus.state === 'downloading'
      ? `${updateStatus.percent ?? 0}%`
      : updateStatus.version
        ? `v${updateStatus.version}`
        : ''
  const platformText = info ? formatPlatform(info.platform) : EMPTY_TEXT

  return (
    <div className="mx-auto max-w-[760px] px-6 py-5">
      <h1 className="text-[15px] font-semibold text-[var(--text)]">{t('settings.title')}</h1>
      <p className="mt-1 text-[13px] text-[var(--text-muted)]">{t('settings.subtitle')}</p>

      <div className="mt-5 flex flex-col gap-4">
        <SettingsCard title={t('settings.appearance.title')}>
          <div>
            <p className="text-[13px] text-[var(--text)]">{t('theme.label')}</p>
            <div className="mt-2">
              <ThemeSelector
                value={settings.theme}
                onChange={(theme: ThemeMode) => void applySettings({ theme })}
              />
            </div>
          </div>

          <SettingsRow label={t('language.label')}>
            <div className="w-[160px]">
              <Select
                value={settings.language}
                options={languageOptions}
                onChange={(event) =>
                  void applySettings({ language: event.target.value as Language })
                }
              />
            </div>
          </SettingsRow>

          <SettingsRow label={t('showPrice.label')} hint={t('settings.showPrice.hint')}>
            <Toggle
              checked={settings.showPrice}
              label={t('showPrice.label')}
              onChange={(checked) => void applySettings({ showPrice: checked })}
            />
          </SettingsRow>
        </SettingsCard>

        <SettingsCard title={t('settings.data.title')} description={t('settings.data.note')}>
          <div>
            <p className="text-[13px] text-[var(--text)]">{t('settings.data.dbPath')}</p>
            <div className="mt-2 flex items-center gap-2">
              <div
                title={dbPathText}
                className="selectable min-w-0 flex-1 truncate rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-[12.5px] text-[var(--text-muted)]"
              >
                {infoPending ? <Skeleton width="70%" height={12} /> : dbPathText}
              </div>
              <Button size="sm" disabled={!info} onClick={() => void handleCopyPath()}>
                {t('settings.data.copy')}
              </Button>
            </div>
          </div>

          <SettingsRow label={t('settings.data.dbSize')}>
            {infoPending ? (
              <Skeleton width={72} height={12} />
            ) : (
              <span className="text-[13px] text-[var(--text-muted)]">{dbSizeText}</span>
            )}
          </SettingsRow>

          <div className="flex items-center gap-3">
            <Button size="sm" onClick={() => void handleOpenDataDir()}>
              {t('settings.data.openFolder')}
            </Button>
            {infoFailed && (
              <span className="text-[12px] text-[var(--danger)]">
                {t('settings.data.loadFailed')}
              </span>
            )}
          </div>
        </SettingsCard>

        <SettingsCard title={t('settings.update.title')} description={t('settings.update.hint')}>
          <SettingsRow label={t('settings.update.current')}>
            {infoPending ? (
              <Skeleton width={72} height={12} />
            ) : (
              <span className="text-[13px] text-[var(--text-muted)]">{versionText}</span>
            )}
          </SettingsRow>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Badge tone={UPDATE_STATE_TONE[updateStatus.state]}>
              {t(`settings.update.state.${updateStatus.state}`)}
              {updateDetail && ` · ${updateDetail}`}
            </Badge>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                icon={<Refresh size={13} />}
                loading={updateStatus.state === 'checking'}
                onClick={() => void handleCheckUpdate()}
              >
                {t('settings.update.check')}
              </Button>
              {updateStatus.state === 'available' && (
                <Button size="sm" onClick={() => void handleDownloadUpdate()}>
                  {t('settings.update.download')}
                </Button>
              )}
              {updateStatus.state === 'downloaded' && (
                <Button size="sm" onClick={() => void handleInstallUpdate()}>
                  {t('settings.update.install')}
                </Button>
              )}
            </div>
          </div>
        </SettingsCard>

        <SettingsCard title={t('settings.about.title')}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--accent)]">
                <Logo size={20} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--text)]">Elec Inventory</p>
                <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">
                  {t('settings.about.tagline')}
                </p>
              </div>
            </div>
            {/* 外链由主进程接管，交给系统浏览器打开 */}
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 shrink-0 select-none items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-[13px] font-medium text-[var(--text)] transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <GitHub size={13} />
              {t('settings.about.github')}
            </a>
          </div>

          <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-4">
            <AboutRow label={t('settings.about.version')} value={versionText} />
            <AboutRow label={t('settings.about.platform')} value={platformText} />
            <AboutRow label={t('settings.about.license')} value="Apache-2.0" />
            <AboutRow label={t('settings.about.author')} value="BI4AUB" />
          </div>
        </SettingsCard>
      </div>
    </div>
  )
}

/** 关于卡片中的一行只读信息 */
function AboutRow({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="flex items-center justify-between gap-6">
      <span className="text-[13px] text-[var(--text-muted)]">{label}</span>
      <span className="selectable text-[13px] text-[var(--text)]">{value}</span>
    </div>
  )
}
