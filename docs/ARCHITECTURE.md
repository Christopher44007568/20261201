# 架构说明

## 分层

- `src/core/`：纯 TypeScript 领域层，不依赖 Svelte / DOM，可直接在 Node 下单测。
  - `types.ts`：可序列化的工作区状态模型（段落、问题、草稿、队列、返回栈、滚动锚点）。
  - `store.ts`：状态机，所有写操作集中于此，发布不可变风格快照并维护撤销历史。
  - `persistence.ts`：IndexedDB 读写与防抖持久化器（页面隐藏时强制 flush）。
  - `sampleDocument.ts`：带种子的 10 万字中文样本与 50 个混合问题生成器。
  - `acceptance.ts`：50 题连续处理与刷新恢复的两阶段验收逻辑。
- `src/lib/`：Svelte 5 组件层，使用 runes（`$state` / `$derived` / `$effect`）。
  - `workspace.svelte.ts`：把纯 TS 状态机接入响应式系统并调度持久化。
  - `DocumentView.svelte` + `ParagraphEditor.svelte`：虚拟滚动文档与段落编辑器。
  - `QueuePanel.svelte`：本地处理队列、下一题、返回原位。
  - `IssueInspector.svelte`：问题详情、采纳建议、新建三类操作。
  - `AcceptancePanel.svelte`：应用内一键验收。

## 关键机制

- 虚拟滚动：仅渲染视口附近段落（默认 overscan 6），438 段文档实际 DOM 节点保持在几十个。
- 未保存隔离：编辑写入 `drafts`，与已保存 `paragraphs` 分离；跳转问题只改活动指针，草稿原样保留。
- 返回栈：每次 `jumpToIssue` 压入 `{段落, 选区, 滚动位置, 活动问题}` 快照，`返回原位` 逐帧恢复。
- 持久化：任何状态变化经 300ms 防抖写入 IndexedDB；`beforeunload` / `pagehide` 强制 flush。
- 纯本地：无 fetch / XHR / WebSocket，无后端、模型 API、云存储或账号；样本在浏览器内确定性生成。
