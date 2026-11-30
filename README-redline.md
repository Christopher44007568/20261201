# 法规条文红线审阅器

基于 Vue 3 + TypeScript + Vite 的三版本法规红线审阅工具。全部数据仅保存在
浏览器本地（`localStorage` 与文件读取），不连接后端、模型 API、云存储或平台账号。

## 功能

- 导入最多三个连续版本（粘贴文本或选择本地 `.txt`），按「第X条」条款编号对齐。
- 条款内部按句末标点与「（一）/1.」分项标记切分为语义片段。
- 相邻版本跃迁计算新增（绿）、删除（红）、替换（黄）三类片段；
  替换片段附带字符级逐字红线。
- 每个变更片段可添加多条批注，并可在「待确认 / 已确认 / 已处理」间切换状态。
- 一键切换「只看未处理变更」，按当前版本跃迁过滤条款。
- JSON 备份导出 / 导入，清空与内置示例数据。

## 批注不丢失的设计（验收核心）

批注与审阅状态从不绑定 diff 数组下标或 DOM 节点，而是锚定语义片段的稳定身份
`sid`：

1. 首个版本的片段获得 `条款号#s序号` 形式的 sid。
2. 后续版本通过 LCS 与上一版本对齐：保留与替换的片段继承原 sid，
   新增片段用 `条款号#h原文哈希` 派生确定性 sid。
3. 因此条款在 V2 新增、V3 再被删改时，新文本中的同一语义片段仍持有同一 sid，
   V2 跃迁上添加的批注在 V3 视图中自动挂回。
4. 「只看未处理变更」只影响 `visibleArticles` 计算结果，批注存储在独立的
   `annotations` 列表中；列表使用 `v-memo` 复用渲染，批注归属与组件实例、
   渲染顺序完全解耦，筛选切换或重新导入版本均不会丢失。

## 本地运行

```bash
npm install
npm run dev        # 开发服务器
npm test           # 单元与组件测试（Vitest + jsdom）
npm run build      # 类型检查 + 生产构建，产物在 dist/
npm run preview    # 预览生产构建
```

若环境配置了不可用的代理，需先清空代理变量再安装：

```bash
unset http_proxy https_proxy HTTP_PROXY HTTPS_PROXY ALL_PROXY all_proxy
```

## 目录结构

```
src/
  types.ts              领域模型（Segment / DiffFragment / Annotation 等）
  lib/
    text.ts             条款解析、语义切分、中文序号与归一化
    lcs.ts              LCS 序列对齐与增删/替换配对
    align.ts            三版本对齐引擎与 sid 继承
    sampleData.ts       内置三版本示例
  store/reviewStore.ts  reactive 单例 + localStorage 持久化
  components/
    ImportDialog.vue    本地文本导入
    ArticleCard.vue     三版本条款对照
    FragmentCard.vue    红线片段、批注与审阅状态
tests/                  Vitest 测试，含新增后再删改的验收用例
```

## 数据与隐私

- 不发起任何业务网络请求；构建产物为纯静态文件，可离线打开。
- 版本文本、批注、片段状态统一保存在 `localStorage` 键
  `redline-reviewer:v1`。
- 备份文件通过浏览器下载 / 文件选择器在本地流转。
