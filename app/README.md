# 分支感知的文档版本时间线

纯前端实现：Svelte 5（runes）+ TypeScript + Vite。所有数据只保存在浏览器
`localStorage`，运行时不连接任何后端、模型 API、云存储或平台账号，构建产物为静态资源。

## 运行

```bash
npm install
npm run dev        # 开发服务器
npm run build      # 产出 dist/ 静态文件
npm run preview    # 预览构建产物
npm run check      # svelte-check 类型/模板检查
npm test           # Vitest（node 纯逻辑 + jsdom 组件测试）
```

## 领域模型

文档历史建模为追加式 DAG（`src/lib/core/types.ts`）：

- `TimelineEvent`：创建 `create`、修改 `edit`、合并 `merge`、批注 `comment`、
  回退 `revert`、恢复 `restore` 六类事件，每个事件保存当时的全文快照。
- 普通事件有 1 个父节点；`merge` 事件有 2 个父节点，完整记录双向来源；根事件无父节点。
- `revert` 是独立事件类型，记录 `revertTargetId`，不会被当作普通 `edit`；它把快照
  恢复为“目标事件发生之前”的内容，并以追加方式写入当前分支。
- `restore` 从任意事件创建新分支，父节点即来源事件，因此祖先关系完整保留，
  且绝不覆盖原时间线。

## 关键模块

- `core/graph.ts`：祖先闭包、可达性、合并基准（LCA）、泳道顺序。
- `core/diff.ts`：行级 LCS 差异与三方合并（自动合并 / 冲突标记）。
- `core/timeline.ts`：纯函数状态机，所有变更不可变更新、append-only。
- `core/selectors.ts`：筛选与跨分支区间比较（两端点祖先闭包并集 + onlyA/onlyB/common）。
- `core/layout.ts`：泳道坐标与 SVG 连线（合并第二父节点用虚线强调）。
- `stores/timelineStore.svelte.ts`：UI 状态；文档、筛选、比较三组状态相互独立。
- `components/`：筛选面板、时间线图、比较横幅、文档/事件检查器。

## 验收要求对应

1. **跨分支区间只显示可达事件**：`compareInterval` 取两端点祖先闭包的并集，
   时间线对并集之外的节点与连线做弱化（DOM 测试与纯逻辑测试均覆盖）。
2. **恢复不覆盖原时间线**：`restoreAsNewBranch` 只追加事件并新建分支，
   原分支 head 与全部历史事件保持不变（有专门断言）。
3. **从旧节点恢复保留祖先关系**：restore 事件 `parentIds=[sourceEventId]`，
   测试验证其祖先闭包包含来源节点与根节点。
4. **取消比较不改变文档/筛选**：`cancelCompare` 仅清空 `compareA/compareB`，
   测试比对取消前后的文档 JSON、当前分支与筛选集合完全一致。
5. **合并双向来源 / 回退不被当成编辑**：merge 事件双父节点、revert 独立类型，
   且 `edit` 筛选不会收录任何 `revert` 事件。

## 操作方式

- 左侧切换/新建分支、发起合并，以及按事件类型、分支、关键词筛选。
- 中间泳道图点击节点查看详情；`Shift`+点击依次选择两个比较端点。
- 右侧“文档编辑”提交修改或批注；“事件详情”查看差异、快照，并可回退或恢复为新分支。
