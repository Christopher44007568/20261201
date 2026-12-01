import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { checkContract } from '../lib/consistency';
import { normalizeDecimal } from '../lib/chinese-numerals';
import type { ContractText } from '../lib/parser';
import type { CheckReport, Section } from '../lib/types';
import { KIND_LABELS, ROLE_LABELS, SECTION_LABELS } from '../lib/types';
import { SAMPLE_CONTRACT } from '../sample-data';
 
const SECTIONS: Section[] = ['body', 'table', 'attachment'];
 
@customElement('contract-checker-app')
export class ContractCheckerApp extends LitElement {
  @state() private text: ContractText = { ...SAMPLE_CONTRACT };
  /** 用户修改后的主金额；null 表示使用自动识别值 */
  @state() private principalInput: string | null = null;
 
  static styles = css`
    :host { display: block; max-width: 1180px; margin: 0 auto; padding: 20px; color: #1f2933; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    .subtitle { color: #6b7280; font-size: 13px; margin-bottom: 16px; }
    .layout { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: start; }
    @media (max-width: 900px) { .layout { grid-template-columns: 1fr; } }
    .card { background: #fff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 14px 16px; }
    .card h2 { font-size: 15px; margin: 0 0 10px; }
    label.section-label { display: block; font-size: 13px; font-weight: 600; margin: 10px 0 4px; }
    textarea {
      width: 100%; box-sizing: border-box; min-height: 88px; resize: vertical;
      border: 1px solid #d1d5db; border-radius: 6px; padding: 8px;
      font: 13px/1.5 ui-monospace, monospace;
    }
    textarea:focus, input:focus { outline: 2px solid #93c5fd; border-color: #3b82f6; }
    .principal-bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 12px;
      padding: 10px; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 8px; font-size: 13px; }
    .principal-bar input { width: 160px; padding: 6px 8px; border: 1px solid #d1d5db; border-radius: 6px; font: 13px ui-monospace, monospace; }
    .principal-bar .modified { color: #b45309; font-weight: 600; }
    button { border: 1px solid #d1d5db; background: #fff; border-radius: 6px; padding: 5px 10px; font-size: 12px; cursor: pointer; }
    button:hover { background: #f3f4f6; }
    .summary { display: flex; gap: 10px; margin-bottom: 12px; font-size: 13px; }
    .pill { padding: 4px 10px; border-radius: 999px; font-weight: 600; }
    .pill.error { background: #fee2e2; color: #b91c1c; }
    .pill.warning { background: #fef3c7; color: #b45309; }
    .pill.info { background: #dcfce7; color: #15803d; }
    ul.issues { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    li.issue { border-left: 4px solid; padding: 8px 10px; border-radius: 6px; font-size: 13px; background: #f9fafb; }
    li.issue.error { border-color: #ef4444; }
    li.issue.warning { border-color: #f59e0b; }
    li.issue.info { border-color: #22c55e; }
    .issue-code { font-size: 11px; color: #9ca3af; margin-left: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 6px; }
    th, td { border: 1px solid #e5e7eb; padding: 5px 7px; text-align: left; }
    th { background: #f3f4f6; font-weight: 600; }
    td.num { font-family: ui-monospace, monospace; }
    .muted { color: #9ca3af; }
    mark { background: #fef08a; padding: 0 1px; border-radius: 2px; }
  `;
 
  private get report(): CheckReport {
    const override = this.principalOverride;
    return checkContract(this.text, override ? { principalOverride: override } : {});
  }
 
  private get principalOverride(): { decimal: string; currency: string } | null {
    if (this.principalInput === null) return null;
    const cleaned = this.principalInput.replace(/[,，\s]/g, '');
    if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
    const detected = checkContract(this.text).principal;
    return { decimal: normalizeDecimal(cleaned), currency: detected?.currency ?? 'CNY' };
  }
 
  private onSectionInput(section: Section, ev: InputEvent) {
    this.text = { ...this.text, [section]: (ev.target as HTMLTextAreaElement).value };
  }
 
  private onPrincipalInput(ev: InputEvent) {
    this.principalInput = (ev.target as HTMLInputElement).value;
  }
 
