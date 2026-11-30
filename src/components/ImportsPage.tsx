import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FolderInput,
  LockKeyhole,
  RotateCcw,
  ScanSearch,
  Sparkles,
} from 'lucide-react'
import { SAMPLE_CSV_FILES } from '../data/sampleRecords'
import type { InstitutionRecord } from '../types'

interface ImportsPageProps {
  records: InstitutionRecord[]
  onOpenImport: () => void
  onResetSamples: () => void
}

export function ImportsPage({ records, onOpenImport, onResetSamples }: ImportsPageProps) {
  const sourceMap = new Map<string, number>()
  records.forEach((record) => {
    record.source.split(' + ').forEach((source) => {
      sourceMap.set(source, (sourceMap.get(source) ?? 0) + 1)
    })
  })
  const sources = Array.from(sourceMap.entries()).sort((left, right) => right[1] - left[1])

  return (
    <div className="page imports-page">
      <section className="import-hero">
        <div className="import-hero-copy">
          <div className="eyebrow">Bring your own data</div>
          <h2>把分散名录，收进同一个本地工作区</h2>
          <p>
            从多个 CSV 导入机构名称、别名、地址与外部编号。格式差异在浏览器内自动归一，
            原始值始终保留，直到你确认合并。
          </p>
          <div className="import-hero-actions">
            <button type="button" className="btn btn-primary" onClick={onOpenImport}>
              <FolderInput size={16} />
              选择 CSV 文件
            </button>
            <button type="button" className="btn" onClick={onResetSamples}>
              <RotateCcw size={15} />
              恢复演示数据
            </button>
          </div>
        </div>
        <div className="import-flow" aria-label="数据处理流程">
          <div><span>01</span><FileSpreadsheet size={18} /><b>本地导入</b></div>
          <ArrowRight size={15} />
          <div><span>02</span><Sparkles size={18} /><b>规则归一</b></div>
          <ArrowRight size={15} />
          <div><span>03</span><ScanSearch size={18} /><b>人工审查</b></div>
          <ArrowRight size={15} />
          <div><span>04</span><CheckCircle2 size={18} /><b>确认合并</b></div>
        </div>
      </section>

      <div className="imports-grid">
        <section className="sources-card card">
          <header className="section-card-header">
            <div>
              <div className="eyebrow">Connected locally</div>
              <h3>当前数据来源</h3>
            </div>
            <span className="source-total">{sources.length} 个来源</span>
          </header>
          <div className="source-list">
            {sources.map(([name, count], index) => (
              <div key={name} className="source-row">
                <div className={`source-logo tone-${index % 4}`}>
                  {name.slice(0, 1)}
                </div>
                <div>
                  <strong>{name}</strong>
                  <span>{count} 条机构记录 · 本地 CSV</span>
                </div>
                <span className="source-status">已载入</span>
              </div>
            ))}
            {sources.length === 0 && (
              <div className="source-empty">尚无数据，导入 CSV 后来源会显示在这里。</div>
            )}
          </div>
        </section>

        <aside className="import-side">
          <section className="privacy-card">
            <div className="privacy-icon"><LockKeyhole size={20} /></div>
            <div>
              <div className="eyebrow">Privacy by default</div>
              <h3>零上传，零外部连接</h3>
              <p>
                没有后端、模型 API、云存储或平台账号。刷新页面前，数据保存在当前浏览器的本地存储中。
              </p>
            </div>
          </section>

          <section className="samples-card card">
            <header className="section-card-header compact">
              <div>
                <h3>验收样例</h3>
                <p>五份样例可独立导入</p>
              </div>
              <Download size={17} />
            </header>
            <div className="sample-file-list">
              {SAMPLE_CSV_FILES.map((file) => (
                <a key={file.path} href={file.path} download className="sample-file">
                  <FileSpreadsheet size={15} />
                  <span>{file.name}</span>
                  <Download size={13} />
                </a>
              ))}
            </div>
            <div className="sample-coverage">
              <span>繁体</span><span>全角</span><span>简称</span><span>地址换序</span>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
