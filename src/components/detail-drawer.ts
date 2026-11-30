import type { BusinessRecord } from '../core/types';
import { store } from '../state/store';

const EVENT_TYPE_LABEL: Record<string, string> = {
  rename: '代码改名',
  recode: '代码变更',
  restructure: '撤县设区/建制调整',
  split: '拆分',
  merge: '合并',
  move: '上下级关系变化',
  abolish: '废止',
  establish: '新设',
};

export class DetailDrawer extends HTMLElement {
  private rowIndex: number | null = null;

  connectedCallback(): void {
    this.innerHTML = '';
    store.subscribe(() => {
      if (this.rowIndex !== null) this.render();
    });
  }

  open(rowIndex: number): void {
    this.rowIndex = rowIndex;
    this.render();
  }

  close(): void {
    this.rowIndex = null;
    this.innerHTML = '';
  }

  private render(): void {
    const dataset = store.getState();
    const result = dataset.results.find((item) => item.rowIndex === this.rowIndex);
    const record = dataset.business.find((item) => item.rowIndex === this.rowIndex);
    if (!result || !record) {
      this.close();
      return;
    }
    const decision = dataset.decisions.get(record.originalCode.replace(/\D/g, ''));

    this.innerHTML = `
      <div class="drawer-backdrop" id="backdrop">
        <div class="drawer-panel" role="dialog" aria-label="映射详情">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <h2 style="margin:0;font-size:18px">记录 #${result.rowIndex} 映射详情</h2>
            <button class="ghost" id="close">✕ 关闭</button>
          </div>

          <h3>原始业务字段</h3>
          <table>
            <tbody>
              ${Object.entries(record.raw).map(([key, value]) => `
                <tr><th style="width:40%">${escapeHtml(key)}</th>
                <td class="mono">${escapeHtml(value) || '—'}</td></tr>
              `).join('')}
            </tbody>
          </table>

          <h3>映射依据链</h3>
          ${result.evidence.map((evidence) => `
            <div class="evidence-item">
              <strong>${evidenceLabel(evidence.kind)}</strong>
              ${evidence.year ? ` <span class="muted">· ${evidence.year} 年 · ${
                evidence.eventType ? EVENT_TYPE_LABEL[evidence.eventType] ?? evidence.eventType : ''
              }</span>` : ''}
              <div>${escapeHtml(evidence.detail)}</div>
              ${evidence.reason ? `<div class="muted" style="font-size:12px">依据：${escapeHtml(evidence.reason)}</div>` : ''}
            </div>
          `).join('')}

          ${result.candidates.length ? `
            <h3>歧义候选（${result.candidates.length} 个）</h3>
            ${result.candidates.map((candidate) => `
              <div class="candidate-item" data-candidate="${candidate.code}">
                <div><strong class="mono">${candidate.code}</strong> ${escapeHtml(candidate.name)}
                  <span class="muted">上级 ${candidate.parentCode || '空'} · 评分 ${candidate.score.toFixed(2)}</span>
                </div>
                <div class="muted" style="font-size:12px">${escapeHtml(candidate.rationale)}</div>
              </div>
            `).join('')}
          ` : ''}

          <h3>人工决定</h3>
          ${decision ? `
            <p class="muted" style="font-size:12px">
              已有决定：${decision.originalCode} → ${decision.finalCode}（${escapeHtml(decision.finalName)}），
              对同一原代码的全部业务记录生效，
              决定时间 ${new Date(decision.decidedAt).toLocaleString()}
            </p>
          ` : ''}
          <label class="field">最终代码
            <input type="text" id="final-code" list="current-codes"
              value="${decision?.finalCode ?? result.finalCode}" placeholder="选择或输入现行代码" />
          </label>
          <datalist id="current-codes">
            ${dataset.current.map((item) =>
              `<option value="${item.code}">${escapeHtml(item.name)}</option>`).join('')}
          </datalist>
          <label class="field">最终名称 <span class="hint">（选择候选或输入代码后自动带出，可修改）</span>
            <input type="text" id="final-name" value="${decision?.finalName ?? result.finalName}" />
          </label>
          <label class="field">决定备注
            <textarea id="decision-note" rows="2"
              placeholder="例如：档案查阅确认归属合肥市">${escapeHtml(decision?.note ?? '')}</textarea>
          </label>
          <p class="muted" style="font-size:12px">
            保存后对原代码为 <strong class="mono">${escapeHtml(record.originalCode)}</strong>
            的全部业务记录生效，并持久化在本浏览器中。
          </p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="primary" id="save">保存人工决定</button>
            ${decision ? '<button id="clear">撤销人工决定</button>' : ''}
          </div>
        </div>
      </div>
    `;

    this.querySelector('#backdrop')!.addEventListener('click', (event) => {
      if (event.target === this.querySelector('#backdrop')) this.close();
    });
    this.querySelector('#close')!.addEventListener('click', () => this.close());
    this.querySelectorAll<HTMLElement>('[data-candidate]').forEach((element) => {
      element.addEventListener('click', () => {
        const code = element.dataset.candidate!;
        const candidate = result.candidates.find((item) => item.code === code)!;
        (this.querySelector('#final-code') as HTMLInputElement).value = candidate.code;
        (this.querySelector('#final-name') as HTMLInputElement).value = candidate.name;
        this.querySelectorAll('.candidate-item').forEach((item) =>
          item.classList.toggle('selected', item === element));
      });
    });
    this.querySelector('#save')!.addEventListener('click', () => this.save(record));
    this.querySelector('#clear')?.addEventListener('click', () => {
      store.clearDecision(record.originalCode.replace(/\D/g, ''));
      this.close();
    });
  }

  private save(record: BusinessRecord): void {
    const code = (this.querySelector('#final-code') as HTMLInputElement).value.trim();
    const name = (this.querySelector('#final-name') as HTMLInputElement).value.trim();
    const note = (this.querySelector('#decision-note') as HTMLTextAreaElement).value.trim();
    if (!code) {
      alert('请填写最终代码');
      return;
    }
    store.decide(record.originalCode.replace(/\D/g, ''), {
      finalCode: code,
      finalName: name,
      note,
      applyToAll: true,
      decidedAt: new Date().toISOString(),
    });
    this.close();
  }
}

function evidenceLabel(kind: string): string {
  const labels: Record<string, string> = {
    'current-match': '现行表匹配',
    event: '变更事件',
    'name-match': '名称匹配',
    manual: '人工决定',
    none: '无匹配依据',
  };
  return labels[kind] ?? kind;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

declare global {
  interface HTMLElementTagNameMap {
    'detail-drawer': DetailDrawer;
  }
}
