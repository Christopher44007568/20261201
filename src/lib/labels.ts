const LABELS: Record<string, string> = {
  order_id: "订单编号",
  customer: "客户名称",
  amount: "订单金额",
  status: "订单状态",
  created_at: "创建时间",
  due_date: "到期日",
  member_id: "会员编号",
  email: "电子邮箱",
  age: "年龄",
  tier: "会员等级",
  joined_at: "加入时间",
  sku: "商品编码",
  warehouse: "仓位",
  on_hand: "现货库存",
  reorder_at: "补货阈值",
  unit_cost: "单位成本",
};

export function columnLabel(column: string): string {
  if (LABELS[column]) return LABELS[column];
  return column
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function datasetMonogram(name: string): string {
  return name.trim().slice(0, 2);
}
