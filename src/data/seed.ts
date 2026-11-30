import { fingerprintEvidence } from '../lib/evidence'
import type { AuditEvent, Evidence, Fact } from '../lib/types'

const sharedWeeklyExcerpt =
  '截至3月15日，城北片区累计完成签约487户，占应签约总户数的96.4%。其中选择产权调换312户，货币补偿175户。'

export const seedCase = {
  title: '城北旧改项目补偿方案争议',
  caseCode: 'F-2603',
  editor: '林知远',
}

export const seedFacts: Fact[] = [
  {
    id: 'fact_01',
    code: 'F01',
    title: '补偿方案首次公示时间',
    statement: '街道办于3月12日在社区公告栏首次公示《城北片区补偿方案（征求意见稿）》。',
    eventDate: '2026-03-12',
    location: '城北社区公告栏',
    category: '时间',
    evidenceIds: ['ev_01', 'ev_02'],
    editorNote: '两份来源相互印证，公示日期可进入复审。',
  },
  {
    id: 'fact_02',
    code: 'F02',
    title: '居民听证会举行日期',
    statement: '居民听证会于3月18日晚在城北社区活动室举行，共42名居民到场。',
    eventDate: '2026-03-18',
    location: '城北社区活动室',
    category: '时间',
    evidenceIds: ['ev_03'],
    editorNote: '采访对象表示会议在20日补开，需与通知记录交叉核对。',
  },
  {
    id: 'fact_03',
    code: 'F03',
    title: '评估机构选定程序',
    statement: '评估机构经区政府采购平台公开比选确定，共有4家机构提交响应文件。',
    eventDate: '2026-02-26',
    location: '区政府采购平台',
    category: '程序',
    evidenceIds: ['ev_04'],
    editorNote: '比选记录与项目公告编号一致。',
  },
  {
    id: 'fact_04',
    code: 'F04',
    title: '居民签约完成比例',
    statement: '截至3月15日，城北片区累计完成签约487户，签约率为96.4%。',
    eventDate: '2026-03-15',
    location: '城北片区',
    category: '数据',
    evidenceIds: ['ev_05', 'ev_06'],
    editorNote: '周报存在两份内容相同的存档，定稿前保留一份。',
  },
  {
    id: 'fact_05',
    code: 'F05',
    title: '项目立项批复文号',
    statement: '城北旧改项目经区发改委批复立项，批复文号为“城发改投〔2025〕47号”。',
    eventDate: '2026-01-19',
    location: '区发改委',
    category: '文件',
    evidenceIds: [],
    editorNote: '待补齐批复正文或可核验的公开目录链接。',
  },
  {
    id: 'fact_06',
    code: 'F06',
    title: '补充说明会时间',
    statement: '社区于3月20日组织补充说明会，对补偿标准调整作出解释。',
    eventDate: '2026-03-20',
    location: '城北社区活动室',
    category: '时间',
    evidenceIds: ['ev_03'],
    editorNote: '与F02共用同一条采访证据，删除时需联动核查。',
  },
]

const evidenceBase = [
  {
    id: 'ev_01',
    citation: 'E01',
    title: '居民王女士访谈纪要',
    kind: 'interview' as const,
    source: '现场访谈 · 城北社区',
    statedDate: '2026-03-12',
    excerpt:
      '12号上午九点多，公告栏刚贴上补偿方案，围了十几个人。我拍了照片，社区工作人员也在现场解释征求意见的截止时间。',
    fileName: '访谈纪要_王女士_0312.md',
    fileSize: 12840,
  },
  {
    id: 'ev_02',
    citation: 'E02',
    title: '补偿方案公示现场照片（OCR）',
    kind: 'record' as const,
    source: '街道办公示栏 · 现场记录',
    statedDate: '2026-03-12',
    excerpt:
      '照片时间戳：2026-03-12 09:17。公示文件标题可见“城北片区补偿方案（征求意见稿）”，落款日期为3月11日。',
    fileName: '公示栏照片_OCR.txt',
    fileSize: 8432,
  },
  {
    id: 'ev_03',
    citation: 'E03',
    title: '社区工作人员李先生访谈纪要',
    kind: 'interview' as const,
    source: '电话回访 · 3月21日补记',
    statedDate: '2026-03-20',
    excerpt:
      '18号只是先听意见，正式补开的说明会是20号晚上。那天人不多，主要解释评估价和过渡安置费的计算方式。',
    fileName: '访谈纪要_李先生_0321.md',
    fileSize: 9674,
  },
  {
    id: 'ev_04',
    citation: 'E04',
    title: '评估机构采购比选记录',
    kind: 'attachment' as const,
    source: '区政府采购公开目录',
    statedDate: '2026-02-26',
    excerpt:
      '项目编号：CB-2026-021。共收到4家机构响应文件，经评审确定城衡评估咨询有限公司为中选单位。',
    fileName: '采购比选记录_CB-2026-021.pdf.txt',
    fileSize: 23190,
  },
  {
    id: 'ev_05',
    citation: 'E05',
    title: '签约进度周报（第11周）',
    kind: 'record' as const,
    source: '项目指挥部公开简报',
    statedDate: '2026-03-15',
    excerpt: sharedWeeklyExcerpt,
    fileName: '签约进度周报_第11周.md',
    fileSize: 15722,
  },
  {
    id: 'ev_06',
    citation: 'E06',
    title: '签约进度周报（第11周）',
    kind: 'record' as const,
    source: '项目指挥部公开简报',
    statedDate: '2026-03-15',
    excerpt: sharedWeeklyExcerpt,
    fileName: '签约进度周报_第11周_重复存档.md',
    fileSize: 15722,
  },
  {
    id: 'ev_07',
    citation: 'E07',
    title: '立项批复文件目录',
    kind: 'attachment' as const,
    source: '区发改委信息公开目录',
    statedDate: '2026-01-19',
    excerpt:
      '目录序号 47：关于城北片区旧城改造项目可行性研究报告的批复。公开状态：依申请公开。',
    fileName: '立项批复文件目录.csv',
    fileSize: 4361,
  },
]

export const seedEvidence: Evidence[] = evidenceBase.map((item) => ({
  ...item,
  importedAt: '2026-04-02T09:30:00.000Z',
  fingerprint: fingerprintEvidence(item),
  origin: 'demo',
}))

export const seedAuditTrail: AuditEvent[] = [
  {
    id: 'audit_02',
    at: '2026-04-02T10:12:00.000Z',
    action: '建立事实关联',
    detail: '将 E05、E06 关联至 F04；系统标记重复存档。',
  },
  {
    id: 'audit_01',
    at: '2026-04-02T09:30:00.000Z',
    action: '导入本地材料',
    detail: '导入 7 条示例证据，来源均为本地演示文件。',
  },
]
