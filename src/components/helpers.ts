/** 轻量 DOM 构建工具。 */

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string | null,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function clear(node: HTMLElement): void {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export const KIND_LABEL: Record<string, string> = {
  identical: '一致',
  format: '仅格式',
  content: '内容差异',
  insert: '新增',
  delete: '删除',
  move: '移动',
};

export const ATTR_LABEL: Record<string, string> = {
  'speaker-diff': '说话人',
  'page-diff': '页码',
  'unintelligible-diff': '不可识别',
  'segmentation-diff': '分段',
};
