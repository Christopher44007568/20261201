import type {
  Reviewer,
  ReviewDocument,
  ReviewAnnotation,
  OpinionGroup,
} from "../types";

export const REVIEWERS: Reviewer[] = [
  {
    id: "reviewer-lin",
    name: "林知远",
    initials: "林",
    role: "城市交通研究",
    color: "#2f6f68",
    tint: "#e3f0ed",
  },
  {
    id: "reviewer-zhou",
    name: "周岑",
    initials: "周",
    role: "公共政策",
    color: "#b75b3f",
    tint: "#f7e9e3",
  },
  {
    id: "reviewer-shen",
    name: "沈禾",
    initials: "沈",
    role: "调研方法",
    color: "#4c68a8",
    tint: "#e8ecf8",
  },
  {
    id: "reviewer-ke",
    name: "柯然",
    initials: "柯",
    role: "学术编辑",
    color: "#8c5a96",
    tint: "#f1e8f3",
  },
];

export const SEED_DOCUMENT: ReviewDocument = {
  title: "城市慢行系统更新策略研究",
  subtitle: "基于中心城区 12 条街道的连续性与公平性观察",
  author: "城市空间实验室 · 陈默",
  version: "v3.2",
  updatedAt: "2026-12-01T09:18:00.000Z",
  sections: [
    { id: "section-intro", number: "01", title: "引言" },
    { id: "section-method", number: "02", title: "数据与方法" },
    { id: "section-findings", number: "03", title: "主要发现" },
    { id: "section-discussion", number: "04", title: "讨论与建议" },
  ],
  paragraphs: [
    {
      id: "para-01",
      sectionId: "section-intro",
      order: 1,
      kind: "lead",
      text: "在存量更新背景下，慢行系统已从单一的交通设施议题，转变为连接公共空间、社区生活与低碳出行的基础网络。",
    },
    {
      id: "para-02",
      sectionId: "section-intro",
      order: 2,
      kind: "body",
      text: "既有研究多从通达性、安全性与舒适性三个维度评价慢行环境，但对不同群体使用能力的讨论仍显不足。",
    },
    {
      id: "para-03",
      sectionId: "section-method",
      order: 1,
      kind: "body",
      text: "本研究选取中心城区 12 条主次干道作为样本，结合街道断面测绘、连续一周的移动观测和居民问卷，识别影响步行连续性的关键节点。",
    },
    {
      id: "para-04",
      sectionId: "section-method",
      order: 2,
      kind: "body",
      text: "问卷于 2026 年 3 月至 4 月发放，共回收有效问卷 1,248 份。样本覆盖 18 至 75 岁居民，并按街道类型进行了配额控制。",
    },
    {
      id: "para-05",
      sectionId: "section-method",
      order: 3,
      kind: "body",
      text: "为降低样本偏差，研究将通勤时段与非通勤时段分开统计，并对缺失值采用多重插补。相关变量定义见表 1。",
    },
    {
      id: "para-06",
      sectionId: "section-findings",
      order: 1,
      kind: "lead",
      text: "调查结果表明，连续性不足是居民放弃步行出行的首要原因。约六成受访者表示，绕行距离过长会直接改变其出行方式。",
    },
    {
      id: "para-07",
      sectionId: "section-findings",
      order: 2,
      kind: "body",
      text: "在交叉口层面，等待时间超过 90 秒显著降低步行体验，这一问题在商业街区与学校周边更为集中。",
    },
    {
      id: "para-08",
      sectionId: "section-findings",
      order: 3,
      kind: "body",
      text: "值得关注的是，不同年龄群体对安全感的感知差异明显。老年人更在意机动车礼让与路面高差，年轻人则更关注夜间照明和骑行冲突。",
    },
    {
      id: "para-09",
      sectionId: "section-discussion",
      order: 1,
      kind: "body",
      text: "因此，更新策略应从单点改造转向连续网络修复，优先打通断点、缩短过街等待，并同步改善街道界面的可识别性。",
    },
    {
      id: "para-10",
      sectionId: "section-discussion",
      order: 2,
      kind: "body",
      text: "同时，应建立跨部门协同机制，将慢行网络纳入年度建设计划和街区更新单元，避免项目碎片化。",
    },
    {
      id: "para-11",
      sectionId: "section-discussion",
      order: 3,
      kind: "body",
      text: "研究仍存在样本覆盖与因果识别方面的限制，后续可结合自然实验进一步检验更新措施的实际效果。",
    },
  ],
};

interface SeedAnnotation {
  id: string;
  reviewerId: string;
  paragraphId: string;
  quote: string;
  comment: string;
  tags: string[];
  createdAt: string;
}

