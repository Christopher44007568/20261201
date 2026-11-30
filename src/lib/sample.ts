export const SAMPLE_TEMPLATE = `# 国家自然科学基金申请书

**申请人**：张三　**单位**：某某大学

<!-- @slot 立项依据 | required | max:400 -->

<!-- @slot 研究内容 | required | max:300 -->

<!-- @slot 研究方案 | required -->

<!-- @slot 参考文献 -->

<!-- @attachment 伦理审查批件 -->
<!-- @attachment 数据使用授权书 -->
<!-- @attachment 合作单位协议 -->

---

本人承诺以上材料真实有效。`

export const SAMPLE_CHAPTERS: { name: string; content: string }[] = [
  {
    name: '01-立项依据.md',
    content: `# 立项依据

## 研究意义

近年来，多模态学习在医学影像分析中展现出巨大潜力[^zhang2023]。

## 国内外研究现状

现有工作主要集中在单模态特征提取[^li2024]，跨模态对齐仍面临挑战。

[^zhang2023]: 张三等. 多模态医学影像综述. 计算机学报, 2023.
[^li2024]: Li et al. Cross-modal alignment survey. TMI, 2024.`,
  },
  {
    name: '02-研究内容.md',
    content: `# 研究内容

## 内容一：跨模态特征对齐

构建统一的特征嵌入空间。

## 内容二：小样本适配

研究低资源场景下的迁移策略。`,
  },
  {
    name: '02-研究内容-修改版.md',
    content: `# 研究内容

## 内容一（修订）

这是重复导入的另一版本，用于演示重复章节报告。`,
  },
  {
    name: '03-研究方案.md',
    content: `# 研究方案

## 技术路线

采用对比学习框架，分两阶段训练[^scheme]。

#### 实验设置

在三个公开数据集上验证。

[^scheme]: 技术路线详见附图。`,
  },
  {
    name: '04-参考文献.md',
    content: `# 参考文献

1. Zhang et al., 2023.
2. Li et al., 2024.`,
  },
]

export const SAMPLE_ATTACHMENTS = ['伦理审查批件.pdf', '数据使用授权书.pdf']
