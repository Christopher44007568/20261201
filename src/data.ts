import type {
  AppState,
  AttachmentPage,
  AttachmentVersion,
  CitationRecord,
  Manuscript,
  SourceRecord,
} from "./types";

const page = (number: number, heading: string, paragraphs: string[]): AttachmentPage => ({
  number,
  heading,
  paragraphs,
});

const sourceOneV1: AttachmentVersion = {
  id: "src-archive-v1",
  label: "v1 · 投稿版",
  fileName: "档案的肌理_投稿版.pdf",
  sizeLabel: "8.4 MB",
  importedAt: "2026-09-18",
  pageCount: 46,
  sections: [
    { id: "archive-intro", label: "引言", pageNumber: 1 },
    { id: "archive-material", label: "二 · 档案的物质性", pageNumber: 18 },
    { id: "archive-space", label: "三 · 地方档案与空间叙事", pageNumber: 23 },
    { id: "archive-digital", label: "四 · 数字转译的边界", pageNumber: 35 },
  ],
  pages: [
    page(23, "三 · 地方档案与空间叙事", [
      "地方档案并不只是城市历史的被动容器。它以编目、排序与归档的日常实践，参与塑造人们对街区的感知。",
      "当研究者把一批街道照片重新放入城市叙事时，照片背面的手写日期、编者批注与折痕，都会成为解释记忆的物质线索。",
    ]),
    page(24, "3.2 记忆的索引", [
      "档案并非记忆的替代物，而是记忆得以被再次调用的索引。索引的价值不只来自其记录了什么，也来自它如何把分散的经验组织成可检索的关系。",
      "在这一意义上，数字化不是把纸张简单扫描为图像。真正关键的是保留原件的序列、边界与使用痕迹，使后来的读者仍能理解一次选择为何发生。",
      "如果只保留全文而不保留页码与版式，引用就可能失去它在原件中的位置。位置并非装饰，它让论证能够被返回、被核对，也被重新解释。",
    ]),
    page(25, "3.3 被折叠的街区", [
      "城市更新档案中反复出现的空地照片，往往被后来的叙述者用来证明某种“消失”。但原始图注显示，这些空地也曾被用作临时集市。",
      "同一张照片在不同版本的档案说明中获得不同含义。这说明档案的意义并不完全封闭在图像内部，还取决于它被置于怎样的序列之中。",
    ]),
    page(26, "三 · 本章小结", [
      "地方档案提供的不是一条通往过去的直线，而是一组可以反复返回的坐标。研究者需要同时标注内容的来源与位置，才能让他人复核论证的路径。",
    ]),
    page(31, "四 · 数字转译的边界", [
      "全文检索提升了材料的可见度，却容易把不同层级的文本压平。页眉、边注与图注一旦脱离原版式，便很难判断它们在论证中的分量。",
      "因此，数字档案的可用性不仅取决于识别准确率，也取决于界面是否允许读者回到原件的具体位置。",
    ]),
  ],
};

const sourceTwoV3: AttachmentVersion = {
  id: "src-lieux-v3",
  label: "v3 · 中译本修订",
  fileName: "场所与记忆_中译本_v3.pdf",
  sizeLabel: "12.1 MB",
  importedAt: "2026-10-02",
  pageCount: 312,
  sections: [
    { id: "lieux-intro", label: "导论", pageNumber: 1 },
    { id: "lieux-ch2", label: "第二章 · 记忆与历史", pageNumber: 63 },
    { id: "lieux-ch3", label: "第三章 · 记忆的场所", pageNumber: 91 },
  ],
  pages: [
    page(63, "第二章 · 记忆与历史", [
      "记忆与历史远非同义词。历史是一种对过去的智性重构，而记忆则是始终由活着的社会群体所承载、不断演变的生命关系。",
      "历史把记忆放在尺度之外，记忆则把历史重新放回具体的情感与场所之中。二者之间的张力，构成了我们理解集体认同的重要入口。",
    ]),
    page(64, "2.1 记忆的场所", [
      "所谓记忆的场所，并不是记忆自然附着其上的容器。它们是社会主动建立、维护并反复使用的象征节点。",
    ]),
  ],
};

const sourceThreeV2: AttachmentVersion = {
  id: "src-media-v2",
  label: "v2 · 重印本",
  fileName: "媒介考古学导论_v2.pdf",
  sizeLabel: "6.7 MB",
  importedAt: "2026-08-11",
  pageCount: 228,
  sections: [
    { id: "media-ch1", label: "第一章 · 技术记忆", pageNumber: 12 },
    { id: "media-ch2", label: "第二章 · 物质性转向", pageNumber: 47 },
  ],
  pages: [
    page(18, "第一章 · 技术记忆", [
      "媒介考古学拒绝把技术史写成线性进步的故事。它更关心被遗忘的设备、失败的标准，以及它们如何潜伏在当下的使用习惯中。",
      "从这一视角看，数字化并不是纸张的终点，而是一次介质之间的翻译。翻译总会有所保留，也总会有所遗失。",
    ]),
  ],
};

