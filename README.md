# 参考文献格式核对台

纯浏览器本地运行的参考文献格式核对与修复工具。从本地 BibTeX（`.bib`）、RIS（`.ris`/`.nbib`）和结构化书目表（CSV/TSV）读取条目，检查作者、年份、标题、卷期、页码、DOI 与引用键的完整性，支持字段映射、逐条修复、重复合并和正文引用键同步。

## 隐私与边界

- 不连接后端、模型 API、云存储或平台账号，不发起任何外部网络请求。
- 文件解析、去重、校验、合并、导出全部在当前浏览器进程内完成。
- 会话数据仅写入当前站点的 `localStorage`，可在「来源与导出」中一键清空。
- 唯一的 `fetch` 调用用于加载随应用发布的 `public/samples/` 同源示例文件。

## 功能

- **多格式导入**：BibTeX（嵌套花括号、引号值、LaTeX 重音）、RIS（`TY/ER` 记录、重复 `AU` 标签、续行）、CSV/TSV（引号转义、自动分隔符识别）。
- **字段映射**：按表头别名自动建议映射，可手动调整；缺少引用键时按 `{author}{year}-{n}` 模板生成。
- **完整性校验**：缺作者/年份/标题、缺卷期、DOI 与年份/页码格式、引用键冲突、未被正文引用等，区分错误与警告。
- **重复合并**：优先以归一化 DOI 判重，无 DOI 时以首位作者 + 年份 + 归一化标题判重；同一文献归入一个核对组，只提示一次，合并时保留信息最完整的记录。
- **正文引用同步**：识别 `\cite`、`\parencite`、`\textcite`、`\citep`、`\citet`、`\nocite` 等命令；修改引用键后自动替换正文中的所有出现位置（含同一命令内的多键），并保留重命名记录。
- **导出**：修复后的 BibTeX / CSV，以及同步后的正文文本。

## 技术栈

- Vue 3.5 + TypeScript 5.7 + Vite 6（`@vitejs/plugin-vue`）
- 零运行时第三方依赖，解析与校验逻辑均在 `src/lib/` 内实现
- Vitest 单元测试 + Playwright E2E 验收脚本

## 本地命令

```bash
npm run dev        # 开发服务器
npm run build      # 类型检查 + 生产构建（输出到 dist/）
npm run preview    # 预览构建产物
npm run test       # Vitest 单元测试
npm run typecheck  # 仅类型检查
```

E2E（需要本地 Chromium）：

```bash
npm run preview &
PLAYWRIGHT_BROWSERS_PATH=<浏览器缓存目录> node --experimental-strip-types e2e/acceptance.spec.ts
```

## 目录

- `src/lib/`：BibTeX/RIS/表格解析、归一化、去重、校验、引用扫描、导出、本地存储
- `src/composables/useLibrary.ts`：集中式响应式状态与所有写操作
- `src/components/`：导入向导、条目表、编辑弹窗、重复合并、引用同步、来源与导出
- `public/samples/`：三种格式的示例数据与含缺失键的示例正文
- `e2e/acceptance.spec.ts`：覆盖验收要求的端到端检查
