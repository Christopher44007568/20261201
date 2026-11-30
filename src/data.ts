import type {
  DocumentSection,
  Paragraph,
  Reference,
  StandardDocument,
  Target,
} from "./types";

const text = (value: string) => ({ type: "text" as const, text: value });
const ref = (refId: string) => ({ type: "ref" as const, refId });

const paragraph = (id: string, parts: Paragraph["parts"]): Paragraph => ({
  id,
  parts,
});

const sections: DocumentSection[] = [
  {
    id: "sec-scope",
    title: "范围",
    paragraphs: [
      paragraph("p-scope-1", [
        text("本文件规定了工业数据交换接口的"),
        ref("ref-scope-fields"),
        text(
          "所定义的数据字段、交换协议及安全要求。本文件适用于工业互联网平台、边缘计算节点与生产控制系统之间的结构化数据交换。",
        ),
      ]),
      paragraph("p-scope-2", [
        text(
          "对于未在本文件中列出的行业专用数据模型，可依据 ",
        ),
        ref("ref-scope-norm"),
        text(" 的原则进行扩展，但不得降低安全与互操作性要求。"),
      ]),
    ],
  },
  {
    id: "sec-normative",
    title: "规范性引用文件",
    paragraphs: [
      paragraph("p-norm-1", [
        text(
          "下列文件中的内容通过文中的规范性引用而构成本文件必不可少的条款。其中，注日期的引用文件，仅该日期对应的版本适用于本文件。",
        ),
      ]),
      paragraph("p-norm-2", [
        text(
          "GB/T 22239—2019 信息安全技术 网络安全等级保护基本要求\nGB/T 25069—2022 信息安全技术 术语",
        ),
      ]),
    ],
  },
  {
    id: "sec-terms",
    title: "术语和定义",
    paragraphs: [
      paragraph("p-terms-1", [
        text(
          "GB/T 25069—2022 界定的以及下列术语和定义适用于本文件。",
        ),
        ref("ref-terms-footnote"),
      ]),
      paragraph("p-terms-2", [
        text(
          "3.1 数据交换接口 data exchange interface：在两个独立系统之间按约定格式传输数据的逻辑边界。总体架构见 ",
        ),
        ref("ref-terms-arch"),
        text("。"),
      ]),
      paragraph("p-terms-3", [
        text(
          "3.2 交换域 exchange domain：承担协议转换、路由与审计职责的可信处理区域。",
        ),
      ]),
    ],
  },
  {
    id: "sec-architecture",
    title: "总体架构",
    paragraphs: [
      paragraph("p-arch-1", [
        text(
          "工业数据交换系统由生产域、交换域和消费域组成。各域通过受控通道连接，系统组成见 ",
        ),
        ref("ref-arch-figure"),
        text("。"),
      ]),
      paragraph("p-arch-2", [
        text(
          "交换域应完成协议适配、数据校验、访问控制及全链路审计。域间通信应使用双向认证，并对敏感字段执行最小化传输。",
        ),
      ]),
    ],
  },
  {
    id: "sec-interface",
    title: "接口要求",
    paragraphs: [
      paragraph("p-interface-1", [
        text("接口应使用 "),
        ref("ref-interface-fields"),
        text(" 定义的字段，消息封装与错误处理应符合 "),
        ref("ref-interface-arch"),
        text(" 的规定。"),
      ]),
      paragraph("p-interface-2", [
        text("请求与响应消息的交互顺序、超时及重试策略应符合 "),
        ref("ref-interface-flow"),
        text("。"),
      ]),
      paragraph("p-interface-3", [
        text(
          "单次请求的消息体不应超过 8 MiB；超过限制时应采用分片传输，并在每个分片中携带同一事务标识。",
        ),
      ]),
    ],
  },
  {
    id: "sec-security",
    title: "安全要求",
    paragraphs: [
      paragraph("p-security-1", [
        text("接口安全控制应符合 "),
        ref("ref-security-interface"),
        text(" 与 "),
        ref("ref-security-errors"),
        text(" 的要求，并满足 "),
        ref("ref-security-footnote"),
        text(" 所述的边界条件。"),
      ]),
      paragraph("p-security-2", [
        text(
          "传输层应启用 TLS 1.3，身份凭证有效期不应超过 24 h。所有管理操作应生成不可篡改的审计记录，并至少保留 180 d。",
        ),
      ]),
    ],
  },
  {
    id: "sec-testing",
    title: "测试方法",
    paragraphs: [
      paragraph("p-testing-1", [
        text("功能测试应覆盖 "),
        ref("ref-testing-interface"),
        text(" 的全部接口，性能测试指标按 "),
        ref("ref-testing-performance"),
        text(" 执行。"),
      ]),
      paragraph("p-testing-2", [
        text(
          "测试环境应至少部署一个生产域、一个交换域和一个消费域，并模拟网络抖动、凭证过期及消息重复三类异常场景。",
        ),
      ]),
    ],
  },
  {
    id: "sec-appendix",
    title: "附录 A（资料性）实施检查表",
    paragraphs: [
      paragraph("p-appendix-1", [
        text("实施检查表应结合 "),
        ref("ref-appendix-fields"),
        text(" 与 "),
        ref("ref-appendix-testing"),
        text(" 使用。检查结果应记录豁免项及依据，"),
        ref("ref-appendix-footnote"),
        text(" 给出了适用范围说明。"),
      ]),
    ],
  },
];

