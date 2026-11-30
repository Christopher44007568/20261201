import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Download,
  FolderInput,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import { Sidebar, type AppView } from './components/Sidebar'
import { ReviewPage } from './components/ReviewPage'
import { DirectoryPage } from './components/DirectoryPage'
import { ImportsPage } from './components/ImportsPage'
import { ImportDialog } from './components/ImportDialog'
import { importCsvFiles, createRecordId, recordsToCsv } from './lib/csv'
import { buildMergedRecord, openCandidates, screenDuplicates } from './lib/matcher'
import {
  clearWorkspace,
  downloadTextFile,
  initialWorkspace,
  loadWorkspace,
  saveWorkspace,
} from './lib/storage'
import type {
  CandidateDecision,
  DuplicateCandidate,
  InstitutionRecord,
  MergeChoices,
  MergeSnapshot,
  ScreeningOptions,
} from './types'

interface ToastMessage {
  id: number
  type: 'success' | 'warning' | 'info'
  title: string
  message: string
}

const pageMeta: Record<AppView, { title: string; subtitle: string }> = {
  review: {
    title: '候选审查',
    subtitle: '核对可疑记录，解释命中依据并人工决定是否合并',
  },
  directory: {
    title: '机构名录',
    subtitle: '查看归一后的统一记录、别名与合并来源',
  },
  imports: {
    title: '数据导入',
    subtitle: '从多个本地 CSV 建立可审查的机构工作区',
  },
}

function cloneSamples(): InstitutionRecord[] {
  return initialWorkspace().records
}

