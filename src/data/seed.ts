import type { CrossReference, DocMeta, Heading, HeadingGroup } from '../types'

const body = {
  intro:
    '本指南说明团队如何完成初始化、管理成员并配置工作区。每个步骤都可在浏览器内完成。',
  quick: '完成安装检查后，使用工作区邀请链接登录。首次配置大约需要五分钟。',
  install: '确认浏览器版本、网络代理与单点登录域名均已就绪，然后再开始配置。',
  firstRun: '首次进入工作区时，设置名称、时区与默认语言。设置完成后可随时修改。',
  accounts: '账户与权限用于控制成员可以访问的工作区资源。建议按职责分配角色。',
  roles: '管理员拥有全部权限；编辑者可创建内容；访客仅能查看已发布页面。',
  invite: '在成员页面输入邮箱或复制邀请链接。邀请将在七天后自动失效。',
  data: '数据概览汇总访问量、活跃成员与内容更新情况。',
  overviewDuplicate:
    '在单一视图中查看关键指标、趋势与异常变化。所有指标均按当前筛选条件计算。',
  filters: '可按日期、成员或内容类型筛选，并将当前视图导出为 CSV 文件。',
  workspace: '工作区设置包含品牌信息、安全策略与通知规则。',
  notify: '通知偏好可按项目单独设置。站内通知默认开启，邮件摘要每日发送一次。',
  appendix: '术语表列出本指南中使用的关键概念与缩写。',
  release: '发布记录保留最近六个版本的变更说明。',
  v10: '版本 1.0 增加了批量邀请与角色模板，并修复了导出时的编码问题。',
  v11: '版本 1.1 优化了权限检查速度，并新增工作区级通知摘要。',
}

const zhHeadings: Heading[] = [
  { id: 'zh-01', docId: 'zh', level: 1, title: '产品使用指南', numberMode: 'manual', manualNumber: '手册', body: body.intro, position: 1 },
  { id: 'zh-02', docId: 'zh', level: 2, title: '快速开始', numberMode: 'auto', manualNumber: '', body: body.quick, position: 2 },
  { id: 'zh-03', docId: 'zh', level: 3, title: '安装准备', numberMode: 'auto', manualNumber: '', body: body.install, position: 3 },
  { id: 'zh-04', docId: 'zh', level: 3, title: '首次配置', numberMode: 'auto', manualNumber: '', body: body.firstRun, position: 4 },
  { id: 'zh-05', docId: 'zh', level: 2, title: '账户与权限', numberMode: 'manual', manualNumber: '2', body: body.accounts, position: 5 },
  { id: 'zh-06', docId: 'zh', level: 3, title: '角色说明', numberMode: 'auto', manualNumber: '', body: body.roles, position: 6 },
  { id: 'zh-07', docId: 'zh', level: 3, title: '邀请成员', numberMode: 'manual', manualNumber: '2.2', body: body.invite, position: 7 },
  { id: 'zh-08', docId: 'zh', level: 2, title: '数据概览', numberMode: 'manual', manualNumber: '3', body: body.data, position: 8 },
  { id: 'zh-09', docId: 'zh', level: 3, title: '概览', numberMode: 'manual', manualNumber: '3.1', body: body.overviewDuplicate, position: 9 },
  { id: 'zh-10', docId: 'zh', level: 3, title: '筛选与导出', numberMode: 'auto', manualNumber: '', body: body.filters, position: 10 },
  { id: 'zh-11', docId: 'zh', level: 2, title: '工作区设置', numberMode: 'manual', manualNumber: '4', body: body.workspace, position: 11 },
  { id: 'zh-12', docId: 'zh', level: 3, title: '概览', numberMode: 'manual', manualNumber: '4.1', body: body.overviewDuplicate, position: 12 },
  { id: 'zh-13', docId: 'zh', level: 3, title: '通知偏好', numberMode: 'auto', manualNumber: '', body: body.notify, position: 13 },
  { id: 'zh-14', docId: 'zh', level: 2, title: '附录与术语', numberMode: 'manual', manualNumber: 'A', body: body.appendix, position: 14 },
  { id: 'zh-15', docId: 'zh', level: 2, title: '发布记录', numberMode: 'manual', manualNumber: '5', body: body.release, position: 15 },
  { id: 'zh-16', docId: 'zh', level: 3, title: '版本 1.0', numberMode: 'auto', manualNumber: '', body: body.v10, position: 16 },
  { id: 'zh-17', docId: 'zh', level: 3, title: '版本 1.1', numberMode: 'auto', manualNumber: '', body: body.v11, position: 17 },
]

