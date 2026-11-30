import './styles.css';
import { FileImportPanel } from './components/file-import';
import { StatsDashboard } from './components/stats-dashboard';
import { ResultTable } from './components/result-table';
import { DetailDrawer } from './components/detail-drawer';
import { ExportPanel } from './components/export-panel';

customElements.define('file-import-panel', FileImportPanel);
customElements.define('stats-dashboard', StatsDashboard);
customElements.define('result-table', ResultTable);
customElements.define('detail-drawer', DetailDrawer);
customElements.define('export-panel', ExportPanel);

const drawer = document.querySelector<DetailDrawer>('detail-drawer')!;
document.addEventListener('open-detail', ((event: CustomEvent<{ rowIndex: number }>) => {
  drawer.open(event.detail.rowIndex);
}) as EventListener);

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') drawer.close();
});
