// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { LitElement } from 'lit';
import '../src/components/app-root.js';
import { appStore } from '../src/state/app-store.js';
import { generateSampleInputs } from '../src/core/sample.js';

describe('Lit 组件冒烟测试', () => {
  it('完整流程：载入示例 -> 重建 -> 各面板渲染 -> 搜索命中', async () => {
    document.body.innerHTML = '<app-root></app-root>';
    const root = document.querySelector('app-root')! as LitElement;
    await root.updateComplete;

    appStore.loadDirect(generateSampleInputs());
    await root.updateComplete;

    // 统计栏显示段落数。
    const stats = root.shadowRoot!.querySelector('stats-bar')! as LitElement;
    expect(stats.shadowRoot!.textContent).toContain('段落总数');
    expect(stats.shadowRoot!.textContent).toContain('7');

    const switchTab = async (label: string): Promise<void> => {
      const button = [...root.shadowRoot!.querySelectorAll('button.tab')].find((item) =>
        item.textContent!.includes(label),
      ) as HTMLButtonElement;
      button.click();
      await root.updateComplete;
    };

    // 问题面板列出悬空引用且文案声明不删除。
    await switchTab('结构问题');
      const issues = root.shadowRoot!.querySelector('issues-panel')! as LitElement;
    await issues.updateComplete;
    const issuesText = issues.shadowRoot!.textContent!;
    expect(issuesText).toContain('DANGLING_FILE_REF');
    expect(issuesText).toContain('不会自动删除');

    // 分段树覆盖全部章节（含占位节点）。
    await switchTab('分段树');
    const tree = root.shadowRoot!.querySelector('tree-panel')! as LitElement;
    await tree.updateComplete;
    const virtualList = tree.shadowRoot!.querySelector('virtual-list')! as unknown as {
      items: Array<{ chapter: { title: string } }>;
    };
    const titles = virtualList.items.map((row) => row.chapter.title).join('|');
    expect(titles).toContain('孤儿段落桶');
    expect(titles).toContain('缺失章节');

    // 搜索：输入关键词后命中段落。
    await switchTab('段落搜索');
    const search = root.shadowRoot!.querySelector('search-panel')! as LitElement;
    await search.updateComplete;
    const input = search.shadowRoot!.querySelector('input')! as HTMLInputElement;
    input.value = '语料';
    input.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 260));
    await search.updateComplete;
    const searchText = search.shadowRoot!.textContent!;
    expect(searchText).toContain('命中');
    expect(searchText).not.toContain('命中 0 条');

    // 文件清单包含悬空文件条目。
    await switchTab('文件清单');
    const files = root.shadowRoot!.querySelector('files-panel')! as LitElement;
    await files.updateComplete;
    expect(files.shadowRoot!.textContent).toContain('f-999');
    expect(files.shadowRoot!.textContent).toContain('悬空文件');
  });
});