const targets: Target[] = [
  {
    id: "tbl-fields",
    kind: "table",
    title: "核心数据字段定义",
    sectionId: "sec-architecture",
    data: {
      headers: ["字段", "类型", "必填", "说明"],
      rows: [
        ["transactionId", "UUID", "是", "全局唯一事务标识"],
        ["sourceDomain", "String", "是", "生产域编码"],
        ["payload", "Object", "是", "业务数据载荷"],
        ["timestamp", "RFC 3339", "是", "消息生成时间"],
      ],
    },
  },
  {
    id: "fig-arch",
    kind: "figure",
    title: "工业数据交换系统架构",
    sectionId: "sec-architecture",
    data: {
      caption:
        "生产域经单向网关接入交换域，由策略引擎完成鉴权、审计与路由后送达消费域。",
    },
  },
  {
    id: "fig-flow",
    kind: "figure",
    title: "数据交换消息流程",
    sectionId: "sec-interface",
    data: {
      caption:
        "请求方发起事务，网关完成身份校验与策略匹配，响应方在事务时限内返回结果。",
    },
  },
  {
    id: "tbl-errors",
    kind: "table",
    title: "错误码定义",
    sectionId: "sec-security",
    data: {
      headers: ["错误码", "含义", "处置建议"],
      rows: [
        ["AUTH-401", "身份凭证无效", "刷新凭证后重试"],
        ["POLICY-403", "策略拒绝访问", "检查授权范围"],
        ["DATA-422", "数据校验失败", "修正字段后重新提交"],
      ],
    },
  },
  {
    id: "tbl-perf",
    kind: "table",
    title: "接口性能指标",
    sectionId: "sec-testing",
    data: {
      headers: ["指标", "目标值", "测试方法"],
      rows: [
        ["P95 响应时延", "≤ 200 ms", "连续采样 10 000 次"],
        ["消息成功率", "≥ 99.95%", "24 h 稳定性测试"],
        ["吞吐量", "≥ 2 000 TPS", "峰值压力测试"],
      ],
    },
  },
  {
    id: "fn-term-source",
    kind: "footnote",
    title: "术语来源说明",
    sectionId: "sec-terms",
    data: {
      note: "术语 3.1 与 3.2 参考 GB/T 25069—2022 的定义，并结合工业数据交换场景进行了限定。",
    },
  },
  {
    id: "fn-security",
    kind: "footnote",
    title: "安全边界例外说明",
    sectionId: "sec-security",
    data: {
      note: "隔离区内的单向导入通道可不执行响应消息校验，但仍应保留完整的发送侧审计记录。",
    },
  },
  {
    id: "fn-appendix",
    kind: "footnote",
    title: "检查表适用范围",
    sectionId: "sec-appendix",
    data: {
      note: "本检查表适用于新建系统；存量系统改造可依据风险评估结果裁剪检查项。",
    },
  },
];

