/** 内置示例：同一份口述史档案的两位转录者版本。 */
import type { Citation, Transcript } from './types.js';

export const transcriptA: Transcript = {
  id: 'A',
  label: '转录者甲（2019 版）',
  paragraphs: [
    {
      id: 'p1',
      speaker: '访谈员',
      page: 1,
      sentences: [
        { id: 's1', text: '请您回忆一下一九七三年冬天的情况。', unintelligible: false },
        { id: 's2', text: '当时您在哪里工作？', unintelligible: false },
      ],
    },
    {
      id: 'p2',
      speaker: '受访者',
      page: 1,
      sentences: [
        { id: 's1', text: '那时我在县里的农机站。', unintelligible: false },
        { id: 's2', text: '冬天主要修理水泵和拖拉机。', unintelligible: false },
        { id: 's3', text: '有一次大雪封了路。', unintelligible: false },
      ],
    },
    {
      id: 'p3',
      speaker: '受访者',
      page: 2,
      sentences: [
        { id: 's1', text: '我们走了二十里山路去送零件。', unintelligible: false },
        { id: 's2', text: '到村里已经是后半夜了。', unintelligible: false },
      ],
    },
    {
      id: 'p4',
      speaker: '受访者',
      page: 2,
      sentences: [
        { id: 's1', text: '那段路现在修成公路了。', unintelligible: false },
      ],
    },
    {
      id: 'p5',
      speaker: '访谈员',
      page: 2,
      sentences: [
        { id: 's1', text: '您还记得同行的都有谁吗？', unintelligible: false },
      ],
    },
    {
      id: 'p6',
      speaker: '受访者',
      page: 3,
      sentences: [
        { id: 's1', text: '有老周和小马。', unintelligible: false },
        { id: 's2', text: '[无法辨认]', unintelligible: true },
        { id: 's3', text: '还有站里的会计。', unintelligible: false },
      ],
    },
  ],
};

export const transcriptB: Transcript = {
  id: 'B',
  label: '转录者乙（2023 复听版）',
  paragraphs: [
    {
      id: 'p1',
      speaker: '访谈员',
      page: 1,
      sentences: [
        // 纯格式差异：多了顿读、句末标点不同
        { id: 's1', text: '请您回忆一下，一九七三年冬天的情况！', unintelligible: false },
        { id: 's2', text: '当时您在哪里工作？', unintelligible: false },
      ],
    },
    {
      id: 'p2',
      speaker: '受访者',
      page: 1,
      sentences: [
        { id: 's1', text: '那时我在县里的农机站。', unintelligible: false },
        // 内容差异：多了“是”
        { id: 's2', text: '冬天主要是修理水泵和拖拉机。', unintelligible: false },
      ],
    },
    {
      // 分段变化：乙把“大雪封路”独立成段
      id: 'p2b',
      speaker: '受访者',
      page: 1,
      sentences: [
        { id: 's1', text: '有一次大雪封了路。', unintelligible: false },
      ],
    },
    {
      id: 'p3',
      speaker: '受访者',
      page: 2,
      sentences: [
        // 乙删除了“到村里已经是后半夜了。”
        { id: 's1', text: '我们走了二十里山路去送零件。', unintelligible: false },
      ],
    },
    {
      id: 'p5',
      // 说话人标注差异 + 页码判断差异
      speaker: '采访者',
      page: 3,
      sentences: [
        { id: 's1', text: '您还记得同行的都有谁吗？', unintelligible: false },
      ],
    },
    {
      id: 'p6',
      speaker: '受访者',
      page: 3,
      sentences: [
        { id: 's1', text: '有老周和小马。', unintelligible: false },
        // 不可识别标记被复听解析
        { id: 's2', text: '好像还有一位姓赵的。', unintelligible: false },
        { id: 's3', text: '还有站里的会计。', unintelligible: false },
      ],
    },
    {
      // 顺序调整：该段在乙稿中移到末尾
      id: 'p4',
      speaker: '受访者',
      page: 3,
      sentences: [
        { id: 's1', text: '那段路现在修成公路了。', unintelligible: false },
      ],
    },
    {
      // 乙新增的一句
      id: 'p7',
      speaker: '受访者',
      page: 3,
      sentences: [
        { id: 's1', text: '可惜老周前年已经过世了。', unintelligible: false },
      ],
    },
  ],
};

/** 下游引用示例：基于基线版本 A 的“页码 + 页内序号”。 */
export const sampleCitations: Citation[] = [
  { id: 'c1', page: 2, ordinal: 1, note: '《农机站口述史》脚注 12' },
  { id: 'c2', page: 2, ordinal: 3, note: '《县志交通卷》引文 7' },
  { id: 'c3', page: 3, ordinal: 2, note: '同行者名单考证' },
  { id: 'c4', page: 2, ordinal: 2, note: '《夜路送件》段落引文' },
];
