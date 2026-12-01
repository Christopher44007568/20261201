import { clear, el } from './dom.js';
import { createRule, validateRule } from '../core/rules.js';
import type { ContextConstraint, ExtractionRule } from '../types.js';

export interface RulePanelHandlers {
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onAdd: () => void;
  onSave: (rule: ExtractionRule) => void;
}

export interface RuleEditorHandlers {
  onSave: (rule: ExtractionRule) => void;
}

export function renderRuleList(
  container: HTMLElement,
  rules: ExtractionRule[],
  selectedId: string | null,
  handlers: RulePanelHandlers,
): void {
  clear(container);
  container.append(
    el('div', { class: 'panel-head' },
      el('h2', { text: `规则 (${rules.length})` }),
      el('button', { class: 'primary', text: '+ 新建规则', onclick: () => handlers.onAdd() }),
    ),
  );
  if (rules.length === 0) {
    container.append(el('p', { class: 'empty', text: '暂无规则，点击“新建规则”或加载示例。' }));
    return;
  }
  const list = el('div', { class: 'rule-list' });
  for (const rule of rules) {
    const validation = validateRule(rule);
    const row = el('div', {
      class: `rule-row${rule.id === selectedId ? ' selected' : ''}${!rule.enabled ? ' disabled' : ''}`,
      onclick: () => handlers.onSelect(rule.id),
    },
      el('div', { class: 'rule-row-main' },
        el('span', { class: 'rule-label', text: rule.label }),
        el('span', { class: 'rule-meta', text: `${rule.type === 'keyword' ? '关键词' : '正则'} · P${rule.priority}` }),
      ),
      el('div', { class: 'rule-row-actions' },
        el('input', {
          type: 'checkbox',
          checked: rule.enabled,
          title: '启用/停用',
          onclick: (event: Event) => {
            event.stopPropagation();
            handlers.onToggle(rule.id);
          },
        }),
        el('button', {
          class: 'ghost',
          text: '删除',
          onclick: (event: Event) => {
            event.stopPropagation();
            handlers.onDelete(rule.id);
          },
        }),
      ),
    );
    if (!validation.ok) {
      row.append(el('div', { class: 'rule-error', text: validation.errors.join('；') }));
    }
    list.append(row);
  }
  container.append(list);
}

export function renderRuleEditor(
  container: HTMLElement,
  rule: ExtractionRule | null,
  handlers: RuleEditorHandlers,
): void {
  clear(container);
  if (!rule) {
    container.append(el('p', { class: 'empty', text: '选择左侧规则查看或编辑。' }));
    return;
  }
  const draft = structuredClone(rule);
  const validation = validateRule(draft);

  const labelInput = el('input', { type: 'text', value: draft.label }) as HTMLInputElement;
  const typeSelect = el('select', {},
    el('option', { value: 'keyword', text: '关键词（逗号/换行分隔）' }),
    el('option', { value: 'regex', text: '正则表达式' }),
  ) as HTMLSelectElement;
  typeSelect.value = draft.type;
  const patternInput = el('textarea', { rows: '4', text: draft.pattern }) as HTMLTextAreaElement;
  const flagsInput = el('input', {
    type: 'text',
    value: draft.flags,
    placeholder: '可选标志，如 i m s',
  }) as HTMLInputElement;
  const priorityInput = el('input', {
    type: 'number',
    value: String(draft.priority),
  }) as HTMLInputElement;
  const enabledInput = el('input', { type: 'checkbox', checked: draft.enabled }) as HTMLInputElement;

  const before = contextInputs('before', draft.beforeContext);
  const after = contextInputs('after', draft.afterContext);

  const collect = (): ExtractionRule => {
    const next = createRule({
      ...draft,
      label: labelInput.value,
      type: typeSelect.value as ExtractionRule['type'],
      pattern: patternInput.value,
      flags: flagsInput.value,
      priority: Number.parseInt(priorityInput.value || '0', 10),
      enabled: enabledInput.checked,
      beforeContext: before.collect(),
      afterContext: after.collect(),
    });
    next.id = draft.id;
    next.createdAt = draft.createdAt;
    return next;
  };

  const saveButton = el('button', {
    class: 'primary',
    text: '保存规则',
    onclick: () => handlers.onSave(collect()),
  });
  const errorBox = el('div', {
    class: validation.ok ? 'validation ok' : 'validation bad',
    text: validation.ok ? '校验通过' : validation.errors.join('；'),
  });

  container.append(
    el('h2', { text: '编辑规则' }),
    field('标签名', labelInput),
    field('匹配方式', typeSelect),
    field('匹配内容', patternInput),
    field('正则标志（仅正则）', flagsInput),
    field('优先级（越大越优先）', priorityInput),
    field('启用', enabledInput),
    el('fieldset', {}, el('legend', { text: '前文约束（可选）' }), before.fragment),
    el('fieldset', {}, el('legend', { text: '后文约束（可选）' }), after.fragment),
    errorBox,
    saveButton,
  );
}

function field(label: string, input: HTMLElement): HTMLElement {
  return el('label', { class: 'field' }, el('span', { text: label }), input);
}

function contextInputs(scope: ContextConstraint['scope'], initial: ContextConstraint | null) {
  const enabled = el('input', { type: 'checkbox', checked: initial !== null }) as HTMLInputElement;
  const text = el('input', {
    type: 'text',
    value: initial?.text ?? '',
    placeholder: '必须出现的文本',
  }) as HTMLInputElement;
  const windowSize = el('input', {
    type: 'number',
    value: String(initial?.window ?? 20),
    min: '1',
  }) as HTMLInputElement;
  const fragment = el('div', { class: 'context-grid' },
    el('label', {}, el('span', { text: '启用' }), enabled),
    el('label', {}, el('span', { text: '包含文本' }), text),
    el('label', {}, el('span', { text: '窗口字符数' }), windowSize),
  );
  return {
    fragment,
    collect: (): ContextConstraint | null => {
      if (!enabled.checked || !text.value.trim()) {
        return null;
      }
      return {
        scope,
        text: text.value,
        window: Math.max(1, Number.parseInt(windowSize.value || '20', 10)),
      };
    },
  };
}
