import shellStyles from "../styles/shell.css?inline";
import controlStyles from "../styles/controls.css?inline";
import panelStyles from "../styles/panels.css?inline";
import diffStyles from "../styles/diff.css?inline";
import inspectorStyles from "../styles/inspector.css?inline";
import { DEMO_PROJECT } from "../data/demo-project";
import {
  countRules,
  runMigration,
  validateImportedProject,
} from "../migration/engine";
import {
  buildMigrationReport,
  downloadText,
  reportFilename,
} from "../migration/report";
import {
  CATEGORY_LABELS,
  CONDITION_LABELS,
  createDefaultRules,
  RULE_KIND_LABELS,
} from "../migration/rules";
import type {
  DiffField,
  MappingRule,
  MigrationResult,
  OldProject,
} from "../types";
import { icon } from "../ui/icons";

type Tab = "mapping" | "diff";
type NavFilter = "all" | "default" | "discard" | "irreversible";
type ToastType = "success" | "error";

interface Snapshot {
  result: MigrationResult | null;
  rules: MappingRule[];
  source: OldProject;
  activeTab: Tab;
  selectedRuleId: string;
  selectedRecordId: string;
  exportedAt: string | null;
}

interface ToastState {
  message: string;
  type: ToastType;
}

interface ProjectMeta {
  filename: string;
  bytes: number;
  fromFile: boolean;
}

const esc = (value: unknown): string =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character] ?? character,
  );

const formatBytes = (bytes: number): string =>
  bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;

const formatClock = (iso: string): string =>
  new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Asia/Shanghai",
  }).format(new Date(iso));

const formatDiffValue = (value: unknown): string => {
  if (value === undefined) return "—";
  if (value === "") return '""';
  if (typeof value === "string") return value;
  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.values(value).every(
      (entry) =>
        !!entry &&
        typeof entry === "object" &&
        "value" in entry &&
        "unit" in entry,
    )
  ) {
    return Object.entries(value)
      .map(
        ([key, entry]) =>
          `${key}=${String((entry as { value: unknown }).value)}${
            (entry as { unit: unknown }).unit
          }`,
      )
      .join(" · ");
  }
  return JSON.stringify(value);
};

export class MigrationWorkbench extends HTMLElement {
  private shadow: ShadowRoot | null = null;
  private source: OldProject = structuredClone(DEMO_PROJECT);
  private rules: MappingRule[] = createDefaultRules();
  private preview: MigrationResult = runMigration(this.source, this.rules);
  private result: MigrationResult | null = null;
  private history: Snapshot[] = [];
  private activeTab: Tab = "mapping";
  private navFilter: NavFilter = "all";
  private search = "";
  private selectedRuleId = "dimensions";
  private selectedRecordId = DEMO_PROJECT.records[0]?.inventoryId ?? "";
  private exportedAt: string | null = null;
  private projectMeta: ProjectMeta = {
    filename: "馆藏一期_旧版.json",
    bytes: new Blob([JSON.stringify(DEMO_PROJECT, null, 2)]).size,
    fromFile: false,
  };
  private toast: ToastState | null = null;
  private toastTimer: number | undefined;

  connectedCallback(): void {
    if (!this.shadow) {
      this.shadow = this.attachShadow({ mode: "open" });
      this.shadow.addEventListener("click", this.handleClick);
      this.shadow.addEventListener("input", this.handleInput);
      this.shadow.addEventListener("change", this.handleChange);
      this.shadow.addEventListener("keydown", this.handleKeydown);
    }
    this.render();
  }

  disconnectedCallback(): void {
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
  }

  private render(): void {
    if (!this.shadow) return;
    const focused = this.shadow.activeElement as HTMLInputElement | null;
    const focusId = focused?.id;
    const selectionStart = focused?.selectionStart;

    this.shadow.innerHTML = `
      <style>${shellStyles}${controlStyles}${panelStyles}${diffStyles}${inspectorStyles}</style>
      <div class="app">
        ${this.renderTopbar()}
        ${this.renderSteps()}
        <div class="workspace">
          ${this.renderRail()}
          <main class="main">
            ${this.renderHeading()}
            ${this.renderMetrics()}
            ${this.renderWorkPanel()}
          </main>
          ${this.renderInspector()}
        </div>
      </div>
      <div class="toast-stack" aria-live="polite">
        ${
          this.toast
            ? `<div class="toast ${this.toast.type}">${icon(
                this.toast.type === "success" ? "check" : "alert",
                15,
              )}<span>${esc(this.toast.message)}</span></div>`
            : ""
        }
      </div>
    `;

    if (focusId) {
      const next = this.shadow.getElementById(focusId) as HTMLInputElement | null;
      if (next) {
        next.focus();
        if (selectionStart !== null && selectionStart !== undefined) {
          next.setSelectionRange(selectionStart, selectionStart);
        }
      }
    }
  }

