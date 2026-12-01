# 长表格跨页拆分预览器

纯浏览器本地运行的长表格分页预览工具：按纸张高度、重复表头和分组规则把表格拆分为可打印页面，支持把指定行固定为同页块，并生成分页清单。

- 技术栈：React 19 + TypeScript + Vite，无后端、无模型 API、无云存储、无平台账号。
- 数据边界：内置示例数据、本地 CSV 导入（`FileReader`）、清单导出（`Blob` 下载），全部停留在本机浏览器。

## 功能

- 分页拆分：离屏渲染真实表格测量表头与每一行高度，按可用页面高度贪心装填，块顺序不变、块内绝不跨页。
- 重复表头：每页（含首页）预留并渲染表头，可一键开关；关闭后释放表头占用的容量并重新分页。
- 分组规则：相邻同组行构成原子分组块，任何同组记录都不会被拆到不同页；分组块过高时独占页面并高亮告警。
- 固定同页：勾选多行后，完全处于勾选集合内的相邻块合并为“固定块”，分页时整体移动；固定块与分组块的不可拆分规则同时生效。
- 实时重算：字号、单元格内边距、行高、纸张、方向或任一方向页边距变化，都会重新测量行高并重算分页。
- 分页清单：右侧面板逐页展示页码、行范围、覆盖分组、块明细、首末记录与内容高度，支持导出 CSV / JSON。
- 打印与 PDF：打印媒体查询隐藏操作区，每个 `.sheet` 配置 `page-break-after`，可直接“打印 / 另存 PDF”。
- 本地 CSV：首行为表头；含“分组”或 `group` 列时按该列分组，否则每 10 行自动归组。

## 快速开始

```bash
npm install
npm run dev        # 本地开发
npm test           # 分页引擎单元测试（Vitest）
npm run build      # 类型检查 + 生产构建到 dist/
npm run preview    # 预览生产构建
npm run e2e        # Playwright 端到端验收（构建并启动临时预览服务）
```

若环境配置了不可用的本地代理，安装与 E2E 运行前需取消代理变量：

```bash
env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY -u ALL_PROXY -u all_proxy npm install
```

## 分页引擎

- `src/pagination/measure.ts`：在 `position:absolute; visibility:hidden` 的离屏容器中以与预览一致的排版参数渲染表格，读取 `getBoundingClientRect()` 真实高度。
- `src/pagination/blocks.ts`：先按相邻同组行生成原子块，再合并完全被“固定同页”集合覆盖的相邻块；块高超过可用高度时标记 `overflow`。
- `src/pagination/paginate.ts`：96dpi 换算纸张与页边距，扣除重复表头预留高度后逐块装填，放不下即换页，超高块独占一页。
- `src/hooks/usePagination.ts`：设置或数据变化 → 重新测量 → 重建块 → 重新装填，React 渲染前通过 `useLayoutEffect` 完成测量。

## 目录结构

```
src/
  components/          SettingsPanel / PagePreview / ManifestPanel
  hooks/usePagination.ts
  pagination/           blocks.ts · paginate.ts · measure.ts 及单元测试
  utils/io.ts           本地 CSV 解析与清单导出
  constants.ts          纸张尺寸、默认设置、示例数据
  types.ts              领域类型
scripts/
  e2e-check.mjs         验收点端到端检查（20 项断言）
  e2e-extra.mjs         CSV 导入、打印样式、纸张尺寸检查
  pdf-check.mjs         生成 artifacts/print-output.pdf
  pdf-verify.mjs        校验 PDF 页数、每页表头与行边界
```

## 验收对照

- 调整字体或页边距后分页结果重新计算：`scripts/e2e-check.mjs` 中断言字号 13→20 页数 5→12、20→10 页数 12→4，页边距 18→40mm 后分页边界变化、6mm 后页数回落，且每次重算后同组仍不跨页。
- 断行不得把同组记录拆到不同页：引擎层 `blocks.test.ts` 保证组边界不合并；端到端脚本在每次设置变更后扫描全部页面，断言每个 `groupKey` 只出现在一个 `.sheet` 内；PDF 校验脚本核对每页首末订单号与预览一致。
- 固定某些行同页：勾选行合并为 pinned 块，E2E 断言 3 个勾选行最终落在同一页，并且设置固定后分组不跨页规则依旧成立。
- 生成分页清单：右侧清单面板与 CSV/JSON 导出均由同一份 `PaginationResult` 驱动，E2E 校验下载事件与文件名后缀。

## 已知边界

- 表格列总宽超过纸张可用宽度时，屏幕预览会等比缩小整页并给出提示；打印保持原始尺寸，建议切换横向纸张或收窄左右边距。
- 单个分组块或固定块本身高于整页可用高度时无法在不拆组的前提下容纳，界面会独占一页、底色高亮并在清单中标记“超高”，由用户调整字号、边距或分组规则。
