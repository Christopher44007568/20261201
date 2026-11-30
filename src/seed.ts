import { parseMarkdown } from "./parser";
import type {
  SourceSnippet,
  TransactionLog,
  VersionRule,
  WorkspaceCore,
} from "./types";
import { uid } from "./util";

interface SeedFragment {
  team: string;
  fileName: string;
  accent: string;
  importedAt: string;
  markdown: string;
}

export const SEED_VERSIONS: VersionRule[] = [
  {
    id: "v-190",
    label: "1.9.0",
    date: "2026-12-04",
    status: "unreleased",
  },
  {
    id: "v-180",
    label: "1.8.0",
    date: "2026-11-18",
    status: "stable",
  },
  {
    id: "v-172",
    label: "1.7.2",
    date: "2026-10-29",
    status: "maintenance",
  },
];

const FRAGMENTS: SeedFragment[] = [
  {
    team: "核心平台",
    fileName: "core-platform.md",
    accent: "#2f62e8",
    importedAt: "今天 09:42",
    markdown: `# 核心平台 · 变更片段

## [1.9.0] — 2026-12-04
### Added
- 新增实时协作光标，支持多人同时编辑 (#482) [depends: #479]
- 导出任务支持失败重试和断点续传 (#479)

### Fixed
- 修复长文档首次加载时的画布闪烁 (#476)

## [1.8.0] — 2026-11-18
### Changed
- 重构权限缓存层，缩短鉴权耗时 (#455) [depends: #451]
- 统一审计日志字段命名 (#451)

### Security
- 升级图片代理依赖以修复 SSRF 风险 (#447)

## [1.7.2] — 2026-10-29
### Fixed
- 修复回收站批量恢复超时 (#443)`,
  },
  {
    team: "移动端",
    fileName: "mobile.md",
    accent: "#e86543",
    importedAt: "今天 09:43",
    markdown: `# 移动端 · 变更片段

## [1.9.0] — 2026-12-04
### Added
- 移动端新增离线草稿箱 (#488)

### Fixed
- 修复 iOS 键盘遮挡评论输入框 (#485) [depends: #482]

## [1.8.0] — 2026-11-18
### Fixed
- 修复推送角标在阅读后未清零 (#461)

## [1.7.2] — 2026-10-29
### Changed
- 会话恢复流程改用新的本地快照 (#468)`,
  },
  {
    team: "增长",
    fileName: "growth.md",
    accent: "#16846b",
    importedAt: "今天 09:45",
    markdown: `# 增长 · 变更片段

## [1.9.0] — 2026-12-04
### Added
- 新增团队邀请链接与二维码分享 (#491)

### Changed
- 试用期提醒改为按活跃度触达 (#472)

## [1.8.0] — 2026-11-18
### Changed
- 优化审计视图中的成员筛选 (#473)
- 统一审计日志字段命名 (#474)

## [1.7.2] — 2026-10-29
### Fixed
- 分享卡片改用服务端渲染 (#465)
- 修复分享卡片标题截断 (#469) [depends: #465]
- 修复邀请链接在旧版本中失效的问题 (#482) [depends: #465]`,
  },
];

function createSnippet(fragment: SeedFragment): SourceSnippet {
  const snippetId = uid("snippet");
  const parsed = parseMarkdown(fragment.markdown, snippetId);
  const knownVersions = new Map(
    SEED_VERSIONS.map((version) => [version.label, version.id]),
  );
  parsed.entries.forEach((entry) => {
    entry.versionId = knownVersions.get(entry.sourceVersion) ?? null;
  });
  return {
    id: snippetId,
    team: fragment.team,
    fileName: fragment.fileName,
    accent: fragment.accent,
    markdown: fragment.markdown,
    originalMarkdown: fragment.markdown,
    importedAt: fragment.importedAt,
    entries: parsed.entries,
    notes: parsed.notes,
  };
}

export function createSeedWorkspace(): WorkspaceCore {
  const snippets = FRAGMENTS.map(createSnippet);
  const log: TransactionLog[] = [
    {
      id: uid("log"),
      time: "09:45",
      label: "导入 3 个团队片段，共 18 条变更",
      kind: "import",
    },
    {
      id: uid("log"),
      time: "09:46",
      label: "读取版本规则：1.9.0 → 1.8.0 → 1.7.2",
      kind: "system",
    },
  ];
  return {
    versions: structuredClone(SEED_VERSIONS),
    snippets,
    log,
  };
}
