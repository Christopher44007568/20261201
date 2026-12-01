/**
 * 领域模型：文档版本、附件、规则配置与发布集合。
 * 所有数据仅存在于浏览器 localStorage，不包含任何网络调用。
 */

/** 文档版本对其它文档版本的依赖声明。 */
export interface VersionDependency {
  /** 被依赖的文档 ID。 */
  requiredDocId: string;
  /** 最低满足版本（该版本及其后代均可满足依赖）。 */
  minVersionId: string;
}

/** 档案文档的一个具体版本，通过 parentId 串成祖先链。 */
export interface DocVersion {
  id: string;
  docId: string;
  label: string;
  /** 父版本 ID；根版本为 null。 */
  parentId: string | null;
  createdAt: string;
  /** 版本内容指纹，相同指纹视为重复内容。 */
  contentHash: string;
  /** 随版本捆绑的附件 ID 列表。 */
  attachmentIds: string[];
  /** 该版本声明的版本依赖。 */
  dependencies: VersionDependency[];
  note: string;
}

/** 可被版本或发布集合引用的附件，按内容指纹去重。 */
export interface Attachment {
  id: string;
  name: string;
  mime: string;
  /** 字节数；纯本地模拟数据，不上传任何文件。 */
  sizeBytes: number;
  contentHash: string;
  createdAt: string;
}

/** 校验规则的启用方式。 */
export type RuleMode = "error" | "warning" | "off";

/** 规则配置：决定校验引擎对各类问题的处理方式。 */
export interface RuleConfig {
  id: string;
  name: string;
  /** 祖先链规则：同一文档选择了分叉版本、跳过中间版本等。 */
  ancestry: RuleMode;
  /** 缺失依赖规则：版本声明的依赖未被集合满足。 */
  missingDependency: RuleMode;
  /** 重复内容规则：相同内容指纹重复出现。 */
  duplicateContent: RuleMode;
  /** 悬空引用规则：引用了已删除的版本 / 附件 / 规则。 */
  danglingReference: RuleMode;
  updatedAt: string;
}

/** 发布集合中的一个版本选择条目。 */
export interface ReleaseVersionRef {
  /** 目标版本 ID；版本被删除后保留 ID 作为悬空引用，等待替换。 */
  versionId: string;
  /** 替换选择的工作区记录，正常为空。 */
  replacedFrom?: string | null;
}

/** 发布集合的发布状态机。 */
export type ReleaseStatus = "draft" | "published" | "invalid";

/** 发布集合：版本 + 附件 + 规则配置的组合。 */
export interface ReleaseSet {
  id: string;
  name: string;
  versionRefs: ReleaseVersionRef[];
  attachmentIds: string[];
  ruleConfigId: string;
  status: ReleaseStatus;
  publishedAt: string | null;
  /** 发布时固化的快照版本列表；集合失效后用于对照。 */
  publishedSnapshot: string[];
  createdAt: string;
  updatedAt: string;
}

/** 本地持久化的完整数据库。 */
export interface AppDatabase {
  versions: DocVersion[];
  attachments: Attachment[];
  ruleConfigs: RuleConfig[];
  releaseSets: ReleaseSet[];
}

/** 校验问题级别。 */
export type IssueSeverity = "error" | "warning";

/** 单条校验问题。 */
export interface ReleaseIssue {
  severity: IssueSeverity;
  /** 规则代码，例如 DANGLING_VERSION / ANCESTRY_BRANCH。 */
  code: string;
  message: string;
  /** 关联实体 ID，便于 UI 高亮。 */
  refId?: string;
}

/** 发布集合的校验结果。 */
export interface ReleaseValidation {
  issues: ReleaseIssue[];
  errorCount: number;
  warningCount: number;
  /** 是否存在悬空版本引用——验收要求中的“失效”判定。 */
  hasDanglingVersion: boolean;
  /** 是否允许发布：无 error 级问题。 */
  publishable: boolean;
}
