import type { ContractDoc, Rule } from '../lib/types';
import { parseSections } from '../lib/sections';

export const SAMPLE_CONTRACT_TEXT = `服务采购合同

甲方：星河科技有限公司
乙方：云启数据服务有限公司

第一条 合同金额
本合同总金额为人民币 480,000.00 元（大写：肆拾捌万元整），其中含税金额 480000 元。
除前款约定外，甲方无需就本合同项下服务支付其他费用。

第二条 付款方式
甲方应在合同签署后十个工作日内支付预付款人民币 144,000 元，验收合格后支付尾款 336,000.00 元。

第三条 服务期限
本合同服务期限自 2026 年 1 月 1 日起至 2026 年 12 月 31 日止，共计 12 个月。
到期前三十日双方可协商续签，未续签的，本合同到期自动终止。

第四条 双方义务
乙方应按约定标准提供数据运维服务，甲方应按第二条约定及时付款。

第五条 合同终止
发生下列情形之一的，守约方有权书面通知解除本合同：
（一）一方严重违约且在收到催告后十五日内仍未纠正；
（二）因不可抗力导致合同目的无法实现；
（三）乙方丧失继续履约所需资质。
除前款约定外，任何一方不得单方终止本合同。

第六条 争议解决
因本合同引起的争议，双方应友好协商解决；协商不成的，提交甲方所在地有管辖权的人民法院诉讼解决。
`;

export function buildSampleDoc(): ContractDoc {
  const text = SAMPLE_CONTRACT_TEXT;
  return {
    id: 'sample-contract',
    name: '服务采购合同（示例）',
    text,
    sections: parseSections(text)
  };
}

const now = Date.now();

export const DEFAULT_RULES: Rule[] = [
  {
    id: 'rule-amount-primary',
    name: '合同总金额（人民币）',
    enabled: true,
    priority: 10,
    fieldKey: 'amount',
    matchMode: 'regex',
    patterns: ['(?:总金额|合同金额)[^。\\n]*?人民币?\\s*([0-9][0-9,，]*(?:\\.\\d+)?)\\s*元'],
    captureGroup: 1,
    sectionRange: { start: 1, end: 2 },
    context: null,
    createdAt: now,
    updatedAt: now
  },
  {
    id: 'rule-amount-broad',
    name: '任意人民币金额（兜底）',
    enabled: true,
    priority: 90,
    fieldKey: 'amount',
    matchMode: 'regex',
    patterns: ['人民币?\\s*([0-9][0-9,，]*(?:\\.\\d+)?)\\s*元'],
    captureGroup: 1,
    sectionRange: null,
    context: null,
    createdAt: now,
    updatedAt: now
  },
  {
    id: 'rule-term-duration',
    name: '服务期限起止日期',
    enabled: true,
    priority: 10,
    fieldKey: 'term',
    matchMode: 'regex',
    patterns: ['(?:服务期限|合同期限)[^。\\n]*?自\\s*([^，,\\n]+?起至[^，,\\n]+?止)'],
    captureGroup: 1,
    sectionRange: { start: 3, end: 3 },
    context: null,
    createdAt: now,
    updatedAt: now
  },
  {
    id: 'rule-term-keyword',
    name: '期限关键词兜底',
    enabled: true,
    priority: 80,
    fieldKey: 'term',
    matchMode: 'keyword',
    patterns: ['服务期限', '合同期限'],
    captureGroup: 0,
    sectionRange: null,
    context: null,
    createdAt: now,
    updatedAt: now
  },
  {
    id: 'rule-termination-clause',
    name: '终止/解除条款',
    enabled: true,
    priority: 20,
    fieldKey: 'termination',
    matchMode: 'regex',
    patterns: ['(?:有权|可以)[^。\\n]*(?:解除|终止)[^。\\n]*合同'],
    captureGroup: 0,
    sectionRange: { start: 5, end: 5 },
    context: {
      position: 'before',
      include: ['终止'],
      exclude: [],
      windowChars: 60
    },
    createdAt: now,
    updatedAt: now
  },
  {
    id: 'rule-termination-keyword',
    name: '终止关键词兜底',
    enabled: true,
    priority: 70,
    fieldKey: 'termination',
    matchMode: 'keyword',
    patterns: ['终止', '解除'],
    captureGroup: 0,
    sectionRange: null,
    context: null,
    createdAt: now,
    updatedAt: now
  }
];
