import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import {
  clearSessionFiles,
  deleteSession,
  getSessionFiles,
  listSessions,
  putSession,
} from './db';
import { exportAsCsv, exportAsJson } from './export';
import {
  canUseDirectoryPicker,
  createDirectoryRoots,
  ensureReadPermission,
  enumerateDirectory,
  type EnumeratedFile,
} from './fs';
import { buildAuditResult, formatBytes } from './grouping';
import { normalizeRules } from './retention';
import { AuditScanner } from './scanner';
import type {
  AuditResult,
  CandidateEvidence,
  DirectoryRoot,
  FileRecord,
  RetentionRules,
  ScanSession,
} from './types';
import {
  formatDate,
  phaseLabel,
  progressOf,
  renderEmpty,
  renderFileLine,
  renderHashEvidence,
  shortHash,
} from './ui';

type TabId = 'overview' | 'duplicates' | 'same-name' | 'modified' | 'failures' | 'candidates';

const RULES_KEY = 'quiet-lens:retention-rules:v1';
const DEFAULT_RULES: RetentionRules = {
  strategy: 'oldest',
  protectedExtensions: 'jpg, jpeg, png, heic, raw, psd, ai',
  protectedPathFragments: '',
  minimumCandidateBytes: 0,
};

function loadRules(): RetentionRules {
  try {
    const stored = localStorage.getItem(RULES_KEY);
    return stored ? normalizeRules({ ...DEFAULT_RULES, ...JSON.parse(stored) }) : DEFAULT_RULES;
  } catch {
    return DEFAULT_RULES;
  }
}

function rootSummary(roots: DirectoryRoot[]): string {
  const names = roots.map((root) => root.label);
  if (names.length <= 2) return names.join(' + ');
  return `${names.slice(0, 2).join(' + ')} 等 ${names.length} 个目录`;
}

@customElement('dedupe-auditor')
export class DedupeAuditor extends LitElement {
  @state() private sessions: ScanSession[] = [];
  @state() private pendingRoots: DirectoryRoot[] = [];
  @state() private session: ScanSession | null = null;
  @state() private result: AuditResult | null = null;
  @state() private rules: RetentionRules = DEFAULT_RULES;
  @state() private tab: TabId = 'overview';
  @state() private loading = true;
  @state() private picking = false;
  @state() private busy = false;
  @state() private workerActive = false;
  @state() private message = '';
  @state() private error = '';
  @state() private hasStoredRecords = false;
  @state() private hashesThisRun = 0;

  private scanner: AuditScanner | null = null;
  private scanPromise: Promise<void> | null = null;
  private allRecords: FileRecord[] = [];

  createRenderRoot(): HTMLElement {
    return this;
  }

  async connectedCallback(): Promise<void> {
    super.connectedCallback();
    this.rules = loadRules();
    window.__dedupeAudit = {
      getState: () => ({
        busy: this.busy,
        workerActive: this.workerActive,
        workerReleased: !this.workerActive,
        phase: this.session?.phase ?? null,
        stage1Complete: this.session?.stage1Complete ?? false,
        stage2Complete: this.session?.stage2Complete ?? false,
        stage1Processed: this.session?.stage1Processed ?? 0,
        totalFiles: this.session?.totalFiles ?? 0,
        storedRecords: this.hasStoredRecords,
        exactGroups: this.result?.exactGroups.length ?? 0,
        candidates: this.result?.candidates.length ?? 0,
        hashesThisRun: this.hashesThisRun,
      }),
    };
    await this.refreshSessions();
    this.loading = false;
  }

  disconnectedCallback(): void {
    this.scanner?.pause();
    super.disconnectedCallback();
  }

  private async refreshSessions(): Promise<void> {
    try {
      this.sessions = await listSessions();
    } catch (error) {
      this.error = `无法读取本地会话：${error instanceof Error ? error.message : String(error)}`;
    }
  }

