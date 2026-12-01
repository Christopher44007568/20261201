import { CorpusStore } from '../core/corpus.js';
import { buildConflictGroups } from '../core/conflicts.js';
import { runExtraction } from '../core/engine.js';
import { hitsToCsv, hitsToJson } from '../core/export.js';
import { createRule, validateRule } from '../core/rules.js';
import { download, el } from './dom.js';
import { SAMPLE_DOCS, renderCorpusPanel } from './corpusPanel.js';
import { renderResultPanel, type SummaryState } from './resultPanel.js';
import { renderRuleEditor, renderRuleList } from './rulePanel.js';
import { clearRules, loadRules, saveRules } from './storage.js';
import type {
  ConflictGroup,
  ExtractionHit,
  ExtractionRule,
} from '../types.js';

const SAMPLE_RULES: ExtractionRule[] = [
  createRule({
    id: 'sample_error_kw',
    label: '错误级别',
    type: 'keyword',
    pattern: 'ERROR',
    flags: '',
    beforeContext: null,
    afterContext: null,
    priority: 10,
    enabled: true,
    createdAt: 1,
  }),
  createRule({
    id: 'sample_error_re',
    label: '错误短语',
    type: 'regex',
    pattern: 'ERROR [a-z]+(?: [a-z]+)*',
    flags: 'i',
    beforeContext: null,
    afterContext: null,
    priority: 1,
    enabled: true,
    createdAt: 2,
  }),
  createRule({
    id: 'sample_warn',
    label: '警告级别',
    type: 'keyword',
    pattern: 'WARN',
    flags: '',
    beforeContext: null,
    afterContext: null,
    priority: 5,
    enabled: true,
    createdAt: 3,
  }),
];

export class WorkbenchApp {
  private readonly store = new CorpusStore();
  private rules: ExtractionRule[] = [];
  private selectedRuleId: string | null = null;
  private hits: ExtractionHit[] = [];
  private groups: ConflictGroup[] = [];
  private lastSummary: SummaryState | null = null;
  private abortController: AbortController | null = null;
  private readonly refs: {
    ruleList: HTMLElement;
    ruleEditor: HTMLElement;
    corpus: HTMLElement;
    results: HTMLElement;
    toolbar: HTMLElement;
    status: HTMLElement;
  };

  constructor(refs: WorkbenchApp['refs']) {
    this.refs = refs;
  }

  init(): void {
    this.rules = loadRules();
    this.renderAll();
    this.renderToolbar();
  }

  private renderAll(): void {
    renderRuleList(this.refs.ruleList, this.rules, this.selectedRuleId, {
      onSelect: (id) => {
        this.selectedRuleId = id;
        this.renderAll();
      },
      onToggle: (id) => {
        const rule = this.rules.find((candidate) => candidate.id === id);
        if (rule) {
          rule.enabled = !rule.enabled;
          this.persistAndRender();
        }
      },
      onDelete: (id) => {
        this.rules = this.rules.filter((rule) => rule.id !== id);
        if (this.selectedRuleId === id) {
          this.selectedRuleId = null;
        }
        this.persistAndRender();
      },
      onAdd: () => {
        const rule = createRule();
        this.rules.push(rule);
        this.selectedRuleId = rule.id;
        this.persistAndRender();
      },
      onSave: (rule) => {
        const index = this.rules.findIndex((candidate) => candidate.id === rule.id);
        if (index >= 0) {
          this.rules[index] = rule;
        }
        this.persistAndRender();
      },
    });

    const selected = this.rules.find((rule) => rule.id === this.selectedRuleId) ?? null;
    renderRuleEditor(this.refs.ruleEditor, selected, {
      onSave: (rule) => {
        const index = this.rules.findIndex((candidate) => candidate.id === rule.id);
        if (index >= 0) {
          this.rules[index] = rule;
        }
        this.persistAndRender();
      },
    });

    renderCorpusPanel(this.refs.corpus, this.store, {
      onLoaded: () => this.setStatus('文本已加载到本机内存。'),
      onDispose: () => {
        this.hits = [];
        this.groups = [];
        this.lastSummary = null;
        this.renderResults();
        this.setStatus('已释放加载文本与结果索引。');
      },
    });
  }

