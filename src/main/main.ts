import '../ui/acceptance';
import { SessionController } from './sessionController';
import { listSessions, type StoredSession } from './storage';
import type { DetectorState, ProgressInfo } from '../core/types';
import type { DataSource } from '../worker/protocol';

const $ = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`缺少 UI 元素 #${id}`);
  return element as T;
};

const elements = {
  syntheticLines: $<HTMLInputElement>('synthetic-lines'),
  syntheticSeed: $<HTMLInputElement>('synthetic-seed'),
  startSynthetic: $<HTMLButtonElement>('start-synthetic'),
  fileInput: $<HTMLInputElement>('file-input'),
  fileMeta: $<HTMLElement>('file-meta'),
  sessionSelect: $<HTMLSelectElement>('session-select'),
  loadSession: $<HTMLButtonElement>('load-session'),
  deleteSession: $<HTMLButtonElement>('delete-session'),
  cancelBtn: $<HTMLButtonElement>('cancel-btn'),
  resumeBtn: $<HTMLButtonElement>('resume-btn'),
  workerStatus: $<HTMLElement>('worker-status'),
  progressFill: $<HTMLElement>('progress-fill'),
  progressText: $<HTMLElement>('progress-text'),
  runStatus: $<HTMLElement>('run-status'),
  cpLabel: $<HTMLInputElement>('cp-label'),
  addCheckpoint: $<HTMLButtonElement>('add-checkpoint'),
  placeholderSeq: $<HTMLInputElement>('placeholder-seq'),
  addPlaceholder: $<HTMLButtonElement>('add-placeholder'),
  reorderStart: $<HTMLInputElement>('reorder-start'),
  reorderSeqs: $<HTMLInputElement>('reorder-seqs'),
  applyReorder: $<HTMLButtonElement>('apply-reorder'),
  checkpointList: $<HTMLUListElement>('checkpoint-list'),
  repairList: $<HTMLUListElement>('repair-list'),
  anomalyBody: document.querySelector('#anomaly-table tbody') as HTMLTableSectionElement,
  overflowNote: $<HTMLElement>('overflow-note'),
};

const controller = new SessionController({
  onProgress: renderProgress,
  onCheckpoint: () => renderCheckpoints(),
  onRepair: () => renderRepairs(),
  onDone: (state) => {
    renderState(state);
    setRunStatus('处理完成');
    refreshButtons();
  },
  onCanceled: (state) => {
    renderState(state);
    setRunStatus('任务已取消，Worker 已释放，可从断点恢复');
    refreshButtons();
  },
  onError: (message) => setRunStatus(`错误：${message}`),
  onWorkerState: refreshWorkerPill,
});

let selectedFile: File | null = null;
let resumeFileRequested = false;

elements.startSynthetic.addEventListener('click', async () => {
  const totalLines = Number(elements.syntheticLines.value);
  const seed = Number(elements.syntheticSeed.value);
  if (!Number.isSafeInteger(totalLines) || totalLines < 1) {
    setRunStatus('请输入合法的合成行数');
    return;
  }
  const source: DataSource = { kind: 'synthetic', totalLines, seed };
  await controller.start(`合成流 ${formatNumber(totalLines)} 行`, source, null);
  setRunStatus('合成流处理中…');
  refreshButtons();
});

elements.fileInput.addEventListener('change', async () => {
  const file = elements.fileInput.files?.[0];
  if (!file) return;
  selectedFile = file;
  elements.fileMeta.textContent = `${file.name} · ${formatBytes(file.size)}`;
  if (resumeFileRequested) {
    resumeFileRequested = false;
    await controller.resume(file);
    setRunStatus(`已用文件 ${file.name} 从断点恢复并继续处理…`);
    refreshButtons();
    return;
  }
  const source: DataSource = { kind: 'file', name: file.name, size: file.size };
  await controller.start(`文件 ${file.name}`, source, null, file);
  setRunStatus(`文件 ${file.name} 处理中…`);
  refreshButtons();
});

elements.cancelBtn.addEventListener('click', () => controller.cancel());

elements.resumeBtn.addEventListener('click', async () => {
  const session = controller.current;
  if (!session) return;
  if (session.source.kind === 'file' && !selectedFile) {
    setRunStatus('文件模式恢复需要重新选择同一个 NDJSON 文件');
    resumeFileRequested = true;
    elements.fileInput.click();
    return;
  }
  await controller.resume(selectedFile ?? undefined);
  setRunStatus('已从断点恢复并继续处理…');
  refreshButtons();
});