  private showToast(message: string, type: ToastType = "success"): void {
    this.toast = { message, type };
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.render();
    this.toastTimer = window.setTimeout(() => {
      this.toast = null;
      this.render();
    }, 3200);
  }

  private handleClick = (event: Event): void => {
    const element = (event.target as Element).closest<HTMLElement>("[data-action]");
    if (!element) return;
    const action = element.dataset.action;

    switch (action) {
      case "import":
        this.shadow?.querySelector<HTMLInputElement>("#project-file")?.click();
        break;
      case "reset-demo":
        this.loadProject(structuredClone(DEMO_PROJECT), {
          filename: "馆藏一期_旧版.json",
          bytes: new Blob([JSON.stringify(DEMO_PROJECT)]).size,
          fromFile: false,
        });
        this.showToast("已重新载入示例馆藏项目");
        break;
      case "run":
        this.runDryRun();
        break;
      case "undo":
        this.undo();
        break;
      case "export-report":
        this.exportReport();
        break;
      case "export-json":
        this.exportJson();
        break;
      case "tab":
        this.activeTab = element.dataset.tab === "diff" ? "diff" : "mapping";
        this.render();
        break;
      case "nav-filter":
        if (element.dataset.filter === "diff") {
          this.activeTab = "diff";
        } else {
          this.activeTab = "mapping";
          this.navFilter = (element.dataset.filter ?? "all") as NavFilter;
        }
        this.render();
        break;
      case "filter":
        this.navFilter = (element.dataset.filter ?? "all") as NavFilter;
        this.render();
        break;
      case "select-rule":
        if (element.dataset.id) {
          this.selectedRuleId = element.dataset.id;
          this.render();
        }
        break;
      case "toggle-rule":
        this.toggleRule(element.dataset.id);
        break;
      case "select-record":
        if (element.dataset.id) {
          this.selectedRecordId = element.dataset.id;
          this.render();
        }
        break;
      case "clear-search":
        this.search = "";
        this.render();
        break;
      default:
        break;
    }
  };

  private handleInput = (event: Event): void => {
    const target = event.target as HTMLInputElement;
    if (target.id !== "field-search") return;
    this.search = target.value;
    this.render();
  };

  private handleChange = (event: Event): void => {
    const target = event.target as HTMLInputElement;
    if (target.id === "project-file") {
      const file = target.files?.[0];
      if (file) void this.importFile(file);
      target.value = "";
      return;
    }
    if (target.dataset.ruleDefault) {
      const rule = this.rules.find((item) => item.id === target.dataset.ruleDefault);
      if (rule) {
        rule.defaultValue = target.value;
        this.invalidateRun();
        this.showToast(`默认值已更新为「${target.value || "空字符串"}」`);
      }
    }
  };

  private handleKeydown = (event: Event): void => {
    if (
      !(event instanceof KeyboardEvent) ||
      (event.key !== "Enter" && event.key !== " ")
    ) {
      return;
    }
    const target = event.target as HTMLElement;
    if (target.dataset.action === "select-rule" || target.dataset.action === "select-record") {
      event.preventDefault();
      target.click();
    }
  };

  private invalidateRun(): void {
    this.result = null;
    this.exportedAt = null;
    this.preview = runMigration(this.source, this.rules);
    this.render();
  }

  private toggleRule(id: string | undefined): void {
    const rule = this.rules.find((item) => item.id === id);
    if (!rule) return;
    rule.enabled = !rule.enabled;
    this.invalidateRun();
    this.showToast(`${rule.enabled ? "已启用" : "已停用"}规则「${rule.label}」`);
  }

  private runDryRun(): void {
    this.history.push({
      result: this.result,
      rules: structuredClone(this.rules),
      source: structuredClone(this.source),
      activeTab: this.activeTab,
      selectedRuleId: this.selectedRuleId,
      selectedRecordId: this.selectedRecordId,
      exportedAt: this.exportedAt,
    });
    if (this.history.length > 6) this.history.shift();
    this.result = runMigration(this.source, this.rules);
    this.preview = this.result;
    this.exportedAt = null;
    this.activeTab = "diff";
    this.selectedRecordId =
      this.result.recordDiffs[0]?.recordId ?? this.selectedRecordId;
    this.render();
    const passed = this.result.validations.every((check) => check.passed);
    this.showToast(
      passed
        ? `试运行完成：${this.result.summary.sourceRecords} 条记录全部通过校验`
        : "试运行完成，但存在未通过的校验项",
      passed ? "success" : "error",
    );
  }

  private undo(): void {
    const snapshot = this.history.pop();
    if (!snapshot) {
      this.showToast("暂无可撤销的试运行", "error");
      return;
    }
    this.result = snapshot.result;
    this.rules = snapshot.rules;
    this.source = snapshot.source;
    this.activeTab = snapshot.activeTab;
    this.selectedRuleId = snapshot.selectedRuleId;
    this.selectedRecordId = snapshot.selectedRecordId;
    this.exportedAt = snapshot.exportedAt;
    this.preview = runMigration(this.source, this.rules);
    this.render();
    this.showToast("已撤销最近一次试运行");
  }

