import {
  Building2,
  Database,
  FolderInput,
  ScanSearch,
  ShieldCheck,
} from 'lucide-react'

export type AppView = 'review' | 'directory' | 'imports'

interface SidebarProps {
  activeView: AppView
  pendingCount: number
  recordCount: number
  rejectedCount: number
  onNavigate: (view: AppView) => void
}

const navItems = [
  { id: 'review' as const, label: '候选审查', icon: ScanSearch },
  { id: 'directory' as const, label: '机构名录', icon: Building2 },
  { id: 'imports' as const, label: '数据导入', icon: FolderInput },
]

export function Sidebar({
  activeView,
  pendingCount,
  recordCount,
  rejectedCount,
  onNavigate,
}: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <Database size={19} strokeWidth={1.8} />
        </div>
        <div>
          <div className="brand-name">名录清源</div>
          <div className="brand-subtitle">Registry Cleanroom</div>
        </div>
      </div>

      <div className="nav-label">工作台</div>
      <nav className="nav-list" aria-label="主导航">
        {navItems.map((item) => {
          const Icon = item.icon
          const count =
            item.id === 'review' ? pendingCount : item.id === 'directory' ? recordCount : undefined
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item${activeView === item.id ? ' active' : ''}`}
              onClick={() => onNavigate(item.id)}
            >
              <Icon size={17} strokeWidth={1.7} />
              <span>{item.label}</span>
              {count !== undefined && <b className="nav-count">{count}</b>}
            </button>
          )
        })}
      </nav>

      <div className="nav-label">当前批次</div>
      <div className="sidebar-batch">
        <div className="batch-icon">
          <ShieldCheck size={17} />
        </div>
        <div>
          <strong>本地审查模式</strong>
          <span>{rejectedCount} 条候选已排除</span>
        </div>
      </div>

      <div className="sidebar-section">
        <div className="local-pill">数据仅在本机</div>
        <p>CSV 解析、归一比对与合并记录均留在浏览器中，不上传任何机构信息。</p>
      </div>
      <div className="sidebar-footer">
        名录清源 v1.0
        <br />
        浏览器本地工作区
      </div>
    </aside>
  )
}
