// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import '../src/main.js';
import { store } from '../src/core/store.js';
import { sampleTables } from '../src/core/sample-data.js';
import type { PwApp } from '../src/components/pw-app.js';
import type { PolicyPanel } from '../src/components/policy-panel.js';
import type { ApplyPanel } from '../src/components/apply-panel.js';

function el<T extends HTMLElement>(tag: string): T {
  const e = document.createElement(tag) as T;
  document.body.appendChild(e);
  return e;
}

async function tick(): Promise<void> {
  await new Promise((r) => setTimeout(r, 0));
}

beforeEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
  store.setTables([]);
  store.vault.clearAll();
});

describe('UI 冒烟', () => {
  it('应用外壳渲染五个页签', async () => {
    const app = el<PwApp>('pw-app');
    await tick();
    const buttons = [...app.shadowRoot!.querySelectorAll('nav button')].map((b) =>
      b.textContent!.trim(),
    );
    expect(buttons.length).toBe(5);
  });

  it('策略切换可逆<->不可逆需要确认，取消后保持不变', async () => {
    store.setTables(sampleTables());
    store.setPolicy('name', 'token');
    const panel = el<PolicyPanel>('policy-panel');
    await tick();

    const select = panel.shadowRoot!.querySelectorAll('select')[0] as HTMLSelectElement;
    select.value = 'hash';
    select.dispatchEvent(new Event('change'));
    await tick();

    // 弹出确认框，策略尚未变更
    expect(panel.pending).not.toBeNull();
    expect(store.state.config.policies.name).toBe('token');

    // 取消确认
    const cancelBtn = [...panel.shadowRoot!.querySelectorAll('.dialog button')].find(
      (b) => b.textContent === '取消',
    ) as HTMLButtonElement;
    cancelBtn.click();
    await tick();
    expect(store.state.config.policies.name).toBe('token');
    expect(panel.pending).toBeNull();
  });

  it('确认后策略生效', async () => {
    store.setPolicy('name', 'token');
    const panel = el<PolicyPanel>('policy-panel');
    await tick();
    const select = panel.shadowRoot!.querySelectorAll('select')[0] as HTMLSelectElement;
    select.value = 'fpe';
    select.dispatchEvent(new Event('change'));
    await tick();
    const confirmBtn = panel.shadowRoot!.querySelector(
      '.dialog button.primary',
    ) as HTMLButtonElement;
    confirmBtn.click();
    await tick();
    expect(store.state.config.policies.name).toBe('fpe');
  });

  it('批量应用成功后可下载结果；取消不留半脱敏结果', async () => {
    store.setTables(sampleTables());
    const panel = el<ApplyPanel>('apply-panel');
    await tick();

    // 成功路径
    const applyFn = (panel as unknown as { apply(): Promise<void> }).apply.bind(panel);
    await applyFn();
    expect(panel.phase).toBe('done');
    expect(store.state.lastRun).not.toBeNull();
    expect(store.state.lastRun!.length).toBe(3);

    // 取消路径：结果状态不被污染
    store.setLastRun(null as never, null);
    const p = applyFn();
    panel['abort']?.abort();
    await p;
    expect(panel.phase).toBe('aborted');
    expect(store.state.lastRun).toBeNull();
  });
});
