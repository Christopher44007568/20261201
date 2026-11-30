import type {
  DerivedDefinition,
  FieldDefinition,
  KeyMapping,
  LookupEntry,
  SourceMeta,
} from '../types';

export const SOURCES: Record<'baseline' | 'a' | 'b', SourceMeta> = {
  baseline: {
    id: 'baseline',
    short: '基线',
    name: '基线主数据',
    table: 'customer_snapshot',
    tone: 'ink',
  },
  a: {
    id: 'a',
    short: 'A',
    name: '来源 A · 交易客户',
    table: 'trading_customer',
    tone: 'teal',
  },
  b: {
    id: 'b',
    short: 'B',
    name: '来源 B · CRM 客户',
    table: 'crm_account',
    tone: 'orange',
  },
};

export const FIELD_DEFINITIONS: FieldDefinition[] = [
  {
    id: 'legalName',
    label: '企业名称',
    type: 'text',
    required: true,
    conflictGroup: 'identity',
    coherenceKey: 'identityRef',
    description: '工商登记主体名称；与税号共享主体一致性约束。',
  },
  {
    id: 'taxId',
    label: '统一税号',
    type: 'text',
    required: true,
    conflictGroup: 'identity',
    coherenceKey: 'identityRef',
    description: '主体唯一识别的强约束字段，必须与企业名称同源主体。',
  },
  {
    id: 'industry',
    label: '行业',
    type: 'text',
    conflictGroup: 'profile',
    description: '用于客户分层，不影响引用有效性。',
  },
  {
    id: 'contactName',
    label: '主要联系人',
    type: 'text',
    required: true,
    conflictGroup: 'contact',
    coherenceKey: 'contactRef',
    description: '联系人姓名；与邮箱、电话共享联系人引用。',
  },
  {
    id: 'contactEmail',
    label: '联系邮箱',
    type: 'text',
    conflictGroup: 'contact',
    coherenceKey: 'contactRef',
    description: '受主要联系人关系约束，不能拼接不同联系人的邮箱。',
  },
  {
    id: 'contactPhone',
    label: '联系电话',
    type: 'text',
    conflictGroup: 'contact',
    coherenceKey: 'contactRef',
    description: '受主要联系人关系约束。',
  },
  {
    id: 'billingAddress',
    label: '账单地址',
    type: 'ref',
    required: true,
    keyDependent: true,
    conflictGroup: 'billing',
    description: '指向地址簿记录，地址区域必须与客户主键区域一致。',
  },
  {
    id: 'creditLimit',
    label: '信用额度',
    type: 'number',
    conflictGroup: 'credit',
    description: '数值型字段，派生风险等级。',
  },
  {
    id: 'owner',
    label: '客户经理',
    type: 'ref',
    keyDependent: true,
    conflictGroup: 'ownership',
    description: '指向本地客户经理目录，负责人区域需覆盖客户区域。',
  },
  {
    id: 'serviceTags',
    label: '服务标签',
    type: 'multi',
    conflictGroup: 'service',
    description: '多值字段；来自一对多明细行的标签可合并。',
  },
];

export const DERIVED_DEFINITIONS: DerivedDefinition[] = [
  {
    id: 'contactCard',
    label: '联系人卡片',
    dependsOn: ['contactName', 'contactEmail'],
    formula: '主要联系人 + « · » + 联系邮箱',
  },
  {
    id: 'riskBand',
    label: '风险等级',
    dependsOn: ['creditLimit'],
    formula: '额度 ≥ 500 万 → 稳健；≥ 200 万 → 关注；否则 → 审慎',
  },
  {
    id: 'identityLine',
    label: '主体标识',
    dependsOn: ['legalName', 'taxId'],
    formula: '企业名称 + « / » + 统一税号',
  },
];