const enHeadings: Heading[] = [
  { id: 'en-01', docId: 'en', level: 1, title: 'Product Guide', numberMode: 'manual', manualNumber: 'Guide', body: 'This guide explains how teams set up the workspace, manage members, and configure preferences.', position: 1 },
  { id: 'en-02', docId: 'en', level: 2, title: 'Getting started', numberMode: 'auto', manualNumber: '', body: 'After the installation check, sign in with your workspace invitation link. Initial setup takes about five minutes.', position: 2 },
  { id: 'en-03', docId: 'en', level: 3, title: 'Installation checklist', numberMode: 'auto', manualNumber: '', body: 'Confirm the browser version, network proxy, and SSO domain before you begin.', position: 3 },
  { id: 'en-04', docId: 'en', level: 3, title: 'Initial setup', numberMode: 'auto', manualNumber: '', body: 'On first launch, choose a workspace name, time zone, and default language. You can change these later.', position: 4 },
  { id: 'en-05', docId: 'en', level: 2, title: 'Accounts & access', numberMode: 'manual', manualNumber: '2', body: 'Accounts and access control which workspace resources members can reach. Assign roles by responsibility.', position: 5 },
  { id: 'en-06', docId: 'en', level: 3, title: 'Role reference', numberMode: 'auto', manualNumber: '', body: 'Admins have full access, editors can create content, and guests can only view published pages.', position: 6 },
  { id: 'en-07', docId: 'en', level: 3, title: 'Inviting members', numberMode: 'manual', manualNumber: '2.2', body: 'Enter an email or copy the invitation link from the Members page. Invitations expire after seven days.', position: 7 },
  { id: 'en-08', docId: 'en', level: 2, title: 'Data overview', numberMode: 'manual', manualNumber: '3', body: 'The data overview summarizes visits, active members, and content updates.', position: 8 },
  { id: 'en-09', docId: 'en', level: 3, title: 'Overview', numberMode: 'manual', manualNumber: '3.1', body: body.overviewDuplicate, position: 9 },
  { id: 'en-10', docId: 'en', level: 3, title: 'Filtering & export', numberMode: 'auto', manualNumber: '', body: 'Filter by date, member, or content type, then export the current view as a CSV file.', position: 10 },
  { id: 'en-11', docId: 'en', level: 2, title: 'Workspace settings', numberMode: 'manual', manualNumber: '4', body: 'Workspace settings cover brand details, security policies, and notification rules.', position: 11 },
  { id: 'en-12', docId: 'en', level: 3, title: 'Overview', numberMode: 'manual', manualNumber: '4.1', body: body.overviewDuplicate, position: 12 },
  { id: 'en-13', docId: 'en', level: 3, title: 'Notification preferences', numberMode: 'auto', manualNumber: '', body: 'Notification preferences can be set per project. In-app notices are on by default; email digests are sent daily.', position: 13 },
  { id: 'en-14', docId: 'en', level: 2, title: 'Appendix', numberMode: 'manual', manualNumber: 'A', body: 'The appendix contains reference material for this guide.', position: 14 },
  { id: 'en-15', docId: 'en', level: 3, title: 'Glossary', numberMode: 'manual', manualNumber: 'A.1', body: 'The glossary lists key concepts and abbreviations used throughout the guide.', position: 15 },
  { id: 'en-16', docId: 'en', level: 2, title: 'Release history', numberMode: 'manual', manualNumber: '5', body: 'Release history keeps change notes for the latest six versions.', position: 16 },
  { id: 'en-17', docId: 'en', level: 3, title: 'Version 1.1', numberMode: 'auto', manualNumber: '', body: 'Version 1.1 improves permission checks and adds workspace-level notification summaries.', position: 17 },
]