  private resetPrincipal() {
    this.principalInput = null;
  }
 
  private loadSample() {
    this.text = { ...SAMPLE_CONTRACT };
    this.principalInput = null;
  }
  render() {
    const report = this.report;
    const errors = report.issues.filter((i) => i.severity === 'error').length;
    const warnings = report.issues.filter((i) => i.severity === 'warning').length;
    const infos = report.issues.filter((i) => i.severity === 'info').length;
    return html`
      <h1>合同金额一致性检查器</h1>
      <div class="subtitle">纯浏览器本地运行 · 识别正文 / 表格 / 附件中的金额、币种、税率与大小写写法</div>
      <div class="layout">
        <div class="card">
          <h2>合同文本</h2>
          ${SECTIONS.map(
            (s) => html`
              <label class="section-label">${SECTION_LABELS[s]}</label>
              <textarea
                .value=${this.text[s]}
                @input=${(ev: InputEvent) => this.onSectionInput(s, ev)}
                spellcheck="false"
              ></textarea>
            `,
          )}
          <div class="principal-bar">
            <span>主金额（不含税）：</span>
            <input
              placeholder=${report.principal?.decimal ?? '未识别'}
              .value=${this.principalInput ?? report.principal?.decimal ?? ''}
              @input=${this.onPrincipalInput}
            />
            <span>${report.principal?.currency ?? ''}</span>
            ${this.principalOverride
              ? html`<span class="modified">已修改，依赖项（税额 / 价税合计）已重新校验</span>
                  <button @click=${this.resetPrincipal}>恢复识别值</button>`
              : html`<span class="muted">修改主金额将触发依赖项重新校验</span>`}
            <button @click=${this.loadSample}>载入示例</button>
          </div>
        </div>
        <div>
          <div class="card">
            <h2>检查结果</h2>
            <div class="summary">
              <span class="pill error">差异 ${errors}</span>
              <span class="pill warning">提示 ${warnings}</span>
              <span class="pill info">通过 ${infos}</span>
            </div>
            ${report.issues.length === 0
              ? html`<p class="muted">未发现问题。</p>`
              : html`<ul class="issues">
                  ${report.issues.map(
                    (i) => html`<li class="issue ${i.severity}">
                      ${i.message}<span class="issue-code">${i.code}</span>
                    </li>`,
                  )}
                </ul>`}
          </div>
          <div class="card" style="margin-top:16px">
            <h2>抽取明细（${report.amounts.length} 处金额 · ${report.taxRates.length} 处税率）</h2>
            ${this.renderAmountsTable(report)}
            ${this.renderTaxRates(report)}
          </div>
        </div>
      </div>
    `;
  }
 
  private renderAmountsTable(report: CheckReport) {
    if (report.amounts.length === 0) return html`<p class="muted">未识别到金额。</p>`;
    return html`
      <table>
        <thead>
          <tr><th>区域</th><th>原文</th><th>数值</th><th>币种</th><th>写法</th><th>角色</th></tr>
        </thead>
        <tbody>
          ${report.amounts.map(
            (a) => html`<tr>
              <td>${SECTION_LABELS[a.section]}</td>
              <td><mark>${a.raw}</mark></td>
              <td class="num">${a.decimal}</td>
              <td>${a.currency}</td>
              <td>${KIND_LABELS[a.kind]}</td>
              <td>${ROLE_LABELS[a.role]}</td>
            </tr>`,
          )}
        </tbody>
      </table>
    `;
  }
 
  private renderTaxRates(report: CheckReport) {
    if (report.taxRates.length === 0) return html``;
    return html`
      <table>
        <thead><tr><th>区域</th><th>税率原文</th><th>税率</th></tr></thead>
        <tbody>
          ${report.taxRates.map(
            (t) => html`<tr>
              <td>${SECTION_LABELS[t.section]}</td>
              <td><mark>${t.raw}</mark></td>
              <td class="num">${(t.rate * 100).toFixed(2)}%</td>
            </tr>`,
          )}
        </tbody>
      </table>
    `;
  }
}
 
declare global {
  interface HTMLElementTagNameMap {
    'contract-checker-app': ContractCheckerApp;
  }
}