const seedAnnotations: SeedAnnotation[] = [
  {
    id: "annotation-01",
    reviewerId: "reviewer-lin",
    paragraphId: "para-02",
    quote: "通达性、安全性与舒适性三个维度",
    comment:
      "三个维度划分清楚，但缺少公平性维度。不同群体获得慢行资源的机会差异，应进入分析框架。",
    tags: ["理论框架", "公平性"],
    createdAt: "2026-11-27T02:18:00.000Z",
  },
  {
    id: "annotation-02",
    reviewerId: "reviewer-zhou",
    paragraphId: "para-02",
    quote: "通达性、安全性与舒适性三个维度",
    comment:
      "建议把“公平性”放在框架句里显性化，而不是只在后一句以“使用能力”暗示。",
    tags: ["理论框架", "公平性", "措辞"],
    createdAt: "2026-11-27T03:42:00.000Z",
  },
  {
    id: "annotation-03",
    reviewerId: "reviewer-shen",
    paragraphId: "para-06",
    quote: "连续性不足是居民放弃步行出行的首要原因",
    comment:
      "“首要原因”的表述强于现有证据，建议补充比例、置信区间与竞争性解释。",
    tags: ["证据强度", "结论"],
    createdAt: "2026-11-27T06:10:00.000Z",
  },
  {
    id: "annotation-04",
    reviewerId: "reviewer-zhou",
    paragraphId: "para-06",
    quote: "约六成受访者表示",
    comment: "请给出精确比例和置信区间，并与表 3 的统计口径对齐。",
    tags: ["数据", "证据强度"],
    createdAt: "2026-11-28T01:25:00.000Z",
  },
  {
    id: "annotation-05",
    reviewerId: "reviewer-zhou",
    paragraphId: "para-07",
    quote: "等待时间超过 90 秒",
    comment:
      "90 秒阈值的来源需要补充引用；如果是本研究设定，请说明选择依据。",
    tags: ["引用", "证据强度"],
    createdAt: "2026-11-28T02:08:00.000Z",
  },
  {
    id: "annotation-06",
    reviewerId: "reviewer-shen",
    paragraphId: "para-07",
    quote: "等待时间超过 90 秒",
    comment:
      "建议补充不同时段的等待时间分布，当前结论对早晚高峰的差异交代不足。",
    tags: ["数据", "差异"],
    createdAt: "2026-11-28T04:36:00.000Z",
  },
  {
    id: "annotation-07",
    reviewerId: "reviewer-lin",
    paragraphId: "para-08",
    quote: "不同年龄群体对安全感的感知差异明显",
    comment: "这个发现很有价值，建议在摘要中提前呈现，并作为讨论部分的线索。",
    tags: ["结论", "提炼"],
    createdAt: "2026-11-28T07:20:00.000Z",
  },
  {
    id: "annotation-08",
    reviewerId: "reviewer-ke",
    paragraphId: "para-09",
    quote: "从单点改造转向连续网络修复",
    comment: "核心建议应更醒目，可作为章节小标题的一部分，便于读者快速抓住。",
    tags: ["建议", "提炼"],
    createdAt: "2026-11-29T00:12:00.000Z",
  },
  {
    id: "annotation-09",
    reviewerId: "reviewer-zhou",
    paragraphId: "para-10",
    quote: "建立跨部门协同机制",
    comment: "需要明确牵头部门与协同清单，否则建议难以落地。",
    tags: ["政策", "可执行性"],
    createdAt: "2026-11-29T02:55:00.000Z",
  },
  {
    id: "annotation-10",
    reviewerId: "reviewer-ke",
    paragraphId: "para-10",
    quote: "纳入年度建设计划和街区更新单元",
    comment: "建议补一个三年实施时间表，并说明资金来源与责任边界。",
    tags: ["政策", "可执行性", "时间表"],
    createdAt: "2026-11-29T06:30:00.000Z",
  },
  {
    id: "annotation-11",
    reviewerId: "reviewer-zhou",
    paragraphId: "para-04",
    quote: "有效回收率为 86.4%",
    comment: "回收率与表 2 不一致，请核对原始记录并统一表述。",
    tags: ["数据", "一致性"],
    createdAt: "2026-11-26T09:14:00.000Z",
  },
  {
    id: "annotation-12",
    reviewerId: "reviewer-lin",
    paragraphId: "para-01",
    quote: "连接公共空间、社区生活与低碳出行的基础网络",
    comment: "开头的定义很好，但可以再说明它与完整街道理念之间的关系。",
    tags: ["概念", "文献"],
    createdAt: "2026-11-26T08:05:00.000Z",
  },
];

interface SeedGroup {
  id: string;
  title: string;
  summary: string;
  tags: string[];
  memberIds: string[];
}

