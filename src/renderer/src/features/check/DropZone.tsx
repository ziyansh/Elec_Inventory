import { useRef, useState } from 'react'
import type { DragEvent, KeyboardEvent, MouseEvent } from 'react'
import { Upload } from '../../components/icons'
import Button from '../../components/ui/Button'
import { useApp } from '../../store/AppContext'

export interface DropZoneProps {
  onFile(file: File): void
}

/** 拖拽 / 点击选择 BOM 文件：这里只负责拿到 File，真实路径由页面通过 IPC 能力解析 */
export default function DropZone({ onFile }: DropZoneProps): React.JSX.Element {
  const { t } = useApp()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const openPicker = (): void => {
    inputRef.current?.click()
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files[0]
    if (file) onFile(file)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    openPicker()
  }

  // 内部按钮自己触发文件选择，避免与区域点击重复弹出对话框
  const handleButtonClick = (event: MouseEvent<HTMLButtonElement>): void => {
    event.stopPropagation()
    openPicker()
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={t('check.dropzone.action')}
      onClick={openPicker}
      onKeyDown={handleKeyDown}
      onDragOver={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`flex flex-col items-center justify-center gap-3 rounded-[12px] border border-dashed px-6 py-16 text-center transition-colors ${
        dragging
          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
          : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-[var(--accent)]'
      }`}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-faint)]">
        <Upload size={20} />
      </div>
      <p className="text-sm font-medium text-[var(--text)]">{t('check.dropzone.title')}</p>
      <p className="text-[12px] text-[var(--text-muted)]">{t('check.dropzone.hint')}</p>
      <Button variant="secondary" icon={<Upload size={14} />} onClick={handleButtonClick}>
        {t('check.dropzone.action')}
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept=".xls,.xlsx"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) onFile(file)
          // 清空选择，保证再次选择同一个文件也能触发 change
          event.target.value = ''
        }}
      />
    </div>
  )
}
