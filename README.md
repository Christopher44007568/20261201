# 20261201

Repository initialized for 20261201.

## 多版本档案转录合并工具

纯浏览器本地工具：对齐两位转录者的段落、说话人、不可识别标记与页码，
支持逐句合并、记录决定理由，并实时展示合并对页码索引与下游引用的影响。
不连接任何后端、模型 API、云存储或平台账号；决定仅保存在本机
`localStorage` 中。

### 运行

```bash
npm run build   # 编译 TypeScript 到 dist/
npm run serve   # python3 -m http.server 8080
# 打开 http://localhost:8080
```

### 测试

```bash
npm test        # 编译 + 运行 tests/ 下全部单元与 UI 冒烟测试
```

### 功能与验收对照

- 纯格式差异（标点/空白/全半角/大小写）与内容差异分开统计（`src/normalize.ts`）。
- 段落移动通过删除/新增配对识别，不误判为整段删除+新增（`src/align.ts` 的
  `fuseMoves`）；相邻替换按相似度融合为内容差异行（`fuseSubstitutions`）。
- 逐句选择甲/乙版本、保留或放弃新增、确认或保留删除、移动句选位置，
  每条决定可记录理由（`src/components/alignment-list.ts`）。
- 页码索引影响按页列出，局部改动只影响依赖页码；下游引用按
  “页码+页内序号”追踪，区分未变/页码变化/被替换/已移除（`src/merge.ts`）。
- 撤销逐步回退；“取消合并”恢复到最后保存的选择状态，原始两个版本
  始终不被修改（`src/store.ts`）。

### 技术栈

Web Components（自定义元素）+ TypeScript（`tsc` 直接编译为 ES 模块），
无构建打包器、无运行时依赖。
