# 档案包编目器

一个完全在浏览器本地运行的档案目录编目与规则校验工具。选择本地文件夹后，应用会生成文件树、文件大小、类型和 SHA-256，并按本地 JSON 规则检查缺页、命名冲突、空目录与重复内容。

不连接后端、模型 API、云存储或平台账号；没有运行时网络请求，也不会上传目录或规则文件。

## 本地运行

需要 Node.js 20+。

```bash
npm install
npm run dev
```

打开终端输出的本地地址。生产构建：

```bash
npm run build
npm run preview
```

构建结果位于 `dist/`，可以部署到任意静态文件服务器。`vite.config.ts` 使用相对资源路径，因此也支持部署在子目录下。

## 使用流程

1. 点击“选择本地目录”，或将文件夹拖入深绿色区域。
2. 浏览器读取文件后立即计算 SHA-256；单个文件摘要失败会写入报告，但不会中断批次。
3. 使用内置示例规则，或点击“加载 JSON”选择本地规则文件。规则变更后会立即重新校验，无需重新计算摘要。
4. 在文件清单中按路径、扩展名、MIME、SHA-256、类型或重复内容筛选。目录树可进一步限定范围。
5. 导出机器可读的 JSON 报告，或导出可直接阅读、打印的自包含 HTML 报告。

## 规则文件

完整模板位于 `public/sample-rules.json`，也可在页面中点击“规则模板”下载。顶层结构：

```json
{
  "version": 1,
  "name": "示例规则",
  "ignore": ["**/.DS_Store", "**/Thumbs.db"],
  "checks": {
    "missingPages": {
      "enabled": true,
      "rules": [
        {
          "id": "卷宗 001",
          "directory": "卷宗-001",
          "pattern": "^页-(\\d{3})\\.(jpg|tif)$",
          "start": 1,
          "end": 12,
          "extensions": ["jpg", "tif"]
        }
      ]
    },
    "namingConflicts": {
      "enabled": true,
      "scope": ".",
      "caseInsensitive": true,
      "unicodeNormalize": true,
      "sameStem": false,
      "invalidCharacters": "/\\:*?\"<>|"
    },
    "emptyDirectories": {
      "enabled": true,
      "ignore": ["**/.git"]
    },
    "duplicates": {
      "enabled": true,
      "minSize": 1
    }
  }
}
```

字段说明：

- `ignore`：文件路径 glob，支持 `*`、`?` 和 `**`。被忽略的文件不参与校验，但仍会出现在文件清单中。
- `missingPages.directory`：缺页规则作用的目录，`.` 表示整个档案范围；仅匹配该目录中的直接文件。
- `missingPages.pattern`：对文件名执行的 JavaScript 正则，**第一个捕获组必须是页码**。
- `missingPages.start` / `end`：闭区间页码。
- `namingConflicts.scope`：命名检查范围。`caseInsensitive` 和 `unicodeNormalize` 会先规范化名称再分组；`sameStem` 为 `true` 时，同目录下同名不同扩展名也算冲突。
- `emptyDirectories`：仅在 File System Access API 模式下可完整发现空目录。回退到文件选择器时，浏览器不会暴露空目录，报告会记录此限制。
- `duplicates`：按 `大小 + SHA-256` 分组；`minSize` 可过滤空文件或极小文件。

任一检查或单条规则执行失败时，其他检查仍继续执行。错误会作为 `rule-error` 条目进入报告，并在检查状态中标记为 `error`。

## 报告格式

JSON 报告使用 `archive-catalog-report/v1` schema，包含：

- `summary`：文件、目录、总量、问题数与重复内容统计。
- `files`：相对路径、大小、扩展名、MIME、类型、SHA-256。
- `directories`：目录层级、文件数、总大小、空目录标记。
- `tree`：完整嵌套文件树。
- `findings`：问题级别、检查类型、可读描述、相关路径与结构化详情。
- `checks`：各检查的 `passed`、`failed`、`skipped` 或 `error` 状态。
- `capabilities`：当前扫描模式是否具备完整空目录检测能力。
- `rules` 与 `limitations`：本次使用的规则和扫描降级记录。

HTML 报告不依赖外部脚本、样式或图片，所有动态文本均经过 HTML 转义，可直接归档或打印。

## 大数据量与浏览器支持

文件清单默认每页 50 条，可切换为 100 或 250 条；筛选与目录范围不会一次渲染全部文件。SHA-256 使用最多 3 个 Web Worker 并行计算，避免长任务阻塞界面。

推荐最新版 Chrome 或 Edge。它们支持 `showDirectoryPicker()`，可读取空目录。Firefox、Safari 等不支持该 API 的浏览器会回退到 `webkitdirectory` 文件选择器，功能仍可用，但无法发现空目录。

## 验证

```bash
npm test
npm run build
```

`npm test` 覆盖规则解析、四类校验、规则错误隔离和 HTML 转义。浏览器端验收脚本使用 Playwright：

```bash
npm run dev -- --host 127.0.0.1
npm run test:e2e -- /path/to/test-directory
```

脚本会验证 1,400+ 文件扫描、筛选、目录范围、问题展示、无效规则容错、JSON/HTML 导出、空目录检测以及无外部网络请求。

## 主要模块

- `src/scanner.ts`：目录遍历、FileList 回退、SHA-256 工作线程调度与单文件容错。
- `src/validation.ts`：缺页、命名冲突、空目录、重复内容检查。
- `src/rule-parser.ts`：本地规则 JSON 解析与类型校验。
- `src/report.ts`：`archive-catalog-report/v1` 报告和自包含 HTML 渲染。
- `src/components/archive-cataloger.ts`：Lit 界面、筛选、分页、树形浏览与导出交互。
