import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { repeat } from 'lit/directives/repeat.js';
import { formatBytes, FILE_KIND_LABELS } from '../file-types.js';
import { icons } from '../icons.js';
import { createReport, downloadReport } from '../report.js';
import { parseCatalogRules, RuleParseError } from '../rule-parser.js';
import { scanDirectoryHandle, scanFileList, type ScanOutcome } from '../scanner.js';
import { buildArchiveTree } from '../tree.js';
import {
  DEFAULT_RULES,
  type ArchiveFile,
  type CatalogReport,
  type CatalogRules,
  type CheckId,
  type FileKind,
  type Finding,
  type ScanProgress,
  type TreeNode,
} from '../types.js';
import { validateArchive } from '../validation.js';

type ScanStatus = 'idle' | 'scanning' | 'ready' | 'cancelled' | 'error';
type NoticeKind = 'info' | 'success' | 'error';

interface Notice {
  kind: NoticeKind;
  message: string;
}

const ACTIVE_CHECKS: [CheckId, string][] = [
  ['missing-pages', '缺页'],
  ['naming-conflict', '命名冲突'],
  ['empty-directory', '空目录'],
  ['duplicate-content', '重复内容'],
];

const CHECK_NAMES: Record<CheckId, string> = {
  'missing-pages': '缺页检查',
  'naming-conflict': '命名冲突',
  'empty-directory': '空目录',
  'duplicate-content': '重复内容',
  'rule-error': '规则错误',
};

export class ArchiveCataloger extends LitElement {
  @state() private status: ScanStatus = 'idle';
  @state() private archiveLabel = '';
  @state() private files: ArchiveFile[] = [];
  @state() private tree: TreeNode | null = null;
  @state() private rules: CatalogRules = DEFAULT_RULES;
  @state() private ruleFileName = '内置示例规则';
  @state() private ruleError = '';
  @state() private report: CatalogReport | null = null;
  @state() private progress: ScanProgress | null = null;
  @state() private notice: Notice | null = null;
  @state() private activeTab: 'files' | 'issues' = 'files';
  @state() private query = '';
  @state() private kindFilter: FileKind | 'all' = 'all';
  @state() private duplicatesOnly = false;
  @state() private scopePath = '';
  @state() private expandedPaths = new Set<string>();
  @state() private page = 1;
  @state() private pageSize = 50;
  @state() private issueFilter: CheckId | 'all' = 'all';
  @state() private issueQuery = '';
  @state() private dragging = false;
  @state() private copiedPath = '';

  private selectedDirectory: FileSystemDirectoryHandle | null = null;
  private selectedFiles: File[] | null = null;
  private abortController: AbortController | null = null;
  private scanGeneration = 0;
  private progressFrame = 0;
  private pendingProgress: ScanProgress | null = null;
  private noticeTimer = 0;
  private lastOutcome: ScanOutcome | null = null;
  private startedAt = '';
  private completedAt = '';

  createRenderRoot(): this {
    return this;
  }

  disconnectedCallback(): void {
    this.abortController?.abort();
    this.clearProgress();
    window.clearTimeout(this.noticeTimer);
    super.disconnectedCallback();
  }

