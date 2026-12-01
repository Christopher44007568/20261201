# 离线语料分段清单修复器

纯浏览器运行的语料分段修复工具：合并**章节 JSON、段落索引、文件清单**三类数据，
重建分段树、检测结构问题并导出新的索引。基于 Lit + TypeScript + Vite，
所有数据仅存在于浏览器内存中，**不连接后端、模型 API、云存储或平台账号**。

## 功能

- 三源合并：章节、段落、文件分别上传，支持裸数组或 `{ data: [...] }` / `{ chapters: [...] }` 等包装形态。
- 分段树重建：修复缺失章节、章节父链环、无章节归属的孤儿段落，保证每个段落**恰好有一个存在的父章节**。
- 跨文件段落：同一段落在多个文件中的区间按文件归并到同一节点。
- 重复哈希：逐组列出并标记全部相关段落，不删除任何段落。
- 悬空引用：段落引用了清单中不存在的文件时保留引用，同时在问题清单与文件清单中列出。
- 10 万段落可搜索：内存倒排索引（CJK unigram/bigram + 拉丁 token），虚拟滚动渲染结果。
- 本地导出：新索引、嵌套分段树、问题清单三个 JSON，均通过 Blob 下载。

## 输入格式

三类输入均为 JSON 数组（或含数组包装键的对象），未知字段原样保留到导出结果的 `raw` 中。

```jsonc
// 章节 JSON
{ "id": "ch-1", "title": "第一章", "parentId": null, "order": 1 }

// 段落索引
{
  "id": "p-1",
  "chapterId": "ch-1",
  "fileId": "f-1",          // 单文件可直接给 fileId
  "hash": "h-abc",
  "text": "段落正文",
  "order": 1,
  "spans": [                // 跨文件段落使用 spans，可与 fileId 并存
    { "fileId": "f-1", "start": 0, "end": 120 },
    { "fileId": "f-2", "start": 0, "end": 40 }
  ]
}

// 文件清单
{ "id": "f-1", "path": "corpus/part-001.jsonl", "size": 12800, "hash": "fh-1" }
```

## 修复规则（只记录、不自动删除）

| 问题 | 处理方式 | Issue 代码 |
| --- | --- | --- |
| 章节/段落 id 重复 | 保留首条，重复项记录问题 | `DUPLICATE_CHAPTER_ID` / `DUPLICATE_PARAGRAPH_ID` |
| 段落指向不存在的章节 | 创建 `__missing_<id>` 占位章节承接 | `MISSING_CHAPTER` |
| 段落未声明章节 | 进入显式孤儿桶 `__orphan_bucket__` | `ORPHAN_PARAGRAPH` |
| 章节父链成环 | 断开环上最后一条父边并保留章节 | `CHAPTER_CYCLE` |
| 段落引用缺失文件 | 保留文件 id，标记悬空并补入文件清单 | `DANGLING_FILE_REF` |
| 哈希重复 | 标记全部相关段落并逐组列出 | `DUPLICATE_HASH` |
| 段落跨多个文件 | 区间按文件归并为一个段落的多个 span | `CROSS_FILE_SPAN` |
| 章节子树无段落 / 文件无引用 | 信息级提示 | `EMPTY_CHAPTER` / `UNUSED_FILE` |

核心不变量：导出的每个段落 id 在 `paragraphIndex` 中只映射到一个父章节 id，且该章节一定存在。

## 运行

```bash
npm install
npm run dev       # 本地开发
npm run build     # 类型检查 + 生产构建，产物在 dist/（相对路径，可静态托管或 file:// 打开）
npm run test      # 单元测试 + 组件冒烟测试（含 10 万段落性能护栏）
```

无输入文件时，可在界面中使用「载入内置示例」查看全部异常场景，
或用「生成 10 万段压力数据」验证搜索与虚拟滚动性能。

## 目录结构

- `src/core/`：框架无关的纯逻辑——加载、树重建、倒排搜索、导出、示例数据。
- `src/state/`：内存态 store 与 Lit 响应式控制器。
- `src/components/`：Lit 组件，含通用虚拟列表 `virtual-list`。
- `test/`：Vitest 测试，结构不变量、搜索性能与 DOM 冒烟测试。

## 离线保证

- 依赖仅 `lit` 一个运行时库，构建后为单个本地 JS/CSS 产物。
- 代码中不存在 `fetch` / `XMLHttpRequest` / `WebSocket` / `localStorage` / `IndexedDB` 等调用。
- `index.html` 通过 CSP `connect-src 'none'` 从浏览器层面禁止任何网络连接。
