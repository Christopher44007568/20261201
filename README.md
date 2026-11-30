# Fieldnote 观测数据修补台

完全在浏览器本地运行的观测数据导入、归并、校验和修复工作台。使用 React + TypeScript + Web Worker，不连接后端、模型 API、云存储或平台账号。刷新页面后内存数据会清空。

## 功能

- 同时导入观测 CSV 与校准参数 JSON，流式解析并归并。
- 以站点、设备、时间（根据明确偏移或站点时区归一）为键合并记录，一条记录可包含多个参数读数。
- 标记四类问题：重复采样、时区不明、单位冲突、越界值。
- 逐条检查器支持编辑归并键、时区、参数、值和单位，并可删除单条读数。
- 对当前筛选或全数据集内命中同一规则的行执行批量转换：
  - 重复采样：保留最早/最新采样。
  - 时区不明：指定可信时区。
  - 单位冲突：换算到校准标准单位或指定目标单位。
  - 越界值：按校准上下限截断。
- 每次提交创建一个事务。撤销/重做会恢复完整字段快照、规则命中数和数据指纹。
- 主线程仅负责 UI 和每页 40 条记录渲染；解析、归并、筛选、批量转换和指纹计算都在 Worker 中完成。

## 启动

```bash
npm install
npm run dev
```

生产构建：

```bash
npm run build
npm run preview
```

打开页面会自动载入内置演示数据。右上角“导入数据”可载入自己的文件，或运行 200MB 合成数据压测。

## 输入格式

CSV 必需列（支持常见别名及逗号、分号、制表符分隔）：

```text
station,device,timestamp,parameter,value
```

可选列：`unit`、`timezone`。解析器支持带引号字段、字段内换行和跨数据块记录。

校准 JSON 支持顶层 `rules` 数组、`calibrations` 数组，以及 `stations -> devices -> parameters` 嵌套结构。最小规则示例：

```json
{
  "defaultTimezone": "Asia/Shanghai",
  "rules": [
    {
      "station": "SH-01",
      "device": "TH-01",
      "parameter": "temperature",
      "unit": "°C",
      "min": -40,
      "max": 60,
      "scale": 1,
      "offset": 0,
      "acceptedUnits": ["°C", "°F"]
    }
  ]
}
```

规则匹配优先级为站点+设备+参数、站点+参数、设备+参数、参数。单位换算内置温度、压力、长度、速度、电压、电流和质量浓度等常用单位。

## 一致性与性能设计

- `CsvStreamParser` 在 Worker 中按块消费 `File.stream()`，避免把 200MB 文本或完整文件读入主线程。
- 记录索引、筛选结果、分页数据和事务历史均在 Worker 中维护，主线程只收到当前页。
- 批量事务保存受影响记录的完整前后快照。撤销时按 ID 恢复快照，并重新计算规则统计和数据指纹。
- 指纹使用 FNV-1a 覆盖记录字段、读数字段、规则标记和读数数量，可用于比较撤销前后是否完全一致。
- 页面底部通过 `PerformanceObserver` 显示主线程超过 50ms 的长任务数量与峰值。

## 验证

```bash
npm test
npm run test:e2e
npm run test:perf
```

`test:e2e` 使用 Playwright 验证双文件导入、批量事务撤销/重做、逐条编辑撤销，以及 200MB 数据导入/筛选期间主线程无超过 50ms 的长任务。

本机生产构建实测结果：

- 200MB 合成 CSV，主线程外生成、解析和归并约 23 秒。
- 639,504 条归并记录、3,729,629 条读数，异常命中率 56.1%。
- 导入与规则筛选后的 Long Tasks 条数均为 0。
- 撤销批量事务后，字段指纹、四类规则命中数和读数数量与事务前完全一致。

运行 Playwright 前如本机没有浏览器：

```bash
npx playwright install chromium
```
