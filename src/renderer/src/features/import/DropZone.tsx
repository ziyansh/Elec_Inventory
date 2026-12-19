import { useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { Upload } from '../../components/icons'
import Button from '../../components/ui/Button'
import { useApp } from '../../store/AppContext'

// 拖拽区：支持拖放与点击选择，拿到 File 后交给页面处理（路径由页面通过 IPC 换取）。

export interface DropZoneProps {
  onFile(file: File): void
}

/** 采购导入的文件选择区（idle 态） */
export default function DropZone({ onFile }: DropZoneProps): React.JSX.Element {
  const { t } = useApp()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const openPicker = (): void => {
    inputRef.current?.click()
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    setDragging(true)
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    setDragging(false)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files[0]
    if (file) onFile(file)
  }

  return (
    <div className="w-full max-w-[620px]">
      <div
        role="button"
        tabIndex={0}
        onClick={openPicker}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            openPicker()
          }
        }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-[12px] border border-dashed px-6 py-12 text-center transition-colors ${
          dragging
            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
            : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)]'
        }`}
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--accent)]">
          <Upload size={22} />
        </span>
        <p className="mt-4 text-sm font-medium text-[var(--text)]">{t('importBom.dropzone.title')}</p>
        <p className="mt-1.5 max-w-[420px] text-[12.5px] leading-5 text-[var(--text-muted)]">
          {t('importBom.dropzone.hint')}
        </p>
        <p className="mt-1 text-[12px] text-[var(--text-faint)]">{t('importBom.dropzone.formats')}</p>
        <Button
          variant="secondary"
          icon={<Upload size={14} />}
          className="mt-5"
          onClick={(event) => {
            event.stopPropagation()
            openPicker()
          }}
        >
          {t('importBom.dropzone.select')}
        </Button>
      </div>

      <p className="mt-3 text-center text-[12px] text-[var(--text-muted)]">
        {t('importBom.dropzone.accumulate')}
      </p>

      <input
        ref={inputRef}
        type="file"
        accept=".xls,.xlsx"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          // 清空 value，保证连续选择同一个文件仍能触发 change
          event.target.value = ''
          if (file) onFile(file)
        }}
      />
    </div>
  )
}
