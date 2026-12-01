# 事件流修复控制台

纯浏览器本地运行的 NDJSON 事件流修复控制台，基于 **TypeScript + Web Worker + Vite**。
导入事件流后检测**序号跳跃（gap）、重复事件（duplicate）、乱序到达（out_of_order）**，
支持在任意断点**截取回退、补入占位事件、重排冲突段**，并可在取消后**释放 Worker、
从断点继续处理而不全量重读**。

> 隐私边界：应用只使用浏览器本地数据与静态资源，不连接任何后端、模型 API、
> 云存储或平台账号。会话/断点/修复日志仅保存在浏览器 IndexedDB（本机）。

## 快速开始

```bash
npm install
npm run dev        # 本地开发，打开终端给出的 http 地址
npm run build      # 类型检查 + 生产构建（dist/ 为纯静态资源）
npm run preview    # 预览构建产物
npm test           # 全部测试（含 500 万行验收，约 30 秒）
npm run test:acceptance
```

## 功能与操作

1. **数据源**
   - 合成流：确定性生成任意行数（含注入的 gap/duplicate/out_of_order 缺陷），
     同一行号在任意时刻生成的内容完全一致，因此恢复时无需缓存已消费数据。
   - NDJSON 文件导入：Worker 内通过 `Blob.stream()` 分块读取 + 分块 NDJSON 解析，
     内存只与“最长单行 + 当前 chunk”相关。
2. **处理与取消**：取消时先发送协作取消，再调用 `worker.terminate()` 同步释放线程；
   Worker 内的位图、解析缓冲随线程销毁被 GC，界面显示 Worker 存活状态。
3. **断点与修复**
   - 建立断点：深拷贝完整检测状态（含分页序号位图）形成可回退快照。
   - 截取回退：整体替换为断点状态，并丢弃断点之后的修复记录，随后可继续处理。
   - 占位补入：对缺失序号登记占位事件并推进游标。
   - 冲突段重排：清除区间位图标记后按新顺序重新登记，不改变检测计数。
4. **检测结果**：全量计数 + 每类最多 250 条异常样本（样本截断时计数仍为全量）。
5. **验收自测**：页面内置 500 万行浏览器验收，对比“单次完整处理”与
   “中途取消 + 释放 Worker + 断点恢复”的最终计数，并校验 Worker 终止状态。

## 架构

```
src/
  core/               纯 TS 领域逻辑（无 DOM/Worker 依赖，Node 与 Worker 复用）
    types.ts          类型与常量（检测状态、断点、修复记录、位图结构）
    seenBitmap.ts     分页序号位图（4096 序号/页），500 万序号约 0.6 MB
    detector.ts       流式检测状态机：gap / duplicate / out_of_order / 坏行
    ndjson.ts         跨 chunk 的 NDJSON 分块解析器（维护半行缓冲、字节偏移）
    synthetic.ts      确定性合成事件流与缺陷期望计数
    repair.ts         断点快照、截取恢复、占位补入、冲突段重排
  worker/
    protocol.ts       主线程 <-> Worker 消息协议
    stream.worker.ts  Worker：调度、让出点、取消、进度/断点/修复消息
  main/
    storage.ts        IndexedDB 会话持久化
    sessionController.ts  Worker 生命周期（spawn/terminate/resume）与会话编排
    main.ts           UI 事件绑定与渲染
  ui/
    acceptance.ts     浏览器内 500 万行验收自测
    styles.css
tests/
  detector.test.ts          检测器与断点恢复单测
  ndjson.test.ts            分块解析单测
  synthetic.test.ts         合成流缺陷计数单测
  workerLifecycle.test.ts   真实线程 Worker 生命周期（取消/恢复/文件模式）
  acceptance.5m.test.ts     500 万行取消-恢复一致性验收
```

### 为什么能保证“恢复后与单次完整处理一致”

- 检测核心是**确定性状态机**：给定相同事件序列，最终状态唯一。
- 进度消息携带**完整检测状态快照**（含位图、计数、游标），取消后该状态由
   IndexedDB 持久化；恢复时新 Worker 直接以该状态为起点，合成流按行号继续生成，
   不重读任何已处理数据。
- 断点是状态的深拷贝，截取回退与继续处理等价于“在同一状态机上重放”。

## 验收结果

- `tests/acceptance.5m.test.ts`：500 万行下，取消于 250 万行后恢复，
  最终 `counts`、`lastSeq`、不同序号数与单次完整处理逐项一致；
  并断言分页位图内存低于 2 MB（全量 `Set` 同规模需数十 MB）。
- `tests/workerLifecycle.test.ts`：在 Node 用真实 Worker 线程验证
  `terminate()` 释放后可重新 spawn、恢复计数一致、文件模式异常/坏行检测正确。
- 页面“验收自测”面板提供等价的浏览器内验证（真实 Web Worker）。