const pairs: Array<[string[], string[], number, HeadingGroup['origin']]> = [
  [['zh-01'], ['en-01'], 98, 'seed'],
  [['zh-02'], ['en-02'], 96, 'seed'],
  [['zh-03'], ['en-03'], 94, 'seed'],
  [['zh-04'], ['en-04'], 93, 'seed'],
  [['zh-05'], ['en-05'], 95, 'seed'],
  [['zh-06'], ['en-06'], 91, 'seed'],
  [['zh-07'], ['en-07'], 96, 'seed'],
  [['zh-08'], ['en-08'], 97, 'seed'],
  [['zh-09'], ['en-09'], 90, 'seed'],
  [['zh-10'], ['en-10'], 92, 'seed'],
  [['zh-11'], ['en-11'], 97, 'seed'],
  [['zh-12'], ['en-12'], 89, 'seed'],
  [['zh-13'], ['en-13'], 95, 'seed'],
  [['zh-14'], ['en-14', 'en-15'], 84, 'manual'],
  [['zh-15'], ['en-16'], 96, 'seed'],
  [['zh-16'], [], 0, 'auto'],
  [['zh-17'], ['en-17'], 88, 'auto'],
]

const groups: HeadingGroup[] = pairs.map(([zh, en, confidence, origin], index) => ({
  id: `group-${String(index + 1).padStart(2, '0')}`,
  zh,
  en,
  confidence,
  origin,
  locked: index === 8 || index === 11,
  note:
    index === 13
      ? '中文合并了附录与术语，英文保留两个独立标题。'
      : index === 15
        ? '英文译稿尚未提交。'
        : '',
}))

const references: CrossReference[] = [
  { id: 'ref-01', docId: 'zh', fromHeadingId: 'zh-03', targetHeadingId: 'zh-06', context: '开始配置前，请先确认角色说明中的权限边界。', marker: '角色说明' },
  { id: 'ref-02', docId: 'zh', fromHeadingId: 'zh-07', targetHeadingId: 'zh-12', context: '邀请成员后，可在工作区概览中查看活跃情况。', marker: '概览' },
  { id: 'ref-03', docId: 'zh', fromHeadingId: 'zh-10', targetHeadingId: 'zh-09', context: '导出前请阅读数据概览中的指标定义。', marker: '概览' },
  { id: 'ref-04', docId: 'zh', fromHeadingId: 'zh-13', targetHeadingId: 'zh-12', context: '通知频率可在概览页的偏好面板中调整。', marker: '概览' },
  { id: 'ref-05', docId: 'zh', fromHeadingId: 'zh-16', targetHeadingId: 'zh-13', context: '该版本的变更涉及通知偏好的默认值。', marker: '通知偏好' },
  { id: 'ref-06', docId: 'en', fromHeadingId: 'en-03', targetHeadingId: 'en-06', context: 'Review the role boundaries in Role reference before configuring access.', marker: 'Role reference' },
  { id: 'ref-07', docId: 'en', fromHeadingId: 'en-07', targetHeadingId: 'en-12', context: 'After inviting members, check activity in the workspace Overview.', marker: 'Overview' },
  { id: 'ref-08', docId: 'en', fromHeadingId: 'en-10', targetHeadingId: 'en-09', context: 'Read the metric definitions in the data Overview before exporting.', marker: 'Overview' },
  { id: 'ref-09', docId: 'en', fromHeadingId: 'en-13', targetHeadingId: 'en-12', context: 'Notification frequency is available in the Overview preferences panel.', marker: 'Overview' },
  { id: 'ref-10', docId: 'en', fromHeadingId: 'en-15', targetHeadingId: 'en-03', context: 'See Installation checklist for the environment requirements.', marker: 'Installation checklist' },
  { id: 'ref-11', docId: 'en', fromHeadingId: 'en-16', targetHeadingId: 'en-17', context: 'Notification summaries were introduced in Version 1.1.', marker: 'Version 1.1' },
  { id: 'ref-12', docId: 'en', fromHeadingId: 'en-16', targetHeadingId: 'en-15', context: 'Product names and abbreviations are defined in the Glossary.', marker: 'Glossary' },
]

const docs: Record<'zh' | 'en', DocMeta> = {
  zh: {
    id: 'zh',
    title: '产品使用指南',
    fileName: '产品使用指南_zh-CN.md',
    language: '简体中文',
    shortLanguage: '中',
    editedAt: '今天 09:42',
  },
  en: {
    id: 'en',
    title: 'Product Guide',
    fileName: 'product-guide_en-US.md',
    language: 'English',
    shortLanguage: 'EN',
    editedAt: '今天 09:38',
  },
}

export const seedState = {
  revision: 1,
  headings: [...zhHeadings, ...enHeadings],
  groups,
  references,
  selectedGroupId: 'group-03',
  docs,
}
