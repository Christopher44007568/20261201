import type { AppState, Category, FeedbackRecord, Rule } from './types'

const categories: Category[] = [
  { id: 'cat_billing', name: '账单与支付', color: '#6366f1' },
  { id: 'cat_quality', name: '产品质量', color: '#f59e0b' },
  { id: 'cat_logistics', name: '物流配送', color: '#10b981' },
  { id: 'cat_service', name: '售后服务', color: '#ec4899' }
]

const records: FeedbackRecord[] = [
  {
    id: 'rec_001',
    title: '订单已扣款但显示未支付，要求尽快核实',
    source: 'App',
    region: '华东',
    amount: 329,
    tags: ['支付', '订单'],
    createdAt: '2026-11-20T09:12:00.000Z'
  },
  {
    id: 'rec_002',
    title: '收到的商品外壳有明显划痕，希望换货',
    source: '网页',
    region: '华北',
    amount: 899,
    tags: ['质量', '换货'],
    createdAt: '2026-11-20T11:30:00.000Z'
  },
  {
    id: 'rec_003',
    title: '快递三天未更新物流，包裹疑似滞留',
    source: '电话',
    region: '华南',
    amount: 156,
    tags: ['物流', '滞留'],
    createdAt: '2026-11-21T03:05:00.000Z'
  },
  {
    id: 'rec_004',
    title: '退款金额与实付金额不一致，缺少优惠部分',
    source: 'App',
    region: '西南',
    amount: 459,
    tags: ['退款', '支付'],
    createdAt: '2026-11-21T08:45:00.000Z'
  },
  {
    id: 'rec_005',
    title: '配送员未联系直接将包裹放在驿站',
    source: '小程序',
    region: '华东',
    amount: 78,
    tags: ['物流', '配送'],
    createdAt: '2026-11-22T01:20:00.000Z'
  },
  {
    id: 'rec_006',
    title: '产品使用两天后频繁死机，质量问题严重',
    source: '网页',
    region: '华中',
    amount: 1299,
    tags: ['质量', '死机'],
    createdAt: '2026-11-22T06:50:00.000Z'
  },
  {
    id: 'rec_007',
    title: '申请售后三天无人响应，客服热线占线',
    source: '电话',
    region: '西北',
    amount: 233,
    tags: ['售后', '客服'],
    createdAt: '2026-11-23T02:10:00.000Z'
  },
  {
    id: 'rec_008',
    title: '重复扣款两笔，其中一笔需要原路退回',
    source: 'App',
    region: '华北',
    amount: 612,
    tags: ['支付', '退款'],
    createdAt: '2026-11-23T10:02:00.000Z'
  },
  {
    id: 'rec_009',
    title: '包装破损导致配件丢失，补发还要等一周',
    source: '小程序',
    region: '华南',
    amount: 540,
    tags: ['物流', '质量'],
    createdAt: '2026-11-24T04:40:00.000Z'
  },
  {
    id: 'rec_010',
    title: '客服承诺的换货一直没有上门取件',
    source: '网页',
    region: '华东',
    amount: 389,
    tags: ['售后', '换货'],
    createdAt: '2026-11-24T09:15:00.000Z'
  },
  {
    id: 'rec_011',
    title: '物流显示签收但本人并未收到包裹',
    source: 'App',
    region: '东北',
    amount: 210,
    tags: ['物流', '签收'],
    createdAt: '2026-11-25T07:33:00.000Z'
  },
  {
    id: 'rec_012',
    title: '发票金额开具错误，财务无法报销',
    source: '网页',
    region: '西南',
    amount: 980,
    tags: ['支付', '发票'],
    createdAt: '2026-11-25T12:00:00.000Z'
  }
]

const rules: Rule[] = [
  {
    id: 'rule_billing_tags',
    name: '支付/退款关键词入账单类',
    categoryId: 'cat_billing',
    conditions: [{ field: 'tags', operator: 'in', value: '支付, 退款, 发票' }],
    enabled: true,
    createdAt: '2026-11-19T00:00:00.000Z'
  },
  {
    id: 'rule_quality_tags',
    name: '质量/换货关键词入质量类',
    categoryId: 'cat_quality',
    conditions: [{ field: 'tags', operator: 'in', value: '质量, 死机, 换货' }],
    enabled: true,
    createdAt: '2026-11-19T00:00:00.000Z'
  },
  {
    id: 'rule_logistics_tags',
    name: '物流/配送关键词入物流类',
    categoryId: 'cat_logistics',
    conditions: [{ field: 'tags', operator: 'in', value: '物流, 配送, 签收, 滞留' }],
    enabled: true,
    createdAt: '2026-11-19T00:00:00.000Z'
  },
  {
    id: 'rule_service_tags',
    name: '售后/客服关键词入售后类',
    categoryId: 'cat_service',
    conditions: [{ field: 'tags', operator: 'in', value: '售后, 客服' }],
    enabled: true,
    createdAt: '2026-11-19T00:00:00.000Z'
  },
  {
    id: 'rule_high_value',
    name: '金额超过 500 的重点工单',
    categoryId: 'cat_quality',
    conditions: [{ field: 'amount', operator: 'gt', value: '500' }],
    enabled: true,
    createdAt: '2026-11-19T00:00:00.000Z'
  }
]

export function buildSeedState(): AppState {
  return {
    records,
    categories,
    rules,
    assignments: [],
    exclusions: [],
    conflicts: [],
    batches: []
  }

  // Keep the seed deterministic; all categorization happens through user batches.
}