elements.addCheckpoint.addEventListener('click', async () => {
  const label = elements.cpLabel.value.trim() || `断点 ${new Date().toLocaleTimeString()}`;
  await controller.createCheckpoint(label);
  elements.cpLabel.value = '';
});

elements.addPlaceholder.addEventListener('click', async () => {
  const seq = Number(elements.placeholderSeq.value);
  if (!Number.isSafeInteger(seq) || seq < 1) {
    setRunStatus('请输入合法的占位序号');
    return;
  }
  await controller.insertPlaceholder(seq);
  elements.placeholderSeq.value = '';
});

elements.applyReorder.addEventListener('click', async () => {
  const startSeq = Number(elements.reorderStart.value);
  const orderedSeqs = elements.reorderSeqs.value
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((value) => Number.isSafeInteger(value));
  if (!Number.isSafeInteger(startSeq) || orderedSeqs.length < 2) {
    setRunStatus('请输入起始 seq 与至少两个逗号分隔的重排序号');
    return;
  }
  await controller.reorderRange(startSeq, orderedSeqs);
  elements.reorderSeqs.value = '';
});

elements.loadSession.addEventListener('click', async () => {
  const id = elements.sessionSelect.value;
  if (!id) return;
  const session = await controller.load(id);
  renderSession(session);
  setRunStatus(`已载入会话：${session.name}（状态：${statusLabel(session.status)}）`);
  refreshButtons();
});

elements.deleteSession.addEventListener('click', async () => {
  const id = elements.sessionSelect.value;
  if (!id) return;
  await controller.destroy();
  elements.sessionSelect.value = '';
  await refreshSessionList();
  resetView();
});

function renderProgress(progress: ProgressInfo): void {
  renderState(progress.state);
  const state = progress.state;
  if (progress.totalLines) {
    const ratio = Math.min(1, state.line / progress.totalLines);
    elements.progressFill.style.width = `${(ratio * 100).toFixed(2)}%`;
    elements.progressText.textContent = `${formatNumber(state.line)} / ${formatNumber(
      progress.totalLines,
    )} 行`;
  } else {
    elements.progressFill.style.width = '100%';
    elements.progressText.textContent = `${formatNumber(state.line)} 行 · ${formatBytes(
      state.bytes,
    )}`;
  }
}

function renderState(state: DetectorState): void {
  const counts = state.counts;
  setText('stat-total', counts.total);
  setText('stat-accepted', counts.accepted);
  setText('stat-gap', counts.gap);
  setText('stat-duplicate', counts.duplicate);
  setText('stat-outoforder', counts.outOfOrder);
  setText('stat-placeholder', counts.placeholders);
  setText('stat-malformed', counts.malformed);
  setText('stat-seen', state.seen.seenCount);

  elements.anomalyBody.innerHTML = '';
  const fragment = document.createDocumentFragment();
  for (const sample of state.samples) {
    const row = document.createElement('tr');
    row.innerHTML = `<td>${sample.line}</td><td>${kindLabel(sample.kind)}</td><td>${
      sample.seq
    }</td><td>${sample.prevSeq}</td><td>${sample.missing}</td>`;
    fragment.appendChild(row);
  }
  elements.anomalyBody.appendChild(fragment);

  const overflowKinds = (
    Object.entries(state.sampleOverflow) as [keyof DetectorState['sampleOverflow'], boolean][]
  )
    .filter(([, overflow]) => overflow)
    .map(([kind]) => kindLabel(kind));
  elements.overflowNote.classList.toggle('hidden', overflowKinds.length === 0);
  elements.overflowNote.textContent =
    overflowKinds.length > 0
      ? `异常样本已达展示上限（每类 250 条），以下类型计数仍为全量：${overflowKinds.join('、')}`
      : '';
}