  private async addDirectory(): Promise<void> {
    if (this.picking || this.busy) return;
    if (!canUseDirectoryPicker()) {
      this.error = '当前浏览器不支持目录句柄持久化，请使用最新版 Chrome 或 Edge。';
      return;
    }
    this.picking = true;
    this.error = '';
    try {
      const handle = await window.showDirectoryPicker({ id: 'audit-root', mode: 'read' });
      if (!(await ensureReadPermission(handle))) {
        this.error = '未获得该目录的读取权限。';
        return;
      }
      const handles = [...this.pendingRoots.map((root) => root.handle), handle];
      this.pendingRoots = await createDirectoryRoots(handles);
      this.session = null;
      this.result = null;
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        this.error = `选择目录失败：${error instanceof Error ? error.message : String(error)}`;
      }
    } finally {
      this.picking = false;
    }
  }

  private removePendingRoot(key: string): void {
    this.pendingRoots = this.pendingRoots.filter((root) => root.key !== key);
  }

  private async startAudit(): Promise<void> {
    if (this.pendingRoots.length === 0 || this.busy) return;
    this.error = '';
    const now = Date.now();
    const rules = normalizeRules(this.rules);
    const session: ScanSession = {
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
      roots: this.pendingRoots,
      phase: 'stage1',
      stage1Complete: false,
      stage2Complete: false,
      totalFiles: 0,
      stage1Processed: 0,
      stage2Total: 0,
      stage2Processed: 0,
      filesChanged: 0,
      readErrors: 0,
      rules,
      lastError: null,
    };
    await putSession(session);
    this.session = session;
    this.pendingRoots = [];
    this.result = null;
    this.allRecords = [];
    this.hasStoredRecords = false;
    await this.runSession(session, []);
  }

  private async openSession(session: ScanSession): Promise<void> {
    this.error = '';
    this.session = { ...session };
    this.rules = normalizeRules(session.rules);
    this.result = null;
    this.allRecords = [];
    if (session.phase === 'complete') {
      const records = await getSessionFiles(session.id);
      this.allRecords = records;
      this.hasStoredRecords = records.length > 0;
      this.result = buildAuditResult(records, this.rules);
      this.tab = 'overview';
    }
  }

  private async resumeSession(): Promise<void> {
    if (!this.session || this.busy) return;
    const session = this.session;
    this.error = '';
    const permissions = await Promise.all(session.roots.map((root) => ensureReadPermission(root.handle)));
    if (permissions.some((granted) => !granted)) {
      this.error = '恢复扫描需要重新授权读取所选目录。';
      return;
    }
    const records = await getSessionFiles(session.id);
    this.allRecords = records;
    this.hasStoredRecords = records.length > 0;
    this.result = null;
    await this.runSession(session, records);
  }

  private async runSession(session: ScanSession, existingRecords: FileRecord[]): Promise<void> {
    this.busy = true;
    this.hashesThisRun = 0;
    this.message = '正在枚举本地目录…';
    this.error = '';
    this.scanPromise = (async () => {
      try {
        const files: EnumeratedFile[] = await enumerateDirectory(session.roots, (count) => {
          this.message = `正在枚举目录 · 已访问 ${count} 个文件夹`;
        });
        session.totalFiles = Math.max(session.totalFiles, files.length);
        session.updatedAt = Date.now();
        await putSession(session);
        this.message = `已索引 ${files.length.toLocaleString('zh-CN')} 个文件，准备摘要`;

        const scanner = new AuditScanner(session, files, existingRecords, {
          onProgress: ({ session: nextSession, message }) => {
            this.session = nextSession;
            this.message = message;
          },
          onWorkerState: (active) => {
            this.workerActive = active;
          },
          onHashComplete: () => {
            this.hashesThisRun += 1;
          },
        });
        this.scanner = scanner;
        const finished = await scanner.start();
        this.scanner = null;
        this.session = { ...finished };
        this.workerActive = false;
        this.hasStoredRecords = finished.stage1Processed > 0;

        if (finished.phase === 'complete') {
          const records = await getSessionFiles(finished.id);
          this.allRecords = records;
          this.result = buildAuditResult(records, finished.rules);
          this.tab = 'overview';
          this.message = '两阶段扫描完成，候选清单已生成';
        } else {
          this.message = '扫描已暂停，已完成摘要保存在浏览器本地';
        }
      } catch (error) {
        this.error = `扫描失败：${error instanceof Error ? error.message : String(error)}`;
        this.message = '';
      } finally {
        this.busy = false;
        this.scanPromise = null;
        this.scanner = null;
        this.workerActive = false;
        await this.refreshSessions();
      }
    })();
    await this.scanPromise;
  }

  private async pauseAudit(): Promise<void> {
    if (!this.busy) return;
    this.message = '正在暂停并保存已完成摘要…';
    this.scanner?.pause();
    await this.scanPromise;
  }

  private async applyRules(): Promise<void> {
    const normalized = normalizeRules(this.rules);
    this.rules = normalized;
    localStorage.setItem(RULES_KEY, JSON.stringify(normalized));
    if (this.session) {
      this.session = { ...this.session, rules: normalized, updatedAt: Date.now() };
      await putSession(this.session);
      if (this.allRecords.length > 0) {
        this.result = buildAuditResult(this.allRecords, normalized);
      }
    }
    this.message = '保留规则已应用，原文件未发生任何改动';
  }

  private async removeSession(session: ScanSession): Promise<void> {
    const confirmed = window.confirm(
      `仅移除“${rootSummary(session.roots)}”的审计记录与摘要缓存？\n此操作不会触碰磁盘上的原文件。`,
    );
    if (!confirmed) return;
    await deleteSession(session.id);
    if (this.session?.id === session.id) {
      this.session = null;
      this.result = null;
      this.allRecords = [];
      this.hasStoredRecords = false;
    }
    await this.refreshSessions();
  }

  private startNewAudit(): void {
    if (this.busy) return;
    this.session = null;
    this.result = null;
    this.allRecords = [];
    this.hasStoredRecords = false;
    this.message = '';
    this.error = '';
  }

  private download(name: string, content: string, type: string): void {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private updateRule<K extends keyof RetentionRules>(key: K, value: RetentionRules[K]): void {
    this.rules = { ...this.rules, [key]: value };
  }

  private renderError(): TemplateResult {
    return html`
      <div class="error-banner" role="alert">
        <span>!</span>
        <p>${this.error}</p>
        <button class="icon-button" @click=${() => (this.error = '')} aria-label="关闭提示">×</button>
      </div>
    `;
  }

  private renderSidebar(): TemplateResult {
    const scopeRoots =
      this.pendingRoots.length > 0 ? this.pendingRoots : (this.session?.roots ?? []);
    const scopeLocked = this.pendingRoots.length === 0 && Boolean(this.session);
    return html`
      <aside class="sidebar">
        <div class="brand" @click=${this.startNewAudit}>
          <span class="brand-glyph">静</span>
          <div>
            <strong>静镜</strong>
            <small>LOCAL DEDUPE AUDIT</small>
          </div>
        </div>

        <button class="new-audit-button" @click=${this.startNewAudit} ?disabled=${this.busy}>
          <span>新审计</span>
          <span class="plus">＋</span>
        </button>

        <section class="side-section">
          <div class="side-title">
            <span>${scopeLocked ? '当前审计' : '本次范围'}</span>
            <span>${scopeRoots.length} 个目录</span>
          </div>
          <div class="root-list">
            ${scopeRoots.length === 0
              ? html`<p class="side-hint">尚未选择目录。目录读取和摘要全部在本机完成。</p>`
              : scopeRoots.map(
                  (root) => html`
                    <div class="root-pill">
                      <span class="folder-mark">▰</span>
                      <span title=${root.label}>${root.label}</span>
                      ${scopeLocked
                        ? nothing
                        : html`
                            <button
                              @click=${() => this.removePendingRoot(root.key)}
                              aria-label="移除 ${root.label}"
                            >
                              ×
                            </button>
                          `}
                    </div>
                  `,
                )}
          </div>
          <button
            class="add-directory"
            @click=${this.addDirectory}
            ?disabled=${this.busy || this.picking}
          >
            ${this.picking ? '等待选择…' : '＋ 添加本地目录'}
          </button>
          ${this.pendingRoots.length > 0
            ? html`
                <button class="primary-button full" @click=${this.startAudit} ?disabled=${this.busy}>
                  开始两阶段扫描
                  <span>→</span>
                </button>
              `
            : nothing}
        </section>

        <section class="side-section sessions-section">
          <div class="side-title">
            <span>本地会话</span>
            <span>${this.sessions.length}</span>
          </div>
          <div class="session-list">
            ${this.sessions.length === 0
              ? html`<p class="side-hint">扫描进度会自动保存在 IndexedDB，可随时刷新续扫。</p>`
              : this.sessions.map(
                  (item) => html`
                    <button
                      class="session-item ${this.session?.id === item.id ? 'active' : ''}"
                      @click=${() => this.openSession(item)}
                    >
                      <span class="session-phase-dot ${item.phase}"></span>
                      <span class="session-copy">
                        <strong>${rootSummary(item.roots)}</strong>
                        <small>${phaseLabel(item)} · ${formatDate(item.updatedAt)}</small>
                      </span>
                      <span class="session-percent">${Math.round(progressOf(item))}%</span>
                    </button>
                  `,
                )}
          </div>
        </section>

        <div class="privacy-card">
          <span class="lock-icon">⌾</span>
          <div>
            <strong>离线闭环</strong>
            <p>无后端、无账号、无上传。目录句柄与摘要只在本浏览器内保存。</p>
          </div>
        </div>
      </aside>
    `;
  }

  private renderHome(): TemplateResult {
    return html`
      <div class="home-view">
        <header class="topline">
          <span class="eyebrow">RECOVERABLE · EVIDENCE-FIRST</span>
          <span class="local-badge"><i></i> 仅浏览器本地运行</span>
        </header>

        <section class="hero">
          <div class="hero-copy">
            <p class="hero-kicker">十万文件，也经得起中断。</p>
            <h1>把重复文件查清，<br /><em>但不替你删除。</em></h1>
            <p class="hero-description">
              两阶段扫描先以分块摘要缩小范围，再以流式全文件 SHA-256 确认。每一次完成的摘要都写入本地，
              暂停、刷新、重新授权后继续，不从头再来。
            </p>
            <div class="hero-actions">
              <button class="primary-button large" @click=${this.addDirectory} ?disabled=${this.picking}>
                ${this.picking ? '等待目录授权…' : '选择本地目录'}
                <span>→</span>
              </button>
              <span class="browser-note">建议 Chrome / Edge · File System Access API</span>
            </div>
          </div>
          <div class="hero-visual" aria-hidden="true">
            <div class="orbit orbit-one"></div>
            <div class="orbit orbit-two"></div>
            <div class="digest-card card-a">
              <span>CHUNK DIGEST</span>
              <code>8f2c 91d0 …</code>
              <small>阶段 01</small>
            </div>
            <div class="digest-card card-b">
              <span>SHA-256</span>
              <code>e7a4 c390 …</code>
              <small>已确认重复</small>
            </div>
            <div class="seal">
              <span>不删除</span>
              <small>NO WRITE</small>
            </div>
          </div>
        </section>

        <section class="principle-grid">
          <article>
            <span class="principle-index">01</span>
            <h2>两阶段，更克制</h2>
            <p>先读首、中、尾分块摘要，只对同名或同分块候选做全文件 SHA-256，避免无差别读满十万文件。</p>
          </article>
          <article>
            <span class="principle-index">02</span>
            <h2>修改，独立入册</h2>
            <p>每次读取前后核对大小与修改时间；扫描期间变化的内容立即作废旧摘要，进入“扫描期间修改”清单。</p>
          </article>
          <article>
            <span class="principle-index">03</span>
            <h2>清单，不是命令</h2>
            <p>按保留规则生成带路径、摘要、保留依据的候选证据。导出 JSON 或 CSV，由你自行复核与处理。</p>
          </article>
        </section>

        <footer class="home-footer">
          <span>数据边界</span>
          <p>IndexedDB 保存目录句柄、扫描状态与摘要缓存；页面代码和哈希 Worker 均为静态资源。没有网络请求通道。</p>
        </footer>
      </div>
    `;
  }

  private renderWorkspace(): TemplateResult {
    const session = this.session!;
    const percent = Math.round(progressOf(session));
    return html`
      <div class="workspace">
        <header class="workspace-header">
          <div>
            <span class="eyebrow">AUDIT WORKSPACE</span>
            <h1>${rootSummary(session.roots)}</h1>
            <p>${session.roots.length} 个目录 · 创建于 ${formatDate(session.createdAt)}</p>
          </div>
          <div class="header-actions">
            <button
              class="ghost-button danger"
              @click=${() => this.removeSession(session)}
              title="仅清除浏览器中的审计记录"
            >
              移除记录
            </button>
            <button class="ghost-button" @click=${this.startNewAudit}>＋ 新范围</button>
          </div>
        </header>

        ${session.phase !== 'complete' || this.busy ? this.renderProgress(session, percent) : nothing}
        ${session.phase !== 'complete' && !this.busy
          ? html`
              <div class="resume-banner">
                <div class="resume-mark">↻</div>
                <div>
                  <strong>扫描停在这里，摘要没有丢。</strong>
                  <p>
                    已保存 ${session.stage1Processed.toLocaleString('zh-CN')} 个分块摘要。
                    继续时会重新核对文件元数据，并跳过已完成部分。
                  </p>
                </div>
                <button class="primary-button" @click=${this.resumeSession}>继续扫描</button>
              </div>
            `
          : nothing}
        ${session.phase === 'complete' && this.result
          ? this.renderResult(this.result)
          : this.renderScanDetails(session)}
      </div>
    `;
  }

  private renderProgress(session: ScanSession, percent: number): TemplateResult {
    return html`
      <section class="progress-panel">
        <div class="progress-top">
          <div>
            <span class="status-chip ${session.phase}">
              <i></i>${this.busy ? phaseLabel(session) : phaseLabel(session)}
            </span>
            <h2>${this.message || '准备扫描'}</h2>
          </div>
          <div class="progress-actions">
            <span class="worker-chip ${this.workerActive ? 'active' : ''}">
              Worker ${this.workerActive ? '运行中' : '已释放'}
            </span>
            ${this.busy
              ? html`
                  <button class="pause-button" @click=${this.pauseAudit}>
                    <span>Ⅱ</span> 暂停并保存
                  </button>
                `
              : nothing}
          </div>
        </div>
        <div class="progress-track" aria-label="扫描进度 ${percent}%">
          <div class="progress-fill" style=${`width:${percent}%`}></div>
        </div>
        <div class="progress-metrics">
          <div><span>总进度</span><strong>${percent}%</strong></div>
          <div>
            <span>文件总数</span>
            <strong>${session.totalFiles.toLocaleString('zh-CN')}</strong>
          </div>
          <div>
            <span>已完成分块摘要</span>
            <strong>${session.stage1Processed.toLocaleString('zh-CN')}</strong>
          </div>
          <div>
            <span>全文校验</span>
            <strong>${session.stage2Processed.toLocaleString('zh-CN')} / ${session.stage2Total.toLocaleString('zh-CN')}</strong>
          </div>
        </div>
      </section>
    `;
  }

  private async restartSession(): Promise<void> {
    if (!this.session || this.busy) return;
    const confirmed = window.confirm('清空此会话已完成的摘要并从头扫描？原文件不会被修改。');
    if (!confirmed) return;
    await clearSessionFiles(this.session.id);
    this.session = {
      ...this.session,
      phase: 'stage1',
      stage1Complete: false,
      stage2Complete: false,
      stage1Processed: 0,
      stage2Processed: 0,
      stage2Total: 0,
      filesChanged: 0,
      readErrors: 0,
      updatedAt: Date.now(),
    };
    this.allRecords = [];
    this.hasStoredRecords = false;
    this.result = null;
    await putSession(this.session);
    await this.resumeSession();
  }

  private renderScanDetails(session: ScanSession): TemplateResult {
    return html`
      <div class="scan-detail-grid">
        <section class="detail-card">
          <div class="card-heading">
            <span class="step-number">01</span>
            <div>
              <h3>分块摘要</h3>
              <p>读取文件首、中、尾各 128 KiB，与文件大小共同组成候选信号。</p>
            </div>
            <span class="state-label ${session.stage1Complete ? 'done' : ''}">
              ${session.stage1Complete ? '已完成' : '进行中'}
            </span>
          </div>
          <div class="micro-track">
            <i
              style=${`width:${session.totalFiles ? (session.stage1Processed / session.totalFiles) * 100 : 0}%`}
            ></i>
          </div>
          <p class="detail-count">
            ${session.stage1Processed.toLocaleString('zh-CN')} /
            ${session.totalFiles.toLocaleString('zh-CN')} 个文件
          </p>
        </section>
        <section class="detail-card">
          <div class="card-heading">
            <span class="step-number">02</span>
            <div>
              <h3>全文件 SHA-256</h3>
              <p>只对分块候选和同名文件流式校验，临时缓冲区固定为 1 MiB。</p>
            </div>
            <span class="state-label ${session.stage2Complete ? 'done' : ''}">
              ${session.stage2Complete ? '已完成' : '未开始'}
            </span>
          </div>
          <div class="micro-track">
            <i
              style=${`width:${session.stage2Total ? (session.stage2Processed / session.stage2Total) * 100 : 0}%`}
            ></i>
          </div>
          <p class="detail-count">
            ${session.stage2Processed.toLocaleString('zh-CN')} /
            ${session.stage2Total.toLocaleString('zh-CN')} 个候选
          </p>
        </section>
      </div>

      <section class="scan-note">
        <div class="note-symbol">◎</div>
        <div>
          <h3>可恢复性是默认行为</h3>
          <p>
            每个完成的摘要会分批写入 IndexedDB，并记录读取前的大小与修改时间。
            暂停或刷新不会删除已完成摘要；继续时会重新核对元数据，发生变化的内容会改列到单独清单。
          </p>
        </div>
        <button class="ghost-button" @click=${this.restartSession} ?disabled=${this.busy}>
          清空摘要重扫
        </button>
      </section>
    `;
  }

  private renderResult(result: AuditResult): TemplateResult {
    return html`
      <section class="result-hero">
        <div>
          <span class="eyebrow">AUDIT COMPLETE · ${formatDate(result.generatedAt)}</span>
          <h2>审计完成，证据已就位。</h2>
          <p>
            找到 ${result.summary.exactGroups} 组完全重复、${result.summary.sameNameGroups}
            组同名异内容。候选清单仅供复核，本应用没有删除能力。
          </p>
        </div>
        <div class="export-actions">
          <button
            class="ghost-button"
            @click=${() =>
              this.download(
                `dedupe-candidates-${new Date(result.generatedAt).toISOString().slice(0, 10)}.json`,
                exportAsJson(result),
                'application/json',
              )}
          >
            导出 JSON
          </button>
          <button
            class="ghost-button"
            @click=${() =>
              this.download(
                `dedupe-candidates-${new Date(result.generatedAt).toISOString().slice(0, 10)}.csv`,
                `\ufeff${exportAsCsv(result)}`,
                'text/csv;charset=utf-8',
              )}
          >
            导出 CSV
          </button>
        </div>
      </section>

      <section class="stats-row">
        ${this.renderStat('完全重复', result.summary.exactGroups, '组', 'digest')}
        ${this.renderStat('可回收估算', formatBytes(result.summary.exactReclaimableBytes), '', 'size')}
        ${this.renderStat('同名异内容', result.summary.sameNameGroups, '组', 'name')}
        ${this.renderStat('扫描期间修改', result.summary.modifiedFiles, '个', 'changed')}
        ${this.renderStat('读取失败', result.summary.failedFiles, '个', 'failed')}
      </section>

      <div class="result-layout">
        <section class="result-content">
          <nav class="tab-bar" aria-label="审计结果分类">
            ${this.renderTab('overview', '总览', result.summary.exactGroups + result.summary.sameNameGroups)}
            ${this.renderTab('duplicates', '完全重复', result.summary.exactGroups)}
            ${this.renderTab('same-name', '同名异内容', result.summary.sameNameGroups)}
            ${this.renderTab('modified', '期间修改', result.summary.modifiedFiles)}
            ${this.renderTab('failures', '读取失败', result.summary.failedFiles)}
            ${this.renderTab('candidates', '删除候选', result.candidates.length)}
          </nav>
          <div class="tab-content">${this.renderTabContent(result)}</div>
        </section>
        ${this.renderRulesPanel(result)}
      </div>

      <section class="safety-footer">
        <span>只读承诺</span>
        <p>
          静镜不调用删除、移动、重命名或写入原目录的任何 API。删除候选清单是审计证据，不是执行队列。
        </p>
        <span class="worker-release">${this.workerActive ? 'Worker 运行中' : 'Worker 已释放 · 临时缓冲已清空'}</span>
      </section>
    `;
  }

  private renderStat(
    label: string,
    value: string | number,
    suffix: string,
    kind: string,
  ): TemplateResult {
    return html`
      <article class="stat-card ${kind}">
        <span>${label}</span>
        <strong>${value}<small>${suffix}</small></strong>
        <i></i>
      </article>
    `;
  }

  private renderTab(id: TabId, label: string, count: number): TemplateResult {
    return html`
      <button class=${this.tab === id ? 'active' : ''} @click=${() => (this.tab = id)}>
        ${label}<span>${count}</span>
      </button>
    `;
  }

  private renderTabContent(result: AuditResult): TemplateResult {
    switch (this.tab) {
      case 'overview':
        return this.renderOverview(result);
      case 'duplicates':
        return this.renderExactGroups(result);
      case 'same-name':
        return this.renderSameNameGroups(result);
      case 'modified':
        return this.renderModified(result);
      case 'failures':
        return this.renderFailures(result);
      case 'candidates':
        return this.renderCandidates(result);
    }
  }

  private renderOverview(result: AuditResult): TemplateResult {
    if (result.summary.totalFiles === 0) {
      return renderEmpty('目录中没有可审计文件', '请返回并选择其他本地目录。');
    }
    const firstGroups = result.exactGroups.slice(0, 3);
    const candidatePreview = result.candidates.slice(0, 5);
    return html`
      <section class="evidence-flow">
        <div>
          <span>已扫描</span>
          <strong>${result.summary.totalFiles.toLocaleString('zh-CN')}</strong>
          <small>${formatBytes(result.summary.totalBytes)}</small>
        </div>
        <i>→</i>
        <div>
          <span>完全重复</span>
          <strong>${result.summary.exactFiles}</strong>
          <small>来自 ${result.summary.exactGroups} 个 SHA-256 组</small>
        </div>
        <i>→</i>
        <div class="accent">
          <span>待复核候选</span>
          <strong>${result.candidates.length}</strong>
          <small>${formatBytes(result.candidates.reduce((sum, item) => sum + item.candidate.size, 0))}</small>
        </div>
      </section>

      <section class="overview-section">
        <div class="section-heading">
          <div>
            <span class="eyebrow">STRONGEST EVIDENCE</span>
            <h3>完全重复组</h3>
          </div>
          <button class="text-button" @click=${() => (this.tab = 'duplicates')}>查看全部 →</button>
        </div>
        ${firstGroups.length > 0
          ? firstGroups.map((group) => this.renderExactGroup(group, false))
          : renderEmpty('没有完全重复文件', '所有全文件 SHA-256 均唯一。', 'good')}
      </section>

      <section class="overview-section">
        <div class="section-heading">
          <div>
            <span class="eyebrow">REVIEW QUEUE</span>
            <h3>候选预览</h3>
          </div>
          <button class="text-button" @click=${() => (this.tab = 'candidates')}>打开清单 →</button>
        </div>
        ${candidatePreview.length > 0
          ? candidatePreview.map((evidence) => this.renderCandidateCompact(evidence))
          : renderEmpty('没有符合保留规则的候选', '受保护文件仍保留，原文件全部未改动。', 'good')}
      </section>
    `;
  }

  private renderExactGroups(result: AuditResult): TemplateResult {
    if (result.exactGroups.length === 0) {
      return renderEmpty('没有完全重复文件', '全文件 SHA-256 未发现内容相同的文件组。', 'good');
    }
    return html`
      <div class="group-list">
        ${result.exactGroups.slice(0, 200).map((group) => this.renderExactGroup(group, true))}
      </div>
      ${this.renderLimitNotice(result.exactGroups.length, 200, '重复组')}
    `;
  }

  private renderExactGroup(
    group: AuditResult['exactGroups'][number],
    expanded: boolean,
  ): TemplateResult {
    return html`
      <details class="group-card" ?open=${expanded}>
        <summary>
          <span class="group-mark">≡</span>
          <span class="group-title">
            <strong>${group.files.length} 份相同内容</strong>
            <small>${formatBytes(group.size)} / 份 · ${group.files[0].name}</small>
          </span>
          <code class="digest-pill" title=${group.digest}>${shortHash(group.digest)}</code>
          <span class="group-reclaim">${formatBytes(group.size * (group.files.length - 1))}</span>
          <span class="chevron">⌄</span>
        </summary>
        <div class="group-body">
          ${group.files.slice(0, 100).map((file) =>
            renderFileLine(
              file,
              this.result?.candidates.some((item) => item.candidate.key === file.key)
                ? '候选'
                : undefined,
            ),
          )}
          ${group.files.length > 100
            ? html`<p class="list-limit">仅展示前 100 个文件，导出证据包含全部 ${group.files.length} 个。</p>`
            : nothing}
          <div class="evidence-footer">
            <span>全组使用同一个流式 SHA-256 摘要</span>
            <code>${group.digest}</code>
          </div>
        </div>
      </details>
    `;
  }

  private renderSameNameGroups(result: AuditResult): TemplateResult {
    if (result.sameNameGroups.length === 0) {
      return renderEmpty(
        '没有同名异内容',
        '同名的多份文件均拥有相同的全文件摘要，或不存在同名文件。',
        'good',
      );
    }
    return html`
      <div class="group-list">
        ${result.sameNameGroups.slice(0, 200).map(
          (group, groupIndex) => html`
            <details class="group-card name-conflict" ?open=${groupIndex === 0}>
              <summary>
                <span class="group-mark">≠</span>
                <span class="group-title">
                  <strong>${group.name}</strong>
                  <small>${group.files.length} 个同名文件 · ${new Set(group.files.map((file) => file.fullDigest)).size} 种内容</small>
                </span>
                <span class="mini-tag warn">同名异内容</span>
                <span class="chevron">⌄</span>
              </summary>
              <div class="group-body">
                ${group.files
                  .slice(0, 100)
                  .map((file) => renderFileLine(file, shortHash(file.fullDigest)))}
                ${group.files.length > 100
                  ? html`<p class="list-limit">仅展示前 100 个文件，导出证据包含全部 ${group.files.length} 个。</p>`
                  : nothing}
                <div class="evidence-footer">
                  <span>同名只用于提示冲突；判定内容不同仍以全文件 SHA-256 为准</span>
                </div>
              </div>
            </details>
          `,
        )}
      </div>
      ${this.renderLimitNotice(result.sameNameGroups.length, 200, '同名组')}
    `;
  }

  private renderModified(result: AuditResult): TemplateResult {
    if (result.modifiedFiles.length === 0) {
      return renderEmpty('扫描期间没有文件变化', '读取前后的元数据核对均一致。', 'good');
    }
    return html`
      <div class="alert-intro">
        <span>!</span>
        <div>
          <strong>这些文件没有沿用旧哈希</strong>
          <p>读取前后的大小或修改时间不一致，已有摘要已作废。请单独复核，不计入重复组。</p>
        </div>
      </div>
      <div class="record-list">
        ${result.modifiedFiles.slice(0, 200).map(
          (file) => html`
            <article class="record-row modified">
              <span class="record-status">修改</span>
              <div class="record-main">
                <strong title=${file.displayPath}>${file.displayPath}</strong>
                <span>${file.error ?? '扫描期间检测到变化'} · ${file.modifiedAtStage === 'stage2' ? '阶段二' : '阶段一'}</span>
              </div>
              <div class="record-side">
                <span>${formatBytes(file.size)}</span>
                <code>${file.chunkDigest ?? '摘要已作废'}</code>
              </div>
            </article>
          `,
        )}
      </div>
      ${this.renderLimitNotice(result.modifiedFiles.length, 200, '修改文件')}
    `;
  }

  private renderFailures(result: AuditResult): TemplateResult {
    if (result.failedFiles.length === 0) {
      return renderEmpty('没有读取失败', '所有列入审计的文件均已完成读取。', 'good');
    }
    return html`
      <div class="record-list">
        ${result.failedFiles.slice(0, 200).map(
          (file) => html`
            <article class="record-row failed">
              <span class="record-status">${file.status === 'missing' ? '缺失' : '失败'}</span>
              <div class="record-main">
                <strong title=${file.displayPath}>${file.displayPath}</strong>
                <span>${file.error ?? '无法读取文件'}</span>
              </div>
              <div class="record-side">
                <span>${formatBytes(file.size)}</span>
                <code>无有效摘要</code>
              </div>
            </article>
          `,
        )}
      </div>
      ${this.renderLimitNotice(result.failedFiles.length, 200, '失败文件')}
    `;
  }

  private renderCandidates(result: AuditResult): TemplateResult {
    if (result.candidates.length === 0) {
      return html`
        ${renderEmpty(
          '没有符合当前规则的删除候选',
          '可能所有重复组都命中保护规则，或文件小于候选阈值。',
          'good',
        )}
        ${result.protectedSkips.length > 0 ? this.renderProtectedSkips(result.protectedSkips) : nothing}
      `;
    }
    return html`
      <div class="candidate-safety">
        <span class="safety-mark">只读</span>
        <div>
          <strong>${result.candidates.length} 个候选，等待人工复核</strong>
          <p>清单只包含完全重复组中的非保留项，不包含同名异内容、期间修改或读取失败文件。</p>
        </div>
        <button
          class="primary-button"
          @click=${() =>
            this.download(
              `dedupe-candidates-${new Date(result.generatedAt).toISOString().slice(0, 10)}.json`,
              exportAsJson(result),
              'application/json',
            )}
        >
          导出证据
        </button>
      </div>
      <div class="candidate-list">
        ${result.candidates
          .slice(0, 200)
          .map((evidence, index) => this.renderCandidate(evidence, index + 1))}
      </div>
      ${this.renderLimitNotice(result.candidates.length, 200, '候选')}
      ${result.protectedSkips.length > 0 ? this.renderProtectedSkips(result.protectedSkips) : nothing}
    `;
  }

  private renderCandidate(evidence: CandidateEvidence, index: number): TemplateResult {
    return html`
      <article class="candidate-card">
        <div class="candidate-index">${String(index).padStart(2, '0')}</div>
        <div class="candidate-body">
          <div class="candidate-head">
            <strong title=${evidence.candidate.displayPath}>${evidence.candidate.displayPath}</strong>
            <span class="mini-tag">${formatBytes(evidence.candidate.size)}</span>
          </div>
          <div class="candidate-evidence">
            <div>
              <span>全文 SHA-256</span>
              <code title=${evidence.digest}>${shortHash(evidence.digest)}</code>
            </div>
            <div>
              <span>保留对照</span>
              <code title=${evidence.keeper.displayPath}>${evidence.keeper.displayPath}</code>
            </div>
            <div>
              <span>依据</span>
              <code>${evidence.rule}</code>
            </div>
          </div>
          <details class="inline-evidence">
            <summary>展开完整证据</summary>
            <div class="evidence-pair">
              <section>
                <span>候选</span>
                ${renderHashEvidence(evidence.candidate)}
              </section>
              <section>
                <span>保留</span>
                ${renderHashEvidence(evidence.keeper)}
              </section>
            </div>
          </details>
        </div>
        <span class="review-box" title="仅作复核标记">□</span>
      </article>
    `;
  }

  private renderCandidateCompact(evidence: CandidateEvidence): TemplateResult {
    return html`
      <div class="compact-candidate">
        <span class="compact-check">□</span>
        <div>
          <strong title=${evidence.candidate.displayPath}>${evidence.candidate.displayPath}</strong>
          <small>保留 ${evidence.keeper.displayPath}</small>
        </div>
        <span>${formatBytes(evidence.candidate.size)}</span>
        <code title=${evidence.digest}>${shortHash(evidence.digest)}</code>
      </div>
    `;
  }

  private renderProtectedSkips(items: CandidateEvidence[]): TemplateResult {
    return html`
      <details class="protected-block">
        <summary>
          <span>已跳过 ${items.length} 个受保护项</span>
          <small>不会进入删除候选清单</small>
          <span class="chevron">⌄</span>
        </summary>
        <div class="protected-list">
          ${items.slice(0, 200).map(
            (item) => html`
              <div>
                <span title=${item.candidate.displayPath}>${item.candidate.displayPath}</span>
                <small>${item.protectedReason}</small>
              </div>
            `,
          )}
        </div>
        ${this.renderLimitNotice(items.length, 200, '受保护项')}
      </details>
    `;
  }

  private renderLimitNotice(total: number, shown: number, label: string): TemplateResult | typeof nothing {
    if (total <= shown) return nothing;
    return html`
      <p class="list-limit">
        为保持页面流畅，仅展示前 ${shown} 个${label}（共 ${total.toLocaleString('zh-CN')} 个）。
        完整数据请导出 JSON / CSV。
      </p>
    `;
  }

  private renderRulesPanel(result: AuditResult): TemplateResult {
    return html`
      <aside class="rules-panel">
        <div class="rules-title">
          <span class="eyebrow">RETENTION RULES</span>
          <h3>保留规则</h3>
          <p>每组至少保留一份，其余完全重复项才会进入候选。</p>
        </div>
        <label>
          <span>保留哪一份</span>
          <select
            .value=${this.rules.strategy}
            @change=${(event: Event) =>
              this.updateRule('strategy', (event.target as HTMLSelectElement).value as RetentionRules['strategy'])}
          >
            <option value="oldest">修改时间最早</option>
            <option value="newest">修改时间最新</option>
            <option value="shortest-path">路径最短</option>
            <option value="longest-path">路径最长</option>
          </select>
        </label>
        <label>
          <span>受保护扩展名 <small>逗号分隔</small></span>
          <input
            .value=${this.rules.protectedExtensions}
            @input=${(event: Event) =>
              this.updateRule('protectedExtensions', (event.target as HTMLInputElement).value)}
            placeholder="raw, psd, jpg"
          />
        </label>
        <label>
          <span>受保护路径片段 <small>每行一个</small></span>
          <textarea
            .value=${this.rules.protectedPathFragments}
            @input=${(event: Event) =>
              this.updateRule('protectedPathFragments', (event.target as HTMLTextAreaElement).value)}
            placeholder="原始素材&#10;客户交付"
            rows="3"
          ></textarea>
        </label>
        <label>
          <span>候选最小字节数</span>
          <input
            type="number"
            min="0"
            .value=${String(this.rules.minimumCandidateBytes)}
            @input=${(event: Event) =>
              this.updateRule(
                'minimumCandidateBytes',
                Number((event.target as HTMLInputElement).value) || 0,
              )}
          />
        </label>
        <button class="primary-button full" @click=${this.applyRules}>应用规则并重算候选</button>
        <div class="rule-summary">
          <span>当前候选</span>
          <strong>${result.candidates.length}</strong>
          <span>受保护跳过</span>
          <strong>${result.protectedSkips.length}</strong>
        </div>
        <p class="read-only-note">
          规则只影响导出清单。应用不会删除、移动或重命名任何原文件。
        </p>
      </aside>
    `;
  }

  render(): TemplateResult {
    if (this.loading) {
      return html`<div class="boot-screen"><span class="brand-glyph">静</span><p>正在打开本地审计台…</p></div>`;
    }
    return html`
      <div class="app-shell">
        ${this.renderSidebar()}
        <main class="main-panel">
          ${this.error ? this.renderError() : nothing}
          ${this.session ? this.renderWorkspace() : this.renderHome()}
        </main>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'dedupe-auditor': DedupeAuditor;
  }
}