export const seedSources: SourceRecord[] = [
  {
    id: "source-archive",
    title: "档案的肌理：城市记忆的数字转译",
    authors: "张岚",
    year: "2023",
    kind: "期刊论文",
    collection: "城市研究",
    accent: "#45644d",
    activeVersionId: sourceOneV1.id,
    versions: [sourceOneV1],
    note: "重点讨论地方档案的物质性与数字转译中的位置信息。",
    tags: ["档案", "城市记忆", "数字人文"],
  },
  {
    id: "source-lieux",
    title: "场所与记忆",
    authors: "皮埃尔·诺拉",
    year: "1989",
    kind: "专著",
    collection: "记忆研究",
    accent: "#9b6243",
    activeVersionId: sourceTwoV3.id,
    versions: [sourceTwoV3],
    note: "区分历史与记忆，并讨论“记忆的场所”如何被社会建构。",
    tags: ["集体记忆", "场所", "历史"],
  },
  {
    id: "source-media",
    title: "媒介考古学导论",
    authors: "沃尔夫冈·恩斯特",
    year: "2017",
    kind: "专著",
    collection: "媒介理论",
    accent: "#6d647b",
    activeVersionId: sourceThreeV2.id,
    versions: [sourceThreeV2],
    note: "媒介考古学的方法论梳理，关注技术记忆与被遗忘的媒介。",
    tags: ["媒介考古", "技术记忆"],
  },
];

export const seedCitations: CitationRecord[] = [
  {
    id: "cite-1",
    referenceNumber: 1,
    sourceId: "source-archive",
    versionId: sourceOneV1.id,
    locator: { type: "page", page: 24 },
    quote: "档案并非记忆的替代物，而是记忆得以被再次调用的索引。",
    status: "verified",
    linkedAt: "2026-11-21 14:32",
    history: [
      {
        at: "2026-11-21 14:32",
        text: "关联至投稿版第 24 页。",
      },
    ],
  },
  {
    id: "cite-2",
    referenceNumber: 2,
    sourceId: "source-lieux",
    versionId: sourceTwoV3.id,
    locator: {
      type: "section",
      sectionId: "lieux-ch2",
      sectionLabel: "第二章 · 记忆与历史",
    },
    quote: "历史是一种对过去的智性重构，而记忆则始终由活着的社会群体所承载。",
    status: "verified",
    linkedAt: "2026-11-22 09:10",
    history: [
      {
        at: "2026-11-22 09:10",
        text: "关联至中译本修订版章节「第二章 · 记忆与历史」。",
      },
    ],
  },
  {
    id: "cite-3",
    referenceNumber: 3,
    sourceId: "source-archive",
    versionId: sourceOneV1.id,
    locator: { type: "page", page: 31 },
    quote: "全文检索提升了材料的可见度，却容易把不同层级的文本压平。",
    status: "verified",
    linkedAt: "2026-11-23 16:45",
    history: [
      {
        at: "2026-11-23 16:45",
        text: "关联至投稿版第 31 页。",
      },
    ],
  },
  {
    id: "cite-4",
    referenceNumber: 4,
    sourceId: "source-media",
    versionId: sourceThreeV2.id,
    locator: { type: "page", page: 18 },
    quote: "数字化并不是纸张的终点，而是一次介质之间的翻译。",
    status: "verified",
    linkedAt: "2026-11-24 11:08",
    history: [
      {
        at: "2026-11-24 11:08",
        text: "关联至重印本第 18 页。",
      },
    ],
  },
];