function renderCheckpoints(): void {
  const session = controller.current;
  const list = elements.checkpointList;
  list.innerHTML = '';
  if (!session || session.checkpoints.length === 0) {
    list.classList.add('empty');
    list.textContent = '暂无断点';
    return;
  }
  list.classList.remove('empty');
  for (const checkpoint of session.checkpoints) {
    const item = document.createElement('li');
    const info = document.createElement('span');
    info.textContent = `${checkpoint.label} · 行 ${formatNumber(
      checkpoint.line,
    )} · ${new Date(checkpoint.createdAt).toLocaleTimeString()}`;
    const button = document.createElement('button');
    button.textContent = '截取并回退';
    button.addEventListener('click', () => {
      controller.truncateToCheckpoint(checkpoint.id);
      renderSession(controller.current as StoredSession);
      setRunStatus(`已截取到断点：${checkpoint.label}`);
      refreshButtons();
    });
    item.append(info, button);
    list.appendChild(item);
  }
}

function renderRepairs(): void {
  const session = controller.current;
  const list = elements.repairList;
  list.innerHTML = '';
  if (!session || session.repairs.length === 0) {
    list.classList.add('empty');
    list.textContent = '暂无修复记录';
    return;
  }
  list.classList.remove('empty');
  for (const repair of session.repairs) {
    const item = document.createElement('li');
    item.textContent = `${new Date(repair.timestamp).toLocaleTimeString()} · ${repair.note}`;
    list.appendChild(item);
  }
}

function renderSession(session: StoredSession): void {
  renderState(session.state);
  renderCheckpoints();
  renderRepairs();
  elements.progressText.textContent = `${formatNumber(session.state.line)} 行`;
}

function resetView(): void {
  selectedFile = null;
  elements.fileInput.value = '';
  elements.fileMeta.textContent = '';
  renderState(emptyState());
  elements.checkpointList.classList.add('empty');
  elements.checkpointList.textContent = '暂无断点';
  elements.repairList.classList.add('empty');
  elements.repairList.textContent = '暂无修复记录';
  elements.progressFill.style.width = '0';
  elements.progressText.textContent = '0 行';
  setRunStatus('空闲');
  refreshButtons();
}

function refreshButtons(): void {
  const session = controller.current;
  const alive = controller.workerAlive;
  elements.cancelBtn.disabled = !alive;
  elements.resumeBtn.disabled = alive || !session || session.status === 'done';
  elements.addCheckpoint.disabled = !alive;
  elements.addPlaceholder.disabled = !alive;
  elements.applyReorder.disabled = !alive;
  refreshWorkerPill(alive);
}

function refreshWorkerPill(alive: boolean): void {
  elements.workerStatus.textContent = alive ? 'Worker：运行中' : 'Worker：未创建/已释放';
  elements.workerStatus.classList.toggle('alive', alive);
  elements.workerStatus.classList.toggle('released', !alive);
}

async function refreshSessionList(): Promise<void> {
  const sessions = await listSessions();
  elements.sessionSelect.innerHTML =
    '<option value="">（选择已保存会话）</option>' +
    sessions
      .map(
        (session) =>
          `<option value="${session.id}">${session.name} · ${statusLabel(
            session.status,
          )} · ${formatNumber(session.state.line)} 行</option>`,
      )
      .join('');
}

function setRunStatus(text: string): void {
  elements.runStatus.textContent = text;
}

function setText(id: string, value: number): void {
  $(id).textContent = formatNumber(value);
}

function kindLabel(kind: string): string {
  if (kind === 'gap') return '序号跳跃';
  if (kind === 'duplicate') return '重复事件';
  return '乱序到达';
}

function statusLabel(status: StoredSession['status']): string {
  if (status === 'running') return '运行中';
  if (status === 'canceled') return '已取消';
  return '已完成';
}

function formatNumber(value: number): string {
  return value.toLocaleString('zh-CN');
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes;
  let unit = -1;
  do {
    value /= 1024;
    unit += 1;
  } while (value >= 1024 && unit < units.length - 1);
  return `${value.toFixed(1)} ${units[unit]}`;
}

function emptyState(): DetectorState {
  return {
    lastSeq: 0,
    maxSeq: 0,
    line: 0,
    bytes: 0,
    seen: { pages: {}, seenCount: 0 },
    counts: {
      total: 0,
      accepted: 0,
      gap: 0,
      duplicate: 0,
      outOfOrder: 0,
      placeholders: 0,
      malformed: 0,
    },
    samples: [],
    sampleOverflow: { gap: false, duplicate: false, out_of_order: false },
  };
}

void refreshSessionList();
refreshButtons();

// 暴露给同目录验收模块复用
export { controller };