  private renderToolbar(): void {
    const runButton = el('button', {
      class: 'primary',
      text: '运行抽取',
      onclick: () => void this.run(),
    }) as HTMLButtonElement;
    const cancelButton = el('button', {
      class: 'danger',
      text: '取消任务',
      disabled: true,
      onclick: () => this.abortController?.abort(),
    }) as HTMLButtonElement;
    const sampleButton = el('button', {
      text: '加载示例',
      onclick: () => this.loadSample(),
    }) as HTMLButtonElement;
    const clearStorageButton = el('button', {
      class: 'ghost',
      text: '清空本地规则',
      onclick: () => {
        clearRules();
        this.rules = [];
        this.selectedRuleId = null;
        this.renderAll();
      },
    }) as HTMLButtonElement;
    const exportJsonButton = el('button', {
      class: 'ghost',
      text: '导出 JSON',
      onclick: () => download('hits.json', hitsToJson(this.hits), 'application/json'),
    }) as HTMLButtonElement;
    const exportCsvButton = el('button', {
      class: 'ghost',
      text: '导出 CSV',
      onclick: () => download('hits.csv', hitsToCsv(this.hits), 'text/csv'),
    }) as HTMLButtonElement;

    this.refs.toolbar.replaceChildren(
      runButton,
      cancelButton,
      sampleButton,
      clearStorageButton,
      exportJsonButton,
      exportCsvButton,
    );
    this.cancelButton = cancelButton;
    this.runButton = runButton;
  }

  private runButton: HTMLButtonElement | null = null;
  private cancelButton: HTMLButtonElement | null = null;

  private async run(): Promise<void> {
    const invalid = this.rules.filter((rule) => rule.enabled && !validateRule(rule).ok);
    if (invalid.length > 0) {
      this.setStatus(`存在 ${invalid.length} 条无效规则，请先修正。`);
      return;
    }
    if (this.store.isEmpty) {
      this.setStatus('请先加载本地文本或示例数据。');
      return;
    }
    this.setRunning(true);
    this.setStatus('抽取中…');
    this.abortController = new AbortController();
    try {
      const result = await runExtraction(
        [...this.store.getDocs()],
        this.rules,
        this.abortController.signal,
        {
          onProgress: (event) => {
            this.setStatus(
              `处理 ${event.processedDocs}/${event.totalDocs} 个文档，当前命中 ${event.hits}…`,
            );
          },
        },
      );
      this.hits = result.hits;
      this.groups = buildConflictGroups(this.hits);
      this.lastSummary = this.buildSummary(result.cancelled, result.elapsedMs);
      this.renderResults();
      this.setStatus(
        result.cancelled
          ? `任务已取消，保留 ${result.hits.length} 条部分结果，索引已释放。`
          : `完成：${result.hits.length} 条命中，耗时 ${result.elapsedMs} ms。`,
      );
    } finally {
      this.setRunning(false);
      this.abortController = null;
    }
  }

  private setDecision(hitId: string, decision: 'confirmed' | 'rejected'): void {
    const hit = this.hits.find((candidate) => candidate.id === hitId);
    if (!hit) {
      return;
    }
    if (hit.conflictGroup && decision === 'confirmed') {
      for (const peer of this.hits) {
        if (peer.conflictGroup === hit.conflictGroup && peer.id !== hit.id) {
          peer.decision = 'rejected';
        }
      }
    }
    hit.decision = decision;
    this.lastSummary = this.buildSummary(
      this.lastSummary?.cancelled ?? false,
      this.lastSummary?.elapsedMs ?? 0,
    );
    this.renderResults();
  }

  private renderResults(): void {
    const summary = this.lastSummary ?? {
      total: 0,
      confirmed: 0,
      rejected: 0,
      pending: 0,
      cancelled: false,
      elapsedMs: 0,
    };
    renderResultPanel(this.refs.results, this.hits, this.groups, summary, {
      onDecision: (id, decision) => this.setDecision(id, decision),
    });
  }

  private buildSummary(cancelled: boolean, elapsedMs: number): SummaryState {
    return {
      total: this.hits.length,
      confirmed: this.hits.filter((hit) => hit.decision === 'confirmed').length,
      rejected: this.hits.filter((hit) => hit.decision === 'rejected').length,
      pending: this.hits.filter((hit) => hit.decision === 'pending').length,
      cancelled,
      elapsedMs,
    };
  }

  private loadSample(): void {
    if (this.store.isEmpty) {
      this.store.add(SAMPLE_DOCS);
    }
    const existing = new Set(loadRules().map((rule) => rule.id));
    const additions = SAMPLE_RULES.filter((rule) => !existing.has(rule.id));
    if (additions.length > 0) {
      this.rules.push(...additions);
      this.persistAndRender();
    }
    this.refs.corpus.dispatchEvent(new Event('corpus:changed'));
    this.setStatus('已载入示例文本与规则（仅本机）。');
  }

  private setRunning(running: boolean): void {
    if (this.runButton) {
      this.runButton.disabled = running;
    }
    if (this.cancelButton) {
      this.cancelButton.disabled = !running;
    }
  }

  private persistAndRender(): void {
    saveRules(this.rules);
    this.renderAll();
  }

  private setStatus(message: string): void {
    this.refs.status.textContent = message;
  }
}
