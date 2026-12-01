import type { Annotation, DocDocument } from '../lib/types';
import { createAnchor } from '../lib/anchor';

export const oldDoc: DocDocument = {
  id: 'doc-v1',
  title: '产品需求文档 v1',
  paragraphs: [
    { id: 'p1', text: '一、项目背景' },
    {
      id: 'p2',
      text: '本项目旨在为协作平台提供稳定的文档批注能力，覆盖选区高亮与评论回复两个核心场景。',
    },
    {
      id: 'p3',
      text: '系统需要支持离线使用，所有数据仅保存在用户本地浏览器中，不依赖任何后端服务。',
    },
    {
      id: 'p4',
      text: '第一阶段交付文档查看与批注展示，第二阶段交付批注管理与数据导出功能。',
    },
    {
      id: 'p5',
      text: '接口响应时间应控制在 200ms 以内，确保用户操作无明显卡顿。',
    },
    {
      id: 'p6',
      text: '重复条款示例：验收通过后进入质保期。本条款在第八章也会出现一次。',
    },
    {
      id: 'p7',
      text: '验收通过后进入质保期，质保期内出现的缺陷由交付团队免费修复。',
    },
    {
      id: 'p8',
      text: '旧版本中即将被删除的段落：第三方账号登录将在首版支持。',
    },
  ],
};

export const newDoc: DocDocument = {
  id: 'doc-v2',
  title: '产品需求文档 v2',
  paragraphs: [
    { id: 'q1', text: '一、项目背景' },
    {
      id: 'q2',
      text: '本项目旨在为协作平台提供稳定、可靠的文档批注能力，覆盖选区高亮与评论回复两个核心场景。',
    },
    {
      id: 'q4',
      text: '第一阶段交付文档查看与批注展示，第二阶段交付批注管理、迁移工具与数据导出功能。',
    },
    {
      id: 'q5',
      text: '接口响应时间应控制在 250ms 以内，并在弱网环境下保持可用，确保用户操作无明显卡顿。',
    },
    {
      id: 'q3',
      text: '系统需要支持完全离线使用，所有数据仅保存在用户本地浏览器中，不依赖任何后端服务、模型 API 或云存储。',
    },
    {
      id: 'q6',
      text: '重复条款示例：验收通过后进入质保期。本条款在第八章也会出现一次。',
    },
    {
      id: 'q7',
      text: '验收通过后进入质保期，质保期内出现的缺陷由交付团队免费修复，响应时限为两个工作日。',
    },
  ],
};

function annotation(
  partial: Omit<Annotation, 'anchor'> & { anchor?: Annotation['anchor'] },
  anchorOverride?: { start: number; end: number },
): Annotation {
  const anchor = anchorOverride
    ? createAnchor(oldDoc, anchorOverride)
    : partial.anchor ?? null;
  return { ...partial, anchor } as Annotation;
}

export const sampleAnnotations: Annotation[] = [
  annotation({
    id: 'a1',
    body: '“稳定的”建议补充可量化的可用性指标。',
    author: '林晓',
    createdAt: '2026-11-20T09:00:00.000Z',
    quote: '稳定的文档批注能力',
    contextBefore: '本项目旨在为协作平台提供',
    contextAfter: '，覆盖选区高亮',
    resolved: false,
  }, { start: p2Index(1, '稳定的文档批注能力'), end: p2Index(1, '稳定的文档批注能力') + '稳定的文档批注能力'.length }),
  annotation({
    id: 'a2',
    body: '离线约束需要在架构方案中明确存储方案。',
    author: '周越',
    createdAt: '2026-11-20T10:30:00.000Z',
    quote: '所有数据仅保存在用户本地浏览器中',
    contextBefore: '系统需要支持离线使用，',
    contextAfter: '，不依赖任何后端服务',
    resolved: false,
  }, { start: p2Index(2, '所有数据仅保存在用户本地浏览器中'), end: p2Index(2, '所有数据仅保存在用户本地浏览器中') + '所有数据仅保存在用户本地浏览器中'.length }),
  annotation({
    id: 'a3',
    body: '迁移工具应同步写入里程碑说明。',
    author: '林晓',
    createdAt: '2026-11-21T08:15:00.000Z',
    quote: '第二阶段交付批注管理与数据导出功能',
    contextBefore: '第一阶段交付文档查看与批注展示，',
    contextAfter: '。',
    resolved: true,
  }, { start: p2Index(3, '第二阶段交付批注管理与数据导出功能'), end: p2Index(3, '第二阶段交付批注管理与数据导出功能') + '第二阶段交付批注管理与数据导出功能'.length }),
  annotation({
    id: 'a4',
    body: '200ms 指标偏激进，建议按弱网重新评估。',
    author: '陈默',
    createdAt: '2026-11-21T14:00:00.000Z',
    quote: '接口响应时间应控制在 200ms 以内',
    contextBefore: '',
    contextAfter: '，确保用户操作无明显卡顿',
    resolved: false,
  }, { start: p2Index(4, '接口响应时间应控制在 200ms 以内'), end: p2Index(4, '接口响应时间应控制在 200ms 以内') + '接口响应时间应控制在 200ms 以内'.length }),
  annotation({
    id: 'a5',
    body: '注意这里是第六章的重复条款，不是第八章。',
    author: '周越',
    createdAt: '2026-11-22T11:00:00.000Z',
    quote: '验收通过后进入质保期',
    contextBefore: '重复条款示例：',
    contextAfter: '。本条款在第八章',
    resolved: false,
  }, { start: p2Index(5, '验收通过后进入质保期'), end: p2Index(5, '验收通过后进入质保期') + '验收通过后进入质保期'.length }),
  annotation({
    id: 'a6',
    body: '质保期缺陷响应时限需要写明 SLA。',
    author: '陈默',
    createdAt: '2026-11-22T15:30:00.000Z',
    quote: '质保期内出现的缺陷由交付团队免费修复',
    contextBefore: '验收通过后进入质保期，',
    contextAfter: '。',
    resolved: false,
  }, { start: p2Index(6, '质保期内出现的缺陷由交付团队免费修复'), end: p2Index(6, '质保期内出现的缺陷由交付团队免费修复') + '质保期内出现的缺陷由交付团队免费修复'.length }),
  annotation({
    id: 'a7',
    body: '该能力已取消，批注需要人工确认去留。',
    author: '林晓',
    createdAt: '2026-11-23T09:45:00.000Z',
    quote: '第三方账号登录将在首版支持',
    contextBefore: '旧版本中即将被删除的段落：',
    contextAfter: '。',
    resolved: false,
  }, { start: p2Index(7, '第三方账号登录将在首版支持'), end: p2Index(7, '第三方账号登录将在首版支持') + '第三方账号登录将在首版支持'.length }),
];

function p2Index(paragraphIndexOneBased: number, needle: string): number {
  const paragraph = oldDoc.paragraphs[paragraphIndexOneBased];
  const localIndex = paragraph.text.indexOf(needle);
  if (localIndex < 0) throw new Error(`示例数据错误：${needle}`);
  let global = 0;
  for (let i = 0; i < paragraphIndexOneBased; i += 1) {
    global += oldDoc.paragraphs[i].text.length + 1;
  }
  return global + localIndex;
}
