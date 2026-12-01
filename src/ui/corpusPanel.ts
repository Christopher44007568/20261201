import { clear, el } from './dom.js';
import type { CorpusStore } from '../core/corpus.js';
import { createId } from '../core/rules.js';
import type { CorpusDocument } from '../types.js';

export interface CorpusPanelHandlers {
  onLoaded: () => void;
  onDispose: () => void;
}

export function renderCorpusPanel(
  container: HTMLElement,
  store: CorpusStore,
  handlers: CorpusPanelHandlers,
): void {
  clear(container);
  const fileInput = el('input', {
    type: 'file',
    multiple: true,
    accept: '.txt,.log,.md,.csv,.json,text/plain',
  }) as HTMLInputElement;

  fileInput.addEventListener('change', async () => {
    const files = Array.from(fileInput.files ?? []);
    const docs: CorpusDocument[] = [];
    for (const file of files) {
      docs.push({
        id: createId('doc'),
        name: file.webkitRelativePath || file.name,
        text: await file.text(),
      });
    }
    store.add(docs);
    fileInput.value = '';
    handlers.onLoaded();
  });

  const stats = el('div', { class: 'corpus-stats' });
  const refreshStats = (): void => {
    clear(stats);
    stats.append(
      el('span', { text: `文档：${store.size}` }),
      el('span', { text: `字符：${store.chars.toLocaleString()}` }),
    );
  };
  refreshStats();

  const docNames = el('ul', { class: 'doc-names' });
  const refreshNames = (): void => {
    clear(docNames);
    for (const doc of store.getDocs()) {
      docNames.append(el('li', { text: `${doc.name} (${doc.text.length.toLocaleString()} 字符)` }));
    }
  };
  refreshNames();

  container.append(
    el('div', { class: 'panel-head' }, el('h2', { text: '本地文本' })),
    el('p', { class: 'hint', text: '文件只在浏览器内读取，不会上传。支持多选文本文件。' }),
    fileInput,
    stats,
    docNames,
    el('button', {
      class: 'danger',
      text: '释放已加载文本',
      onclick: () => {
        store.dispose();
        refreshStats();
        refreshNames();
        handlers.onDispose();
      },
    }),
  );

  container.addEventListener('corpus:changed', () => {
    refreshStats();
    refreshNames();
  });
}

export const SAMPLE_DOCS: CorpusDocument[] = [
  {
    id: 'sample_doc_1',
    name: 'server.log',
    text: [
      '2026-12-01 10:00:01 INFO service started',
      '2026-12-01 10:01:12 ERROR disk full on volume /data',
      '2026-12-01 10:02:03 WARN memory usage above 85%',
      '2026-12-01 10:03:44 ERROR retry failed for job 42',
      '2026-12-01 10:04:10 INFO recovered after failover',
    ].join('\n'),
  },
  {
    id: 'sample_doc_2',
    name: 'notes.txt',
    text: [
      '巡检备注：ERROR timeout while contacting db，需要跟进。',
      'WARN slow query detected on table orders。',
      '正常项：备份任务 INFO backup completed。',
    ].join('\n'),
  },
];