export default function App() {
  const [initial] = useState(loadWorkspace)
  const [records, setRecords] = useState<InstitutionRecord[]>(initial.records)
  const [decisions, setDecisions] = useState<Record<string, CandidateDecision>>(initial.decisions)
  const [mergeSnapshots, setMergeSnapshots] = useState<Record<string, MergeSnapshot>>(
    initial.mergeSnapshots,
  )
  const [options, setOptions] = useState<ScreeningOptions>(initial.options)
  const [activeView, setActiveView] = useState<AppView>('review')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [isImportOpen, setIsImportOpen] = useState(false)
  const [lastScreenAt, setLastScreenAt] = useState(new Date())
  const [reviewKey, setReviewKey] = useState(0)
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, message: string) => {
      const id = Date.now() + Math.random()
      setToasts((current) => [...current.slice(-2), { id, type, title, message }])
      window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id))
      }, 5200)
    },
    [],
  )

  useEffect(() => {
    const saved = saveWorkspace({
      version: 1,
      records,
      decisions,
      mergeSnapshots,
      options,
      savedAt: new Date().toISOString(),
    })
    if (!saved) {
      pushToast('warning', '本地保存失败', '浏览器存储不可用，本次更改只在当前页面有效。')
    }
  }, [decisions, mergeSnapshots, options, pushToast, records])

  const candidates = useMemo(() => screenDuplicates(records, options), [options, records])
  const pendingCandidates = useMemo(
    () => openCandidates(candidates, decisions),
    [candidates, decisions],
  )
  const rejectedCount = Object.values(decisions).filter(
    (decision) => decision.status === 'rejected',
  ).length

  const handleReject = (candidate: DuplicateCandidate) => {
    const left = records.find((record) => record.id === candidate.leftId)
    const right = records.find((record) => record.id === candidate.rightId)
    if (!left || !right) return
    const decision: CandidateDecision = {
      candidateId: candidate.id,
      status: 'rejected',
      decidedAt: new Date().toISOString(),
      leftName: left.name,
      rightName: right.name,
    }
    setDecisions((current) => ({ ...current, [candidate.id]: decision }))
    setSelectedId(null)
    pushToast(
      'info',
      '候选已拒绝',
      '该判断已锁定。重新筛选不会让它再次进入自动合并。',
    )
  }

  const handleMerge = (candidate: DuplicateCandidate, choices: MergeChoices) => {
    const left = records.find((record) => record.id === candidate.leftId)
    const right = records.find((record) => record.id === candidate.rightId)
    if (!left || !right) return
    const mergedId = createRecordId()
    const merged = buildMergedRecord(left, right, choices, mergedId)
    const decidedAt = new Date().toISOString()
    setRecords((current) => [
      ...current.filter((record) => record.id !== left.id && record.id !== right.id),
      merged,
    ])
    setDecisions((current) => ({
      ...current,
      [candidate.id]: {
        candidateId: candidate.id,
        status: 'merged',
        decidedAt,
        mergedRecordId: mergedId,
        leftName: left.name,
        rightName: right.name,
      },
    }))
    setMergeSnapshots((current) => ({
      ...current,
      [candidate.id]: {
        candidateId: candidate.id,
        left,
        right,
        mergedId,
        mergedAt: decidedAt,
      },
    }))
    setSelectedId(null)
    pushToast('success', '合并完成', `两条记录已合并为“${merged.name}”，可在已合并页撤销。`)
  }

  const handleRestore = (candidateId: string) => {
    setDecisions((current) => {
      const next = { ...current }
      delete next[candidateId]
      return next
    })
    setSelectedId(candidateId)
    setReviewKey((key) => key + 1)
    pushToast('info', '候选已恢复', '这条候选已回到待审查队列，仍需人工确认。')
  }

  const handleUndoMerge = (candidateId: string) => {
    const snapshot = mergeSnapshots[candidateId]
    if (!snapshot) {
      pushToast('warning', '无法撤销', '缺少这次合并的原始快照。')
      return
    }
    setRecords((current) => [
      ...current.filter((record) => record.id !== snapshot.mergedId),
      snapshot.left,
      snapshot.right,
    ])
    setDecisions((current) => {
      const next = { ...current }
      delete next[candidateId]
      return next
    })
    setMergeSnapshots((current) => {
      const next = { ...current }
      delete next[candidateId]
      return next
    })
    setSelectedId(null)
    setReviewKey((key) => key + 1)
    pushToast('success', '合并已撤销', '两条原始记录已恢复，候选重新进入待审查队列。')
  }

  const handleImport = async (files: File[]) => {
    const summary = await importCsvFiles(files)
    const importedRecords = summary.files.flatMap((file) => file.records)
    if (importedRecords.length > 0) {
      setRecords((current) => [...current, ...importedRecords])
      setSelectedId(null)
      setActiveView('review')
      pushToast(
        'success',
        '名录已导入',
        `${summary.files.length} 个文件，共 ${importedRecords.length} 条记录已加入本地工作区。`,
      )
    }
    if (summary.errors.length > 0) {
      pushToast(
        'warning',
        '部分文件未导入',
        summary.errors.map((error) => `${error.fileName}：${error.message}`).join('；'),
      )
    }
    setLastScreenAt(new Date())
    return summary
  }

  const handleResetSamples = () => {
    clearWorkspace()
    setRecords(cloneSamples())
    setDecisions({})
    setMergeSnapshots({})
    setOptions(initialWorkspace().options)
    setSelectedId(null)
    setActiveView('review')
    setLastScreenAt(new Date())
    setReviewKey((key) => key + 1)
    pushToast('success', '演示数据已恢复', '已重置为 14 条样例记录，并清空全部审查决定。')
  }

  const handleRescreen = () => {
    setLastScreenAt(new Date())
    setSelectedId(null)
    setReviewKey((key) => key + 1)
    pushToast(
      'success',
      '重新筛选完成',
      `${pendingCandidates.length} 组候选待审查，${rejectedCount} 组已拒绝候选继续锁定。`,
    )
  }

  const handleExport = () => {
    if (records.length === 0) {
      pushToast('warning', '没有可导出的记录', '请先导入 CSV 数据。')
      return
    }
    downloadTextFile(`\uFEFF${recordsToCsv(records)}`, '机构名录-去重结果.csv')
    pushToast('success', 'CSV 已生成', `已导出 ${records.length} 条统一机构记录。`)
  }

  const handleOptionsChange = (next: ScreeningOptions) => {
    setOptions(next)
    setSelectedId(null)
  }

  const navigate = (view: AppView) => {
    setActiveView(view)
    if (view !== 'review') setSelectedId(null)
  }

  const meta = pageMeta[activeView]
  return (
    <div className="app-shell">
      <Sidebar
        activeView={activeView}
        pendingCount={pendingCandidates.length}
        recordCount={records.length}
        rejectedCount={rejectedCount}
        onNavigate={navigate}
      />

      <div className="main-column">
        <header className="topbar">
          <div className="page-heading">
            <div className="topbar-kicker">
              <span className="workspace-dot" />
              本地工作区
              <span>/</span>
              {activeView === 'review' ? '去重审查' : activeView === 'directory' ? '统一名录' : '数据接入'}
            </div>
            <h1>{meta.title}</h1>
            <p>{meta.subtitle}</p>
          </div>
          <div className="topbar-actions">
            <span className="local-badge">
              <ShieldCheck size={13} />
              不上传数据
            </span>
            {activeView === 'review' && (
              <>
                <button type="button" className="btn" onClick={() => setIsImportOpen(true)}>
                  <Upload size={15} />
                  导入 CSV
                </button>
                <button type="button" className="btn btn-primary" onClick={handleRescreen}>
                  <RefreshCw size={15} />
                  重新筛选
                </button>
              </>
            )}
            {activeView === 'directory' && (
              <>
                <button type="button" className="btn" onClick={handleExport}>
                  <Download size={15} />
                  导出
                </button>
                <button type="button" className="btn btn-primary" onClick={() => setIsImportOpen(true)}>
                  <Upload size={15} />
                  导入 CSV
                </button>
              </>
            )}
            {activeView === 'imports' && (
              <button type="button" className="btn btn-primary" onClick={() => setIsImportOpen(true)}>
                <FolderInput size={15} />
                导入 CSV
              </button>
            )}
          </div>
        </header>

        {activeView === 'review' && (
          <ReviewPage
            key={reviewKey}
            records={records}
            openCandidates={pendingCandidates}
            decisions={decisions}
            mergeSnapshots={mergeSnapshots}
            options={options}
            selectedId={selectedId}
            lastScreenAt={lastScreenAt}
            onSelect={setSelectedId}
            onOptionsChange={handleOptionsChange}
            onRescreen={handleRescreen}
            onReject={handleReject}
            onMerge={handleMerge}
            onRestore={handleRestore}
            onUndoMerge={handleUndoMerge}
          />
        )}
        {activeView === 'directory' && (
          <DirectoryPage
            records={records}
            onImportClick={() => setIsImportOpen(true)}
            onExport={handleExport}
          />
        )}
        {activeView === 'imports' && (
          <ImportsPage
            records={records}
            onOpenImport={() => setIsImportOpen(true)}
            onResetSamples={handleResetSamples}
          />
        )}
      </div>

      <ImportDialog
        open={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImport={handleImport}
        onResetSamples={handleResetSamples}
      />

      <div className="toast-stack" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast ${toast.type}`}>
            {toast.type === 'warning' ? <ShieldCheck size={16} /> : <ShieldCheck size={16} />}
            <div>
              <strong>{toast.title}</strong>
              {toast.message}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
