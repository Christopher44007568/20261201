import './key-mapping-panel';
import './group-rail';
import './merge-workspace';
import './inspector-panel';
import './export-dialog';
import type {
  DecisionStore,
  GroupEvaluation,
  KeyMapping,
  MappingRegroupResult,
  RecordGroup,
  StaleDecision,
} from '../types';
import { DEMO_RECORDS } from '../data/demo-data';
import { DEFAULT_MAPPING } from '../data/schema';
import {
  groupByMapping,
  regroupWithDecisions,
} from '../core/grouping';
import {
  applyOptionSelection,
  clearFieldSelection,
  evaluateGroup,
} from '../core/merge-engine';
import { buildExport, downloadExport } from '../core/exporter';
import type { KeyMappingPanel } from './key-mapping-panel';
import type { GroupRail, GroupSummary } from './group-rail';
import type { MergeWorkspace } from './merge-workspace';
import type { InspectorPanel } from './inspector-panel';
import type { ExportDialog } from './export-dialog';

const STORAGE_KEY = 'merge-review-desk/v1';

interface SavedState {
  mapping: KeyMapping;
  decisions: DecisionStore;
  selectedGroupId: string | null;
  staleDecisions: StaleDecision[];
}

export class MergeDesk extends HTMLElement {
  private mapping: KeyMapping = structuredClone(DEFAULT_MAPPING);
  private groups: RecordGroup[] = [];
  private decisions: DecisionStore = {};
  private staleDecisions: StaleDecision[] = [];
  private selectedGroupId: string | null = null;
  private activeFieldId: string | null = null;
  private notice = '';
  private mappingNotice = '';
  private toastTimer: number | undefined;
  private rendered = false;

  connectedCallback(): void {
    this.addEventListener('mapping-apply', this.handleMappingApply as EventListener);
    this.addEventListener('group-select', this.handleGroupSelect as EventListener);
    this.addEventListener('field-open', this.handleFieldOpen as EventListener);
    this.addEventListener('option-pick', this.handleOptionPick as EventListener);
    this.addEventListener('field-clear', this.handleFieldClear as EventListener);
    this.addEventListener('close-field', this.handleCloseField);
    this.addEventListener('confirm-merge', this.handleConfirmMerge);
    this.addEventListener('download-export', this.handleDownloadExport);
    this.addEventListener('show-export', this.handleShowExport);
    this.addEventListener('click', this.handleShellClick);

    const saved = this.readSavedState();
    if (saved) {
      this.mapping = saved.mapping;
      this.decisions = saved.decisions;
      this.staleDecisions = saved.staleDecisions;
    }
    this.groups = groupByMapping(DEMO_RECORDS, this.mapping);
    this.selectedGroupId =
      saved?.selectedGroupId &&
      this.groups.some((group) => group.id === saved.selectedGroupId)
        ? saved.selectedGroupId
        : (this.groups[0]?.id ?? null);
    this.renderShell();
    this.updateView();
  }

  disconnectedCallback(): void {
    this.removeEventListener('mapping-apply', this.handleMappingApply as EventListener);
    this.removeEventListener('group-select', this.handleGroupSelect as EventListener);
    this.removeEventListener('field-open', this.handleFieldOpen as EventListener);
    this.removeEventListener('option-pick', this.handleOptionPick as EventListener);
    this.removeEventListener('field-clear', this.handleFieldClear as EventListener);
    this.removeEventListener('close-field', this.handleCloseField);
    this.removeEventListener('confirm-merge', this.handleConfirmMerge);
    this.removeEventListener('download-export', this.handleDownloadExport);
    this.removeEventListener('show-export', this.handleShowExport);
    this.removeEventListener('click', this.handleShellClick);
    window.clearTimeout(this.toastTimer);
  }

