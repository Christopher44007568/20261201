import { describe, expect, it } from 'vitest';
import '../src/components/doc-previewer.js';
import type { DocPreviewer } from '../src/components/doc-previewer.js';

async function createApp(): Promise<DocPreviewer> {
  const el = document.createElement('doc-previewer') as DocPreviewer;
  document.body.appendChild(el);
  await el.updateComplete;
  const changeList = el.shadowRoot!.querySelector('change-list')!;
  const child = changeList as unknown as { updateComplete: Promise<boolean> };
  await child.updateComplete;
  await child.updateComplete;
  return el;
}

function highRiskCheckboxes(el: DocPreviewer): HTMLInputElement[] {
  const list = el.shadowRoot!.querySelector('change-list')!;
  return Array.from(list.shadowRoot!.querySelectorAll<HTMLInputElement>('input[type=checkbox]'));
}

function publishButton(el: DocPreviewer): HTMLButtonElement {
  return el.shadowRoot!.querySelector<HTMLButtonElement>('.publish-bar button')!;
}

async function setChecked(box: HTMLInputElement, checked: boolean) {
  box.checked = checked;
  box.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  const root = box.getRootNode() as ShadowRoot;
  await (root.host as unknown as { updateComplete: Promise<boolean> }).updateComplete;
}

describe('doc-previewer 组件', () => {
  it('初始状态发布按钮禁用', async () => {
    const el = await createApp();
    expect(publishButton(el).disabled).toBe(true);
    el.remove();
  });

  it('确认全部高风险后可发布，取消任一确认即退出发布状态', async () => {
    const el = await createApp();
    const boxes = highRiskCheckboxes(el);
    expect(boxes.length).toBeGreaterThan(0);

    for (const box of boxes) await setChecked(box, true);
    await el.updateComplete;
    expect(publishButton(el).disabled).toBe(false);

    publishButton(el).click();
    await el.updateComplete;
    expect(el.shadowRoot!.textContent).toContain('已发布');

    await setChecked(highRiskCheckboxes(el)[0], false);
    await el.updateComplete;
    expect(el.shadowRoot!.textContent).not.toContain('已发布');
    expect(publishButton(el).disabled).toBe(true);
    el.remove();
  });

  it('变更清单中的页码与预览页脚页码一致', async () => {
    const el = await createApp();
    const list = el.shadowRoot!.querySelector('change-list')!;
    const pageLinks = Array.from(list.shadowRoot!.querySelectorAll('.page-link')).map((n) =>
      n.textContent!.trim()
    );
    const footerPages = Array.from(el.shadowRoot!.querySelectorAll('doc-page')).map(
      (p) => p.shadowRoot!.querySelector('.pageno')!.textContent!
    );
    for (const label of pageLinks) {
      const num = label.match(/第 (\d+) 页/)![1];
      expect(footerPages.some((f) => f.includes(`第 ${num} 页`))).toBe(true);
    }
    el.remove();
  });

  it('点击变更页码后预览对应块高亮', async () => {
    const el = await createApp();
    const list = el.shadowRoot!.querySelector('change-list')!;
    const link = list.shadowRoot!.querySelector<HTMLButtonElement>('.page-link')!;
    link.scrollIntoView = () => {};
    el.shadowRoot!.querySelectorAll('doc-page').forEach((p) => {
      p.shadowRoot!.querySelectorAll('[id^="block-"]').forEach((b) => {
        (b as HTMLElement).scrollIntoView = () => {};
      });
    });
    link.click();
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
    const highlighted = Array.from(el.shadowRoot!.querySelectorAll('doc-page')).some(
      (p) => p.shadowRoot!.querySelector('.highlight') !== null
    );
    expect(highlighted).toBe(true);
    el.remove();
  });
});