  private showNotice(message: string, kind: NoticeKind = 'info'): void {
    this.notice = { message, kind };
    window.clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => {
      this.notice = null;
    }, 5200);
  }

  private queueProgress(progress: ScanProgress): void {
    this.pendingProgress = progress;
    if (this.progressFrame) return;
    this.progressFrame = requestAnimationFrame(() => {
      this.progressFrame = 0;
      if (this.pendingProgress) this.progress = this.pendingProgress;
    });
  }

  private clearProgress(): void {
    if (this.progressFrame) cancelAnimationFrame(this.progressFrame);
    this.progressFrame = 0;
    this.pendingProgress = null;
    this.progress = null;
  }

  private async pickDirectory(): Promise<void> {
    if (this.status === 'scanning') return;
    if (window.showDirectoryPicker) {
      try {
        const handle = await window.showDirectoryPicker({ id: 'archive-root', mode: 'read' });
        this.selectedDirectory = handle;
        this.selectedFiles = null;
        this.archiveLabel = handle.name;
        await this.startScan();
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        this.showNotice(error instanceof Error ? error.message : '无法打开目录。', 'error');
      }
      return;
    }
    this.openDirectoryFallback();
  }

  private openDirectoryFallback(): void {
    this.renderRoot.querySelector<HTMLInputElement>('#directory-input')?.click();
  }

  private async handleFallbackDirectory(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    const relative = (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath;
    this.selectedDirectory = null;
    this.selectedFiles = files;
    this.archiveLabel = relative?.split('/')[0] ?? '所选档案';
    await this.startScan();
  }

  private async handleDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dragging = false;
    if (this.status === 'scanning') return;
    const item = event.dataTransfer?.items[0];
    if (item?.getAsFileSystemHandle) {
      try {
        const handle = await item.getAsFileSystemHandle();
        if (handle?.kind === 'directory') {
          this.selectedDirectory = handle as FileSystemDirectoryHandle;
          this.selectedFiles = null;
          this.archiveLabel = handle.name;
          await this.startScan();
          return;
        }
      } catch {
        this.showNotice('无法读取拖入的目录，请使用“选择目录”按钮。', 'error');
        return;
      }
    }
    this.showNotice('请拖入一个文件夹，或点击“选择目录”。', 'error');
  }

  private async startScan(): Promise<void> {
    if (this.status === 'scanning') return;
    if (!this.selectedDirectory && !this.selectedFiles?.length) return;
    const generation = ++this.scanGeneration;
    this.abortController?.abort();
    const controller = new AbortController();
    this.abortController = controller;
    this.status = 'scanning';
    this.files = [];
    this.tree = null;
    this.report = null;
    this.lastOutcome = null;
    this.progress = {
      phase: 'walking',
      discovered: 0,
      hashed: 0,
      totalBytes: 0,
      currentPath: '',
    };
    this.page = 1;
    this.scopePath = '';
    this.query = '';
    this.issueFilter = 'all';
    this.issueQuery = '';
    this.startedAt = new Date().toISOString();

    try {
      const options = {
        signal: controller.signal,
        onProgress: (progress: ScanProgress) => {
          if (generation === this.scanGeneration) this.queueProgress(progress);
        },
        onFiles: (batch: ArchiveFile[]) => {
          if (generation === this.scanGeneration) this.files = [...this.files, ...batch];
        },
      };
      const outcome = this.selectedDirectory
        ? await scanDirectoryHandle(this.selectedDirectory, options)
        : await scanFileList(this.selectedFiles ?? [], options);
      if (generation !== this.scanGeneration) return;
      this.completedAt = new Date().toISOString();
      this.files = outcome.files;
      this.archiveLabel = outcome.archiveName;
      this.lastOutcome = { ...outcome, files: outcome.files };
      this.tree = buildArchiveTree(outcome.archiveName, outcome.files, outcome.directories);
      const initialExpanded = new Set<string>(['']);
      for (const directory of outcome.directories) {
        if (directory.depth <= 1) initialExpanded.add(directory.path);
      }
      this.expandedPaths = initialExpanded;
      const generatedReport = this.rebuildReport(outcome);
      this.status = 'ready';
      this.activeTab = generatedReport?.findings.length ? 'issues' : 'files';
      this.clearProgress();
      this.showNotice(
        `编目完成：${outcome.files.length.toLocaleString('zh-CN')} 个文件，${generatedReport?.findings.length ?? 0} 项问题。`,
        'success',
      );
    } catch (error) {
      if (generation !== this.scanGeneration) return;
      if (error instanceof DOMException && error.name === 'AbortError') {
        this.status = 'cancelled';
        this.clearProgress();
        this.showNotice('扫描已取消，已保留此前完成的目录信息。', 'info');
      } else {
        this.status = 'error';
        this.clearProgress();
        this.showNotice(error instanceof Error ? error.message : '扫描失败。', 'error');
      }
    }
  }

  private cancelScan(): void {
    this.abortController?.abort();
    this.scanGeneration += 1;
    this.status = 'cancelled';
    this.clearProgress();
    this.showNotice('扫描已取消。', 'info');
  }

  private rebuildReport(outcome = this.lastOutcome): CatalogReport | null {
    if (!outcome) return null;
    const validation = validateArchive(outcome.files, outcome.directories, this.rules, {
      emptyDirectoryDetection: outcome.emptyDirectoryDetection,
    });
    const report = createReport({
      archiveName: outcome.archiveName,
      files: outcome.files,
      directories: outcome.directories,
      tree: this.tree ?? buildArchiveTree(outcome.archiveName, outcome.files, outcome.directories),
      startedAt: this.startedAt,
      completedAt: this.completedAt,
      durationMs: outcome.durationMs,
      rules: this.rules,
      validation,
      limitations: outcome.limitations,
      emptyDirectoryDetection: outcome.emptyDirectoryDetection,
    });
    this.report = report;
    return report;
  }

  private async handleRulesFile(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const rules = parseCatalogRules(parsed);
      this.rules = rules;
      this.ruleFileName = file.name;
      this.ruleError = '';
      this.rebuildReport();
      this.showNotice('本地规则已加载并重新校验。', 'success');
    } catch (error) {
      this.ruleError = error instanceof RuleParseError || error instanceof SyntaxError
        ? error.message
        : `规则读取失败：${String(error)}`;
      this.showNotice('规则文件无效，当前规则保持不变。', 'error');
    }
  }

  private restoreSampleRules(): void {
    this.rules = structuredClone(DEFAULT_RULES);
    this.ruleFileName = '内置示例规则';
    this.ruleError = '';
    this.rebuildReport();
    this.showNotice('已恢复内置示例规则。', 'info');
  }

  private get enabledRuleCount(): number {
    const checks = this.rules.checks;
    return [
      checks.missingPages?.enabled,
      checks.namingConflicts?.enabled,
      checks.emptyDirectories?.enabled,
      checks.duplicates?.enabled,
    ].filter(Boolean).length;
  }

  private get duplicatePaths(): Set<string> {
    const paths = new Set<string>();
    for (const finding of this.report?.findings ?? []) {
      if (finding.check === 'duplicate-content') {
        for (const path of finding.paths) paths.add(path);
      }
    }
    return paths;
  }

  private get filteredFiles(): ArchiveFile[] {
    const query = this.query.trim().toLocaleLowerCase('zh-CN');
    const duplicates = this.duplicatesOnly ? this.duplicatePaths : null;
    return this.files.filter((file) => {
      if (this.scopePath && file.path !== this.scopePath
        && !file.path.startsWith(`${this.scopePath}/`)) return false;
      if (this.kindFilter !== 'all' && file.kind !== this.kindFilter) return false;
      if (duplicates && !duplicates.has(file.path)) return false;
      if (!query) return true;
      return file.path.toLocaleLowerCase('zh-CN').includes(query)
        || file.sha256.includes(query)
        || file.extension.includes(query)
        || file.mimeType.toLocaleLowerCase('zh-CN').includes(query);
    });
  }

  private get filteredFindings(): Finding[] {
    const query = this.issueQuery.trim().toLocaleLowerCase('zh-CN');
    return (this.report?.findings ?? []).filter((finding) => {
      if (this.issueFilter !== 'all' && finding.check !== this.issueFilter) return false;
      if (!query) return true;
      return finding.title.toLocaleLowerCase('zh-CN').includes(query)
        || finding.message.toLocaleLowerCase('zh-CN').includes(query)
        || finding.paths.some((path) => path.toLocaleLowerCase('zh-CN').includes(query));
    });
  }

  private countFindings(check: CheckId): number {
    return this.report?.findings.filter((finding) => finding.check === check).length ?? 0;
  }

  private toggleDirectory(path: string): void {
    const next = new Set(this.expandedPaths);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    this.expandedPaths = next;
  }

  private selectScope(path: string): void {
    this.scopePath = this.scopePath === path ? '' : path;
    this.activeTab = 'files';
    this.page = 1;
    const next = new Set(this.expandedPaths);
    let cursor = path;
    while (cursor) {
      next.add(cursor);
      const index = cursor.lastIndexOf('/');
      cursor = index < 0 ? '' : cursor.slice(0, index);
    }
    next.add('');
    this.expandedPaths = next;
  }

  private setKindFilter(event: Event): void {
    this.kindFilter = (event.currentTarget as HTMLSelectElement).value as FileKind | 'all';
    this.page = 1;
  }

  private async copyHash(file: ArchiveFile): Promise<void> {
    if (!file.sha256) return;
    try {
      await navigator.clipboard.writeText(file.sha256);
      this.copiedPath = file.path;
      window.setTimeout(() => {
        if (this.copiedPath === file.path) this.copiedPath = '';
      }, 1600);
    } catch {
      this.showNotice('浏览器拒绝访问剪贴板，请手动选择摘要复制。', 'error');
    }
  }

  private phaseText(progress: ScanProgress): string {
    if (progress.phase === 'walking') return '正在枚举目录和文件';
    if (progress.phase === 'hashing') return '正在计算 SHA-256';
    if (progress.phase === 'validating') return '正在执行规则校验';
    return '处理完成';
  }

  private renderHeader(): TemplateResult {
    return html`
      <header class="topbar">
        <div class="brand">
          <span class="brand-mark">${icons.archive(20)}</span>
          <div><strong>档案包编目器</strong><span>ARCHIVE CATALOGER</span></div>
        </div>
        <div class="local-badge">${icons.shield(16)} 仅在本机浏览器运行</div>
      </header>
    `;
  }

  private renderHero(): TemplateResult {
    return html`
      <section class="hero ${classMap({ compact: this.status !== 'idle' })}">
        <div class="hero-copy">
          <div class="eyebrow">LOCAL ARCHIVE INSPECTION</div>
          <h1>把一份档案目录，<br><em>整理成可核验的编目报告。</em></h1>
          <p>文件树、大小、类型与 SHA-256 全部在浏览器内生成。目录和内容不会上传，也不会连接任何账号、云存储或模型服务。</p>
          <div class="privacy-points">
            <span>${icons.check(14)} 无后端</span>
            <span>${icons.check(14)} 无网络请求</span>
            <span>${icons.check(14)} 本地导出</span>
          </div>
        </div>
        <div
          class="dropzone ${classMap({ dragging: this.dragging })}"
          @dragover=${(event: DragEvent) => {
            event.preventDefault();
            this.dragging = true;
          }}
          @dragleave=${() => { this.dragging = false; }}
          @drop=${this.handleDrop}
        >
          <span class="drop-icon">${icons.folderOpen(30)}</span>
          <strong>${this.archiveLabel || '选择一个档案目录'}</strong>
          <p>${this.archiveLabel ? '可重新选择或扫描此目录' : '支持上千个文件；也可将文件夹拖到这里'}</p>
          <button
            type="button"
            class="button primary"
            ?disabled=${this.status === 'scanning'}
            @click=${this.pickDirectory}
          >${this.status === 'scanning' ? '扫描进行中…' : '选择本地目录'}</button>
          <span class="drop-hint">Chrome / Edge 支持直接读取空目录</span>
          <input
            id="directory-input"
            class="visually-hidden"
            type="file"
            webkitdirectory
            multiple
            @change=${this.handleFallbackDirectory}
          >
        </div>
      </section>
    `;
  }

  private renderSetup(): TemplateResult {
    return html`
      <section class="setup-grid">
        <article class="setup-card">
          <div class="setup-icon">${icons.archive(20)}</div>
          <div class="setup-body">
            <span class="field-label">当前档案包</span>
            <strong>${this.archiveLabel || '尚未选择目录'}</strong>
            <span>${this.files.length
              ? `${this.files.length.toLocaleString('zh-CN')} 个文件已编目`
              : '选择后会立即生成文件树和摘要'}</span>
          </div>
          ${this.status === 'ready' ? html`
            <button type="button" class="button quiet" @click=${this.startScan}>重新扫描</button>
          ` : nothing}
        </article>
        <article class="setup-card rules-card">
          <div class="setup-icon">${icons.shield(20)}</div>
          <div class="setup-body">
            <span class="field-label">校验规则文件</span>
            <strong>${this.ruleFileName}</strong>
            <span>${this.enabledRuleCount} 项检查已启用${this.rules.name ? ` · ${this.rules.name}` : ''}</span>
            ${this.ruleError ? html`<span class="inline-error">${this.ruleError}</span>` : nothing}
          </div>
          <div class="rule-actions">
            <label class="button quiet">
              ${icons.upload(15)} 加载 JSON
              <input
                class="visually-hidden"
                type="file"
                accept=".json,application/json"
                @change=${this.handleRulesFile}
              >
            </label>
            <a class="text-link" href="./sample-rules.json" download>规则模板</a>
            <button type="button" class="text-link" @click=${this.restoreSampleRules}>恢复示例</button>
          </div>
        </article>
      </section>
    `;
  }

  private renderProgress(): TemplateResult {
    const progress = this.progress;
    if (!progress) return html``;
    const ratio = progress.phase === 'walking'
      ? 0.08
      : progress.discovered
        ? progress.hashed / progress.discovered
        : 0;
    return html`
      <section class="progress-panel" aria-live="polite">
        <div class="progress-head">
          <div>
            <span class="live-dot"></span>
            <strong>${this.phaseText(progress)}</strong>
            <span class="progress-count">
              ${progress.phase === 'hashing'
                ? `${progress.hashed.toLocaleString('zh-CN')} / ${progress.discovered.toLocaleString('zh-CN')}`
                : `${progress.discovered.toLocaleString('zh-CN')} 个文件`}
            </span>
          </div>
          <button type="button" class="button quiet small" @click=${this.cancelScan}>
            ${icons.x(14)} 取消
          </button>
        </div>
        <div class="progress-track ${classMap({ indeterminate: progress.phase === 'walking' })}">
          <span style="width:${Math.max(3, ratio * 100).toFixed(1)}%"></span>
        </div>
        <div class="progress-path">
          <span>${progress.currentPath || '正在读取目录结构…'}</span>
          <span>${formatBytes(progress.totalBytes)} 已发现</span>
        </div>
        <p class="progress-note">即使某个文件或规则失败，当前批次仍会继续处理并记录到报告中。</p>
      </section>
    `;
  }

  private renderStats(): TemplateResult | typeof nothing {
    if (!this.report) return nothing;
    const summary = this.report.summary;
    return html`
      <section class="stats">
        <div class="stat"><span>文件</span><strong>${summary.fileCount.toLocaleString('zh-CN')}</strong></div>
        <div class="stat"><span>目录</span><strong>${summary.directoryCount.toLocaleString('zh-CN')}</strong></div>
        <div class="stat"><span>总大小</span><strong>${formatBytes(summary.totalBytes)}</strong></div>
        <div class="stat ${summary.totalFindings ? 'has-issues' : ''}">
          <span>校验问题</span><strong>${summary.totalFindings}</strong>
        </div>
        <div class="stat"><span>重复内容</span><strong>${summary.duplicateGroups} 组</strong></div>
      </section>
    `;
  }

  private renderResultsHeader(): TemplateResult {
    if (!this.report) return html``;
    return html`
      <div class="results-heading">
        <div>
          <div class="eyebrow">CATALOG RESULT</div>
          <h2>${this.archiveLabel}</h2>
          <p>规则「${this.rules.name || '未命名规则'}」 · ${this.report.checks
            .filter((check) => check.state === 'passed').length} 项通过 · ${this.report.checks
            .filter((check) => check.state === 'failed' || check.state === 'error').length} 项需关注</p>
        </div>
        <div class="export-actions">
          <button type="button" class="button secondary" @click=${() => downloadReport(this.report!, 'json')}>
            ${icons.download(16)} 导出 JSON
          </button>
          <button type="button" class="button primary" @click=${() => downloadReport(this.report!, 'html')}>
            ${icons.download(16)} 导出可读报告
          </button>
        </div>
      </div>
    `;
  }

  private renderTabs(): TemplateResult {
    const issueCount = this.report?.findings.length ?? 0;
    return html`
      <div class="tabbar">
        <div class="tabs" role="tablist" aria-label="结果视图">
          <button
            type="button"
            role="tab"
            class=${classMap({ active: this.activeTab === 'files' })}
            aria-selected=${this.activeTab === 'files'}
            @click=${() => { this.activeTab = 'files'; }}
          >文件清单 <span>${this.files.length.toLocaleString('zh-CN')}</span></button>
          <button
            type="button"
            role="tab"
            class=${classMap({ active: this.activeTab === 'issues' })}
            aria-selected=${this.activeTab === 'issues'}
            @click=${() => { this.activeTab = 'issues'; }}
          >校验报告 <span class=${classMap({ alert: issueCount > 0 })}>${issueCount}</span></button>
        </div>
        <span class="tab-hint">${this.report?.durationMs
          ? `耗时 ${(this.report.durationMs / 1000).toFixed(1)} 秒`
          : ''}</span>
      </div>
    `;
  }

  private renderCheckStrip(): TemplateResult {
    return html`
      <div class="check-strip">
        ${ACTIVE_CHECKS.map(([id, label]) => {
          const status = this.report?.checks.find((check) => check.id === id);
          const count = this.countFindings(id);
          return html`
            <button
              type="button"
              class="check-card ${classMap({
                selected: this.issueFilter === id,
                failed: count > 0,
                error: status?.state === 'error',
              })}"
              @click=${() => {
                this.activeTab = 'issues';
                this.issueFilter = this.issueFilter === id ? 'all' : id;
              }}
            >
              <span class="check-state">
                ${status?.state === 'passed' ? icons.check(15) : status?.state === 'skipped' ? '—' : icons.alert(15)}
              </span>
              <span><strong>${label}</strong><small>${status?.state === 'skipped' ? '未执行' : count ? `${count} 项问题` : '通过'}</small></span>
              <b>${count}</b>
            </button>
          `;
        })}
      </div>
    `;
  }

  private renderTreeNode(node: TreeNode, depth: number): TemplateResult {
    const isDirectory = node.kind === 'directory';
    const expanded = this.expandedPaths.has(node.path);
    const selected = this.scopePath === node.path;
    return html`
      <div class="tree-node" role="treeitem" aria-expanded=${isDirectory ? expanded : nothing}>
        <div class="tree-row" style="--depth:${depth}">
          ${isDirectory ? html`
            <button
              type="button"
              class="tree-caret ${classMap({ open: expanded })}"
              aria-label=${expanded ? '收起' : '展开'}
              @click=${() => this.toggleDirectory(node.path)}
            >${icons.chevron(14)}</button>
          ` : html`<span class="tree-caret-spacer"></span>`}
          <button
            type="button"
            class="tree-label ${classMap({ selected, file: !isDirectory })}"
            title=${node.path || node.name}
            @click=${() => {
              if (isDirectory) this.selectScope(node.path);
              else {
                this.query = node.path;
                this.scopePath = '';
                this.page = 1;
              }
            }}
          >
            <span class="tree-icon">${isDirectory
              ? expanded ? icons.folderOpen(16) : icons.folder(16)
              : icons.file(15)}</span>
            <span class="tree-name">${node.name}</span>
            <span class="tree-meta">${node.fileCount ? node.fileCount.toLocaleString('zh-CN') : '空'}</span>
          </button>
        </div>
        ${isDirectory && expanded ? html`
          <div class="tree-children" role="group">
            ${repeat(node.children, (child) => child.path, (child) => this.renderTreeNode(child, depth + 1))}
          </div>
        ` : nothing}
      </div>
    `;
  }

  private renderTreePanel(): TemplateResult {
    return html`
      <aside class="tree-panel">
        <div class="panel-heading">
          <div><strong>目录树</strong><span>${this.report?.summary.directoryCount ?? 0} 个目录</span></div>
          ${this.scopePath ? html`
            <button type="button" class="text-link" @click=${() => { this.scopePath = ''; this.page = 1; }}>
              清除筛选
            </button>
          ` : nothing}
        </div>
        ${this.scopePath ? html`
          <div class="scope-chip" title=${this.scopePath}>
            ${icons.folder(13)} <span>${this.scopePath}</span>
            <button type="button" aria-label="清除目录筛选" @click=${() => { this.scopePath = ''; this.page = 1; }}>
              ${icons.x(12)}
            </button>
          </div>
        ` : nothing}
        <div class="tree-scroll" role="tree">
          ${this.tree ? this.renderTreeNode(this.tree, 0) : html`
            <div class="tree-empty">${icons.folder(24)}<span>扫描完成后显示目录树</span></div>
          `}
        </div>
        <div class="tree-footnote">点击目录名称可筛选文件；点箭头展开。</div>
      </aside>
    `;
  }

  private renderFileTable(): TemplateResult {
    const filtered = this.filteredFiles;
    const totalPages = Math.max(1, Math.ceil(filtered.length / this.pageSize));
    const currentPage = Math.min(this.page, totalPages);
    const start = (currentPage - 1) * this.pageSize;
    const visible = filtered.slice(start, start + this.pageSize);
    return html`
      <div class="table-panel">
        <div class="filterbar">
          <label class="search-box">
            ${icons.search(17)}
            <input
              type="search"
              placeholder="筛选路径、扩展名或 SHA-256"
              .value=${this.query}
              @input=${(event: Event) => {
                this.query = (event.currentTarget as HTMLInputElement).value;
                this.page = 1;
              }}
            >
            ${this.query ? html`
              <button type="button" aria-label="清除搜索" @click=${() => { this.query = ''; this.page = 1; }}>
                ${icons.x(14)}
              </button>
            ` : nothing}
          </label>
          <select aria-label="按文件类型筛选" .value=${this.kindFilter} @change=${this.setKindFilter}>
            <option value="all">全部类型</option>
            ${Object.entries(FILE_KIND_LABELS).map(([kind, label]) => html`
              <option value=${kind} ?selected=${this.kindFilter === kind}>${label}</option>
            `)}
          </select>
          <label class="toggle-label">
            <input
              type="checkbox"
              .checked=${this.duplicatesOnly}
              @change=${(event: Event) => {
                this.duplicatesOnly = (event.currentTarget as HTMLInputElement).checked;
                this.page = 1;
              }}
            >
            仅重复内容
          </label>
        </div>
        <div class="table-summary">
          <span>${filtered.length.toLocaleString('zh-CN')} 个文件${this.scopePath
            ? ` · 位于 ${this.scopePath}`
            : ''}${this.duplicatesOnly ? ' · 重复组' : ''}</span>
          <span>每页
            <select
              class="page-size"
              aria-label="每页文件数"
              .value=${String(this.pageSize)}
              @change=${(event: Event) => {
                this.pageSize = Number((event.currentTarget as HTMLSelectElement).value);
                this.page = 1;
              }}
            >
              ${[50, 100, 250].map((size) => html`
                <option value=${size} ?selected=${this.pageSize === size}>${size}</option>
              `)}
            </select>
          </span>
        </div>
        <div class="table-scroll">
          <table class="file-table">
            <thead>
              <tr><th>相对路径</th><th>类型</th><th class="size-col">大小</th><th>SHA-256</th></tr>
            </thead>
            <tbody>
              ${visible.length ? repeat(visible, (file) => file.path, (file) => html`
                <tr>
                  <td class="path-cell" title=${file.path}>
                    <span class="file-icon">${icons.file(15)}</span>
                    <span class="file-path">
                      ${file.directory ? html`<span class="path-dir">${file.directory}/</span>` : nothing}
                      <span>${file.name}</span>
                    </span>
                  </td>
                  <td>
                    <span class="kind-badge kind-${file.kind}">${FILE_KIND_LABELS[file.kind]}</span>
                    <small class="extension">.${file.extension || '无扩展名'}</small>
                  </td>
                  <td class="size-col">${formatBytes(file.size)}</td>
                  <td class="hash-cell">
                    ${file.hashError
                      ? html`<span class="hash-error">${file.hashError}</span>`
                      : html`
                        <code title=${file.sha256}>${file.sha256}</code>
                        <button
                          type="button"
                          class="copy-button"
                          aria-label="复制 SHA-256"
                          title="复制 SHA-256"
                          @click=${() => this.copyHash(file)}
                        >${this.copiedPath === file.path ? icons.check(14) : icons.copy(14)}</button>
                      `}
                  </td>
                </tr>
              `) : html`
                <tr><td colspan="4" class="empty-cell">
                  <span>${icons.search(24)}</span>
                  <strong>没有匹配的文件</strong>
                  <p>调整筛选词、类型或目录范围后再试。</p>
                </td></tr>
              `}
            </tbody>
          </table>
        </div>
        <div class="pagination">
          <span>${filtered.length
            ? `显示 ${start + 1}–${Math.min(start + this.pageSize, filtered.length)} / ${filtered.length.toLocaleString('zh-CN')}`
            : '0 个文件'}</span>
          <div>
            <button
              type="button"
              class="button icon-only"
              aria-label="上一页"
              ?disabled=${currentPage <= 1}
              @click=${() => { this.page = Math.max(1, currentPage - 1); }}
            >${icons.arrowLeft(15)}</button>
            <span class="page-number">${currentPage} / ${totalPages}</span>
            <button
              type="button"
              class="button icon-only"
              aria-label="下一页"
              ?disabled=${currentPage >= totalPages}
              @click=${() => { this.page = Math.min(totalPages, currentPage + 1); }}
            >${icons.arrowRight(15)}</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderIssues(): TemplateResult {
    const findings = this.filteredFindings;
    const filters: (CheckId | 'all')[] = ['all', ...ACTIVE_CHECKS.map(([id]) => id)];
    if (this.countFindings('rule-error')) filters.push('rule-error');
    return html`
      <div class="issues-panel">
        <div class="issue-toolbar">
          <div class="issue-filters">
            ${filters.map((filter) => html`
              <button
                type="button"
                class=${classMap({ active: this.issueFilter === filter })}
                @click=${() => { this.issueFilter = filter; }}
              >${filter === 'all' ? '全部' : CHECK_NAMES[filter]}
                <span>${filter === 'all' ? this.report?.findings.length ?? 0 : this.countFindings(filter)}</span>
              </button>
            `)}
          </div>
          <label class="search-box issue-search">
            ${icons.search(16)}
            <input
              type="search"
              placeholder="搜索问题或路径"
              .value=${this.issueQuery}
              @input=${(event: Event) => {
                this.issueQuery = (event.currentTarget as HTMLInputElement).value;
              }}
            >
          </label>
        </div>
        <div class="issue-list">
          ${findings.length ? findings.map((finding) => html`
            <article class="finding ${finding.severity}">
              <div class="finding-icon">
                ${finding.check === 'rule-error' ? icons.alert(18)
                  : finding.severity === 'warning' ? icons.alert(18) : icons.x(18)}
              </div>
              <div class="finding-body">
                <div class="finding-title">
                  <span class="issue-type">${CHECK_NAMES[finding.check]}</span>
                  <span class="severity">${finding.severity === 'error' ? '错误' : finding.severity === 'warning' ? '警告' : '提示'}</span>
                  <h3>${finding.title}</h3>
                </div>
                <p>${finding.message}</p>
                ${finding.paths.length ? html`
                  <div class="finding-paths">
                    ${finding.paths.slice(0, 12).map((path) => html`
                      <button
                        type="button"
                        title="在文件清单中查找"
                        @click=${() => {
                          this.query = path;
                          this.scopePath = '';
                          this.page = 1;
                          this.activeTab = 'files';
                        }}
                      >${icons.file(12)} <span>${path}</span></button>
                    `)}
                    ${finding.paths.length > 12 ? html`<span class="more-paths">另有 ${finding.paths.length - 12} 个</span>` : nothing}
                  </div>
                ` : nothing}
                ${finding.details ? html`
                  <details class="finding-details">
                    <summary>机器可读详情</summary>
                    <pre>${JSON.stringify(finding.details, null, 2)}</pre>
                  </details>
                ` : nothing}
              </div>
            </article>
          `) : html`
            <div class="empty-issues">
              <span class="empty-check">${icons.check(28)}</span>
              <h3>${this.report?.findings.length ? '没有匹配的问题' : '所有已启用检查均通过'}</h3>
              <p>${this.report?.findings.length ? '调整筛选条件查看其他问题。' : '仍然建议导出报告留档。'}</p>
            </div>
          `}
        </div>
      </div>
    `;
  }

  private renderRulesHelp(): TemplateResult {
    return html`
      <details class="schema-help">
        <summary>规则文件支持哪些检查？</summary>
        <div class="schema-grid">
          <div><strong>缺页</strong><p>按目录、文件名正则和页码区间检查连续性；正则的第一个捕获组必须是页码。</p></div>
          <div><strong>命名冲突</strong><p>检测大小写、Unicode 规范化后的同名文件，也可检测同名不同扩展名和保留字符。</p></div>
          <div><strong>空目录</strong><p>仅支持读取空目录的浏览器会完整发现；文件选择器回退模式会明确写入报告限制。</p></div>
          <div><strong>重复内容</strong><p>按文件大小与 SHA-256 分组；摘要失败的文件会单独记录，不会中断其他文件。</p></div>
        </div>
        <p class="schema-footer">规则是普通 JSON 文件，不会离开本机。<a href="./sample-rules.json" download>下载完整模板</a></p>
      </details>
    `;
  }

  private renderWorkspace(): TemplateResult | typeof nothing {
    if (this.status !== 'ready' || !this.report) return nothing;
    return html`
      ${this.renderStats()}
      ${this.renderResultsHeader()}
      ${this.renderCheckStrip()}
      ${this.renderTabs()}
      <div class="workspace ${classMap({ 'with-tree': this.activeTab === 'files' })}">
        ${this.activeTab === 'files'
          ? html`${this.renderTreePanel()}${this.renderFileTable()}`
          : this.renderIssues()}
      </div>
      ${this.report.limitations.length ? html`
        <details class="limitations">
          <summary>${icons.alert(15)} ${this.report.limitations.length} 条扫描限制或降级记录</summary>
          <ul>${this.report.limitations.map((item) => html`<li>${item}</li>`)}</ul>
        </details>
      ` : nothing}
    `;
  }

  private renderFooter(): TemplateResult {
    return html`
      <footer>
        <div>${icons.shield(15)} <strong>本地优先</strong><span>所有解析与摘要均在当前浏览器完成</span></div>
        <span>报告格式 archive-catalog-report/v1</span>
      </footer>
    `;
  }

  render(): TemplateResult {
    return html`
      ${this.renderHeader()}
      <main>
        ${this.renderHero()}
        ${this.renderSetup()}
        ${this.renderProgress()}
        ${this.renderWorkspace()}
        ${this.renderRulesHelp()}
      </main>
      ${this.renderFooter()}
      ${this.notice ? html`
        <div class="notice ${this.notice.kind}" role="status">
          <span>${this.notice.kind === 'error' ? icons.alert(16)
            : this.notice.kind === 'success' ? icons.check(16) : icons.info(16)}</span>
          <p>${this.notice.message}</p>
          <button type="button" aria-label="关闭提示" @click=${() => { this.notice = null; }}>
            ${icons.x(14)}
          </button>
        </div>
      ` : nothing}
    `;
  }
}

customElements.define('archive-cataloger', ArchiveCataloger);
