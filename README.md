# 事件日志时间标准化台（浏览器本地）

纯浏览器本地运行的事件日志归一工具：导入多时区 CSV / NDJSON，依据记录中的**区域字段**与
**设备配置**推断时间偏移，统一转换为可切换展示的绝对时间（UTC epoch）。

- 技术栈：React 18 + TypeScript + Vite，时区能力仅使用浏览器内置 `Intl`（ICU），无第三方时区库。
- 数据边界：只使用浏览器本地数据与同源静态资源，**不连接后端、模型 API、云存储或平台账号**。
- 安全底线：无法推断时区、或落在夏令时（DST）回拨歧义 / 前跳缺口内的记录，**绝不自动改写**。

## 运行

```bash
npm install
npm run dev        # 开发服务器
npm test           # 35 个单元/集成测试
npm run build      # 产出完全静态的 dist/
npm run preview    # 本地预览构建产物
```

> 若环境配置了不可用的本地代理（`HTTP_PROXY` 等指向未监听端口），安装依赖时需绕过代理：
> `env -u HTTP_PROXY -u HTTPS_PROXY -u ALL_PROXY -u http_proxy -u https_proxy -u all_proxy npm install`

打开后可直接点击「加载内置示例数据」，或导入自己的 `.csv` / `.ndjson` / `.jsonl` 文件。

## 字段约定（别名兼容，大小写/下划线/空格不敏感）

| 含义 | 接受的字段名 |
| --- | --- |
| 事件 ID | `event_id` / `eventId` / `id` / `事件id` |
| 设备 ID | `device_id` / `deviceId` / `sn` |
| 设备型号 | `device_profile` / `profile` / `model` / `设备型号` |
| 区域 | `region` / `zone` / `area` / `区域` |
| 时间戳 | `timestamp` / `time` / `event_time` / `ts` / `时间` |

时间戳支持本地墙钟 `2026-10-25T02:15:00[.sss]`，以及带显式偏移的
`2026-10-25T02:30:00+02:00` / `...Z`（后者绝对时刻由数据本身确定，无需推断）。

## 推断优先级（见 `src/lib/inference.ts`）

1. 设备型号命中**固定偏移**配置（如工业网关 `GW-FIXED` = UTC+8，不参与 DST）。
2. 设备型号命中 **IANA 时区**绑定（随当地 DST 切换）。
3. 区域字段通过别名表映射到 IANA 时区（支持中英文，如「纽约」→ `America/New_York`）。
4. 全部失败 → `unresolved`，保留原值，不产生绝对时刻。

## DST 处理（见 `src/lib/timeEngine.ts`）

通过 `Intl.DateTimeFormat` 探测候选偏移并回代验证，区分三种结果：

- `resolved`：墙钟与绝对时刻一一映射，直接归一。
- `ambiguous`：秋令回拨，同一墙钟出现两次，保留两个候选（相差 1 小时），不自动选择。
- `gap`：春令前跳，墙钟不存在，保留切换前/后两个候选，不自动改写。

歧义与缺口只能通过**人工选择候选**（单条或批量）消解，每一步都写入修正痕迹。

## 可追溯与撤销

- 原始行完整保存在 `record.raw`，原始时间戳逐字保留于 `record.wallTimeRaw`，任何处理都不原地覆盖。
- 详情抽屉展示源文件、行号、原始 JSON、推断依据、候选绝对时刻与完整修正历史。
- 每次批量/单条修正前，将全量记录快照压入撤销栈；「撤销上一批修正」整体回滚，支持逐级撤销。

## 验收对照（内置示例 `public/samples/`）

- **三种以上时区**：`Europe/Berlin`、`America/New_York`、`Asia/Shanghai`、`Australia/Sydney`，
  外加固定偏移设备（UTC+8 / UTC+0）。
- **两次以上切换边界**：柏林 2026-03-29 春令缺口与 2026-10-25 回拨歧义；
  纽约 2026-03-08 缺口与 2026-11-01 回拨；悉尼 2026-04-05 南半球回拨。
- **可追溯**：`sampleData.test.ts` 断言每条已归一记录均保留原值、推断说明与绝对时刻。
- **整体撤销**：`store.test.ts` 与 `sampleData.test.ts` 覆盖批量修正后一键回滚、状态与原值完全还原。

## 目录结构

```
src/
  lib/
    timeEngine.ts    # Intl 偏移探测、DST fold/gap 判定、墙钟解析、格式化
    inference.ts     # 设备/区域 -> 时区或固定偏移推断
    parsers.ts       # RFC4180 CSV 与 NDJSON 解析、字段别名
    normalize.ts     # 原始行 -> 带状态/候选/修正痕迹的记录
    importFile.ts    # File / 同源静态资源导入
    display.ts       # 展示时区切换与统一格式化
  state/store.ts     # useReducer 状态机 + 撤销栈
  components/        # 工具栏、统计栏、批量栏、记录表、详情抽屉
public/samples/      # 覆盖多时区与 DST 边界的 CSV/NDJSON 示例
```
