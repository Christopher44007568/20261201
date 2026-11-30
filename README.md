# 规则驱动的异常值区间修复建议器

基于 Svelte + TypeScript 的纯浏览器端应用，对时序/分组数值记录建立多源异常证据，
给出保持、截断、插值、替换、排除五类修复候选，并支持批量采纳、一次回滚与审计核验。

## 本地运行

```bash
npm install
npm run dev        # 开发服务器
npm test           # 24 个 Vitest 验收测试
npm run check      # svelte-check 类型检查
npm run build      # 产出 dist/ 纯静态文件，可直接托管或 file 打开
```

应用只使用浏览器本地内存与静态资源：无后端、无模型 API、无云存储、无平台账号；
CSV 导入通过 `FileReader` 在本地解析，数据不离开浏览器。

## 证据来源与修复动作

| 证据源 | 规则要点 | 主要候选 |
| --- | --- | --- |
| 上下限 `limit` | 严格越界才告警；边界值（恰好相等）合法 | 截断、插值（互斥并列即冲突） |
| 分位数 `quantile` | 线性插值分位数区间，严格超出边界才告警 | 替换为分位边界 |
| 相邻序列 `neighbor` | 与前后最近有效值均值偏离超过 σ 倍数 | 线性插值 |
| 分组上下文 `group` | 组内 z 分数超阈值；零方差组不告警 | 替换为组均值 |
| 记录状态 `status` | draft/archived 建议保持，excluded 建议排除 | 保持、排除 |
| 空值 `missing` | 空值与真实零严格区分，优先相邻插值 | 插值、中位数替换 |
| 整列为零 `zerocolumn` | 全零/空列保留真实零，抑制零方差误报 | 保持 |

规则冲突（同一记录出现两个及以上不同的非保持动作）在表格中以冲突横幅并列展示，
引擎只标记默认候选，不掩盖冲突，最终由人工裁决。

## 验收场景对应实现

- 边界值：`tests/edgeCases.test.ts` 验证 0/100 不告警、-0.001/100.001 才截断。
- 真实零：零是合法观测值，参与组统计，不触发空值规则。
- 空值：`null` 与 0 分开处理，空值给插值/替换候选；无可用邻居时降级保持。
- 整列为零：`GroupStats.allZero` 为真时分位数、相邻、z 分数规则让位。
- 增量重算：`AdvisorEngine.updateGroupRule` 只重算目标组，无关组评估 `version` 不变
  （见 `tests/edgeCases.test.ts` 与 `tests/storeWorkflow.test.ts`）。
- 批量采纳与回滚：同批次共享 `batchId`，`rollbackBatch` 一次恢复原值与原状态。
- 审计核验：核对采纳数量、原值/建议值、动作合法性、证据链指纹（FNV-1a）与冲突候选归属。

## 目录结构

```
src/lib/engine/    纯 TS 规则引擎（类型、统计、规则、引擎、采纳审计）
src/lib/data/      内置示例数据与本地 CSV 解析
src/lib/stores/    Svelte store，串联增量重算与采纳流程
src/lib/components/ GroupPanel / RecordTable / EvidencePanel / AdoptionBar
tests/             Vitest 验收测试（24 个）
public/            静态示例 CSV
```
