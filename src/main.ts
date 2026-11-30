/** 入口：装配数据、对齐引擎与组件。 */
import { align } from './align.js';
import { MergeStore } from './store.js';
import { sampleCitations, transcriptA, transcriptB } from './sample-data.js';
import './components/stats-panel.js';
import './components/alignment-list.js';
import './components/impact-panel.js';
import './components/merged-view.js';
import './components/app-shell.js';
import type { AppShell } from './components/app-shell.js';

const rows = align(transcriptA, transcriptB);
const store = new MergeStore(rows);

const app = document.createElement('tm-app') as AppShell;
document.body.append(app);
app.bind(store, transcriptA, transcriptB, sampleCitations);
