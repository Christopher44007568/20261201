import type { ColumnRule, Dataset } from "../types";

export const orderDataset: Dataset = {
  id: "orders",
  name: "订单主表",
  description: "销售订单与履约时间关系",
  accent: "#d96843",
  builtin: true,
  columns: ["order_id", "customer", "amount", "status", "created_at", "due_date"],
  rows: [
    { order_id: "ORD-2401", customer: "青屿书店", amount: "680", status: "paid", created_at: "2026-11-02", due_date: "2026-11-09" },
    { order_id: "ORD-2402", customer: "北纬咖啡", amount: "1280", status: "paid", created_at: "2026-11-03", due_date: "2026-11-08" },
    { order_id: "ORD-2403", customer: "白鹭工作室", amount: "250.5", status: "pending", created_at: "2026-11-05", due_date: "2026-11-12" },
    { order_id: "ORD-2404", customer: "墨线制造", amount: "-89", status: "refunded", created_at: "2026-11-06", due_date: "2026-11-10" },
    { order_id: "ORD-2405", customer: "三里仓", amount: "4200", status: "paid", created_at: "2026-11-07", due_date: "2026-11-14" },
    { order_id: "ORD-2406", customer: "拾光花房", amount: "1994.9", status: "unknown", created_at: "2026-11-08", due_date: "2026-11-15" },
    { order_id: "ORD-2407", customer: "回声音乐", amount: "3120", status: "paid", created_at: "2026-11-09", due_date: "2026-11-11" },
    { order_id: "ORD-2408", customer: "一口山丘", amount: "abc", status: "void", created_at: "2026-11-10", due_date: "2026-11-18" },
    { order_id: "ORD-2409", customer: "未名设计", amount: "860", status: "paid", created_at: "2026-11-11", due_date: "2026-11-17" },
    { order_id: "ORD-2410", customer: "树洞杂货", amount: "12600", status: "pending", created_at: "2026-11-12", due_date: "2026-11-13" },
    { order_id: "ORD-2411", customer: "浅湾旅社", amount: "540", status: "paid", created_at: "2026-11-13", due_date: "2026-12-01" },
    { order_id: "ORD-2412", customer: "无界建筑", amount: "720", status: "paid", created_at: "2026-11-14", due_date: "2026-11-16" },
  ],
};

export const memberDataset: Dataset = {
  id: "members",
  name: "会员名册",
  description: "账户身份与分层信息",
  accent: "#4f7d72",
  builtin: true,
  columns: ["member_id", "email", "age", "tier", "joined_at"],
  rows: [
    { member_id: "MBR-001", email: "lin@example.com", age: "28", tier: "gold", joined_at: "2025-03-12" },
    { member_id: "MBR-002", email: "may@example.org", age: "35", tier: "silver", joined_at: "2025-07-19" },
    { member_id: "MBR-003", email: "jun@example.com", age: "17", tier: "basic", joined_at: "2026-01-04" },
    { member_id: "MBR-004", email: "not-an-email", age: "41", tier: "gold", joined_at: "2024-11-23" },
    { member_id: "MBR-005", email: "rui@example.com", age: "29", tier: "vip", joined_at: "2025-09-30" },
    { member_id: "MBR-006", email: "sara@example.net", age: "150", tier: "silver", joined_at: "2026-02-11" },
    { member_id: "MBR-007", email: "chen@example.com", age: "24", tier: "basic", joined_at: "2026-04-18" },
    { member_id: "MBR-008", email: "noah@example.io", age: "38", tier: "gold", joined_at: "2025-12-02" },
  ],
};

export const stockDataset: Dataset = {
  id: "stock",
  name: "库存流水",
  description: "仓位库存与补货阈值 · 环检测样例",
  accent: "#536a8e",
  builtin: true,
  columns: ["sku", "warehouse", "on_hand", "reorder_at", "unit_cost"],
  rows: [
    { sku: "SKU-101", warehouse: "SHA-A", on_hand: "120", reorder_at: "40", unit_cost: "32.00" },
    { sku: "SKU-102", warehouse: "SHA-A", on_hand: "18", reorder_at: "25", unit_cost: "18.50" },
    { sku: "SKU-103", warehouse: "BJS-C", on_hand: "76", reorder_at: "30", unit_cost: "44.00" },
    { sku: "SKU-104", warehouse: "BJS-C", on_hand: "-5", reorder_at: "20", unit_cost: "9.90" },
    { sku: "SKU-105", warehouse: "SZX-B", on_hand: "0", reorder_at: "15", unit_cost: "72.00" },
    { sku: "SKU-106", warehouse: "SZX-B", on_hand: "34", reorder_at: "10", unit_cost: "free" },
    { sku: "SKU-107", warehouse: "SHA-A", on_hand: "9", reorder_at: "12", unit_cost: "21.00" },
  ],
};

