import {
  ISSUE_META,
  PORT_BY_CODE,
  PORT_MASTER,
  RULES,
  SAMPLE_CSV,
  SAMPLE_NDJSON,
  SAMPLE_SOURCES,
  STATUS_META,
} from "./data";
import { analyzeWaybills, autoFixableCount } from "./detector";
import { buildRepairCsv } from "./exportCsv";
import {
  DEFAULT_FILTERS,
  filterLogsForWaybills,
  filterWaybills,
  isFilterActive,
} from "./filters";
import {
  compactNumber,
  escapeHtml,
  formatDateTime,
  formatFieldValue,
  formatFullDateTime,
  reviewLabel,
} from "./format";
import { icon } from "./icons";
import { formatWeight, parseInput, portLabel } from "./parser";
import { applyIssue, markReviewed, repairVisibleWaybills } from "./repair";
import type {
  AppState,
  Filters,
  ImportWarning,
  ParsedInput,
  ShipmentEvent,
  WaybillRecord,
} from "./types";

const STORAGE_KEY = "cargolens-anomaly-desk-v1";
const DEFAULT_OPERATOR = "林澈 · 关务一组";

type ModalKind = "import" | "rules" | "audit" | "batch" | null;

function seedState(): AppState {
  const parsedCsv = parseInput(SAMPLE_CSV, SAMPLE_SOURCES[0]);
  const parsedNdjson = parseInput(SAMPLE_NDJSON, SAMPLE_SOURCES[1]);
  const waybills = analyzeWaybills([...parsedCsv.events, ...parsedNdjson.events]);
  return {
    waybills,
    logs: [],
    operator: DEFAULT_OPERATOR,
    lastImportedAt: new Date().toISOString(),
  };
}

function loadState(): AppState {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as AppState;
      if (Array.isArray(parsed.waybills) && Array.isArray(parsed.logs)) return parsed;
    }
  } catch {
    // A private-mode storage failure should never block the local workspace.
  }
  return seedState();
}

function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // The current session remains usable even when persistence is unavailable.
  }
}

function closeIconButton(action: string): string {
  return `<button class="icon-button" data-action="${action}" aria-label="关闭">${icon("close", 19)}</button>`;
}

