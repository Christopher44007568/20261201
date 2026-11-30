import type {
  Chapter,
  ConditionalBlock,
  ContentBlock,
  ExpandedChapter,
  ManualModel,
  ManualState,
} from './types';

export const uid = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const padNumber = (value: number) => String(value).padStart(2, '0');

export const isCondition = (block: ContentBlock): block is ConditionalBlock =>
  block.type === 'condition';

export const conditionModelNames = (
  block: ConditionalBlock,
  models: ManualModel[],
) =>
  block.models
    .map((id) => models.find((model) => model.id === id)?.shortName)
    .filter((name): name is string => Boolean(name));

export const conditionMissingIds = (
  block: ConditionalBlock,
  models: ManualModel[],
) => block.models.filter((id) => !models.some((model) => model.id === id));

export const isConditionUnreachable = (
  block: ConditionalBlock,
  models: ManualModel[],
) => conditionMissingIds(block, models).length === block.models.length;

export const expandChapter = (
  chapter: Chapter,
  modelId: string,
  models: ManualModel[],
): ExpandedChapter => {
  const visibleConditions = chapter.blocks.filter(
    (block) => isCondition(block) && block.models.includes(modelId),
  );
  const blocks = chapter.blocks.filter(
    (block) => !isCondition(block) || block.models.includes(modelId),
  );
  return {
    chapter,
    number: '',
    blocks,
    hasConditions: visibleConditions.length > 0,
    unreachableCount: chapter.blocks.filter(
      (block) => isCondition(block) && isConditionUnreachable(block, models),
    ).length,
  };
};

export const expandForModel = (
  chapters: Chapter[],
  modelId: string,
  models: ManualModel[],
) =>
  chapters.map((chapter, index) => ({
    ...expandChapter(chapter, modelId, models),
    number: padNumber(index + 1),
  }));

export const getConditionStats = (state: ManualState, modelId: string) => {
  let total = 0;
  let applicable = 0;
  for (const chapter of state.chapters) {
    for (const block of chapter.blocks) {
      if (!isCondition(block)) continue;
      total += 1;
      if (block.models.includes(modelId)) applicable += 1;
    }
  }
  return { total, applicable };
};

export const getUnreachable = (state: ManualState) => {
  const items: Array<{ chapter: Chapter; block: ConditionalBlock }> = [];
  for (const chapter of state.chapters) {
    for (const block of chapter.blocks) {
      if (isCondition(block) && isConditionUnreachable(block, state.models)) {
        items.push({ chapter, block });
      }
    }
  }
  return items;
};

export const validateNumbering = (state: ManualState) =>
  state.models.every((model) => {
    const numbers = expandForModel(state.chapters, model.id, state.models).map(
      (chapter) => chapter.number,
    );
    return new Set(numbers).size === numbers.length;
  });

export const getDiff = (
  state: ManualState,
  leftModelId: string,
  rightModelId: string,
) => {
  const left = expandForModel(state.chapters, leftModelId, state.models);
  const right = expandForModel(state.chapters, rightModelId, state.models);
  let added = 0;
  let removed = 0;
  let common = 0;
  const manifest = new Set<string>();
  state.chapters.forEach((chapter) => {
    for (const block of chapter.blocks) {
      if (isCondition(block)) {
        if (block.models.includes(leftModelId)) added += 1;
        if (block.models.includes(rightModelId)) removed += 1;
        if (block.models.includes(leftModelId) && !block.models.includes(rightModelId)) {
          manifest.add(block.id);
        }
      } else {
        common += 1;
      }
    }
  });
  return { left, right, added, removed, common, manifest };
};

export const chapterConditionSummary = (
  chapter: Chapter,
  models: ManualModel[],
) => {
  const conditions = chapter.blocks.filter(isCondition);
  return {
    total: conditions.length,
    missing: conditions.reduce(
      (sum, block) => sum + conditionMissingIds(block, models).length,
      0,
    ),
    unreachable: conditions.filter((block) =>
      isConditionUnreachable(block, models),
    ).length,
  };
};

export const downloadHtml = (
  title: string,
  html: string,
  filename = 'manual-preview.html',
) => {
  const htmlDocument = `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><title>${title}</title><style>
  body{font-family:system-ui,sans-serif;max-width:760px;margin:48px auto;color:#272824;line-height:1.7}
  h1{font-size:32px} h2{font-size:22px;margin-top:40px;border-top:1px solid #ddd;padding-top:24px}
  .condition{padding:16px;background:#f5efe8;border-left:3px solid #c66743;margin:18px 0}
  .callout{padding:16px;background:#edf1ed;border-radius:8px;margin:18px 0}
  li{margin:6px 0}
  </style></head><body>${html}</body></html>`;
  const url = URL.createObjectURL(new Blob([htmlDocument], { type: 'text/html' }));
  const anchor = window.document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
};

export const manualHtml = (state: ManualState, modelId: string) => {
  const model = state.models.find((candidate) => candidate.id === modelId);
  const chapters = expandForModel(state.chapters, modelId, state.models);
  return `<article><h1>${state.meta.title}</h1><p>${model?.name ?? ''} · ${state.meta.version}</p>${chapters
    .map(
      (chapter) =>
        `<section><h2>${chapter.number} ${chapter.chapter.title}</h2>${chapter.blocks
          .map((block) => {
            if (block.type === 'steps') {
              return `<h3>${block.title ?? ''}</h3><p>${block.body}</p><ol>${(
                block.items ?? []
              )
                .map((item) => `<li>${item}</li>`)
                .join('')}</ol>`;
            }
            if (block.type === 'condition') {
              return `<div class="condition"><strong>${block.title}</strong><p>${block.body}</p></div>`;
            }
            if (block.type === 'callout') {
              return `<div class="callout"><strong>${block.title ?? ''}</strong><p>${block.body}</p></div>`;
            }
            return `<p>${block.body}</p>`;
          })
          .join('')}</section>`,
    )
    .join('')}</article>`;
};
