import type { CorpusInputs, InputChapter, InputFile, InputParagraph } from './types.js';

/**
 * 生成内置示例：故意包含缺失章节、跨文件段落、重复哈希、
 * 悬空文件引用、重复 id、孤儿段落与章节环，便于演示全部修复路径。
 */
export function generateSampleInputs(): CorpusInputs {
  const chapters: InputChapter[] = [
    { id: 'ch-1', title: '第一章 总则', parentId: null, order: 1 },
    { id: 'ch-1-1', title: '1.1 适用范围', parentId: 'ch-1', order: 1 },
    { id: 'ch-1-2', title: '1.2 术语定义', parentId: 'ch-1', order: 2 },
    { id: 'ch-2', title: '第二章 流程', parentId: null, order: 2 },
    // 父章节 ch-missing 在输入中不存在 -> 缺失章节占位。
    { id: 'ch-3', title: '第三章 异常流程', parentId: 'ch-missing', order: 3 },
    // 故意构造环：ch-loop-a -> ch-loop-b -> ch-loop-a。
    { id: 'ch-loop-a', title: '环章节 A', parentId: 'ch-loop-b', order: 4 },
    { id: 'ch-loop-b', title: '环章节 B', parentId: 'ch-loop-a', order: 5 },
  ];

  const files: InputFile[] = [
    { id: 'f-001', path: 'corpus/part-001.jsonl', size: 12800, hash: 'fh-001' },
    { id: 'f-002', path: 'corpus/part-002.jsonl', size: 9400, hash: 'fh-002' },
    // f-999 故意不在清单中，制造悬空文件引用。
  ];

  const paragraphs: InputParagraph[] = [
    {
      id: 'p-0001',
      chapterId: 'ch-1-1',
      fileId: 'f-001',
      hash: 'h-alpha',
      text: '本规范适用于离线语料的分段整理与索引重建工作。',
      order: 1,
    },
    {
      id: 'p-0002',
      chapterId: 'ch-1-2',
      fileId: 'f-001',
      hash: 'h-beta',
      text: '章节是段落的容器，每个段落必须恰好归属一个章节。',
      order: 1,
    },
    {
      // 重复哈希 h-beta：与 p-0002 内容哈希相同。
      id: 'p-0003',
      chapterId: 'ch-1-2',
      fileId: 'f-002',
      hash: 'h-beta',
      text: '重复的段落内容用于验证哈希冲突检测能力。',
      order: 2,
    },
    {
      // 跨文件段落：同一段落在两个文件中有不同区间。
      id: 'p-0004',
      chapterId: 'ch-2',
      hash: 'h-gamma',
      text: '跨文件段落需要合并多个文件中的区间信息。',
      order: 1,
      spans: [
        { fileId: 'f-001', start: 120, end: 340 },
        { fileId: 'f-002', start: 0, end: 88 },
      ],
    },
    {
      // 悬空文件引用：f-999 不在清单中。
      id: 'p-0005',
      chapterId: 'ch-2',
      fileId: 'f-999',
      hash: 'h-delta',
      text: '该段落引用了清单中缺失的文件，引用必须保留并列出。',
      order: 2,
    },
    {
      // 孤儿段落：chapterId 指向不存在的章节。
      id: 'p-0006',
      chapterId: 'ch-ghost',
      fileId: 'f-002',
      hash: 'h-epsilon',
      text: '该段落引用的章节在章节 JSON 中完全缺失。',
      order: 1,
    },
    {
      // 无章节段落：进入孤儿桶。
      id: 'p-0007',
      chapterId: null,
      fileId: 'f-002',
      hash: 'h-zeta',
      text: '没有章节归属的段落统一进入孤儿桶章节。',
      order: 1,
    },
    // 重复段落 id：p-0001 再次出现。
    {
      id: 'p-0001',
      chapterId: 'ch-3',
      fileId: 'f-001',
      hash: 'h-dup-id',
      text: '重复的段落 id 记录，应被标记而不是静默覆盖。',
      order: 9,
    },
  ];

  return { chapters, paragraphs, files };
}

/**
 * 生成 10 万段落的压力数据（确定性伪随机，保证可重复）。
 * 全部在浏览器本地计算，不访问任何网络资源。
 */
export function generateLargeInputs(paragraphCount = 100_000): CorpusInputs {
  const chapterCount = 200;
  const chapters: InputChapter[] = [];
  for (let index = 0; index < chapterCount; index += 1) {
    const parent = index < 20 ? null : `ch-${Math.floor(index / 10) * 10}`;
    chapters.push({
      id: `ch-${index}`,
      title: `第 ${index + 1} 章 语料分段测试章节`,
      parentId: parent && parent !== `ch-${index}` ? parent : null,
      order: index,
    });
  }

  const files: InputFile[] = Array.from({ length: 40 }, (_unused, index) => ({
    id: `f-${String(index).padStart(3, '0')}`,
    path: `corpus/bulk/part-${String(index).padStart(3, '0')}.jsonl`,
    size: 50_000 + index * 137,
    hash: `bulk-file-hash-${index}`,
  }));

  const vocabulary = [
    '语料', '分段', '章节', '段落', '索引', '重建', '离线', '清单',
    '哈希', '区间', '检索', '倒排', '修复', '引用', '合并', '树结构',
  ];
  const paragraphs: InputParagraph[] = [];
  let state = 20261201;
  const random = (): number => {
    // xorshift32，确定性且无依赖。
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0xffffffff;
  };

  for (let index = 0; index < paragraphCount; index += 1) {
    const chapterIndex = index % chapterCount;
    const fileIndex = Math.floor(random() * files.length);
    const wordCount = 6 + Math.floor(random() * 10);
    const words: string[] = [];
    for (let wordIndex = 0; wordIndex < wordCount; wordIndex += 1) {
      words.push(vocabulary[Math.floor(random() * vocabulary.length)]);
    }
    paragraphs.push({
      id: `bp-${String(index).padStart(6, '0')}`,
      chapterId: `ch-${chapterIndex}`,
      fileId: files[fileIndex].id,
      hash: `bulk-hash-${index % (paragraphCount / 2)}`,
      text: `压力测试段落 ${index}：${words.join('')}，用于验证十万段落搜索性能。`,
      order: index,
    });
  }

  return { chapters, paragraphs, files };
}