export const KEY_FIELD_OPTIONS = {
  baseline: [
    { id: 'customerNo', label: 'customer_no', sample: 'C-1001' },
    { id: 'region', label: 'region', sample: '华东' },
    { id: 'portalCode', label: 'portal_code', sample: 'PORT-E' },
    { id: 'taxCluster', label: 'tax_cluster', sample: 'TC-E1' },
  ],
  a: [
    { id: 'acctNo', label: 'acct_no', sample: 'C-1001' },
    { id: 'area', label: 'area', sample: '华东' },
    { id: 'portalId', label: 'portal_id', sample: 'PORT-E' },
    { id: 'taxCluster', label: 'tax_cluster', sample: 'TC-E1' },
  ],
  b: [
    { id: 'clientRef', label: 'client_ref', sample: 'C-1001' },
    { id: 'zone', label: 'zone', sample: '华东' },
    { id: 'portalId', label: 'portal_id', sample: 'PORT-E' },
    { id: 'taxCluster', label: 'tax_cluster', sample: 'TC-E1' },
  ],
} as const;

export const DEFAULT_MAPPING: KeyMapping = {
  parts: [
    {
      id: 'customer',
      label: '客户编码',
      baselineField: 'customerNo',
      aField: 'acctNo',
      bField: 'clientRef',
    },
    {
      id: 'region',
      label: '区域',
      baselineField: 'region',
      aField: 'area',
      bField: 'zone',
    },
  ],
};

export const ADDRESS_LOOKUP: Record<string, LookupEntry> = {
  'ADDR-SH-1': {
    id: 'ADDR-SH-1',
    label: '上海市徐汇区龙腾大道 88 号',
    region: '华东',
    detail: '地址簿 · 已验证',
  },
  'ADDR-HZ-1': {
    id: 'ADDR-HZ-1',
    label: '杭州市滨江区江陵路 1760 号',
    region: '华东',
    detail: '地址簿 · 已验证',
  },
  'ADDR-GZ-1': {
    id: 'ADDR-GZ-1',
    label: '广州市天河区珠江西路 15 号',
    region: '华南',
    detail: '地址簿 · 已验证',
  },
  'ADDR-SZ-1': {
    id: 'ADDR-SZ-1',
    label: '深圳市南山区科苑南路 2666 号',
    region: '华南',
    detail: '地址簿 · 已验证',
  },
  'ADDR-BJ-1': {
    id: 'ADDR-BJ-1',
    label: '北京市朝阳区望京东路 6 号',
    region: '华北',
    detail: '地址簿 · 已验证',
  },
  'ADDR-TJ-1': {
    id: 'ADDR-TJ-1',
    label: '天津市和平区南京路 189 号',
    region: '华北',
    detail: '地址簿 · 已验证',
  },
  'ADDR-CD-1': {
    id: 'ADDR-CD-1',
    label: '成都市高新区天府大道 1199 号',
    region: '西南',
    detail: '地址簿 · 已验证',
  },
  'ADDR-XA-1': {
    id: 'ADDR-XA-1',
    label: '西安市雁塔区科技路 48 号',
    region: '西南',
    detail: '地址簿 · 已验证',
  },
};

export const OWNER_LOOKUP: Record<string, LookupEntry> = {
  'O-101': {
    id: 'O-101',
    label: '陈琳',
    region: '华东',
    detail: '企业客户部 · 华东',
  },
  'O-102': {
    id: 'O-102',
    label: '周启',
    region: '华南',
    detail: '企业客户部 · 华南',
  },
  'O-103': {
    id: 'O-103',
    label: '韩牧',
    region: '华北',
    detail: '企业客户部 · 华北',
  },
  'O-104': {
    id: 'O-104',
    label: '罗青',
    region: '西南',
    detail: '企业客户部 · 西南',
  },
  'O-900': {
    id: 'O-900',
    label: '关澄',
    region: '*',
    detail: '战略客户组 · 跨区域',
  },
};

export const REQUIRED_FIELDS = FIELD_DEFINITIONS.filter((field) => field.required);

export function fieldById(fieldId: string): FieldDefinition | undefined {
  return FIELD_DEFINITIONS.find((field) => field.id === fieldId);
}

export function lookupReference(
  lookup: 'address' | 'owner' | undefined,
  ref: string | undefined,
): LookupEntry | undefined {
  if (!lookup || !ref) return undefined;
  return lookup === 'address' ? ADDRESS_LOOKUP[ref] : OWNER_LOOKUP[ref];
}
