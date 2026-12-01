# 审稿批注定位板（Review Anchor Board）

纯本地的 React + TypeScript 审稿批注工具：在长文档中划选文本创建批注，按审阅人/状态筛选，
以队列方式逐条处理，并在稿件持续编辑时保证批注**不会无声漂移到错误段落**。

- 不连接后端、模型 API、云存储或平台账号
- 数据只保存在浏览器 `localStorage`，静态资源全部随应用本地分发
- 无外部字体、无第三方分析、无运行期网络请求

## 运行

```bash
npm install
npm run dev        # 开发服务器
npm run build      # 类型检查 + 生产构建（输出到 dist/）
npm run test       # 纯函数单元测试（Vitest，17 项）
npm run e2e        # 浏览器端到端验收（Playwright/Chromium，20 项）
```

端到端脚本通过 `npx playwright install chromium` 安装的浏览器运行（脚本内引用
`~/.cache/ms-playwright` 下的 Chromium），执行前需先启动 `npm run dev`，
默认访问 `http://localhost:5199/`。

## 核心问题：批注为什么不会无声漂移

批注锚点从不只存“字符下标”。每个锚点（`src/core/types.ts` 的 `Anchor`）记录：

- 选中时的原文 `quote`（引文）
- 宿主段落的 FNV-1a 内容哈希 `paragraphHash` 与段号
- 段内偏移、全文绝对偏移
- 选区前后各 32 字的 `prefix` / `suffix` 上下文

定位由纯函数 `resolveAnchor(anchor, docText)`（`src/core/anchor.ts`）完成，
分四个确定性阶段求解，**除 `exact` 外的任何结果都必须显式暴露给用户**：

1. **段落哈希命中**：段落原文未改。原段原位 → `exact`；段移动 → `paragraph-shifted`；
   段内位置变化 → `in-paragraph-shifted`；存在多个相同段落 → `ambiguous`（不猜测）。
2. **相邻段落兜底**：段落被编辑但引文仍保留在原位置附近 → `in-paragraph-shifted`，
   多处命中 → `ambiguous`。
3. **全文引文搜索**：引文整体迁移。唯一命中或上下文评分唯一 → `relocated`；
   无法消歧 → `ambiguous` 并列出全部候选。
4. **失效**：引文彻底消失 → `orphan`，正文不产生任何误导性高亮。

`orphan` 与 `ambiguous` 状态在队列中置顶，必须人工处理：可在正文中重新划选，
或从相似段落候选（Levenshtein 相似度，仅在用户主动触发时计算）中选择。
人工重定位会保留锚点 id 并向 `events` 追加审计记录，全过程可追溯。

## 可重复性如何保证

- 定位是纯函数：同一锚点 + 同一版本文本，永远得到逐字节一致的结果（单元测试覆盖幂等性）。
- 版本以内容哈希去重、只追加保存（`src/core/store.ts`），恢复旧版本会生成
  `reason: 'restore'` 的新版本并记录 `restoredFromId`，历史不被覆盖。
- 批注的状态（待处理/处理中/已解决/已驳回）与审计事件独立于版本文本存储，
  恢复版本后批注本身不变，只是锚点在旧文本上被重新求解。
- 每次进入新版本，解析结果按“版本 + 状态 + 偏移”去重后写入审计链，重复进入不产生噪声。

## 验收对照

| 验收要求 | 实现位置 | 自动化验证 |
| --- | --- | --- |
| 长文档选区批注 | `src/ui/EditorPane.tsx` 选区工具条 + `createAnchor` | e2e 1–5 |
| 按审阅人筛选 | `filterComments` + `SidePane` 筛选 chip | e2e 6–7 |
| 队列方式处理 | `buildQueue`（失效/歧义置顶，再按状态、时间） | 单元测试 + e2e 8 |
| 删除文本→失效锚点 | 解析阶段 4 `orphan` | 单元测试 + e2e 9–11 |
| 失效后重新定位 | `reanchor` + 正文划选/相似段落候选 | 单元测试 + e2e 12–13 |
| 恢复旧版本结果可重复 | 纯函数解析 + 只追加版本 | 单元测试 + e2e 14–17 |
| 纯本地无外部请求 | 仅 `localStorage`，无任何外部 URL | e2e 19（请求拦截断言） |

## 目录结构

```
src/core/          领域逻辑（无 React 依赖、全部为纯函数）
  anchor.ts        锚点创建、四阶段解析、重定位、相似候选
  store.ts         版本/批注状态、localStorage 持久化、队列与筛选
  text.ts          段落解析、全文搜索、编辑距离等工具
  hash.ts          确定性 FNV-1a 哈希
  types.ts         领域类型
  *.test.ts        Vitest 单元测试
src/ui/            React 组件（编辑器、高亮层、队列、版本面板、批注卡片）
e2e/acceptance.mjs Playwright 端到端验收脚本
```

## 数据与隐私

所有内容仅写入当前浏览器的 `localStorage`（键名 `review-anchor-board:v1`）。
顶栏提供“导出数据”（JSON 下载，便于本地备份）与“重置”。关闭网络后应用功能完整可用。
