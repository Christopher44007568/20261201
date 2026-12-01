# 实验批次格式转换器（v1 → v2）

纯浏览器本地的旧版 YAML/JSON 实验批次配置迁移工具：Web Components + TypeScript，
不连接后端、模型 API、云存储或平台账号，仅使用静态资源与 localStorage。

## 功能

- 解析旧版 YAML / JSON 配置（自动识别格式）
- 生成可审阅的变更计划，逐项勾选是否执行：
  - 字段废弃：`version`→`schemaVersion`、`strategy`→`mode`、`debug` 移除、`delay`→`delayMs`
  - 单位迁移：`timeout`(s)→`limits.timeoutMs`、`memory`(MB)→`limits.memoryBytes`、`duration`(s)→`durationMs`
  - 默认值变化：缺省 `retries` 0→2、缺省 `mode` linear→adaptive
- 执行转换后由内置校验器重新读取并校验新版结构
- 虚拟文件存储记录原始字节（SHA-256），回滚后与原文件逐字节一致

## 构建与运行

```bash
node build.mjs          # 编译 TypeScript → dist/
python3 -m http.server 8123   # 任意静态服务器
# 打开 http://localhost:8123
```

## 验收测试

```bash
node test/run-tests.mjs
```

覆盖：含嵌套条件与空数组的样例解析、变更计划识别、转换结果可被校验器重新读取、
空数组/嵌套结构保留、默认值变化、回滚逐字节一致。

## 目录

- `src/` TypeScript 源码（`components/` 为 Web Components）
- `vendor/js-yaml.mjs` 本地静态 YAML 解析器（js-yaml 4.1.1 ESM）
- `samples/legacy-batch.yaml` 内置样例（嵌套条件 + 空数组）
- `test/run-tests.mjs` Node 验收测试
