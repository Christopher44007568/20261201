import { CHECK_TYPE_LABELS, type CheckResult, type ReviewState } from '../types';
import { buildAlignmentViews, unalignedParagraphs } from './selectors';

function stamp(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

function verdictLabel(verdict: CheckResult['verdict']): string {
  if (verdict === 'match') return '一致';
  if (verdict === 'mismatch') return '不一致';
  return '未检出/缺失';
}

export function buildReport(state: ReviewState): string {
  const views = buildAlignmentViews(state);
  const zhUnaligned = unalignedParagraphs(state, 'zh');
  const enUnaligned = unalignedParagraphs(state, 'en');
  const lines: string[] = [];

  lines.push('# 双语合同对齐审阅报告');
  lines.push('');
  lines.push(`生成时间：${stamp()}（UTC）`);
  lines.push(`中文文件：${state.zh.fileName ?? '未命名'}（${state.zh.paragraphs.length} 段）`);
  lines.push(`英文文件：${state.en.fileName ?? '未命名'}（${state.en.paragraphs.length} 段）`);
  lines.push(`已建立对齐：${views.length} 处；中文未对齐：${zhUnaligned.length} 段；英文未对齐：${enUnaligned.length} 段`);
  lines.push('');

  lines.push('## 一、未对齐段落');
  lines.push('');
  if (zhUnaligned.length === 0 && enUnaligned.length === 0) {
    lines.push('- 无未对齐段落。');
  } else {
    for (const p of zhUnaligned) {
      lines.push(`- [中文 #${p.order + 1}] ${singleLine(p.text)}`);
    }
    for (const p of enUnaligned) {
      lines.push(`- [英文 #${p.order + 1}] ${singleLine(p.text)}`);
    }
  }
  lines.push('');

  lines.push('## 二、未解决差异');
  lines.push('');
  const withIssues = views.filter((v) => v.openIssues.length > 0);
  if (withIssues.length === 0) {
    lines.push('- 无未解决差异。');
  } else {
    withIssues.forEach((view, index) => {
      const zh = state.zh.paragraphs.find((p) => p.id === view.zhId);
      const en = state.en.paragraphs.find((p) => p.id === view.enId);
      lines.push(
        `### 差异 ${index + 1}（对齐 中文#${(zh?.order ?? 0) + 1} ↔ 英文#${(en?.order ?? 0) + 1}）`,
      );
      lines.push('');
      lines.push(`- 中文：${singleLine(zh?.text ?? '')}`);
      lines.push(`- 英文：${singleLine(en?.text ?? '')}`);
      for (const issue of view.openIssues) {
        lines.push(
          `- [${CHECK_TYPE_LABELS[issue.type]}｜${verdictLabel(issue.verdict)}] ${issue.detail}`,
        );
      }
      if (view.alignment.note) lines.push(`- 审阅备注：${singleLine(view.alignment.note)}`);
      lines.push('');
    });
  }

  lines.push('## 三、全部对齐明细');
  lines.push('');
  if (views.length === 0) {
    lines.push('- 暂无对齐。');
  }
  views.forEach((view, index) => {
    const zh = state.zh.paragraphs.find((p) => p.id === view.zhId);
    const en = state.en.paragraphs.find((p) => p.id === view.enId);
    const status =
      view.alignment.status === 'pending'
        ? '待审阅'
        : view.alignment.status === 'reviewed'
          ? '已确认'
          : '已忽略';
    lines.push(
      `${index + 1}. 中文 #${(zh?.order ?? 0) + 1} ↔ 英文 #${(en?.order ?? 0) + 1}（对齐状态：${status}，未解决差异：${view.openIssues.length}）`,
    );
  });
  lines.push('');
  return lines.join('\n');
}

function singleLine(text: string): string {
  return text.replace(/\s+/g, ' ').slice(0, 300);
}

export function downloadText(filename: string, content: string, mime = 'text/markdown'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