const seedGroups: SeedGroup[] = [
  {
    id: "group-01",
    title: "理论框架需要补充公平性维度",
    summary:
      "两位审稿人从不同角度指向同一问题：现有三维框架未显性处理群体差异，建议在概念与测量层面同时补充。",
    tags: ["理论框架", "公平性"],
    memberIds: ["annotation-01", "annotation-02"],
  },
  {
    id: "group-02",
    title: "结论表述需要证据边界",
    summary:
      "核心结论的证据强度需要收敛，补充精确比例与置信区间后再使用因果性措辞。",
    tags: ["证据强度", "结论"],
    memberIds: ["annotation-03", "annotation-04"],
  },
  {
    id: "group-03",
    title: "过街等待时间的数据依据不足",
    summary:
      "同一处引用收到重叠意见，均要求补充 90 秒阈值的来源与分时段数据。",
    tags: ["引用", "数据", "证据强度"],
    memberIds: ["annotation-05", "annotation-06"],
  },
  {
    id: "group-04",
    title: "年龄差异发现值得前置",
    summary: "该发现具有摘要与讨论价值，可提升文章贡献的可见度。",
    tags: ["结论", "提炼"],
    memberIds: ["annotation-07"],
  },
  {
    id: "group-05",
    title: "核心建议需要更醒目",
    summary: "把连续网络修复提升为章节级信息，减少读者检索成本。",
    tags: ["建议", "提炼"],
    memberIds: ["annotation-08"],
  },
  {
    id: "group-06",
    title: "跨部门机制需明确责任主体",
    summary:
      "两条意见互补：一条关注牵头部门，另一条要求时间表与资金边界，可合并为可执行的修订任务。",
    tags: ["政策", "可执行性"],
    memberIds: ["annotation-09", "annotation-10"],
  },
  {
    id: "group-07",
    title: "样本与回收率需要核对",
    summary: "原引用已不在当前段落中，需要作者回查原始数据与表格。",
    tags: ["数据", "一致性"],
    memberIds: ["annotation-11"],
  },
  {
    id: "group-08",
    title: "开篇概念可连接完整街道",
    summary: "补充与完整街道理念的关系，有助于建立理论定位。",
    tags: ["概念", "文献"],
    memberIds: ["annotation-12"],
  },
];

export function createSeedAnnotations(): ReviewAnnotation[] {
  return seedAnnotations.map((annotation) => {
    const paragraph = SEED_DOCUMENT.paragraphs.find(
      (item) => item.id === annotation.paragraphId,
    );
    const start = paragraph?.text.indexOf(annotation.quote) ?? -1;
    return {
      id: annotation.id,
      reviewerId: annotation.reviewerId,
      paragraphId: annotation.paragraphId,
      quote: annotation.quote,
      comment: annotation.comment,
      tags: [...annotation.tags],
      createdAt: annotation.createdAt,
      anchor: {
        paragraphId: annotation.paragraphId,
        quote: annotation.quote,
        start: Math.max(start, 0),
        end: start >= 0 ? start + annotation.quote.length : 0,
        resolvedText: start >= 0 ? annotation.quote : "",
        sectionIdAtCreation: paragraph?.sectionId ?? "",
        orderAtCreation: paragraph?.order ?? 0,
        lastResolvedAt: "2026-12-01T09:18:00.000Z",
      },
      anchorStatus: start >= 0 ? "active" : "invalid",
      anchorNote:
        start >= 0
          ? ""
          : "引用文本不在当前段落中；原始锚点已保留，需人工复核。",
    };
  });
}

export function createSeedGroups(
  annotations: ReviewAnnotation[],
): OpinionGroup[] {
  const annotationMap = new Map(annotations.map((item) => [item.id, item]));
  return seedGroups.map((group, index) => {
    const now = "2026-12-01T09:18:00.000Z";
    return {
      id: group.id,
      title: group.title,
      summary: group.summary,
      tags: [...group.tags],
      order: index + 1,
      createdAt: "2026-11-29T08:00:00.000Z",
      updatedAt: now,
      ...(group.memberIds.length > 1
        ? {
            mergeInfo: {
              sourceGroupIds: group.memberIds.map((id) => `seed-${id}`),
              sourceGroupTitles: group.memberIds.map(
                (id) => annotationMap.get(id)?.comment.slice(0, 18) ?? "来源意见",
              ),
              mergedAt: "2026-11-30T02:14:00.000Z",
              mergedBy: "陈默",
            },
          }
        : {}),
      members: group.memberIds.flatMap((annotationId) => {
        const annotation = annotationMap.get(annotationId);
        if (!annotation) return [];
        const reviewer = REVIEWERS.find(
          (item) => item.id === annotation.reviewerId,
        );
        if (!reviewer) return [];
        return [
          {
            annotationId,
            sourceGroupId: group.id,
            sourceGroupTitle: group.title,
            reviewerId: reviewer.id,
            reviewerName: reviewer.name,
            reviewerInitials: reviewer.initials,
            reviewerColor: reviewer.color,
            quote: annotation.quote,
            comment: annotation.comment,
            tags: [...annotation.tags],
            anchorStatus: annotation.anchorStatus,
            anchorNote: annotation.anchorNote,
            addedAt: annotation.createdAt,
          },
        ];
      }),
    } satisfies OpinionGroup;
  });
}