  private readSavedState(): SavedState | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<SavedState>;
      if (!parsed.mapping?.parts?.length || !parsed.decisions) return null;
      return {
        mapping: parsed.mapping,
        decisions: parsed.decisions,
        selectedGroupId: parsed.selectedGroupId ?? null,
        staleDecisions: parsed.staleDecisions ?? [],
      };
    } catch {
      return null;
    }
  }

  private persist(): void {
    try {
      const payload: SavedState = {
        mapping: this.mapping,
        decisions: this.decisions,
        selectedGroupId: this.selectedGroupId,
        staleDecisions: this.staleDecisions,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      this.showToast('浏览器本地存储不可用，本次状态仅保留在当前页面。');
    }
  }

  private renderShell(): void {
    if (this.rendered) return;
    this.rendered = true;
    this.innerHTML = `
      <header class="topbar">
        <a class="brand" href="#" aria-label="合流首页">
          <span class="brand-mark">合</span>
          <span class="brand-copy">
            <strong>合流</strong>
            <small>MERGE REVIEW DESK</small>
          </span>
        </a>
        <div class="topbar-rule"></div>
        <div class="topbar-context">
          <span>客户主数据</span>
          <small>DEMO DATASET 01 · 本地快照</small>
        </div>
        <div class="topbar-actions">
          <span class="local-badge"><i></i>LOCAL ONLY</span>
          <button class="ghost-button" data-action="reset">重置审阅</button>
          <button class="primary-button" data-action="export">
            导出审阅包
            <span aria-hidden="true">↓</span>
          </button>
        </div>
      </header>
      <section class="dataset-ribbon">
        <div class="dataset-title">
          <p class="eyebrow">SOURCE ALIGNMENT / 03 FILES</p>
          <h1>多源记录合并审阅台</h1>
          <p>按业务主键对齐、逐字段选源，并持续审计依赖与冲突。</p>
        </div>
        <div class="stats" id="desk-stats"></div>
      </section>
      <main class="desk-grid">
        <div class="left-column">
          <key-mapping-panel></key-mapping-panel>
          <section class="panel method-card">
            <div class="panel-heading panel-heading--tight">
              <div>
                <p class="eyebrow">GUARDRAILS</p>
                <h2>合并护栏</h2>
              </div>
              <span class="count-badge">04</span>
            </div>
            <ol class="guardrail-list">
              <li><b>身份一致性</b><span>企业名称与税号须共享主体引用</span></li>
              <li><b>联系人关系</b><span>姓名、邮箱、电话不得跨联系人拼接</span></li>
              <li><b>引用有效性</b><span>地址簿与负责人目录按区域校验</span></li>
              <li><b>主键作用域</b><span>键映射变更只失效依赖上下文的选择</span></li>
            </ol>
          </section>
        </div>
        <div class="center-column">
          <div class="center-grid">
            <group-rail></group-rail>
            <merge-workspace></merge-workspace>
          </div>
        </div>
        <inspector-panel></inspector-panel>
      </main>
      <footer class="app-footer">
        <span>MERGE REVIEW DESK · STATIC BUILD</span>
        <span>数据仅驻留浏览器 · 无后端 / 模型 API / 云存储</span>
      </footer>
      <div class="toast" role="status" aria-live="polite"></div>
      <export-dialog></export-dialog>
    `;
  }

  private evaluation(): GroupEvaluation | null {
    const group = this.groups.find(
      (candidate) => candidate.id === this.selectedGroupId,
    );
    return group ? evaluateGroup(group, this.decisions) : null;
  }

  private summaries(): GroupSummary[] {
    return this.groups.map((group) => {
      const evaluation = evaluateGroup(group, this.decisions);
      return {
        group,
        confirmedCount: evaluation.fields.filter(
          (field) => field.status === 'resolved',
        ).length,
        totalFields: evaluation.fields.length,
        conflictCount: evaluation.unresolvedConflicts.length,
        complete: evaluation.complete,
      };
    });
  }

  private updateStats(evaluation: GroupEvaluation | null): void {
    const stats = this.querySelector<HTMLElement>('#desk-stats');
    if (!stats) return;
    const allEvaluations = this.groups.map((group) =>
      evaluateGroup(group, this.decisions),
    );
    const conflictCount = allEvaluations.reduce(
      (total, item) => total + item.unresolvedConflicts.length,
      0,
    );
    const confirmed = allEvaluations.reduce(
      (total, item) =>
        total +
        item.fields.filter((field) => field.status === 'resolved').length,
      0,
    );
    const readyGroups = allEvaluations.filter((item) => item.complete).length;
    stats.innerHTML = `
      <div><span>来源行</span><b>${DEMO_RECORDS.length}</b><small>BASE 10 · A 15 · B 14</small></div>
      <div><span>对齐组</span><b>${this.groups.length}</b><small>${this.mapping.parts.length} 段业务主键</small></div>
      <div><span>已确认字段</span><b>${confirmed}</b><small>${evaluation ? `当前组 ${evaluation.fields.filter((field) => field.status === 'resolved').length}` : '未选择'}</small></div>
      <div class="${conflictCount ? 'stat-alert' : ''}"><span>未解决冲突</span><b>${conflictCount}</b><small>${readyGroups} 组合并就绪</small></div>
    `;
  }

  private updateView(): void {
    const evaluation = this.evaluation();
    const mappingPanel = this.querySelector<KeyMappingPanel>('key-mapping-panel');
    mappingPanel?.setData(
      this.mapping,
      this.groups.length,
      {
        baseline: DEMO_RECORDS.filter((record) => record.source === 'baseline').length,
        a: DEMO_RECORDS.filter((record) => record.source === 'a').length,
        b: DEMO_RECORDS.filter((record) => record.source === 'b').length,
      },
      this.mappingNotice,
      this.staleDecisions.length,
    );
    this.querySelector<GroupRail>('group-rail')?.setData(
      this.summaries(),
      this.selectedGroupId,
    );
    if (evaluation) {
      this.querySelector<MergeWorkspace>('merge-workspace')?.setData(
        evaluation,
        this.activeFieldId,
      );
      this.querySelector<InspectorPanel>('inspector-panel')?.setData(
        evaluation,
        this.activeFieldId,
        this.notice,
        this.staleDecisions.length,
      );
    }
    this.updateStats(evaluation);
  }

  private showToast(message: string): void {
    this.notice = message;
    const toast = this.querySelector<HTMLElement>('.toast');
    if (toast) {
      toast.textContent = message;
      toast.classList.add('is-visible');
    }
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      toast?.classList.remove('is-visible');
    }, 4200);
  }

  private handleMappingApply = (
    event: CustomEvent<{ mapping: KeyMapping }>,
  ): void => {
    const previousGroup = this.groups.find(
      (group) => group.id === this.selectedGroupId,
    );
    const previousRecordIds = new Set(
      previousGroup?.allRecords.map((record) => record.id) ?? [],
    );
    const result: MappingRegroupResult = regroupWithDecisions(
      DEMO_RECORDS,
      event.detail.mapping,
      this.groups,
      this.decisions,
      this.staleDecisions,
      this.mapping,
    );
    this.mapping = structuredClone(event.detail.mapping);
    this.groups = result.groups;
    this.decisions = result.decisions;
    this.staleDecisions = result.staleDecisions;
    this.selectedGroupId =
      result.groups.find((group) =>
        group.allRecords.some((record) => previousRecordIds.has(record.id)),
      )?.id ??
      result.groups[0]?.id ??
      null;
    this.activeFieldId = null;
    this.mappingNotice = `映射已更新：保留 ${result.preserved} 个无关选择，失效 ${result.invalidated} 个键依赖决定。`;
    this.notice = `重新分为 ${result.groups.length} 组；组范围变化不再静默清空字段。`;
    this.persist();
    this.updateView();
    this.showToast(this.mappingNotice);
  };

  private handleGroupSelect = (event: CustomEvent<string>): void => {
    if (!this.groups.some((group) => group.id === event.detail)) return;
    this.selectedGroupId = event.detail;
    this.activeFieldId = null;
    this.persist();
    this.updateView();
  };

  private handleFieldOpen = (event: CustomEvent<string>): void => {
    const evaluation = this.evaluation();
    if (
      !evaluation?.fields.some((field) => field.field.id === event.detail)
    ) {
      return;
    }
    this.activeFieldId = event.detail;
    this.updateView();
    if (window.matchMedia('(max-width: 1080px)').matches) {
      this.querySelector('.inspector')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  };

  private handleOptionPick = (
    event: CustomEvent<{ fieldId: string; optionId: string }>,
  ): void => {
    const evaluation = this.evaluation();
    if (!evaluation) return;
    const result = applyOptionSelection(
      evaluation.group,
      event.detail.fieldId,
      event.detail.optionId,
      this.decisions,
    );
    this.notice = result.message;
    if (result.accepted) {
      this.decisions = result.decisions;
      this.activeFieldId = event.detail.fieldId;
      this.persist();
      this.updateView();
    }
    this.showToast(result.message);
  };

  private handleFieldClear = (
    event: CustomEvent<{ fieldId: string }>,
  ): void => {
    const evaluation = this.evaluation();
    if (!evaluation) return;
    const result = clearFieldSelection(
      evaluation.group,
      event.detail.fieldId,
      this.decisions,
    );
    this.decisions = result.decisions;
    this.notice = result.message;
    this.persist();
    this.updateView();
    this.showToast(result.message);
  };

  private handleCloseField = (): void => {
    this.activeFieldId = null;
    this.updateView();
  };

  private handleConfirmMerge = (): void => {
    const evaluation = this.evaluation();
    if (!evaluation) return;
    if (!evaluation.complete) {
      this.showToast('仍有必填字段、引用或关系约束未满足，合并被阻断。');
      return;
    }
    this.notice = '当前组通过全部约束，已确认可导出合并结果。';
    this.showToast('合并约束通过，审阅结果已保存到本地。');
    this.persist();
    this.updateView();
  };

  private buildCurrentExport(): ReturnType<typeof buildExport> {
    return buildExport(
      this.mapping,
      this.groups,
      this.decisions,
      this.staleDecisions,
    );
  }

  private openExport(): void {
    this.querySelector<ExportDialog>('export-dialog')?.open(
      this.buildCurrentExport(),
    );
  }

  private handleDownloadExport = (): void => {
    downloadExport(this.buildCurrentExport());
    this.showToast('审阅包已生成，包含全部来源位置和未解决冲突。');
  };

  private handleShowExport = (): void => {
    this.openExport();
  };

  private handleShellClick = (event: Event): void => {
    const target = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-action]',
    );
    if (!target || target.closest('key-mapping-panel')) return;
    if (target.dataset.action === 'export') this.openExport();
    if (target.dataset.action === 'reset') {
      const accepted = window.confirm(
        '重置将清除本机保存的映射与全部字段选择。继续？',
      );
      if (!accepted) return;
      this.mapping = structuredClone(DEFAULT_MAPPING);
      this.decisions = {};
      this.staleDecisions = [];
      this.groups = groupByMapping(DEMO_RECORDS, this.mapping);
      this.selectedGroupId = this.groups[0]?.id ?? null;
      this.activeFieldId = null;
      this.notice = '审阅状态已重置。';
      this.mappingNotice = '';
      this.persist();
      this.updateView();
      this.showToast('已恢复默认主键映射与空决策。');
    }
  };
}

customElements.define('merge-desk', MergeDesk);