export class CargoLensApp {
  private root: HTMLElement;
  private state: AppState;
  private filters: Filters = { ...DEFAULT_FILTERS };
  private modal: ModalKind = null;
  private drawerWaybillNo: string | null = null;
  private importWarnings: ImportWarning[] = [];
  private importMessage = "";
  private toastTimer: number | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.state = loadState();
    this.renderShell();
    this.bindEvents();
    this.render();
  }

  private renderShell(): void {
    this.root.innerHTML = `
      <div class="app-layout">
        <aside class="sidebar">
          <div class="brand">
            <div class="brand-mark">${icon("ship", 21)}</div>
            <div>
              <strong>CargoLens</strong>
              <span>EXCEPTION DESK</span>
            </div>
          </div>
          <nav class="main-nav" aria-label="主导航">
            <button class="nav-item is-active" data-action="nav-workbench">
              ${icon("dashboard", 18)}<span>异常工作台</span><span class="nav-pip"></span>
            </button>
            <button class="nav-item" data-action="open-import">
              ${icon("filePlus", 18)}<span>导入事件</span>
            </button>
            <button class="nav-item" data-action="open-audit">
              ${icon("list", 18)}<span>本地审计</span><b id="nav-audit-count">0</b>
            </button>
            <button class="nav-item" data-action="open-rules">
              ${icon("book", 18)}<span>规则与主数据</span>
            </button>
          </nav>
          <div class="sidebar-insight">
            <div class="insight-icon">${icon("shield", 18)}</div>
            <p>本地处理模式</p>
            <span>文件与审核记录仅保存在此浏览器，不上传任何服务器。</span>
          </div>
          <div class="sidebar-footer">
            <span class="status-dot"></span>
            <div><strong>离线就绪</strong><small>STATIC · LOCAL ONLY</small></div>
          </div>
        </aside>
        <section class="workspace">
          <header class="topbar">
            <div class="mobile-brand">
              <div class="brand-mark">${icon("ship", 18)}</div>
              <strong>CargoLens</strong>
            </div>
            <div class="topbar-status">
              <span class="status-dot"></span>
              <span>本地数据舱</span>
              <i>数据不离开浏览器</i>
            </div>
            <div class="topbar-actions">
              <label class="operator-field">
                ${icon("user", 16)}
                <span>处置人</span>
                <input id="operator-input" value="${escapeHtml(this.state.operator)}" autocomplete="off" maxlength="32" aria-label="处置人" />
              </label>
              <button class="button button-ghost" data-action="open-import">
                ${icon("upload", 17)}<span>导入</span>
              </button>
              <button class="button button-primary" data-action="export">
                ${icon("download", 17)}<span>导出修复清单</span>
              </button>
            </div>
          </header>
          <main class="main-content" id="view-root"></main>
        </section>
      </div>
      <div id="drawer-root"></div>
      <div id="modal-root"></div>
      <div id="toast-root" class="toast-root" aria-live="polite"></div>
    `;
  }

  private bindEvents(): void {
    document.addEventListener("click", (event) => this.onClick(event));
    document.addEventListener("input", (event) => this.onInput(event));
    document.addEventListener("change", (event) => this.onChange(event));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        if (this.modal) this.closeModal();
        else if (this.drawerWaybillNo) this.closeDrawer();
      }
    });
    document.addEventListener("dragover", (event) => {
      if ((event.target as HTMLElement).closest("[data-drop-zone]")) event.preventDefault();
    });
    document.addEventListener("drop", (event) => {
      const zone = (event.target as HTMLElement).closest<HTMLElement>("[data-drop-zone]");
      if (!zone) return;
      event.preventDefault();
      void this.importFiles(event.dataTransfer?.files);
    });
  }

  private onClick(event: Event): void {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (!target) return;
    const action = target.dataset.action;
    const waybillNo = target.dataset.waybill;
    switch (action) {
      case "open-import":
        this.openModal("import");
        break;
      case "open-rules":
        this.openModal("rules");
        break;
      case "open-audit":
        this.openModal("audit");
        break;
      case "close-modal":
        this.closeModal();
        break;
      case "nav-workbench":
        this.filters = { ...DEFAULT_FILTERS };
        this.render();
        window.scrollTo({ top: 0, behavior: "smooth" });
        break;
      case "reset-filters":
        this.filters = { ...DEFAULT_FILTERS };
        this.render();
        break;
      case "open-drawer":
        if (waybillNo) this.openDrawer(waybillNo);
        break;
      case "close-drawer":
        this.closeDrawer();
        break;
      case "batch-preview":
        this.openModal("batch");
        break;
      case "confirm-batch":
        this.executeBatchRepair();
        break;
      case "apply-issue":
        if (waybillNo && target.dataset.issue) {
          this.applySingleIssue(waybillNo, target.dataset.issue);
        }
        break;
      case "mark-reviewed":
        if (waybillNo) this.markWaybillReviewed(waybillNo);
        break;
      case "export":
        this.exportRepairs();
        break;
      case "trigger-file":
        document.getElementById("file-input")?.click();
        break;
      case "load-sample":
        this.loadSample();
        break;
      case "clear-data":
        this.clearData();
        break;
    }
  }

  private onInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.id === "operator-input") {
      this.state.operator = input.value;
      saveState(this.state);
      return;
    }
    if (input.id === "filter-search") {
      this.filters.search = input.value;
      this.render();
    }
  }

  private onChange(event: Event): void {
    const input = event.target as HTMLInputElement | HTMLSelectElement;
    if (input.id === "port-filter") this.filters.port = input.value;
    if (input.id === "issue-filter") {
      this.filters.issueType = input.value as Filters["issueType"];
    }
    if (input.id === "review-filter") {
      this.filters.reviewStatus = input.value as Filters["reviewStatus"];
    }
    if (input.id === "file-input") {
      void this.importFiles(input instanceof HTMLInputElement ? input.files : null);
      input.value = "";
      return;
    }
    if (["port-filter", "issue-filter", "review-filter"].includes(input.id)) this.render();
  }

  private render(): void {
    const active = document.activeElement as HTMLInputElement | null;
    const activeId = active?.id ?? "";
    const selectionStart = active?.selectionStart ?? null;
    const selectionEnd = active?.selectionEnd ?? null;
    const visible = filterWaybills(this.state.waybills, this.filters);
    const viewRoot = document.getElementById("view-root");
    if (!viewRoot) return;
    viewRoot.innerHTML = `
      ${this.renderHero(visible)}
      ${this.renderKpis(visible)}
      ${this.renderFilterPanel(visible)}
      ${this.renderTableCard(visible)}
      <footer class="workspace-footer">
        <span>${icon("shield", 15)} 数据保存在浏览器 localStorage，刷新页面不会丢失。</span>
        <span>规则版本 LOCAL-2026.11 · 静态资源运行</span>
      </footer>
    `;
    this.updateChrome();
    this.renderDrawer();
    this.renderModal();
    if (activeId) {
      const restored = document.getElementById(activeId) as HTMLInputElement | null;
      restored?.focus();
      if (selectionStart !== null && restored?.setSelectionRange) {
        restored.setSelectionRange(selectionStart, selectionEnd ?? selectionStart);
      }
    }
  }

  private updateChrome(): void {
    const auditCount = document.getElementById("nav-audit-count");
    if (auditCount) auditCount.textContent = String(this.state.logs.length);
    const operator = document.getElementById("operator-input") as HTMLInputElement | null;
    if (operator && operator !== document.activeElement) operator.value = this.state.operator;
  }

  private openIssueRows(): Array<{ type: keyof typeof ISSUE_META; count: number }> {
    return (Object.keys(ISSUE_META) as Array<keyof typeof ISSUE_META>).map((type) => ({
      type,
      count: this.state.waybills.reduce(
        (sum, waybill) =>
          sum +
          waybill.issues.filter((issue) => issue.status === "open" && issue.type === type).length,
        0,
      ),
    }));
  }

  private renderHero(visible: WaybillRecord[]): string {
    const totalEvents = this.state.waybills.reduce((sum, waybill) => sum + waybill.events.length, 0);
    const sources = new Set(this.state.waybills.flatMap((waybill) => waybill.sources)).size;
    const distribution = this.openIssueRows();
    const max = Math.max(...distribution.map((item) => item.count), 1);
    return `
      <section class="hero">
        <div class="hero-copy">
          <div class="eyebrow"><span class="eyebrow-line"></span>SHIPMENT EXCEPTION CONTROL</div>
          <h1>货运异常清单<span>修复器</span></h1>
          <p>合并提运单事件，定位状态、时间、重量与目的港异常，在浏览器内完成批量处置和逐单复核。</p>
          <div class="hero-meta">
            <span>${icon("database", 15)} ${compactNumber(totalEvents)} 条事件</span>
            <span>${icon("file", 15)} ${sources} 个来源文件</span>
            <span>${icon("shield", 15)} 本地规则 R-01—R-07</span>
          </div>
          <div class="hero-actions">
            <button class="button button-primary button-large" data-action="open-import">
              ${icon("upload", 18)} 导入 CSV / NDJSON
            </button>
            <button class="button button-quiet button-large" data-action="open-rules">
              ${icon("book", 18)} 查看本地规则
            </button>
          </div>
        </div>
        <aside class="distribution-card">
          <div class="distribution-head">
            <div>
              <span>异常构成</span>
              <strong>${distribution.reduce((sum, item) => sum + item.count, 0)} 项待处理</strong>
            </div>
            ${icon("spark", 20)}
          </div>
          <div class="distribution-list">
            ${distribution
              .map(
                (item) => `
                <div class="distribution-row">
                  <div class="distribution-label">
                    <i style="--issue-color:${ISSUE_META[item.type].color}">${ISSUE_META[item.type].icon}</i>
                    <span>${ISSUE_META[item.type].label}</span>
                    <b>${item.count}</b>
                  </div>
                  <div class="distribution-track">
                    <span style="width:${Math.max((item.count / max) * 100, item.count ? 8 : 0)}%;--issue-color:${ISSUE_META[item.type].color}"></span>
                  </div>
                </div>`,
              )
              .join("")}
          </div>
          <div class="distribution-foot">
            <span>当前可见</span>
            <strong>${visible.length} / ${this.state.waybills.length} 单</strong>
          </div>
        </aside>
      </section>
    `;
  }

  private renderKpis(visible: WaybillRecord[]): string {
    const openIssues = this.state.waybills.flatMap((waybill) =>
      waybill.issues.filter((issue) => issue.status === "open"),
    );
    const autoFixable = openIssues.filter((issue) => issue.autoFixable).length;
    const manual = openIssues.length - autoFixable;
    const pending = this.state.waybills.filter(
      (waybill) => waybill.reviewStatus === "pending_review",
    ).length;
    return `
      <section class="kpi-grid">
        <article class="kpi-card accent-red">
          <div class="kpi-icon">${icon("alert", 20)}</div>
          <div class="kpi-copy">
            <span>待处理异常</span>
            <strong>${compactNumber(openIssues.length)}<small>项</small></strong>
            <p>${manual ? `${manual} 项需人工核对` : "均可按本地规则处理"}</p>
          </div>
          <div class="kpi-orbit"></div>
        </article>
        <article class="kpi-card accent-blue">
          <div class="kpi-icon">${icon("spark", 20)}</div>
          <div class="kpi-copy">
            <span>可自动修复</span>
            <strong>${compactNumber(autoFixable)}<small>项</small></strong>
            <p>覆盖 ${this.state.waybills.filter((waybill) => autoFixableCount(waybill) > 0).length} 张运单</p>
          </div>
          <div class="kpi-orbit"></div>
        </article>
        <article class="kpi-card accent-green">
          <div class="kpi-icon">${icon("check", 20)}</div>
          <div class="kpi-copy">
            <span>已生成修复记录</span>
            <strong>${compactNumber(this.state.logs.length)}<small>条</small></strong>
            <p>${pending} 张运单待复核</p>
          </div>
          <div class="kpi-orbit"></div>
        </article>
        <article class="kpi-card accent-slate">
          <div class="kpi-icon">${icon("file", 20)}</div>
          <div class="kpi-copy">
            <span>当前筛选运单</span>
            <strong>${compactNumber(visible.length)}<small>单</small></strong>
            <p>${isFilterActive(this.filters) ? "批量操作已收窄至当前范围" : "全部运单可见"}</p>
          </div>
          <div class="kpi-orbit"></div>
        </article>
      </section>
    `;
  }

  private renderFilterPanel(visible: WaybillRecord[]): string {
    const ports = [...new Set(this.state.waybills.map((waybill) => waybill.primaryPort))]
      .filter((code) => code && code !== "未识别")
      .sort((left, right) => {
        const leftName = PORT_BY_CODE.get(left)?.name ?? left;
        const rightName = PORT_BY_CODE.get(right)?.name ?? right;
        return leftName.localeCompare(rightName, "zh-CN");
      });
    const active = isFilterActive(this.filters);
    const hidden = this.state.waybills.length - visible.length;
    return `
      <section class="filter-panel">
        <div class="filter-row">
          <div class="filter-title">
            <span class="filter-icon">${icon("filter", 18)}</span>
            <div><strong>筛选与作用域</strong><small>先收窄清单，再批量处理</small></div>
          </div>
          <label class="select-field">
            <span>目的港</span>
            <select id="port-filter" aria-label="按目的港筛选">
              <option value="ALL">全部港口</option>
              ${ports
                .map((code) => {
                  const port = PORT_BY_CODE.get(code);
                  return `<option value="${escapeHtml(code)}" ${this.filters.port === code ? "selected" : ""}>${escapeHtml(port ? `${port.code} · ${port.name}` : code)}</option>`;
                })
                .join("")}
            </select>
          </label>
          <label class="select-field">
            <span>异常类型</span>
            <select id="issue-filter" aria-label="按异常类型筛选">
              <option value="ALL">全部异常</option>
              ${(Object.keys(ISSUE_META) as Array<keyof typeof ISSUE_META>)
                .map(
                  (type) =>
                    `<option value="${type}" ${this.filters.issueType === type ? "selected" : ""}>${ISSUE_META[type].label}</option>`,
                )
                .join("")}
            </select>
          </label>
          <label class="select-field compact">
            <span>审核状态</span>
            <select id="review-filter" aria-label="按审核状态筛选">
              <option value="ALL" ${this.filters.reviewStatus === "ALL" ? "selected" : ""}>全部状态</option>
              <option value="OPEN" ${this.filters.reviewStatus === "OPEN" ? "selected" : ""}>仍有异常</option>
              <option value="PENDING" ${this.filters.reviewStatus === "PENDING" ? "selected" : ""}>待复核</option>
              <option value="REVIEWED" ${this.filters.reviewStatus === "REVIEWED" ? "selected" : ""}>已审核</option>
            </select>
          </label>
          <label class="search-field">
            ${icon("search", 17)}
            <input id="filter-search" value="${escapeHtml(this.filters.search)}" placeholder="搜索运单号、港口或来源" autocomplete="off" />
          </label>
          <button class="reset-button ${active ? "is-visible" : ""}" data-action="reset-filters">
            ${icon("refresh", 15)} 重置
          </button>
        </div>
        ${
          active
            ? `<div class="scope-notice">
                <span class="scope-shield">${icon("shield", 17)}</span>
                <div>
                  <strong>当前筛选范围 · ${visible.length} 单</strong>
                  <p>批量修复只会作用于这 ${visible.length} 单；未显示的 ${hidden} 单不会被修改。</p>
                </div>
                <span class="scope-lock">SCOPE LOCKED</span>
              </div>`
            : `<div class="scope-hint"><span>${icon("database", 15)} 当前显示全部 ${this.state.waybills.length} 单</span><span>筛选后，批量修复将自动锁定作用域</span></div>`
        }
      </section>
    `;
  }

  private renderTableCard(visible: WaybillRecord[]): string {
    const eligibleWaybills = visible.filter((waybill) => autoFixableCount(waybill) > 0).length;
    const eligibleIssues = visible.reduce(
      (sum, waybill) => sum + autoFixableCount(waybill),
      0,
    );
    return `
      <section class="table-card">
        <div class="table-toolbar">
          <div class="table-heading">
            <div class="section-kicker">EXCEPTION QUEUE</div>
            <h2>异常运单<span>${visible.length}</span></h2>
            <p>${isFilterActive(this.filters) ? "已按当前筛选条件更新" : "按运单号合并全部来源事件"}</p>
          </div>
          <div class="table-actions">
            <span class="auto-scope">${icon("shield", 15)} 作用域：${isFilterActive(this.filters) ? "当前筛选" : "全部运单"}</span>
            <button class="button button-dark" data-action="batch-preview" ${eligibleWaybills ? "" : "disabled"}>
              ${icon("spark", 17)}
              批量修复可见项
              <b>${eligibleIssues}</b>
            </button>
          </div>
        </div>
        ${
          visible.length
            ? `<div class="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>运单 / 来源</th>
                      <th>目的港</th>
                      <th>事件时间链</th>
                      <th>待处理异常</th>
                      <th>审核状态</th>
                      <th>最近更新</th>
                      <th><span class="sr-only">操作</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    ${visible.map((waybill) => this.renderWaybillRow(waybill)).join("")}
                  </tbody>
                </table>
              </div>`
            : this.renderEmptyState()
        }
        <div class="table-footer">
          <span>显示 <strong>${visible.length}</strong> / ${this.state.waybills.length} 单</span>
          <span>本地修复记录 <strong>${this.state.logs.length}</strong> 条</span>
          <span>${icon("clock", 14)} 最近导入 ${this.state.lastImportedAt ? formatDateTime(this.state.lastImportedAt) : "—"}</span>
        </div>
      </section>
    `;
  }

  private renderWaybillRow(waybill: WaybillRecord): string {
    const openIssues = waybill.issues.filter((issue) => issue.status === "open");
    const resolvedIssues = waybill.issues.filter((issue) => issue.status === "resolved");
    const latestEvent = waybill.events.at(-1);
    const port = PORT_BY_CODE.get(waybill.primaryPort);
    const uniqueTypes = [...new Set(openIssues.map((issue) => issue.type))];
    const reviewClass =
      waybill.reviewStatus === "reviewed"
        ? "is-reviewed"
        : waybill.reviewStatus === "pending_review"
          ? "is-pending"
          : "is-unreviewed";
    return `
      <tr class="waybill-row">
        <td data-label="运单">
          <button class="waybill-link" data-action="open-drawer" data-waybill="${escapeHtml(waybill.waybillNo)}">
            <span class="waybill-code">${escapeHtml(waybill.waybillNo)}</span>
            <span class="source-line">${icon("file", 13)} ${escapeHtml(waybill.sources.join(" · "))}</span>
          </button>
        </td>
        <td data-label="目的港">
          <div class="port-cell">
            <span class="port-code ${port ? "" : "is-invalid"}">${escapeHtml(waybill.primaryPort)}</span>
            <span class="port-name">${escapeHtml(port?.name ?? "未匹配港口主数据")}</span>
          </div>
        </td>
        <td data-label="事件链">
          <div class="event-track" aria-label="${waybill.events.length} 个事件">
            ${waybill.events
              .slice(-6)
              .map(
                (event) =>
                  `<i style="--dot:${STATUS_META[event.status].color}" title="${escapeHtml(`${formatDateTime(event.eventTime)} ${STATUS_META[event.status].label}`)}"></i>`,
              )
              .join("")}
          </div>
          <span class="event-latest">
            ${waybill.events.length} 个事件 ·
            <b style="color:${latestEvent ? STATUS_META[latestEvent.status].color : "inherit"}">${latestEvent ? STATUS_META[latestEvent.status].label : "无事件"}</b>
          </span>
        </td>
        <td data-label="异常">
          <div class="issue-stack">
            ${
              openIssues.length
                ? uniqueTypes
                    .map(
                      (type) => `
                        <span class="issue-chip" style="--issue-color:${ISSUE_META[type].color};--issue-bg:${ISSUE_META[type].surface}">
                          <i>${ISSUE_META[type].icon}</i>${ISSUE_META[type].label}
                          <b>${openIssues.filter((issue) => issue.type === type).length}</b>
                        </span>`,
                    )
                    .join("")
                : `<span class="clean-chip">${icon("check", 13)} 无待处理异常</span>`
            }
            ${resolvedIssues.length ? `<span class="resolved-note">${resolvedIssues.length} 项已修复</span>` : ""}
          </div>
        </td>
        <td data-label="审核">
          <span class="review-badge ${reviewClass}"><i></i>${reviewLabel(waybill.reviewStatus)}</span>
        </td>
        <td data-label="更新">
          <span class="updated-at">${formatDateTime(waybill.updatedAt)}</span>
        </td>
        <td class="row-action-cell">
          <button class="row-action" data-action="open-drawer" data-waybill="${escapeHtml(waybill.waybillNo)}">
            审核 ${icon("chevron", 15)}
          </button>
        </td>
      </tr>
    `;
  }

  private renderEmptyState(): string {
    const filtered = isFilterActive(this.filters);
    return `
      <div class="empty-state">
        <div class="empty-mark">${icon(filtered ? "search" : "filePlus", 28)}</div>
        <h3>${filtered ? "当前筛选下没有运单" : "还没有导入提运单事件"}</h3>
        <p>${filtered ? "调整目的港、异常类型或搜索条件后再试。" : "支持 CSV 与 NDJSON，多文件事件会按运单号自动合并。"}</p>
        <button class="button ${filtered ? "button-quiet" : "button-primary"}" data-action="${filtered ? "reset-filters" : "open-import"}">
          ${icon(filtered ? "refresh" : "upload", 17)} ${filtered ? "清除筛选" : "导入事件文件"}
        </button>
      </div>
    `;
  }

  private openDrawer(waybillNo: string): void {
    this.drawerWaybillNo = waybillNo;
    this.renderDrawer();
  }

  private closeDrawer(): void {
    this.drawerWaybillNo = null;
    document.getElementById("drawer-root")!.innerHTML = "";
    this.syncBodyLock();
  }

  private renderDrawer(): void {
    const root = document.getElementById("drawer-root");
    if (!root) return;
    if (!this.drawerWaybillNo) {
      root.innerHTML = "";
      this.syncBodyLock();
      return;
    }
    const waybill = this.state.waybills.find(
      (item) => item.waybillNo === this.drawerWaybillNo,
    );
    if (!waybill) {
      this.closeDrawer();
      return;
    }
    const openIssues = waybill.issues.filter((issue) => issue.status === "open");
    const resolvedIssues = waybill.issues.filter((issue) => issue.status === "resolved");
    const port = PORT_BY_CODE.get(waybill.primaryPort);
    const reviewClass =
      waybill.reviewStatus === "reviewed"
        ? "is-reviewed"
        : waybill.reviewStatus === "pending_review"
          ? "is-pending"
          : "is-unreviewed";
    root.innerHTML = `
      <div class="drawer-backdrop" data-action="close-drawer"></div>
      <aside class="review-drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <header class="drawer-header">
          <div>
            <div class="drawer-eyebrow">SINGLE WAYBILL REVIEW</div>
            <h2 id="drawer-title">${escapeHtml(waybill.waybillNo)}</h2>
            <p>${escapeHtml(port ? `${port.code} · ${port.name}` : waybill.primaryPort)}</p>
          </div>
          ${closeIconButton("close-drawer")}
        </header>
        <div class="drawer-summary">
          <div><span>事件</span><strong>${waybill.events.length}</strong></div>
          <div><span>待处理</span><strong>${openIssues.length}</strong></div>
          <div><span>已修复</span><strong>${resolvedIssues.length}</strong></div>
          <div><span>审核</span><strong class="review-text ${reviewClass}">${reviewLabel(waybill.reviewStatus)}</strong></div>
        </div>
        <div class="drawer-body">
          <section class="drawer-section">
            <div class="drawer-section-title">
              <div><span>01</span><h3>异常审核</h3></div>
              <small>${openIssues.length ? `${openIssues.length} 项待处理` : "全部异常已收敛"}</small>
            </div>
            ${
              openIssues.length
                ? `<div class="issue-review-list">${openIssues.map((issue) => this.renderIssueCard(waybill.waybillNo, issue)).join("")}</div>`
                : `<div class="clear-banner">${icon("check", 21)}<div><strong>没有待处理异常</strong><p>可核对事件链后完成审核。</p></div></div>`
            }
            ${
              resolvedIssues.length
                ? `<details class="resolved-details">
                    <summary>查看 ${resolvedIssues.length} 项已修复异常</summary>
                    ${resolvedIssues
                      .map(
                        (issue) => `
                        <div class="resolved-row">
                          <span>${icon("check", 14)} ${escapeHtml(issue.title)}</span>
                          <code>${escapeHtml(issue.ruleId)}</code>
                        </div>`,
                      )
                      .join("")}
                  </details>`
                : ""
            }
          </section>
          <section class="drawer-section">
            <div class="drawer-section-title">
              <div><span>02</span><h3>合并事件链</h3></div>
              <small>${waybill.sources.length} 个来源</small>
            </div>
            <div class="source-chips">
              ${waybill.sources.map((source) => `<span>${icon("file", 13)} ${escapeHtml(source)}</span>`).join("")}
            </div>
            <div class="timeline">
              ${waybill.events.map((event, index) => this.renderTimelineEvent(event, index)).join("")}
            </div>
          </section>
        </div>
        <footer class="drawer-footer">
          <div>
            <span>处置人</span>
            <strong>${escapeHtml(this.state.operator || "未署名操作员")}</strong>
          </div>
          <button class="button ${waybill.reviewStatus === "reviewed" ? "button-quiet" : "button-primary"}" data-action="mark-reviewed" data-waybill="${escapeHtml(waybill.waybillNo)}">
            ${icon("check", 17)} ${waybill.reviewStatus === "reviewed" ? "已审核完成" : "确认审核通过"}
          </button>
        </footer>
      </aside>
    `;
    this.syncBodyLock();
  }

  private renderIssueCard(waybillNo: string, issue: WaybillRecord["issues"][number]): string {
    const meta = ISSUE_META[issue.type];
    const firstChanges = issue.changes.slice(0, 3);
    return `
      <article class="issue-review-card" style="--issue-color:${meta.color};--issue-bg:${meta.surface}">
        <div class="issue-review-head">
          <div class="issue-review-icon">${meta.icon}</div>
          <div>
            <div class="issue-rule-line">
              <span>${meta.label}</span>
              <code>${escapeHtml(issue.ruleId)}</code>
            </div>
            <h4>${escapeHtml(issue.title)}</h4>
          </div>
          <span class="issue-state">${issue.autoFixable ? "可自动修复" : "需人工核对"}</span>
        </div>
        <p class="issue-detail">${escapeHtml(issue.detail)}</p>
        ${
          issue.changes.length
            ? `<div class="change-preview">
                ${firstChanges
                  .map(
                    (change) => `
                    <div class="change-line">
                      <span>${escapeHtml(change.fieldLabel)}</span>
                      <del>${escapeHtml(formatFieldValue(change.field, change.before))}</del>
                      <i>${icon("arrow", 13)}</i>
                      <ins>${escapeHtml(formatFieldValue(change.field, change.after))}</ins>
                    </div>`,
                  )
                  .join("")}
                ${issue.changes.length > 3 ? `<small>另有 ${issue.changes.length - 3} 个字段变更</small>` : ""}
              </div>`
            : ""
        }
        <div class="issue-review-actions">
          <span>${issue.autoFixable ? "规则将记录修复前后值与处置人" : "请核对原始单据后决定是否通过审核"}</span>
          ${
            issue.autoFixable
              ? `<button class="button button-small button-dark" data-action="apply-issue" data-waybill="${escapeHtml(waybillNo)}" data-issue="${escapeHtml(issue.id)}">应用建议 ${icon("arrow", 14)}</button>`
              : `<span class="manual-flag">${icon("alert", 14)} 不自动修改</span>`
          }
        </div>
      </article>
    `;
  }

  private renderTimelineEvent(event: ShipmentEvent, index: number): string {
    const meta = STATUS_META[event.status];
    const port = PORT_BY_CODE.get(event.destinationPort ?? "");
    return `
      <div class="timeline-item">
        <div class="timeline-rail">
          <span style="--dot:${meta.color}">${index + 1}</span>
          <i></i>
        </div>
        <div class="timeline-card">
          <div class="timeline-head">
            <div>
              <span class="status-pill" style="--status-color:${meta.color}">${meta.label}</span>
              <time>${formatFullDateTime(event.eventTime)}</time>
            </div>
            <small>ROW ${event.sourceRow}</small>
          </div>
          <div class="timeline-meta">
            <span>${icon("scale", 14)} ${escapeHtml(formatWeight(event.weight, event.weightUnit))}</span>
            <span>${icon("port", 14)} ${escapeHtml(port ? `${port.code} · ${port.name}` : event.destinationPortRaw || "未填写")}</span>
          </div>
          ${
            event.startTime && event.endTime
              ? `<div class="time-range">${icon("clock", 13)} ${formatFullDateTime(event.startTime)} — ${formatFullDateTime(event.endTime)}</div>`
              : ""
          }
          <div class="timeline-source">${icon("file", 12)} ${escapeHtml(event.sourceName)}</div>
        </div>
      </div>
    `;
  }

  private openModal(kind: Exclude<ModalKind, null>): void {
    this.modal = kind;
    this.renderModal();
  }

  private closeModal(): void {
    this.modal = null;
    document.getElementById("modal-root")!.innerHTML = "";
    this.syncBodyLock();
  }

  private renderModal(): void {
    const root = document.getElementById("modal-root");
    if (!root) return;
    if (!this.modal) {
      root.innerHTML = "";
      this.syncBodyLock();
      return;
    }
    const content =
      this.modal === "import"
        ? this.renderImportModal()
        : this.modal === "rules"
          ? this.renderRulesModal()
          : this.modal === "audit"
            ? this.renderAuditModal()
            : this.renderBatchModal();
    root.innerHTML = `
      <div class="modal-backdrop" data-action="close-modal"></div>
      <div class="modal ${this.modal === "import" ? "modal-wide" : ""}" role="dialog" aria-modal="true">
        ${content}
      </div>
    `;
    this.syncBodyLock();
  }

  private renderImportModal(): string {
    const typeCards = [
      {
        icon: "file" as const,
        title: "CSV 事件表",
        text: "首行为表头，支持中文或英文字段名，逗号分隔。",
      },
      {
        icon: "database" as const,
        title: "NDJSON 事件流",
        text: "每行一个 JSON 对象，可与 CSV 混合导入。",
      },
    ];
    return `
      <header class="modal-header">
        <div class="modal-title">
          <span class="modal-icon">${icon("upload", 20)}</span>
          <div><small>LOCAL INGESTION</small><h2>导入提运单事件</h2></div>
        </div>
        ${closeIconButton("close-modal")}
      </header>
      <div class="modal-body">
        <div class="drop-zone" data-drop-zone>
          <div class="drop-graphic"><span>${icon("filePlus", 27)}</span></div>
          <strong>拖入 CSV 或 NDJSON 文件</strong>
          <p>多个文件会按运单号自动合并。原始文件不会上传。</p>
          <button class="button button-dark" data-action="trigger-file">${icon("file", 16)} 选择本地文件</button>
          <input id="file-input" type="file" accept=".csv,.ndjson,.jsonl,text/csv,application/x-ndjson" multiple hidden />
          <span class="drop-privacy">${icon("shield", 14)} 仅在当前浏览器解析</span>
        </div>
        ${
          this.importMessage
            ? `<div class="import-success">${icon("check", 18)}<div><strong>${escapeHtml(this.importMessage)}</strong><span>已重新合并事件并刷新异常清单。</span></div></div>`
            : ""
        }
        ${
          this.importWarnings.length
            ? `<div class="warning-box">
                <div class="warning-title">${icon("alert", 17)} ${this.importWarnings.length} 行未导入</div>
                ${this.importWarnings
                  .slice(0, 6)
                  .map(
                    (warning) =>
                      `<p><code>${escapeHtml(warning.source)}:${warning.row}</code> ${escapeHtml(warning.message)}</p>`,
                  )
                  .join("")}
                ${this.importWarnings.length > 6 ? `<small>其余 ${this.importWarnings.length - 6} 条已省略</small>` : ""}
              </div>`
            : ""
        }
        <div class="import-types">
          ${typeCards
            .map(
              (card) => `
              <div class="import-type-card">
                <span>${icon(card.icon, 19)}</span>
                <div><strong>${card.title}</strong><p>${card.text}</p></div>
              </div>`,
            )
            .join("")}
        </div>
        <div class="column-hint">
          <strong>推荐字段</strong>
          <code>waybillNo</code><code>eventTime</code><code>status</code><code>weight</code><code>weightUnit</code><code>destinationPort</code>
          <span>可选：startTime / endTime</span>
        </div>
        <div class="modal-utility">
          <button class="text-button" data-action="load-sample">${icon("refresh", 14)} 重置为演示数据</button>
          <button class="text-button danger" data-action="clear-data">${icon("trash", 14)} 清空本地数据</button>
        </div>
      </div>
      <footer class="modal-footer">
        <span>${icon("shield", 14)} 解析与合并均在浏览器本地完成</span>
        <button class="button button-quiet" data-action="close-modal">完成</button>
      </footer>
    `;
  }

  private renderRulesModal(): string {
    return `
      <header class="modal-header">
        <div class="modal-title">
          <span class="modal-icon">${icon("book", 20)}</span>
          <div><small>LOCAL RULEBOOK</small><h2>规则与港口主数据</h2></div>
        </div>
        ${closeIconButton("close-modal")}
      </header>
      <div class="modal-body rules-body">
        <p class="modal-lead">每条修复都会在导出清单中写入本地规则编号，确保修复可追溯、可复核。</p>
        <div class="rule-list">
          ${Object.values(RULES)
            .map(
              (rule) => `
              <div class="rule-row">
                <span class="rule-icon" style="--issue-color:${ISSUE_META[rule.type].color};--issue-bg:${ISSUE_META[rule.type].surface}">${ISSUE_META[rule.type].icon}</span>
                <div><strong>${escapeHtml(rule.name)}</strong><p>${escapeHtml(rule.description)}</p></div>
                <code>${escapeHtml(rule.id)}</code>
              </div>`,
            )
            .join("")}
        </div>
        <div class="master-data">
          <div class="master-head"><strong>本地港口主数据</strong><span>${PORT_MASTER.length} 个常用港口</span></div>
          <div class="master-grid">
            ${PORT_MASTER.map(
              (port) => `<span><code>${port.code}</code>${escapeHtml(port.name)}<small>${escapeHtml(port.country)}</small></span>`,
            ).join("")}
          </div>
        </div>
      </div>
      <footer class="modal-footer">
        <span>规则版本 LOCAL-2026.11 · 全部为确定性本地规则</span>
        <button class="button button-quiet" data-action="close-modal">关闭</button>
      </footer>
    `;
  }

  private renderAuditModal(): string {
    const logs = [...this.state.logs].sort((left, right) =>
      right.repairedAt.localeCompare(left.repairedAt),
    );
    return `
      <header class="modal-header">
        <div class="modal-title">
          <span class="modal-icon">${icon("list", 20)}</span>
          <div><small>LOCAL AUDIT TRAIL</small><h2>修复审计记录</h2></div>
        </div>
        ${closeIconButton("close-modal")}
      </header>
      <div class="modal-body">
        <div class="audit-summary">
          <div><span>修复字段</span><strong>${logs.length}</strong></div>
          <div><span>涉及运单</span><strong>${new Set(logs.map((log) => log.waybillNo)).size}</strong></div>
          <div><span>处置人</span><strong>${escapeHtml(this.state.operator || "未署名")}</strong></div>
        </div>
        ${
          logs.length
            ? `<div class="audit-list">
                ${logs
                  .map(
                    (log) => `
                    <article class="audit-row">
                      <div class="audit-time"><strong>${formatDateTime(log.repairedAt)}</strong><code>${escapeHtml(log.ruleId)}</code></div>
                      <div class="audit-main">
                        <div><b>${escapeHtml(log.waybillNo)}</b><span>${ISSUE_META[log.issueType].label} · ${escapeHtml(log.fieldLabel)}</span></div>
                        <p><del>${escapeHtml(formatFieldValue(log.field, log.before))}</del>${icon("arrow", 13)}<ins>${escapeHtml(formatFieldValue(log.field, log.after))}</ins></p>
                      </div>
                      <span class="audit-operator">${escapeHtml(log.operator)}</span>
                    </article>`,
                  )
                  .join("")}
              </div>`
            : `<div class="empty-state compact">
                <div class="empty-mark">${icon("list", 26)}</div>
                <h3>还没有修复记录</h3>
                <p>执行批量或逐单修复后，前后值与本地规则编号会记录在此。</p>
              </div>`
        }
      </div>
      <footer class="modal-footer">
        <span>${icon("shield", 14)} 审计记录存储在 localStorage</span>
        <div class="footer-actions">
          <button class="button button-quiet" data-action="close-modal">关闭</button>
          <button class="button button-primary" data-action="export" ${logs.length ? "" : "disabled"}>${icon("download", 16)} 导出修复清单</button>
        </div>
      </footer>
    `;
  }

  private renderBatchModal(): string {
    const visible = filterWaybills(this.state.waybills, this.filters);
    const hidden = this.state.waybills.length - visible.length;
    const eligible = visible.filter((waybill) => autoFixableCount(waybill) > 0);
    const issueCount = eligible.reduce((sum, waybill) => sum + autoFixableCount(waybill), 0);
    const filtered = isFilterActive(this.filters);
    return `
      <header class="modal-header">
        <div class="modal-title">
          <span class="modal-icon amber">${icon("spark", 20)}</span>
          <div><small>BATCH REPAIR PREVIEW</small><h2>确认批量修复</h2></div>
        </div>
        ${closeIconButton("close-modal")}
      </header>
      <div class="modal-body">
        <div class="scope-lock-card">
          <span>${icon("shield", 22)}</span>
          <div>
            <strong>${filtered ? "作用域已锁定为当前筛选结果" : "作用域为全部可见运单"}</strong>
            <p>${filtered ? `只会修改这 ${visible.length} 单；另有 ${hidden} 单因未显示而保持不变。` : `将检查全部 ${visible.length} 单，不涉及任何被隐藏的数据。`}</p>
          </div>
        </div>
        <div class="batch-stats">
          <div><span>目标运单</span><strong>${eligible.length}</strong><small>张</small></div>
          <div><span>可修复项</span><strong>${issueCount}</strong><small>项</small></div>
          <div><span>未显示运单</span><strong>${hidden}</strong><small>张</small></div>
        </div>
        ${
          eligible.length
            ? `<div class="batch-preview-list">
                <div class="preview-head"><strong>将处理的运单</strong><span>仅列出可自动修复项</span></div>
                ${eligible
                  .slice(0, 6)
                  .map(
                    (waybill) => `
                    <div class="preview-row">
                      <span><b>${escapeHtml(waybill.waybillNo)}</b><small>${escapeHtml(portLabel(waybill.primaryPort))}</small></span>
                      <span>${waybill.issues
                        .filter((issue) => issue.status === "open" && issue.autoFixable)
                        .map(
                          (issue) =>
                            `<i style="--issue-color:${ISSUE_META[issue.type].color}">${ISSUE_META[issue.type].short}</i>`,
                        )
                        .join("")}</span>
                      <code>${autoFixableCount(waybill)} 项</code>
                    </div>`,
                  )
                  .join("")}
                ${eligible.length > 6 ? `<small class="more-note">另有 ${eligible.length - 6} 张运单将一并处理</small>` : ""}
              </div>`
            : `<div class="clear-banner">${icon("check", 21)}<div><strong>当前范围内没有可自动修复项</strong><p>仍可进入逐单审核处理需人工核对的异常。</p></div></div>`
        }
        <p class="audit-note">${icon("list", 14)} 每一步字段变更都会记录修复前值、修复后值、处置人和本地规则编号。</p>
      </div>
      <footer class="modal-footer">
        <span>处置人：<strong>${escapeHtml(this.state.operator || "未署名操作员")}</strong></span>
        <div class="footer-actions">
          <button class="button button-quiet" data-action="close-modal">取消</button>
          <button class="button button-primary" data-action="confirm-batch" ${eligible.length ? "" : "disabled"}>
            ${icon("check", 16)} 确认修复 ${eligible.length} 单
          </button>
        </div>
      </footer>
    `;
  }

  private async importFiles(files?: FileList | null): Promise<void> {
    if (!files?.length) return;
    const parsedInputs: ParsedInput[] = [];
    const warnings: ImportWarning[] = [];
    for (const file of Array.from(files)) {
      if (!/\.(csv|ndjson|jsonl)$/i.test(file.name)) {
        warnings.push({ source: file.name, row: 0, message: "仅支持 .csv、.ndjson 或 .jsonl 文件" });
        continue;
      }
      const text = await file.text();
      const parsed = parseInput(text, file.name);
      parsedInputs.push(parsed);
      warnings.push(...parsed.warnings);
    }

    const newEvents = parsedInputs.flatMap((parsed) => parsed.events);
    this.importWarnings = warnings;
    if (!newEvents.length) {
      this.importMessage = "未导入有效事件";
      if (this.modal !== "import") this.openModal("import");
      else this.renderModal();
      this.showToast("没有读到有效事件，请检查字段与格式", "warn");
      return;
    }
    const existingEvents = this.state.waybills.flatMap((waybill) => waybill.events);
    this.state.waybills = analyzeWaybills(
      [...existingEvents, ...newEvents],
      this.state.waybills,
    );
    this.state.lastImportedAt = new Date().toISOString();
    this.importMessage = `已导入 ${parsedInputs.length} 个文件，新增 ${newEvents.length} 条事件`;
    saveState(this.state);
    if (this.modal !== "import") this.openModal("import");
    else this.render();
    this.showToast(`导入完成：${newEvents.length} 条事件已按运单合并`);
  }

  private loadSample(): void {
    const seeded = seedState();
    this.state = {
      ...seeded,
      operator: this.state.operator || DEFAULT_OPERATOR,
    };
    this.filters = { ...DEFAULT_FILTERS };
    this.drawerWaybillNo = null;
    this.importWarnings = [];
    this.importMessage = "演示数据已重置并重新完成异常分析";
    saveState(this.state);
    this.render();
    this.showToast("演示数据已载入");
  }

  private clearData(): void {
    if (!window.confirm("确定清空当前浏览器中的全部运单、修复记录和审核状态吗？")) return;
    this.state = {
      waybills: [],
      logs: [],
      operator: this.state.operator,
      lastImportedAt: null,
    };
    this.filters = { ...DEFAULT_FILTERS };
    this.drawerWaybillNo = null;
    this.importWarnings = [];
    this.importMessage = "本地数据已清空";
    saveState(this.state);
    this.render();
    this.showToast("本地数据已清空", "info");
  }

  private executeBatchRepair(): void {
    const visible = filterWaybills(this.state.waybills, this.filters);
    const visibleNos = new Set(visible.map((waybill) => waybill.waybillNo));
    const result = repairVisibleWaybills(this.state.waybills, visibleNos, this.state.operator);
    if (!result.repairedWaybills) {
      this.closeModal();
      this.showToast("当前范围内没有可自动修复项", "warn");
      return;
    }
    this.state.waybills = result.waybills;
    this.state.logs = [...this.state.logs, ...result.logs];
    saveState(this.state);
    this.closeModal();
    this.render();
    const scope = isFilterActive(this.filters) ? "当前筛选范围" : "全部运单";
    this.showToast(
      `已修复 ${result.repairedWaybills} 单 / ${result.logs.length} 个字段（${scope}）`,
    );
  }

  private applySingleIssue(waybillNo: string, issueId: string): void {
    const waybill = this.state.waybills.find((item) => item.waybillNo === waybillNo);
    if (!waybill) return;
    try {
      const result = applyIssue(waybill, issueId, "single", this.state.operator);
      this.state.waybills = this.state.waybills.map((item) =>
        item.waybillNo === waybillNo ? result.waybill : item,
      );
      this.state.logs = [...this.state.logs, ...result.logs];
      saveState(this.state);
      this.render();
      this.showToast(`已应用规则，生成 ${result.logs.length} 条字段修复记录`);
    } catch (error) {
      this.showToast(error instanceof Error ? error.message : "修复失败", "warn");
    }
  }

  private markWaybillReviewed(waybillNo: string): void {
    this.state.waybills = this.state.waybills.map((waybill) =>
      waybill.waybillNo === waybillNo ? markReviewed(waybill) : waybill,
    );
    saveState(this.state);
    this.render();
    this.showToast(`${waybillNo} 已完成审核`);
  }

  private exportRepairs(): void {
    const visible = filterWaybills(this.state.waybills, this.filters);
    const visibleNos = new Set(visible.map((waybill) => waybill.waybillNo));
    const scopedLogs = filterLogsForWaybills(this.state.logs, visibleNos).sort((left, right) =>
      left.repairedAt.localeCompare(right.repairedAt),
    );
    if (!scopedLogs.length) {
      this.showToast("当前范围内还没有可导出的修复记录", "warn");
      return;
    }
    const csv = `\uFEFF${buildRepairCsv(scopedLogs, this.state.waybills)}`;
    const stamp = new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/[-:T]/g, "")
      .slice(0, 12);
    const portHint = this.filters.port !== "ALL" ? `_${this.filters.port}` : "";
    this.downloadFile(`CargoLens_修复清单${portHint}_${stamp}.csv`, csv);
    this.showToast(
      `已导出 ${scopedLogs.length} 条记录 · ${isFilterActive(this.filters) ? "当前筛选范围" : "全部运单"}`,
    );
  }

  private downloadFile(fileName: string, content: string): void {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  private showToast(message: string, type: "success" | "warn" | "info" = "success"): void {
    const root = document.getElementById("toast-root");
    if (!root) return;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    const iconName = type === "warn" ? "alert" : type === "info" ? "clock" : "check";
    root.innerHTML = `
      <div class="toast toast-${type}">
        <span>${icon(iconName, 18)}</span>
        <p>${escapeHtml(message)}</p>
        <button data-dismiss-toast aria-label="关闭提示">${icon("close", 15)}</button>
      </div>
    `;
    root.querySelector("[data-dismiss-toast]")?.addEventListener("click", () => {
      root.innerHTML = "";
    });
    this.toastTimer = window.setTimeout(() => {
      if (root) root.innerHTML = "";
    }, 4200);
  }

  private syncBodyLock(): void {
    document.body.classList.toggle("is-locked", Boolean(this.modal || this.drawerWaybillNo));
  }
}
