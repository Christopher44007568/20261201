export const SAMPLE_DOCUMENT = `# 项目手册

这是一份用于演示长文档目录与稳定锚点的本地文档。所有内容只保存在当前浏览器中，不会发送到任何服务。

在正文中可以使用 \`[[快速开始]]\` 这样的自动引用，也可以使用 \`[发布流程](#发布与运维)\` 这样的 Markdown 链接。调整章节顺序后，自动引用会显示新的章节编号，链接的可访问名称也会同步变化。

{{toc}}

# 快速开始

## 环境准备

安装 Node.js 22 或更高版本，并在项目根目录运行依赖安装。编辑器、目录和预览均在浏览器内完成。

### 安装

\`\`\`bash
npm install
npm run dev
\`\`\`

安装完成后打开终端输出的本地地址。这里没有后端服务，也没有账号登录。

## 第一份文档

新建文档后直接输入 Markdown 标题。标题会自动生成稳定锚点，并与右侧目录保持一致。

> 提示：重复标题会自动获得唯一后缀，跳级标题仍会出现在正确的目录层级中。

## 检查清单

- [x] 创建标题
- [x] 添加自动引用
- [ ] 调整章节顺序
- [ ] 预览并一次性提交

# 发布与运维

发布前请完成预检查、备份和变更记录。正文引用可写作 [[#发布与运维|发布规范]]。

## 预检查

确认目录没有断链，旧锚点仍可访问，引用链接指向预期章节。

## 发布步骤

1. 记录当前滚动位置
2. 生成重排预览
3. 检查正文引用与可访问名称
4. 一次性提交修改

## 检查清单

- [ ] 静态资源可访问
- [ ] 没有外部网络请求
- [ ] 重复标题锚点唯一

# 架构设计

本工具采用“解析索引 + 展示快照”的本地架构。索引只重新解析内容发生变化的章节。

<a id="old-architecture"></a>
## 服务边界

**没有后端。** 文档存储在浏览器本地状态中，刷新页面前可导出原文。

旧文档中的锚点可以继续使用：[旧架构入口](#old-architecture)。

### 数据流

原始文本先按标题切块，再通过内容哈希复用未变化章节。ID 分配、目录编号和引用解析在最终索引阶段统一完成。

## 可访问性

目录项和正文引用都拥有完整的可访问名称。重排提交前，可以逐项查看编号与名称变化。

# 常见问题

## 为什么标题会获得后缀？

相同标题需要唯一锚点，因此第二次出现时会获得 \`-2\` 后缀。处理顺序是确定性的，同一文档重复解析会得到相同映射。

## 旧锚点会被覆盖吗？

不会。标题上的 \`{#custom-id}\` 或紧邻标题的 \`<a id="custom-id"></a>\` 会优先保留。

## 检查清单

- 是否保留旧链接
- 是否显示空章节
- 是否能撤销并恢复滚动位置

# 空章节

# 附录

## 引用速查

自动引用：[[架构设计]]

带自定义文字的引用：[[#可访问性|可访问名称怎么生成？]]

Markdown 内部链接：[回到项目手册](#项目手册)

## 当前章节映射

同一份文档重复应用索引时，标题 ID、目录编号和引用解析结果应保持一致。
`;

function paragraph(seed: number, length = 280): string {
  const fragments = [
    '增量索引只在章节内容哈希变化时重建该章节的词法信息。',
    '目录编号根据当前标题层级重新计算，但稳定锚点不随排序改变。',
    '每一次重排都会先生成只读预览，不会立即写入正文。',
    '引用链接的可访问名称包含目标章节编号、标题和空章节状态。',
    '浏览器本地快照记录编辑器、预览区和目录栏的滚动位置。'
  ];
  let text = '';
  let cursor = seed;
  while (text.length < length) {
    text += fragments[cursor % fragments.length];
    cursor += 1;
  }
  return text.slice(0, length);
}

export function createStressDocument(minimumCharacters = 200_000): string {
  const chapters: string[] = [];
  let chapterIndex = 0;

  while (chapters.join('\n').length < minimumCharacters) {
    chapterIndex += 1;
    const sections: string[] = [
      `# 第 ${chapterIndex} 章 · ${chapterIndex === 1 ? '项目总览' : '工程实践'}`,
      `本章用于验收长文档增量更新。章节序号 ${chapterIndex}，初次载入时只建立一次索引。`,
      `本章自动引用：[[第 1 章 · 项目总览]]。`
    ];

    for (let sectionIndex = 1; sectionIndex <= 10; sectionIndex += 1) {
      sections.push(`## ${sectionIndex}. ${sectionIndex % 3 === 0 ? '检查清单' : `实践主题 ${sectionIndex}`}`);

      if (sectionIndex === 5) {
        sections.push(
          `<a id="legacy-${chapterIndex}-${sectionIndex}"></a>\n### 旧锚点迁移`
        );
      }

      if (sectionIndex === 8) {
        sections.push('');
        continue;
      }

      sections.push(paragraph(chapterIndex * 31 + sectionIndex));
      sections.push(paragraph(chapterIndex * 17 + sectionIndex * 7));
      sections.push('');
      sections.push(`- 引用 [[#legacy-${chapterIndex}-5|第 ${chapterIndex} 章旧锚点]]`);
      sections.push('- 本地运行，不发起网络请求');
      sections.push('- 重排前可预览全部变化');
      sections.push('');
      sections.push(paragraph(chapterIndex + sectionIndex, 240));
    }

    chapters.push(sections.join('\n'));
  }

  return chapters.join('\n\n');
}