export const builtinDatasets = [orderDataset, memberDataset, stockDataset];

const baseRules: Record<string, ColumnRule[]> = {
  orders: [
    { column: "order_id", type: "text", required: true, unique: true, range: { enabled: false, min: "", max: "" }, pattern: { enabled: true, source: "^ORD-\\d{4}$" }, dependencies: [] },
    { column: "customer", type: "text", required: true, unique: false, range: { enabled: false, min: "", max: "" }, pattern: { enabled: false, source: "" }, dependencies: [] },
    { column: "amount", type: "decimal", required: true, unique: false, range: { enabled: true, min: "0", max: "10000" }, pattern: { enabled: false, source: "" }, dependencies: [] },
    { column: "status", type: "text", required: true, unique: false, range: { enabled: false, min: "", max: "" }, pattern: { enabled: true, source: "^(paid|pending|refunded|void)$" }, dependencies: [] },
    { column: "created_at", type: "date", required: true, unique: false, range: { enabled: false, min: "", max: "" }, pattern: { enabled: false, source: "" }, dependencies: [] },
    {
      column: "due_date",
      type: "date",
      required: true,
      unique: false,
      range: { enabled: false, min: "", max: "" },
      pattern: { enabled: false, source: "" },
      dependencies: [{ id: "dep-due-after-created", enabled: true, left: "self", operator: ">=", rightType: "column", right: "created_at" }],
    },
  ],
  members: [
    { column: "member_id", type: "text", required: true, unique: true, range: { enabled: false, min: "", max: "" }, pattern: { enabled: true, source: "^MBR-\\d{3}$" }, dependencies: [] },
    { column: "email", type: "email", required: true, unique: true, range: { enabled: false, min: "", max: "" }, pattern: { enabled: false, source: "" }, dependencies: [] },
    { column: "age", type: "integer", required: true, unique: false, range: { enabled: true, min: "18", max: "120" }, pattern: { enabled: false, source: "" }, dependencies: [] },
    { column: "tier", type: "text", required: true, unique: false, range: { enabled: false, min: "", max: "" }, pattern: { enabled: true, source: "^(basic|silver|gold)$" }, dependencies: [] },
    { column: "joined_at", type: "date", required: true, unique: false, range: { enabled: false, min: "", max: "" }, pattern: { enabled: false, source: "" }, dependencies: [] },
  ],
  stock: [
    { column: "sku", type: "text", required: true, unique: true, range: { enabled: false, min: "", max: "" }, pattern: { enabled: true, source: "^SKU-\\d{3}$" }, dependencies: [] },
    { column: "warehouse", type: "text", required: true, unique: false, range: { enabled: false, min: "", max: "" }, pattern: { enabled: true, source: "^(SHA|BJS|SZX)-[A-C]$" }, dependencies: [] },
    {
      column: "on_hand",
      type: "integer",
      required: true,
      unique: false,
      range: { enabled: true, min: "0", max: "1000" },
      pattern: { enabled: false, source: "" },
      dependencies: [{ id: "dep-stock-onhand", enabled: true, left: "self", operator: ">=", rightType: "column", right: "reorder_at" }],
    },
    {
      column: "reorder_at",
      type: "integer",
      required: true,
      unique: false,
      range: { enabled: true, min: "0", max: "500" },
      pattern: { enabled: false, source: "" },
      dependencies: [{ id: "dep-stock-reorder", enabled: true, left: "self", operator: "<=", rightType: "column", right: "on_hand" }],
    },
    {
      column: "unit_cost",
      type: "decimal",
      required: true,
      unique: false,
      range: { enabled: true, min: "0", max: "100" },
      pattern: { enabled: false, source: "" },
      dependencies: [],
    },
  ],
};

export function getDefaultRules(datasetId: string): ColumnRule[] {
  return structuredClone(baseRules[datasetId] ?? []);
}

export function makeRulesForDataset(dataset: Dataset): ColumnRule[] {
  const defaults = baseRules[dataset.id];
  if (defaults) return structuredClone(defaults);
  return dataset.columns.map((column) => ({
    column,
    type: "text",
    required: false,
    unique: false,
    range: { enabled: false, min: "", max: "" },
    pattern: { enabled: false, source: "" },
    dependencies: [],
  }));
}