export const seedManuscript: Manuscript = {
  title: "城市记忆的再媒介化",
  subtitle: "第四章 · 地方档案与数字叙事",
  author: "林见微",
  updatedAt: "今天 14:06",
  wordCount: "3,842 字",
  paragraphs: [
    {
      id: "p-1",
      runs: [
        {
          type: "text",
          text: "城市并不是一处等待被记录的静止背景。相反，它通过档案、影像与日常叙述不断被重新编排。地方档案馆收藏的街道照片、规划图纸与口述记录，共同构成了一套关于过去的可检索秩序。值得追问的是，这套秩序究竟如何参与当下的城市想象？",
        },
        { type: "citation", citationId: "cite-1" },
        {
          type: "text",
          text: " 当一张照片从私人相册进入公共档案，它获得的不仅是一个编号，也获得了被反复引用的可能。",
        },
      ],
    },
    {
      id: "p-2",
      runs: [
        {
          type: "text",
          text: "在这一过程中，记忆与历史的区分显得尤为关键。历史试图对过去作出解释，而记忆则更依赖具体群体、情感与场所的持续维系。",
        },
        { type: "citation", citationId: "cite-2" },
        {
          type: "text",
          text: " 因此，记忆场所并不是记忆自发停留的地方。它需要被建立、被维护，也需要在每一次回访中重新确认。",
        },
      ],
    },
    {
      id: "p-3",
      runs: [
        {
          type: "text",
          text: "数字化的介入改变了这种确认方式。全文检索让研究者能够迅速穿越卷宗，却也把页眉、边注和图注压缩成同质的文本流。位置信息一旦脱落，论证就难以被准确复核。",
        },
        { type: "citation", citationId: "cite-3" },
        {
          type: "text",
          text: " 这正是本地引文工具需要回应的问题：引文不仅要说明“出自哪里”，还应保存“在原件何处”。",
        },
      ],
    },
    {
      id: "p-4",
      runs: [
        {
          type: "text",
          text: "与线性进步的技术史不同，媒介考古学更关注那些被遗忘的设备、失败的标准，以及它们如何潜伏在当下的使用习惯中。数字化并不是纸张的终点，而是一次介质之间的翻译。",
        },
        { type: "citation", citationId: "cite-4" },
        {
          type: "text",
          text: " 翻译总会有所保留，也总会有所遗失；而好的引文界面，应当让这些遗失变得可见。",
        },
      ],
    },
  ],
};

export const createSeedState = (): AppState => ({
  manuscript: structuredClone(seedManuscript),
  sources: structuredClone(seedSources),
  citations: structuredClone(seedCitations),
  selectedSourceId: "source-archive",
  selectedCitationId: "cite-1",
  panelTab: "source",
});

export const replacementPages: AttachmentPage[] = [
  page(26, "三 · 地方档案与空间叙事", [
    "地方档案并不只是城市历史的被动容器。它以编目、排序与归档的日常实践，参与塑造人们对街区的感知。",
    "当研究者把一批街道照片重新放入城市叙事时，照片背面的手写日期、编者批注与折痕，都会成为解释记忆的物质线索。",
  ]),
  page(27, "3.2 记忆的索引", [
    "档案并非记忆的替代物，而是记忆得以被再次调用的索引。索引的价值不只来自其记录了什么，也来自它如何把分散的经验组织成可检索的关系。",
    "在这一意义上，数字化不是把纸张简单扫描为图像。真正关键的是保留原件的序列、边界与使用痕迹，使后来的读者仍能理解一次选择为何发生。",
    "再版中新增了一节关于“可返回性”的讨论。位置并非装饰，它让论证能够被返回、被核对，也被重新解释。",
  ]),
  page(28, "3.3 被折叠的街区", [
    "城市更新档案中反复出现的空地照片，往往被后来的叙述者用来证明某种“消失”。但原始图注显示，这些空地也曾被用作临时集市。",
    "同一张照片在不同版本的档案说明中获得不同含义。这说明档案的意义并不完全封闭在图像内部，还取决于它被置于怎样的序列之中。",
  ]),
  page(29, "三 · 本章小结", [
    "地方档案提供的不是一条通往过去的直线，而是一组可以反复返回的坐标。研究者需要同时标注内容的来源与位置，才能让他人复核论证的路径。",
  ]),
  page(34, "四 · 数字转译的边界", [
    "全文检索提升了材料的可见度，却容易把不同层级的文本压平。页眉、边注与图注一旦脱离原版式，便很难判断它们在论证中的分量。",
    "因此，数字档案的可用性不仅取决于识别准确率，也取决于界面是否允许读者回到原件的具体位置。",
    "再版补充了地方档案馆的数字化工作流程，并将“位置的可返回性”列为评估指标之一。",
  ]),
];

export const replacementVersion = (): AttachmentVersion => ({
  id: `src-archive-v2-${Date.now()}`,
  label: "v2 · 再版",
  fileName: "档案的肌理_再版_2026.pdf",
  sizeLabel: "9.8 MB",
  importedAt: new Date().toISOString().slice(0, 10),
  pageCount: 51,
  pages: structuredClone(replacementPages),
  sections: [
    { id: "archive-intro", label: "引言", pageNumber: 1 },
    { id: "archive-material", label: "二 · 档案的物质性", pageNumber: 19 },
    { id: "archive-space", label: "三 · 地方档案与空间叙事", pageNumber: 26 },
    { id: "archive-digital", label: "四 · 数字转译的边界", pageNumber: 34 },
  ],
});
