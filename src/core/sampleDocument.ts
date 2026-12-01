import type { IssueType, Paragraph, ReviewIssue, TextSelection } from './types';
import { uid } from './id';

/** 确定性伪随机，保证验收数据可复现 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SENTENCES = [
  '修订工作需要逐段核对事实表述与时间线索，任何一个细节的偏差都可能影响整体可信度。',
  '作者在这一章里反复使用长句铺陈情绪，节奏偏慢，建议在关键转折处拆分句式以增强张力。',
  '人物动机的铺垫应当前置，否则读者在看到决定时会觉得突兀，难以与角色建立共情。',
  '场景描写兼顾了光线、声音与气味，氛围感充足，但部分形容词重复出现，需要做减法。',
  '对话承担的信息量较大，建议区分不同角色的语言习惯，避免所有人说话都像同一个人。',
  '这段回忆与主线时间线交叉出现，最好增加明确的过渡标记，防止读者迷失叙事顺序。',
  '数据引用需要标注来源与统计口径，正文中出现的百分比应与附录表格逐一对应。',
  '结尾留下的悬念与开篇伏笔形成呼应，结构完整，不过收束速度略快，可以再停留半拍。',
  '专有名词首次出现时应给出全称与简称说明，后续章节统一使用同一种写法。',
  '编辑加工时要保留作者的语言个性，修改的重点是准确性与可读性，而不是抹平风格。',
  '这一节的论证链条完整，论据与论点贴合，个别推断性表述宜调整为更审慎的措辞。',
  '章节标题与内容的匹配度可以再检查，标题承诺的问题应当在正文里得到明确回答。'
];

const ERROR_PAIRS: Array<{ wrong: string; right: string; label: string }> = [
  { wrong: '按步就班', right: '按部就班', label: '成语误用' },
  { wrong: '再接再励', right: '再接再厉', label: '错别字' },
  { wrong: '脉博', right: '脉搏', label: '错别字' },
  { wrong: '松驰', right: '松弛', label: '错别字' },
  { wrong: '鼎立相助', right: '鼎力相助', label: '成语误用' },
  { wrong: '趋之若骛', right: '趋之若鹜', label: '成语误用' },
  { wrong: '一诺千斤', right: '一诺千金', label: '成语误用' },
  { wrong: '言简意骇', right: '言简意赅', label: '错别字' },
  { wrong: '黄梁美梦', right: '黄粱美梦', label: '成语误用' },
  { wrong: '一如既往的前行', right: '一如既往地前行', label: '的地误用' }
];

const COMMENT_TITLES = [
  '事实核查',
  '逻辑衔接',
  '篇幅取舍',
  '语气一致性',
  '结构安排'
];

const COMMENT_BODIES = [
  '请确认此处表述与原始材料是否一致，并补充可核验的来源。',
  '这一段与上一段之间缺少过渡，读者可能跟不上论证的跳跃。',
  '细节描写虽生动，但与主线关联较弱，考虑压缩或移至附录。',
  '此处叙述口吻与全章的冷静基调不一致，建议调整措辞。',
  '该内容放在本章会打断节奏，是否调整到前一章末尾更合适？'
];

export interface SampleDocument {
  title: string;
  paragraphs: Paragraph[];
  issues: ReviewIssue[];
  charCount: number;
}

function buildParagraph(rng: () => number, index: number): Paragraph {
  const sentenceCount = 4 + Math.floor(rng() * 5);
  const parts: string[] = [];
  for (let i = 0; i < sentenceCount; i += 1) {
    parts.push(SENTENCES[Math.floor(rng() * SENTENCES.length)]);
  }
  const heading = index > 0 && index % 40 === 0 ? `第 ${Math.floor(index / 40) + 1} 节　` : '';
  return { id: `p_${String(index + 1).padStart(4, '0')}`, text: heading + parts.join(''), version: 1 };
}

function clampSelection(paragraphText: string, start: number, length: number): TextSelection {
  const safeStart = Math.max(0, Math.min(start, Math.max(0, paragraphText.length - 1)));
  const safeEnd = Math.min(paragraphText.length, safeStart + Math.max(1, length));
  return { start: safeStart, end: safeEnd };
}

/**
 * 生成约 targetChars 字的中文样本文档，并在均匀分布的段落上预置 issueCount 个问题。
 */
export function createSampleDocument(
  targetChars = 100_000,
  issueCount = 50,
  seed = 20261201
): SampleDocument {
  const rng = mulberry32(seed);
  const paragraphs: Paragraph[] = [];
  let charCount = 0;
  let index = 0;
  while (charCount < targetChars) {
    const paragraph = buildParagraph(rng, index);
    paragraphs.push(paragraph);
    charCount += paragraph.text.length;
    index += 1;
  }

  const issues: ReviewIssue[] = [];
  const types: IssueType[] = ['edit', 'comment', 'suggestion'];
  const now = Date.now();
  for (let i = 0; i < issueCount; i += 1) {
    const paragraphIndex = Math.floor((i + 0.5) * (paragraphs.length / issueCount));
    const paragraph = paragraphs[paragraphIndex];
    const type = types[i % types.length];
    let selection: TextSelection;
    let title: string;
    let body: string;
    let proposedText: string | null = null;

    if (type === 'comment') {
      selection = clampSelection(paragraph.text, 10 + Math.floor(rng() * 40), 12 + Math.floor(rng() * 14));
      title = COMMENT_TITLES[i % COMMENT_TITLES.length];
      body = COMMENT_BODIES[i % COMMENT_BODIES.length];
    } else {
      const pair = ERROR_PAIRS[i % ERROR_PAIRS.length];
      const insertAt = 20 + Math.floor(rng() * Math.max(1, paragraph.text.length - 60));
      paragraph.text = paragraph.text.slice(0, insertAt) + pair.wrong + paragraph.text.slice(insertAt);
      charCount += pair.wrong.length;
      const start = paragraph.text.indexOf(pair.wrong, Math.max(0, insertAt - 1));
      selection = { start, end: start + pair.wrong.length };
      title = pair.label;
      body =
        type === 'suggestion'
          ? `建议将「${pair.wrong}」修改为「${pair.right}」，可一键采纳。`
          : `此处「${pair.wrong}」应为「${pair.right}」，请在正文中改正后标记处理完成。`;
      proposedText = pair.right;
    }

    issues.push({
      id: uid('iss'),
      type,
      paragraphId: paragraph.id,
      selection,
      title,
      body,
      proposedText,
      status: 'open',
      createdAt: now + i,
      resolvedAt: null,
      resolvedParagraphVersion: null
    });
  }

  return { title: '十萬字級長篇樣稿（本地生成）', paragraphs, issues, charCount };
}
