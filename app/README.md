# 合同字段规则整理台

纯浏览器本地运行的合同字段定位与复核工具。基于 Svelte + TypeScript + Vite，
不连接后端、模型 API、云存储或平台账号；规则、合同与复核数据仅保存在
浏览器 `localStorage` 与用户手动导出的本地文件中。

## 功能

- **规则整理**：支持关键词与正则两种匹配，可限定章节范围，可配置命中点
  前/后文的包含词、排除词与字符窗口；规则带数字优先级。
- **重叠处理**：同一位置被多条规则命中时合并为一条记录，按优先级展示
  `#1、#2…` 命中来源，`#1` 为生效规则。
- **命中复核**：人工修改提取值、填写备注、标记确认/误判，一键应用回字段表。
- **增量重算**：仅修改章节范围时，只重算新旧范围并集章节内的命中，
  其它章节的命中与复核状态原样保留；其余规则变更走全量重算，并通过内容
  指纹（字段+章节+原文+提取值）保留复核状态。
- **字段表**：金额、期限、终止条款三个字段的当前取值、来源规则与复核状态。
- **合同浏览**：按章节渲染，命中位置按复核状态高亮，悬停可见命中来源。
- **导入导出**：本地 `.txt` 合同导入、规则 JSON 与命中结果 JSON 导出。

## 本地运行

```bash
npm install
npm run dev      # 开发服务器
npm run build    # 生成 dist/ 纯静态产物，可直接用任意静态服务器托管
npm run preview  # 预览构建产物
npm run check    # svelte-check 类型检查
npm test         # vitest 单元测试
```

## 目录结构

```
src/
  lib/
    types.ts       数据模型
    sections.ts    合同章节解析（第X条/章/节/款/项）
    engine.ts      规则编译与匹配、重叠分组、优先级与来源
    merge.ts       复核状态指纹合并、章节范围增量重算
    fields.ts      字段表聚合
    storage.ts     localStorage 封装与 id 生成
    store.ts       Svelte store 与全部用户操作
    highlight.ts   合同原文命中高亮
  components/      工具栏、规则编辑/列表、命中复核、字段表、合同浏览
  data/sample.ts   内置示例合同与默认规则
```

## 验收点对应

- 规则重叠显示优先顺序与命中来源：`src/lib/engine.ts` 的分组逻辑与
  `HitReview.svelte` 的来源列表。
- 章节范围变更只重算受影响记录、复核状态不丢失：
  `src/lib/merge.ts` 的 `recalcSectionRangeChange`，对应
  `src/lib/engine.test.ts` 中的专项测试。
