import { Icon } from "./Icons";

interface AppHeaderProps {
  onExport: () => void;
  onReset: () => void;
}

export function AppHeader({ onExport, onReset }: AppHeaderProps) {
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand__mark" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="brand__name">
          Spectra
          <small>API DOCUMENT STUDIO</small>
        </span>
      </div>

      <span className="topbar__divider" />

      <div className="workspace-crumb">
        <span>WORKSPACE</span>
        <strong>Northwind Users API</strong>
      </div>

      <div className="topbar__actions">
        <span className="local-mode">
          <Icon name="shield" size={14} />
          本地模式
        </span>
        <button className="button button--ghost" onClick={onReset} type="button">
          <Icon name="reset" size={15} />
          <span>恢复示例</span>
        </button>
        <button
          className="button button--primary"
          onClick={onExport}
          type="button"
        >
          <Icon name="download" size={15} />
          导出合并稿
        </button>
      </div>
    </header>
  );
}