const references: Reference[] = [
  {
    id: "ref-scope-fields",
    sourceSectionId: "sec-scope",
    paragraphId: "p-scope-1",
    targetId: "tbl-fields",
    display: "表 1",
    anchor: "#tbl-1",
  },
  {
    id: "ref-scope-norm",
    sourceSectionId: "sec-scope",
    paragraphId: "p-scope-2",
    targetId: "sec-normative",
    display: "第 2 章",
    anchor: "#sec-2",
  },
  {
    id: "ref-terms-footnote",
    sourceSectionId: "sec-terms",
    paragraphId: "p-terms-1",
    targetId: "fn-term-source",
    display: "1",
    anchor: "#fn-1",
  },
  {
    id: "ref-terms-arch",
    sourceSectionId: "sec-terms",
    paragraphId: "p-terms-2",
    targetId: "sec-architecture",
    display: "第 4 章",
    anchor: "#sec-4",
  },
  {
    id: "ref-arch-figure",
    sourceSectionId: "sec-architecture",
    paragraphId: "p-arch-1",
    targetId: "fig-arch",
    display: "图 1",
    anchor: "#fig-1",
  },
  {
    id: "ref-interface-fields",
    sourceSectionId: "sec-interface",
    paragraphId: "p-interface-1",
    targetId: "tbl-fields",
    display: "表 1",
    anchor: "#tbl-1",
  },
  {
    id: "ref-interface-arch",
    sourceSectionId: "sec-interface",
    paragraphId: "p-interface-1",
    targetId: "sec-architecture",
    display: "第 4 章",
    anchor: "#sec-4",
  },
  {
    id: "ref-interface-flow",
    sourceSectionId: "sec-interface",
    paragraphId: "p-interface-2",
    targetId: "fig-flow",
    display: "图 2",
    anchor: "#fig-2",
  },
  {
    id: "ref-security-interface",
    sourceSectionId: "sec-security",
    paragraphId: "p-security-1",
    targetId: "sec-interface",
    display: "第 5 章",
    anchor: "#sec-5",
  },
  {
    id: "ref-security-errors",
    sourceSectionId: "sec-security",
    paragraphId: "p-security-1",
    targetId: "tbl-errors",
    display: "表 2",
    anchor: "#tbl-2",
  },
  {
    id: "ref-security-footnote",
    sourceSectionId: "sec-security",
    paragraphId: "p-security-1",
    targetId: "fn-security",
    display: "2",
    anchor: "#fn-2",
  },
  {
    id: "ref-testing-interface",
    sourceSectionId: "sec-testing",
    paragraphId: "p-testing-1",
    targetId: "sec-interface",
    display: "第 5 章",
    anchor: "#sec-5",
  },
  {
    id: "ref-testing-performance",
    sourceSectionId: "sec-testing",
    paragraphId: "p-testing-1",
    targetId: "tbl-perf",
    display: "表 3",
    anchor: "#tbl-3",
  },
  {
    id: "ref-appendix-fields",
    sourceSectionId: "sec-appendix",
    paragraphId: "p-appendix-1",
    targetId: "tbl-fields",
    display: "表 1",
    anchor: "#tbl-1",
  },
  {
    id: "ref-appendix-testing",
    sourceSectionId: "sec-appendix",
    paragraphId: "p-appendix-1",
    targetId: "sec-testing",
    display: "第 7 章",
    anchor: "#sec-7",
  },
  {
    id: "ref-appendix-footnote",
    sourceSectionId: "sec-appendix",
    paragraphId: "p-appendix-1",
    targetId: "fn-appendix",
    display: "3",
    anchor: "#fn-3",
  },
];

export function createInitialDocument(): StandardDocument {
  return {
    title: "工业数据交换接口技术规范",
    code: "T/CESA 1420—2026",
    version: "v0.8",
    abstract:
      "本文件面向工业互联网数据交换场景，规定接口的数据模型、交互流程、安全控制与测试方法，为跨域数据流通提供统一的技术依据。",
    status: "draft",
    sections: structuredClone(sections),
    targets: structuredClone(targets),
    references: structuredClone(references),
    lastSavedAt: new Date().toISOString(),
  };
}
