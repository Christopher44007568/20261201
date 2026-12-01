# 枝剪 · JSON 记录裁剪器

纯浏览器运行的大型 JSON 记录裁剪工作台。使用 Svelte 4、TypeScript 与 Vite，不连接后端、模型 API、云存储或平台账号。

## 功能

- 上传 JSON 文件、拖放文件或直接粘贴 JSON。
- 搜索聚合后的路径树，按路径设置保留、脱敏或丢弃规则，支持批量选择。
- 实时预览 UTF-8 输出体积、字段数量、数组长度与原对象引用变化。
- 循环 `$ref` 作为叶节点处理，不会递归展开；1,200 层深嵌套可搜索、可裁剪。
- 裁剪只构造新对象；取消裁剪时会基于原始字节重新计算 SHA-256 并显示一致性。

## 本地运行

```bash
npm install
npm run dev
```

默认地址为 `http://localhost:4173`。

## 验证

```bash
npm run check
npm test
npm run build
```
