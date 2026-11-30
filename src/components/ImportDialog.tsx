import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  LockKeyhole,
  Upload,
  X,
} from 'lucide-react'
import { SAMPLE_CSV_FILES } from '../data/sampleRecords'
import type { ImportSummary } from '../types'

interface ImportDialogProps {
  open: boolean
  onClose: () => void
  onImport: (files: File[]) => Promise<ImportSummary>
  onResetSamples: () => void
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  return `${(bytes / 1024).toFixed(1)} KB`
}

export function ImportDialog({
  open,
  onClose,
  onImport,
  onResetSamples,
}: ImportDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [summary, setSummary] = useState<ImportSummary | null>(null)

  useEffect(() => {
    if (!open) {
      setFiles([])
      setIsDragging(false)
      setIsImporting(false)
      setSummary(null)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose, open])

  if (!open) return null

  const addFiles = (incoming: FileList | File[]) => {
    const next = Array.from(incoming).filter((file) => /\.csv$/i.test(file.name))
    setFiles((current) => {
      const byKey = new Map(current.map((file) => [`${file.name}-${file.size}`, file]))
      next.forEach((file) => byKey.set(`${file.name}-${file.size}`, file))
      return Array.from(byKey.values())
    })
  }

  const handleImport = async () => {
    if (files.length === 0) return
    setIsImporting(true)
    try {
      setSummary(await onImport(files))
    } finally {
      setIsImporting(false)
    }
  }

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section
        className="dialog import-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-dialog-title"
      >
        <header className="dialog-header">
          <div>
            <div className="eyebrow">Local CSV ingest</div>
            <h2 id="import-dialog-title">{summary ? '导入结果' : '导入机构名录'}</h2>
            <p>
              {summary
                ? '记录已加入当前本地工作区，并自动进入重复筛查。'
                : '支持一次选择多个 CSV。自动识别中英文表头，文件不会离开本机。'}
            </p>
          </div>
          <button type="button" className="icon-button" aria-label="关闭" onClick={onClose}>
            <X size={19} />
          </button>
        </header>

        <div className="dialog-body">
          {summary ? (
            <div className="import-result">
              <div className="import-result-hero">
                <CheckCircle2 size={27} />
                <div>
                  <strong>
                    已导入 {summary.files.reduce((total, file) => total + file.count, 0)} 条记录
                  </strong>
                  <span>来自 {summary.files.length} 个文件</span>
                </div>
              </div>
              <div className="import-file-results">
                {summary.files.map((file) => (
                  <div key={file.fileName} className="import-file-row">
                    <FileSpreadsheet size={17} />
                    <div>
                      <strong>{file.fileName}</strong>
                      <span>
                        {file.count} 条记录
                        {file.warning ? ` · ${file.warning}` : ''}
                      </span>
                    </div>
                    <CheckCircle2 size={16} className="result-ok" />
                  </div>
                ))}
                {summary.errors.map((error) => (
                  <div key={error.fileName} className="import-file-row error">
                    <AlertCircle size={17} />
                    <div>
                      <strong>{error.fileName}</strong>
                      <span>{error.message}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="dialog-actions">
                <button type="button" className="btn btn-primary" onClick={onClose}>
                  完成并查看候选
                </button>
              </div>
            </div>
          ) : (
            <>
              <div
                className={`drop-zone${isDragging ? ' is-dragging' : ''}`}
                onDragOver={(event) => {
                  event.preventDefault()
                  setIsDragging(true)
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(event) => {
                  event.preventDefault()
                  setIsDragging(false)
                  addFiles(event.dataTransfer.files)
                }}
                onClick={() => inputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click()
                }}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept=".csv,text/csv"
                  multiple
                  hidden
                  onChange={(event) => {
                    if (event.target.files) addFiles(event.target.files)
                    event.target.value = ''
                  }}
                />
                <div className="drop-icon">
                  <Upload size={22} />
                </div>
                <strong>拖入 CSV，或点击选择文件</strong>
                <span>可同时导入多个来源 · UTF-8 / GBK 文本</span>
              </div>

              {files.length > 0 && (
                <div className="staged-files">
                  <div className="staged-heading">
                    <span>待导入文件</span>
                    <b>{files.length}</b>
                  </div>
                  {files.map((file) => (
                    <div key={`${file.name}-${file.size}`} className="staged-file">
                      <FileSpreadsheet size={17} />
                      <div>
                        <strong>{file.name}</strong>
                        <span>{formatFileSize(file.size)}</span>
                      </div>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`移除 ${file.name}`}
                        onClick={() => setFiles((current) => current.filter((item) => item !== file))}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="import-columns">
                <div>
                  <div className="import-mini-title">可识别的表头</div>
                  <p>
                    机构名称 / 名称 / name
                    <br />
                    别名 / 简称 / aliases
                    <br />
                    地址 / 住所 / address
                  </p>
                </div>
                <div>
                  <div className="import-mini-title">编号与来源</div>
                  <p>
                    外部编号 / 信用代码 / code
                    <br />
                    来源 / data source
                    <br />
                    缺失列将使用文件名或留空
                  </p>
                </div>
              </div>

              <div className="sample-downloads">
                <div>
                  <strong>本地演示样例</strong>
                  <span>覆盖简繁体、全半角、缩写和地址换序</span>
                </div>
                <div className="sample-links">
                  {SAMPLE_CSV_FILES.map((file, index) => (
                    <a key={file.path} href={file.path} download>
                      <Download size={12} />
                      样例 {index + 1}
                    </a>
                  ))}
                </div>
              </div>

              <div className="dialog-actions split">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    onResetSamples()
                    onClose()
                  }}
                >
                  重置为演示数据
                </button>
                <div className="dialog-action-group">
                  <span className="privacy-note">
                    <LockKeyhole size={12} />
                    仅本地处理
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={files.length === 0 || isImporting}
                    onClick={handleImport}
                  >
                    {isImporting ? '正在解析…' : `导入 ${files.length || ''} 个文件`}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  )
}
