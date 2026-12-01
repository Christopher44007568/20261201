# 批注迁移台（Annotation Migration Console）

将旧版本文档中的选区批注迁移到新版本文档的纯前端工具。基于 React + TypeScript + Vite，
**只使用浏览器本地数据与静态资源**：不连接后端、模型 API、云存储或平台账号，状态持久化仅用 `localStorage`。

## 功能

- 自动定位：根据批注的**引用文本、段落指纹、上下文**为每条批注推断新版本中的目标位置。
- 三级匹配策略：
  - `exact` 精确匹配：引用文本逐字命中；
  - `normalized` 归一化匹配：忽略空白折叠、引号/破折号等标点形态差异；
  - `fuzzy` 模糊匹配：段落 3-gram 指纹筛候选 + LCS 回溯对齐，覆盖局部增删改写；
  - 重复文本由前后文上下文消歧；低于置信度阈值（0.45）时不产生锚点，批注保留为**失效批注**。
- 人工干预：可在新版文档中手动框选目标（限同一段落），或显式保留失效批注。
- 迁移与撤销：迁移按快照执行，撤销时完整恢复每条批注的原锚点与 `resolved` 状态。
- 本地持久化：刷新页面后工作项与撤销栈保留，可一键重置示例。

## 验收标准对应实现

- **每条批注迁移后只能绑定一个有效锚点**：`applyMigration` 对每条批注写入唯一一个经
  `isAnchorValid` 校验的锚点，并由 `assertSingleValidAnchor` 做不变量检查；失效批注锚点为 `null`。
- **撤销恢复原锚点与批注状态**：每次迁移前生成 `MigrationSnapshot`，`undoMigration` 按快照恢复
  `anchor` 与 `resolved`，并清空 `migratedAnchor`。

## 目录结构

```
src/
  lib/
    types.ts        # 领域模型（锚点、批注、建议、快照）
    textUtils.ts    # 归一化、偏移映射、段落指纹、LCS 等纯函数
    anchor.ts       # 锚点构造与有效性校验
    matching.ts     # 三级匹配引擎与置信度打分
    migration.ts    # 迁移状态机：生效/撤销/手动选锚/不变量
    storage.ts      # localStorage 持久化
  data/sampleData.ts# 覆盖 7 种场景的新旧文档示例
  ui/               # React 界面（App、文档视图）
```

## 命令

```bash
npm install
npm run dev      # 本地开发
npm test         # 单元测试（17 个，含两条验收标准）
npm run build    # 类型检查 + 生产构建到 dist/
npm run preview  # 预览生产构建
```