  private exportReport(): void {
    if (!this.result) {
      this.showToast("请先完成试运行，再导出报告", "error");
      return;
    }
    downloadText(
      reportFilename(this.result),
      buildMigrationReport(this.result, this.source, this.rules),
      "text/markdown;charset=utf-8",
    );
    this.exportedAt = new Date().toISOString();
    this.render();
    this.showToast("迁移报告已导出到本地下载");
  }

  private exportJson(): void {
    if (!this.result) {
      this.showToast("请先完成试运行，再导出数据", "error");
      return;
    }
    downloadText(
      `藏品迁移数据_${this.result.runAt.slice(0, 10)}.json`,
      JSON.stringify(this.result.project, null, 2),
      "application/json;charset=utf-8",
    );
    this.showToast("迁移后 JSON 已导出到本地下载");
  }

  private async importFile(file: File): Promise<void> {
    if (file.size > 5 * 1024 * 1024) {
      this.showToast("文件超过 5 MB，请选择更小的旧版项目文件", "error");
      return;
    }
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!validateImportedProject(parsed)) {
        throw new Error("文件中缺少 museum 或有效的 records 数组");
      }
      this.loadProject(structuredClone(parsed), {
        filename: file.name,
        bytes: file.size,
        fromFile: true,
      });
      this.showToast(`已载入 ${parsed.records.length} 条旧版记录`);
    } catch (error) {
      this.showToast(
        `无法读取项目：${error instanceof Error ? error.message : "JSON 格式错误"}`,
        "error",
      );
    }
  }

  private loadProject(source: OldProject, meta: ProjectMeta): void {
    this.source = source;
    this.projectMeta = meta;
    this.result = null;
    this.history = [];
    this.exportedAt = null;
    this.activeTab = "mapping";
    this.navFilter = "all";
    this.search = "";
    this.selectedRecordId = source.records[0]?.inventoryId ?? "";
    this.preview = runMigration(this.source, this.rules);
    this.render();
  }

  private renderTopbar(): string {
    const passed =
      this.result?.validations.every((check) => check.passed) ?? true;
    return `
      <header class="topbar">
        <div class="brand">
          <div class="brand-seal">藏</div>
          <div class="brand-copy">
            <h1 class="brand-title">藏品著录迁移工作台</h1>
            <span class="brand-subtitle">Collection Catalog Migration</span>
          </div>
        </div>
        <div class="top-center">
          <div class="project-chip">
            <span class="status-dot ${this.result ? (passed ? "" : "warm") : "warm"}"></span>
            <span>${this.result ? (passed ? "试运行通过" : "需检查") : "规则待运行"}</span>
            <span class="muted">·</span>
            <span class="mono">${esc(this.projectMeta.filename)}</span>
          </div>
        </div>
        <div class="top-actions">
          <input id="project-file" class="hidden" type="file" accept=".json,application/json" />
          <button class="btn" data-action="import" title="导入本地旧版 JSON">
            ${icon("upload")}<span class="btn-label">导入 JSON</span>
          </button>
          ${
            this.history.length
              ? `<button class="btn icon-only" data-action="undo" title="撤销最近一次试运行">${icon(
                  "undo",
                )}</button>`
              : ""
          }
          ${
            this.result
              ? `<button class="btn" data-action="export-report">${icon(
                  "download",
                )}<span class="btn-label">导出报告</span></button>`
              : ""
          }
          <button class="btn primary" data-action="run">
            ${icon("play", 14)}<span class="btn-label">${this.result ? "重新试运行" : "试运行"}</span>
          </button>
        </div>
      </header>
    `;
  }

  private renderSteps(): string {
    const steps = [
      { index: 1, label: "读取旧项目", state: "done" },
      { index: 2, label: "字段映射", state: this.result ? "done" : "active" },
      {
        index: 3,
        label: "试运行与差异",
        state: this.result ? "done" : this.activeTab === "diff" ? "active" : "",
      },
      {
        index: 4,
        label: "导出报告",
        state: this.exportedAt ? "done" : this.result ? "active" : "",
      },
    ];
    return `
      <div class="stepsbar">
        <div class="steps" aria-label="迁移流程">
          ${steps
            .map(
              (step, index) => `
                <div class="step ${step.state}">
                  <span class="step-index">${
                    step.state === "done" ? icon("check", 10) : step.index
                  }</span>
                  <span>${step.label}</span>
                </div>
                ${index < steps.length - 1 ? '<span class="step-line"></span>' : ""}
              `,
            )
            .join("")}
        </div>
      </div>
    `;
  }

  private renderRail(): string {
    const counts = countRules(this.rules);
    const output = this.result ?? this.preview;
    const allValid = output.validations.every((check) => check.passed);
    const nav = (
      filter: NavFilter | "diff",
      label: string,
      iconName: Parameters<typeof icon>[0],
      count: number,
    ): string => {
      const active =
        filter === "diff"
          ? this.activeTab === "diff"
          : this.activeTab === "mapping" && this.navFilter === filter;
      return `
        <button class="nav-item ${active ? "active" : ""}" data-action="nav-filter" data-filter="${filter}">
          ${icon(iconName)}<span>${label}</span><span class="nav-count">${count}</span>
        </button>
      `;
    };

    return `
      <aside class="rail">
        <section class="card rail-card">
          <div class="rail-heading">
            <span>当前项目</span>
            <button class="icon-btn" data-action="reset-demo" title="重新载入示例项目">${icon(
              "refresh",
              14,
            )}</button>
          </div>
          <div class="project-file">
            <div class="file-mark">${icon("file", 16)}</div>
            <div class="project-name" title="${esc(this.projectMeta.filename)}">${esc(
              this.projectMeta.filename,
            )}</div>
            <div class="project-meta">${this.source.records.length} 条记录 · ${formatBytes(
              this.projectMeta.bytes,
            )}</div>
            <div class="project-type">
              ${icon("database", 11)} ${this.projectMeta.fromFile ? "本地文件" : "示例项目"}
            </div>
          </div>
        </section>
        <section class="card rail-card">
          <div class="rail-heading"><span>迁移导航</span><span>${output.summary.irreversibleChanges} 项变更</span></div>
          <nav class="nav" aria-label="迁移导航">
            ${nav("all", "字段映射", "route", counts.total)}
            ${nav("default", "默认值", "plus", counts.defaults)}
            ${nav("discard", "丢弃字段", "trash", counts.discarded)}
            ${nav("irreversible", "不可逆变更", "lock", counts.irreversible)}
            ${nav("diff", "差异预览", "eye", output.recordDiffs.length)}
          </nav>
        </section>
        <section class="card rail-card">
          <div class="rail-heading">
            <span>不变量预检</span>
            <span class="tag ${allValid ? "green" : "red"}">${allValid ? "通过" : "检查"}</span>
          </div>
          <div class="checks">
            <div class="check-item">
              <span class="check-mark">${icon("check", 10)}</span>
              <div class="check-copy"><strong>记录总数</strong><span>${output.summary.sourceRecords} → ${output.summary.targetRecords}</span></div>
              <span class="check-value">守恒</span>
            </div>
            <div class="check-item">
              <span class="check-mark">${icon("check", 10)}</span>
              <div class="check-copy"><strong>必填字段</strong><span>${output.summary.sourceRequired} → ${output.summary.targetRequired}</span></div>
              <span class="check-value">一致</span>
            </div>
          </div>
        </section>
        <div class="rail-note">
          <strong>${icon("shield", 13)} 仅在本机运行</strong>
          源文件不会上传。试运行结果只驻留于浏览器内存，关闭页面即清除。
        </div>
      </aside>
    `;
  }

  private renderHeading(): string {
    const validations = this.result?.validations ?? this.preview.validations;
    const allValid = validations.every((check) => check.passed);
    const status = this.result
      ? allValid
        ? "试运行通过"
        : "需处理校验项"
      : "规则已就绪";
    return `
      <section class="page-heading">
        <div>
          <div class="eyebrow">Local migration · batch MIG-2026-12-01</div>
          <h1>馆藏一期 · 著录结构升级</h1>
          <p>逐字段确认旧版数据如何进入新版，再以差异与计数校验守住迁移边界。</p>
        </div>
        <div class="heading-state">
          <span class="tag ${this.result ? (allValid ? "green" : "red") : "amber"}">${
            this.result ? icon("check", 11) : icon("sparkle", 11)
          }${status}</span>
          <small>${this.result ? `RUN ${formatClock(this.result.runAt)}` : "LIVE PREVIEW · 未写入"}</small>
        </div>
      </section>
    `;
  }

  private renderMetrics(): string {
    const output = this.result ?? this.preview;
    const summary = output.summary;
    const allValid = output.validations.every((check) => check.passed);
    return `
      <section class="metrics" aria-label="迁移摘要">
        <article class="metric">
          <div class="metric-top"><span>藏品记录</span>${icon("database", 14)}</div>
          <div class="metric-value"><span class="from">${summary.sourceRecords}</span><span class="arrow">→</span>${summary.targetRecords}</div>
          <span class="metric-hint">${allValid ? "总数守恒" : "校验异常"}</span>
        </article>
        <article class="metric">
          <div class="metric-top"><span>必填字段</span>${icon("check", 14)}</div>
          <div class="metric-value"><span class="from">${summary.sourceRequired}</span><span class="arrow">→</span>${summary.targetRequired}</div>
          <span class="metric-hint">${summary.targetRequired}/${summary.requiredCapacity} 完整</span>
        </article>
        <article class="metric">
          <div class="metric-top"><span>默认补全</span>${icon("plus", 14)}</div>
          <div class="metric-value">${summary.defaultsApplied}<span class="metric-hint" style="position:static;margin-left:2px">处</span></div>
          <span class="metric-hint">缺失可选字段</span>
        </article>
        <article class="metric accent">
          <div class="metric-top"><span>不可逆变更</span>${icon("lock", 14)}</div>
          <div class="metric-value">${summary.irreversibleChanges}</div>
          <span class="metric-hint">需人工确认</span>
        </article>
      </section>
    `;
  }

  private renderWorkPanel(): string {
    const counts = countRules(this.rules);
    const output = this.result ?? this.preview;
    const isMapping = this.activeTab === "mapping";
    return `
      <section class="card work-panel">
        <div class="panel-head">
          <div class="panel-title">
            <h2>${icon(isMapping ? "route" : "eye", 14)}${
              isMapping ? "字段级映射" : "记录差异预览"
            }</h2>
            <p>${
              isMapping
                ? "旧字段通往新版结构，每条规则均可检查"
                : this.result
                  ? "基于本次试运行的逐条字段差异"
                  : "实时预检差异，试运行后生成正式结果"
            }</p>
          </div>
          <div class="panel-toolbar">
            <div class="tabs" role="tablist">
              <button class="tab ${isMapping ? "active" : ""}" data-action="tab" data-tab="mapping">
                字段映射 <span class="tab-count">${counts.total}</span>
              </button>
              <button class="tab ${!isMapping ? "active" : ""}" data-action="tab" data-tab="diff">
                差异预览 <span class="tab-count">${output.recordDiffs.length}</span>
              </button>
            </div>
            ${
              isMapping
                ? `
                  <div class="searchbox">
                    ${icon("search", 14)}
                    <input id="field-search" class="input" type="search" placeholder="搜索字段或路径" value="${esc(
                      this.search,
                    )}" />
                  </div>
                  <div class="filter-row">
                    ${this.renderFilterChip("all", "全部")}
                    ${this.renderFilterChip("default", "默认值")}
                    ${this.renderFilterChip("discard", "丢弃")}
                    ${this.renderFilterChip("irreversible", "不可逆")}
                  </div>
                `
                : `<span class="tag ${this.result ? "green" : "amber"}">${
                    this.result ? "试运行结果" : "实时预检"
                  }</span>`
            }
          </div>
        </div>
        ${isMapping ? this.renderMappingTable() : this.renderDiffPreview()}
      </section>
    `;
  }

  private renderFilterChip(filter: NavFilter, label: string): string {
    return `<button class="filter-chip ${this.navFilter === filter ? "active" : ""}" data-action="filter" data-filter="${filter}">${label}</button>`;
  }

  private isRuleVisible(rule: MappingRule): boolean {
    const filterMatch =
      this.navFilter === "all" ||
      (this.navFilter === "default" && rule.kind === "default") ||
      (this.navFilter === "discard" && rule.kind === "discard") ||
      (this.navFilter === "irreversible" &&
        rule.irreversible &&
        rule.kind !== "discard");
    if (!filterMatch) return false;
    const query = this.search.trim().toLowerCase();
    if (!query) return true;
    return [rule.label, rule.sourcePath, rule.targetPath ?? "", rule.kind]
      .join(" ")
      .toLowerCase()
      .includes(query);
  }

  private renderMappingTable(): string {
    const visibleRules = this.rules.filter((rule) => this.isRuleVisible(rule));
    const counts = countRules(this.rules);
    const output = this.result ?? this.preview;
    return `
      <div class="mapping-table">
        <div class="mapping-head">
          <span>旧版字段</span><span></span><span>新版字段</span><span>变换</span><span>标记</span>
        </div>
        <div class="mapping-body">
          ${
            visibleRules.length
              ? visibleRules.map((rule) => this.renderMappingRow(rule)).join("")
              : `<div class="empty-state"><div><div class="empty-mark">${icon(
                  "search",
                  17,
                )}</div><strong>没有匹配的字段规则</strong><p>尝试清除搜索词或切换到「全部」筛选。</p></div></div>`
          }
        </div>
        <div class="panel-foot">
          <span><strong>${counts.total}</strong> 条规则 · <strong>${counts.mapped}</strong> 个新版字段 · <strong>${counts.defaults}</strong> 条默认规则</span>
          <span>默认补全 ${output.summary.defaultsApplied} · 丢弃 ${output.summary.discardedValues} · 枚举改名 ${output.summary.enumRenames} · 不可逆 ${output.summary.irreversibleChanges}</span>
        </div>
      </div>
    `;
  }

  private renderMappingRow(rule: MappingRule): string {
    const tone = this.ruleTone(rule);
    return `
      <div
        class="mapping-row ${this.selectedRuleId === rule.id ? "selected" : ""}"
        role="button"
        tabindex="0"
        data-action="select-rule"
        data-id="${rule.id}"
        aria-label="查看${rule.label}规则"
      >
        <div class="field-stack">
          <div class="field-label-line">
            <span class="field-label">${rule.label}</span>
            ${rule.required ? '<span class="required-mark">必</span>' : ""}
            ${!rule.enabled ? '<span class="tag neutral">停用</span>' : ""}
          </div>
          <div class="path"><span class="dot ${tone}"></span><span>${esc(
            rule.sourcePath,
          )}</span></div>
        </div>
        <div class="field-arrow">${icon("arrow", 13)}</div>
        <div class="field-stack field-target">
          ${
            rule.targetPath
              ? `<div class="field-label">${esc(this.targetLabel(rule))}</div><div class="path"><span>${esc(
                  rule.targetPath,
                )}</span></div>`
              : '<div class="absent">不写入新版</div><div class="path"><span>值将被丢弃</span></div>'
          }
        </div>
        <div class="transform-cell">
          <span class="tag ${this.ruleTagClass(rule.kind)}">${RULE_KIND_LABELS[rule.kind]}</span>
        </div>
        <div class="row-flags">
          ${rule.kind === "default" ? `<span class="icon-flag default" title="含默认值">${icon("plus", 11)}</span>` : ""}
          ${rule.irreversible ? `<span class="icon-flag irreversible" title="不可逆变更">${icon("lock", 11)}</span>` : ""}
        </div>
      </div>
    `;
  }

  private renderDiffPreview(): string {
    const output = this.result ?? this.preview;
    const selected =
      output.recordDiffs.find((item) => item.recordId === this.selectedRecordId) ??
      output.recordDiffs[0];
    if (!selected) {
      return `<div class="empty-state"><div><strong>暂无差异</strong><p>请确认源项目包含记录。</p></div></div>`;
    }
    this.selectedRecordId = selected.recordId;
    return `
      <div class="diff-layout">
        <div class="diff-list">
          <div class="diff-list-head"><span>旧版记录</span><span>${output.recordDiffs.length} 条</span></div>
          <div class="diff-records">
            ${output.recordDiffs
              .map(
                (diff, index) => `
                  <button class="diff-record ${diff.recordId === selected.recordId ? "selected" : ""}" data-action="select-record" data-id="${esc(
                    diff.recordId,
                  )}">
                    <span class="record-index">${String(index + 1).padStart(2, "0")}</span>
                    <span class="record-copy"><span class="record-name">${esc(
                      diff.title,
                    )}</span><span class="record-id">${esc(diff.recordId)}</span></span>
                    <span class="change-count">${diff.changedCount}</span>
                  </button>
                `,
              )
              .join("")}
          </div>
        </div>
        <div class="diff-detail">
          <div class="diff-detail-head">
            <div class="diff-detail-title">
              <h3>${icon("file", 15)}${esc(selected.title)}</h3>
              <p><span class="mono">${esc(selected.recordId)}</span> · 共 ${selected.changedCount} 项字段差异</p>
            </div>
            <div class="diff-legend">
              <span class="legend-item"><span class="legend-dot changed"></span>已变更</span>
              <span class="legend-item"><span class="legend-dot discard"></span>已丢弃</span>
            </div>
          </div>
          <div class="diff-notice ${this.result ? "run" : ""}">
            ${icon(this.result ? "check" : "alert", 13)}
            <span>${
              this.result
                ? "以下差异来自正式试运行；可在右侧撤销本次结果。"
                : "当前为实时预检，仅供查看。点击「试运行」后才会生成可导出的迁移结果。"
            }</span>
          </div>
          <div class="diff-fields">
            ${selected.fields.map((field) => this.renderDiffField(field)).join("")}
          </div>
        </div>
      </div>
    `;
  }

  private renderDiffField(field: DiffField): string {
    const before = formatDiffValue(field.before);
    const after = formatDiffValue(field.after);
    const missingBefore = field.before === undefined;
    const missingAfter = field.after === undefined;
    return `
      <div class="diff-field ${field.kind === "discarded" ? "discarded" : ""}">
        <div class="diff-field-name">
          <strong>${esc(field.label)}</strong>
          <code>${esc(field.sourcePath)} → ${esc(field.targetPath)}</code>
        </div>
        <div class="value-box ${field.kind === "discarded" ? "removed" : ""} ${missingBefore ? "empty" : ""}">
          <pre>${esc(missingBefore ? "（源字段缺失）" : before)}</pre>
        </div>
        <div class="diff-arrow">${icon("arrow", 11)}</div>
        <div class="value-box after ${missingAfter ? "empty" : ""}">
          <pre>${esc(missingAfter ? "（已丢弃）" : after)}</pre>
        </div>
        <div class="diff-change-tag">
          <span class="tag ${this.diffTagClass(field.kind)}">${this.diffLabel(field.kind)}</span>
        </div>
      </div>
    `;
  }

  private renderInspector(): string {
    const rule =
      this.rules.find((item) => item.id === this.selectedRuleId) ?? this.rules[0];
    if (!rule) return '<aside class="inspector"></aside>';
    const output = this.result ?? this.preview;
    const allValid = output.validations.every((check) => check.passed);
    return `
      <aside class="inspector">
        <section class="card inspector-card">
          <div class="inspector-head">
            <h2>${icon("route", 14)} 规则详情</h2>
            <span class="tag ${rule.enabled ? "neutral" : "red"}">${
              rule.enabled ? "已启用" : "已停用"
            }</span>
          </div>
          <div class="rule-identity">
            <div class="rule-icon ${rule.kind}">${icon(
              this.ruleIcon(rule),
              18,
            )}</div>
            <div class="rule-name">
              <h3>${esc(rule.label)}</h3>
              <p>${esc(rule.sourcePath)} → ${esc(rule.targetPath ?? "discard")}</p>
            </div>
          </div>
          <div class="rule-badges">
            <span class="tag ${this.ruleTagClass(rule.kind)}">${RULE_KIND_LABELS[rule.kind]}</span>
            <span class="tag ${rule.required ? "red" : "neutral"}">${rule.required ? "必填" : "可选"}</span>
            ${rule.irreversible ? `<span class="tag amber">${icon("lock", 10)} 不可逆</span>` : ""}
          </div>
          <p class="rule-description">${esc(rule.description)}</p>
          <div class="route">
            <div class="route-box"><span>旧版路径</span><code>${esc(rule.sourcePath)}</code></div>
            <div class="route-arrow">${icon("arrow", 12)}</div>
            <div class="route-box"><span>新版路径</span><code>${esc(
              rule.targetPath ?? "—",
            )}</code></div>
          </div>
          <div class="section-label"><span>转换预览</span><span>${RULE_KIND_LABELS[rule.kind]}</span></div>
          <div class="preview">
            <div class="preview-line"><span class="label">旧</span><code>${esc(
              rule.examples?.before ?? "（无示例）",
            )}</code></div>
            <div class="preview-line after"><span class="label">新</span><code>${esc(
              rule.examples?.after ?? "（无示例）",
            )}</code></div>
          </div>
          <div class="rule-toggle-row">
            <div><strong>参与迁移</strong><span>停用后不写入新版字段</span></div>
            <button class="switch ${rule.enabled ? "on" : ""}" data-action="toggle-rule" data-id="${
              rule.id
            }" aria-label="${rule.enabled ? "停用" : "启用"}${esc(rule.label)}规则"></button>
          </div>
          ${
            rule.kind === "enum" && rule.enumMap
              ? `<div class="section-label"><span>枚举映射</span><span>${Object.keys(
                  rule.enumMap,
                ).length} 项</span></div>${this.renderEnumMap(rule)}`
              : ""
          }
          ${
            rule.kind === "default" && typeof rule.defaultValue === "string"
              ? `<div class="section-label"><span>默认值</span><span>仅缺失时写入</span></div>
                <div class="default-editor">
                  <label for="rule-default-value">缺省内容</label>
                  <input id="rule-default-value" class="input" data-rule-default="${rule.id}" value="${esc(
                    rule.defaultValue,
                  )}" />
                </div>`
              : ""
          }
          ${
            rule.irreversible
              ? `<div class="irreversible-note">${icon("alert", 13)}<span>${
                  rule.kind === "discard"
                    ? "该字段不进入新版，迁移完成后无法从结果中恢复。"
                    : "该变换会丢失一部分旧版信息；报告将记录其影响范围，请在导出前确认。"
                }</span></div>`
              : ""
          }
        </section>

        <section class="card checks-card">
          <div class="check-head">
            <h2>${icon("shield", 14)} 迁移检查</h2>
            <span class="tag ${allValid ? "green" : "red"}">${
              this.result ? "已校验" : "实时预检"
            }</span>
          </div>
          <div class="checks">
            ${output.validations
              .map(
                (check) => `
                  <div class="check-item">
                    <span class="check-mark ${check.passed ? "" : "fail"}">${icon(
                      check.passed ? "check" : "alert",
                      10,
                    )}</span>
                    <div class="check-copy"><strong>${check.label}</strong><span>${esc(
                      check.detail,
                    )}</span></div>
                    <span class="check-value ${check.passed ? "" : "fail"}">${check.passed ? "通过" : "未通过"}</span>
                  </div>
                `,
              )
              .join("")}
          </div>
          <div class="run-note">
            <p>${
              this.result
                ? `最近运行 ${formatClock(this.result.runAt)} · 结果仅驻留本机。可撤销或导出报告。`
                : "试运行在本机内存中生成新版结构，不会改写源文件。校验通过后再导出。"
            }</p>
            <div class="run-actions">
              <button class="btn ${this.result ? "" : "primary"}" data-action="run">${icon(
                "play",
                12,
              )}${this.result ? "重新试运行" : "开始试运行"}</button>
              ${
                this.history.length
                  ? `<button class="btn" data-action="undo">${icon("undo", 12)}撤销</button>`
                  : ""
              }
            </div>
          </div>
          ${
            this.history.length
              ? `<div class="section-label"><span>可撤销步骤</span><span>${this.history.length}</span></div>
                <div class="history">
                  ${this.history
                    .slice(-2)
                    .reverse()
                    .map(
                      (snapshot) => `
                        <div class="history-item">
                          <span class="history-marker ${snapshot.result ? "success" : ""}"></span>
                          <div class="history-copy"><strong>${
                            snapshot.result ? "试运行结果" : "试运行前状态"
                          }</strong><span>${
                            snapshot.result
                              ? `RUN ${formatClock(snapshot.result.runAt)}`
                              : "DRAFT · 可恢复"
                          }</span></div>
                        </div>
                      `,
                    )
                    .join("")}
                </div>`
              : ""
          }
        </section>

        <section class="card export-card">
          <h2>${icon("download", 14)} 导出迁移档案</h2>
          <p>${
            this.result
              ? "报告包含计数校验、字段映射、默认值、丢弃字段、不可逆变更与逐条差异。"
              : "完成试运行后可导出 Markdown 报告与新版 JSON。"
          }</p>
          <button class="btn" data-action="export-report" ${this.result ? "" : "disabled"}>
            ${icon("download", 13)}${this.result ? "导出迁移报告" : "等待试运行"}
          </button>
          <div class="export-links">
            <button class="btn" data-action="export-json" ${this.result ? "" : "disabled"}>
              ${icon("file", 12)}迁移后 JSON
            </button>
          </div>
        </section>
      </aside>
    `;
  }

  private renderEnumMap(rule: MappingRule): string {
    return `
      <div class="enum-map">
        ${Object.entries(rule.enumMap ?? {})
          .map(
            ([source, target]) => `
              <div class="enum-pair">
                <span>${esc(source)}</span><span class="arrow">→</span>
                <strong title="${esc(this.enumValueLabel(target))}">${esc(target)}</strong>
              </div>
            `,
          )
          .join("")}
      </div>
    `;
  }

  private enumValueLabel(value: string): string {
    return CATEGORY_LABELS[value] ?? CONDITION_LABELS[value] ?? "";
  }

  private ruleTone(rule: MappingRule): string {
    if (rule.kind === "discard" || rule.required) return "red";
    if (rule.kind === "default") return "green";
    if (rule.irreversible || rule.kind === "enum" || rule.kind === "sort") {
      return "amber";
    }
    return "";
  }

  private ruleTagClass(kind: MappingRule["kind"]): string {
    switch (kind) {
      case "default":
        return "green";
      case "discard":
        return "red";
      case "enum":
        return "blue";
      case "sort":
      case "split":
        return "amber";
      default:
        return "neutral";
    }
  }

  private ruleIcon(rule: MappingRule): Parameters<typeof icon>[0] {
    switch (rule.kind) {
      case "discard":
        return "trash";
      case "default":
        return "plus";
      case "enum":
        return "route";
      case "sort":
        return "refresh";
      case "split":
        return "columns";
      case "normalize":
        return "sparkle";
      default:
        return "arrow";
    }
  }

  private targetLabel(rule: MappingRule): string {
    if (!rule.targetPath) return "不写入";
    const labels: Record<string, string> = {
      accessionNo: "馆藏编号",
      title: "藏品名称",
      category: "类别代码",
      period: "年代",
      material: "质地",
      dimensions: "尺寸对象",
      "condition.grade": "完残等级",
      "acquisition.date": "入藏日期",
      "acquisition.donor": "捐赠人",
      description: "详细描述",
      keywords: "关键词数组",
      "media.primary": "主图路径",
    };
    return labels[rule.targetPath] ?? rule.label;
  }

  private diffTagClass(kind: DiffField["kind"]): string {
    if (kind === "discarded") return "red";
    if (kind === "defaulted") return "green";
    if (kind === "renamed") return "blue";
    if (kind === "reordered" || kind === "changed") return "amber";
    return "neutral";
  }

  private diffLabel(kind: DiffField["kind"]): string {
    const labels: Record<DiffField["kind"], string> = {
      changed: "已变更",
      added: "新增",
      removed: "移除",
      reordered: "顺序调整",
      renamed: "枚举改名",
      defaulted: "默认补全",
      discarded: "已丢弃",
      normalized: "已标准化",
    };
    return labels[kind];
  }
}

customElements.define("migration-workbench", MigrationWorkbench);
