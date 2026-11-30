import type { FieldValue, SourceId, SourceRecord } from '../types';
import { ADDRESS_LOOKUP, OWNER_LOOKUP, SOURCES } from './schema';

interface ContactSeed {
  name: string;
  email: string;
  phone: string;
  ref: string;
}

interface RowSeed {
  name?: string;
  taxId?: string;
  identityRef?: string;
  industry?: string;
  contact?: ContactSeed;
  addressRef?: string;
  creditLimit?: number;
  ownerRef?: string;
  tags?: string[];
}

interface CustomerSeed {
  no: string;
  region: string;
  portalCode: string;
  taxCluster: string;
  baseline: RowSeed;
  a: RowSeed[];
  b: RowSeed[];
}

const CUSTOMERS: CustomerSeed[] = [
  {
    no: 'C-1001',
    region: '华东',
    portalCode: 'PORT-E',
    taxCluster: 'TC-E1',
    baseline: {
      name: '星澜科技有限公司',
      taxId: '91310104MA1K8X2P',
      identityRef: 'ID-1001',
      industry: '企业服务',
      contact: {
        name: '沈宁',
        email: 'shen.ning@xinglan.cn',
        phone: '021-5566 0188',
        ref: 'CT-B1001',
      },
      addressRef: 'ADDR-SH-1',
      creditLimit: 680,
      ownerRef: 'O-101',
      tags: ['高潜'],
    },
    a: [
      {
        name: '星澜科技（上海）有限公司',
        industry: '企业服务',
        contact: {
          name: '林知夏',
          email: 'lin.zhixia@xinglan.cn',
          phone: '021-5566 0206',
          ref: 'CT-1001A',
        },
        addressRef: 'ADDR-SH-1',
        creditLimit: 720,
        tags: ['SaaS', '高潜'],
      },
      {
        name: '星澜科技（上海）有限公司',
        industry: '软件服务',
        contact: {
          name: '林知夏',
          email: 'lin.zhixia@xinglan.cn',
          phone: '021-5566 0206',
          ref: 'CT-1001A',
        },
        addressRef: 'ADDR-HZ-1',
        creditLimit: 720,
        tags: ['续约'],
      },
    ],
    b: [
      {
        name: '星澜科技',
        industry: '软件服务',
        contact: {
          name: '林知夏',
          email: 'lin.zhixia@xinglan.cn',
          phone: '021-5566 0206',
          ref: 'CT-1001A',
        },
        addressRef: 'ADDR-SH-1',
        creditLimit: 650,
        tags: ['SaaS'],
      },
      {
        name: '星澜科技股份有限公司',
        identityRef: 'ID-1001-GROUP',
        contact: {
          name: '顾远',
          email: 'gu.yuan@xinglan-group.cn',
          phone: '021-5566 0312',
          ref: 'CT-1001B',
        },
        addressRef: 'ADDR-SH-1',
        creditLimit: 700,
        ownerRef: 'O-900',
        tags: ['集团客户'],
      },
    ],
  },
  {
    no: 'C-1002',
    region: '华南',
    portalCode: 'PORT-S',
    taxCluster: 'TC-S1',
    baseline: {
      name: '澄海供应链管理有限公司',
      taxId: '91440101MA5C2R9K',
      identityRef: 'ID-1002',
      industry: '物流供应链',
      contact: {
        name: '罗晴',
        email: 'luo.qing@chenghai-logi.cn',
        phone: '020-8332 1660',
        ref: 'CT-B1002',
      },
      addressRef: 'ADDR-GZ-1',
      creditLimit: 310,
      ownerRef: 'O-102',
      tags: ['区域重点'],
    },
    a: [
      {
        industry: '供应链服务',
        contact: {
          name: '罗晴',
          email: 'luo.qing@chenghai-logi.cn',
          phone: '020-8332 1660',
          ref: 'CT-B1002',
        },
        addressRef: 'ADDR-GZ-1',
        creditLimit: 340,
        tags: ['区域重点', '仓配'],
      },
      {
        name: '澄海供应链（广州）有限公司',
        contact: {
          name: '邱屿',
          email: 'qiu.yu@chenghai-logi.cn',
          phone: '020-8332 1721',
          ref: 'CT-1002A',
        },
        addressRef: 'ADDR-SZ-1',
        creditLimit: 360,
        tags: ['仓配'],
      },
    ],
    b: [
      {
        name: '澄海供应链',
        industry: '物流供应链',
        contact: {
          name: '罗晴',
          email: 'luo.qing@chenghai-logi.cn',
          phone: '020-8332 1660',
          ref: 'CT-B1002',
        },
        addressRef: 'ADDR-GZ-1',
        creditLimit: 300,
        tags: ['区域重点'],
      },
    ],
  },
  {
    no: 'C-1003',
    region: '华北',
    portalCode: 'PORT-N',
    taxCluster: 'TC-N1',
    baseline: {
      name: '北辰智能装备有限公司',
      taxId: '91110105MA01H7T8',
      identityRef: 'ID-1003',
      industry: '智能制造',
      contact: {
        name: '梁川',
        email: 'liang.chuan@beichen-mfg.cn',
        phone: '010-6502 8841',
        ref: 'CT-B1003',
      },
      addressRef: 'ADDR-BJ-1',
      creditLimit: 520,
      ownerRef: 'O-103',
      tags: ['制造'],
    },
    a: [
      {
        name: '北辰智能装备（北京）有限公司',
        industry: '高端制造',
        contact: {
          name: '梁川',
          email: 'liang.chuan@beichen-mfg.cn',
          phone: '010-6502 8841',
          ref: 'CT-B1003',
        },
        addressRef: 'ADDR-BJ-1',
        creditLimit: 560,
        tags: ['制造', '设备融资'],
      },
    ],
    b: [
      {
        name: '北辰智能装备',
        contact: {
          name: '孟序',
          email: 'meng.xu@beichen-mfg.cn',
          phone: '010-6502 8907',
          ref: 'CT-1003B',
        },
        addressRef: 'ADDR-BJ-1',
        creditLimit: 500,
        tags: ['制造'],
      },
      {
        name: '北辰智能装备有限公司',
        industry: '智能制造',
        contact: {
          name: '孟序',
          email: 'meng.xu@beichen-mfg.cn',
          phone: '010-6502 8907',
          ref: 'CT-1003B',
        },
        addressRef: 'ADDR-TJ-1',
        creditLimit: 510,
        ownerRef: 'O-900',
        tags: ['设备融资'],
      },
    ],
  },
  {
    no: 'C-1004',
    region: '西南',
    portalCode: 'PORT-W',
    taxCluster: 'TC-W1',
    baseline: {
      name: '栖云医疗科技有限公司',
      taxId: '91510100MA6B4Q1F',
      identityRef: 'ID-1004',
      industry: '医疗科技',
      contact: {
        name: '余莞',
        email: 'yu.wan@qiyun-med.cn',
        phone: '028-8601 3382',
        ref: 'CT-B1004',
      },
      addressRef: 'ADDR-CD-1',
      creditLimit: 180,
      ownerRef: 'O-104',
      tags: ['医疗'],
    },
    a: [
      {
        industry: '数字医疗',
        contact: {
          name: '余莞',
          email: 'yu.wan@qiyun-med.cn',
          phone: '028-8601 3382',
          ref: 'CT-B1004',
        },
        addressRef: 'ADDR-CD-1',
        creditLimit: 210,
        tags: ['医疗', '合规审查'],
      },
    ],
    b: [
      {
        name: '栖云医疗',
        industry: '数字医疗',
        contact: {
          name: '余莞',
          email: 'yu.wan@qiyun-med.cn',
          phone: '028-8601 3382',
          ref: 'CT-B1004',
        },
        addressRef: 'ADDR-CD-1',
        creditLimit: 190,
        ownerRef: 'O-104',
        tags: ['医疗'],
      },
    ],
  },
  {
    no: 'C-1005',
    region: '华东',
    portalCode: 'PORT-E',
    taxCluster: 'TC-E2',
    baseline: {
      name: '和光数据服务有限公司',
      taxId: '91310115MA1K3V6N',
      identityRef: 'ID-1005',
      industry: '数据服务',
      contact: {
        name: '苏禾',
        email: 'su.he@heguang-data.cn',
        phone: '021-6018 2230',
        ref: 'CT-B1005',
      },
      addressRef: 'ADDR-SH-1',
      creditLimit: 240,
      ownerRef: 'O-101',
      tags: ['数据'],
    },
    a: [
      {
        contact: {
          name: '苏禾',
          email: 'su.he@heguang-data.cn',
          phone: '021-6018 2230',
          ref: 'CT-B1005',
        },
        creditLimit: 260,
        tags: ['数据', 'API'],
      },
      {
        name: '和光数据（杭州）有限公司',
        contact: {
          name: '唐虞',
          email: 'tang.yu@heguang-data.cn',
          phone: '0571-8820 4451',
          ref: 'CT-1005A',
        },
        addressRef: 'ADDR-HZ-1',
        creditLimit: 280,
        tags: ['API'],
      },
      {
        name: '和光数据服务有限公司',
        industry: '企业数据',
        contact: {
          name: '苏禾',
          email: 'su.he@heguang-data.cn',
          phone: '021-6018 2230',
          ref: 'CT-B1005',
        },
        addressRef: 'ADDR-SH-1',
        creditLimit: 275,
        tags: ['分析'],
      },
    ],
    b: [
      {
        name: '和光数据',
        industry: '数据服务',
        contact: {
          name: '唐虞',
          email: 'tang.yu@heguang-data.cn',
          phone: '0571-8820 4451',
          ref: 'CT-1005A',
        },
        addressRef: 'ADDR-HZ-1',
        creditLimit: 250,
        tags: ['数据'],
      },
    ],
  },
  {
    no: 'C-1006',
    region: '华南',
    portalCode: 'PORT-S',
    taxCluster: 'TC-S2',
    baseline: {
      name: '南屿物流集团有限公司',
      taxId: '91440300MA5F8J2W',
      identityRef: 'ID-1006',
      industry: '物流运输',
      contact: {
        name: '何嘉',
        email: 'he.jia@nanyu-logistics.cn',
        phone: '0755-2688 4102',
        ref: 'CT-B1006',
      },
      addressRef: 'ADDR-SZ-1',
      creditLimit: 430,
      ownerRef: 'O-102',
      tags: ['物流'],
    },
    a: [
      {
        name: '南屿物流集团（深圳）有限公司',
        industry: '综合物流',
        contact: {
          name: '何嘉',
          email: 'he.jia@nanyu-logistics.cn',
          phone: '0755-2688 4102',
          ref: 'CT-B1006',
        },
        addressRef: 'ADDR-SZ-1',
        creditLimit: 480,
        tags: ['物流', '冷链'],
      },
    ],
    b: [
      {
        name: '南屿物流集团',
        contact: {
          name: '严朔',
          email: 'yan.shuo@nanyu-logistics.cn',
          phone: '0755-2688 4288',
          ref: 'CT-1006B',
        },
        addressRef: 'ADDR-GZ-1',
        creditLimit: 450,
        tags: ['物流'],
      },
    ],
  },
  {
    no: 'C-1007',
    region: '华北',
    portalCode: 'PORT-N',
    taxCluster: 'TC-N2',
    baseline: {
      name: '北岸数据科技有限公司',
      taxId: '91120116MA06Y4L3',
      identityRef: 'ID-1007',
      industry: '数据科技',
      contact: {
        name: '程越',
        email: 'cheng.yue@beian-data.cn',
        phone: '022-5832 7710',
        ref: 'CT-B1007',
      },
      addressRef: 'ADDR-TJ-1',
      creditLimit: 150,
      ownerRef: 'O-103',
      tags: ['数据'],
    },
    a: [
      {
        name: '北岸数据科技（天津）有限公司',
        contact: {
          name: '程越',
          email: 'cheng.yue@beian-data.cn',
          phone: '022-5832 7710',
          ref: 'CT-B1007',
        },
        addressRef: 'ADDR-TJ-1',
        creditLimit: 175,
        tags: ['数据', '初创'],
      },
    ],
    b: [
      {
        name: '北岸数据',
        industry: '企业数据',
        contact: {
          name: '程越',
          email: 'cheng.yue@beian-data.cn',
          phone: '022-5832 7710',
          ref: 'CT-B1007',
        },
        addressRef: 'ADDR-TJ-1',
        creditLimit: 160,
        tags: ['数据'],
      },
      {
        name: '北岸数据科技有限公司',
        industry: '数据科技',
        contact: {
          name: '南星',
          email: 'nan.xing@beian-data.cn',
          phone: '022-5832 7756',
          ref: 'CT-1007B',
        },
        addressRef: 'ADDR-BJ-1',
        creditLimit: 165,
        ownerRef: 'O-900',
        tags: ['初创'],
      },
    ],
  },
  {
    no: 'C-1008',
    region: '西南',
    portalCode: 'PORT-W',
    taxCluster: 'TC-W2',
    baseline: {
      name: '西岭清洁能源有限公司',
      taxId: '91510107MA6C9K5R',
      identityRef: 'ID-1008',
      industry: '清洁能源',
      contact: {
        name: '岳岚',
        email: 'yue.lan@xiling-energy.cn',
        phone: '028-6209 1188',
        ref: 'CT-B1008',
      },
      addressRef: 'ADDR-CD-1',
      creditLimit: 880,
      ownerRef: 'O-104',
      tags: ['能源', '战略'],
    },
    a: [
      {
        contact: {
          name: '岳岚',
          email: 'yue.lan@xiling-energy.cn',
          phone: '028-6209 1188',
          ref: 'CT-B1008',
        },
        creditLimit: 920,
        tags: ['能源', '绿电'],
      },
      {
        name: '西岭清洁能源（成都）有限公司',
        industry: '新能源',
        contact: {
          name: '邵斐',
          email: 'shao.fei@xiling-energy.cn',
          phone: '028-6209 1275',
          ref: 'CT-1008A',
        },
        addressRef: 'ADDR-XA-1',
        creditLimit: 900,
        tags: ['绿电'],
      },
    ],
    b: [
      {
        name: '西岭清洁能源',
        contact: {
          name: '岳岚',
          email: 'yue.lan@xiling-energy.cn',
          phone: '028-6209 1188',
          ref: 'CT-B1008',
        },
        addressRef: 'ADDR-CD-1',
        creditLimit: 850,
        tags: ['能源', '战略'],
      },
    ],
  },
  {
    no: 'C-1009',
    region: '华东',
    portalCode: 'PORT-E',
    taxCluster: 'TC-E3',
    baseline: {
      name: '岚序智能科技有限公司',
      taxId: '91310112MA1H6P4C',
      identityRef: 'ID-1009',
      industry: '人工智能',
      contact: {
        name: '闻溪',
        email: 'wen.xi@lanxu-ai.cn',
        phone: '021-6073 9920',
        ref: 'CT-B1009',
      },
      addressRef: 'ADDR-SH-1',
      creditLimit: 360,
      ownerRef: 'O-101',
      tags: ['AI', '高潜'],
    },
    a: [
      {
        name: '岚序智能科技（上海）有限公司',
        industry: '智能软件',
        contact: {
          name: '闻溪',
          email: 'wen.xi@lanxu-ai.cn',
          phone: '021-6073 9920',
          ref: 'CT-B1009',
        },
        addressRef: 'ADDR-SH-1',
        creditLimit: 390,
        tags: ['AI', '模型服务'],
      },
    ],
    b: [
      {
        name: '岚序智能',
        industry: '人工智能',
        contact: {
          name: '闻溪',
          email: 'wen.xi@lanxu-ai.cn',
          phone: '021-6073 9920',
          ref: 'CT-B1009',
        },
        addressRef: 'ADDR-HZ-1',
        creditLimit: 370,
        tags: ['高潜'],
      },
    ],
  },
  {
    no: 'C-1010',
    region: '华南',
    portalCode: 'PORT-S',
    taxCluster: 'TC-S3',
    baseline: {
      name: '潮汐零售有限公司',
      taxId: '91440106MA5D7N8H',
      identityRef: 'ID-1010',
      industry: '零售',
      contact: {
        name: '甄宁',
        email: 'zhen.ning@tide-retail.cn',
        phone: '020-3889 6012',
        ref: 'CT-B1010',
      },
      addressRef: 'ADDR-GZ-1',
      creditLimit: 90,
      ownerRef: 'O-102',
      tags: ['零售'],
    },
    a: [
      {
        name: '潮汐零售（广州）有限公司',
        industry: '新零售',
        contact: {
          name: '甄宁',
          email: 'zhen.ning@tide-retail.cn',
          phone: '020-3889 6012',
          ref: 'CT-B1010',
        },
        addressRef: 'ADDR-GZ-1',
        creditLimit: 110,
        tags: ['零售', '门店'],
      },
    ],
    b: [
      {
        name: '潮汐零售',
        contact: {
          name: '甄宁',
          email: 'zhen.ning@tide-retail.cn',
          phone: '020-3889 6012',
          ref: 'CT-B1010',
        },
        addressRef: 'ADDR-GZ-1',
        creditLimit: 95,
        tags: ['零售'],
      },
      {
        name: '潮汐零售有限公司',
        industry: '零售',
        contact: {
          name: '贺岚',
          email: 'he.lan@tide-retail.cn',
          phone: '020-3889 6224',
          ref: 'CT-1010B',
        },
        addressRef: 'ADDR-SZ-1',
        creditLimit: 105,
        ownerRef: 'O-900',
        tags: ['门店'],
      },
    ],
  },
];

interface ResolvedSeed extends RowSeed {
  name: string;
  taxId: string;
  identityRef: string;
  industry: string;
  contact: ContactSeed;
  addressRef: string;
  creditLimit: number;
  ownerRef: string;
  tags: string[];
}

function resolveSeed(base: RowSeed, override: RowSeed = {}): ResolvedSeed {
  return {
    ...base,
    ...override,
    name: override.name ?? base.name ?? '',
    taxId: override.taxId ?? base.taxId ?? '',
    identityRef: override.identityRef ?? base.identityRef ?? '',
    industry: override.industry ?? base.industry ?? '',
    contact: override.contact ?? base.contact ?? {
      name: '',
      email: '',
      phone: '',
      ref: '',
    },
    addressRef: override.addressRef ?? base.addressRef ?? '',
    creditLimit: override.creditLimit ?? base.creditLimit ?? 0,
    ownerRef: override.ownerRef ?? base.ownerRef ?? '',
    tags: override.tags ?? base.tags ?? [],
  };
}

function makeRecord(
  source: SourceId,
  id: string,
  row: number,
  customer: CustomerSeed,
  seed: ResolvedSeed,
): SourceRecord {
  const keys: Record<string, string> =
    source === 'baseline'
      ? {
          customerNo: customer.no,
          region: customer.region,
          portalCode: customer.portalCode,
          taxCluster: customer.taxCluster,
        }
      : source === 'a'
        ? {
            acctNo: customer.no,
            area: customer.region,
            portalId: customer.portalCode,
            taxCluster: customer.taxCluster,
          }
        : {
            clientRef: customer.no,
            zone: customer.region,
            portalId: customer.portalCode,
            taxCluster: customer.taxCluster,
          };

  const address = ADDRESS_LOOKUP[seed.addressRef];
  const owner = OWNER_LOOKUP[seed.ownerRef];
  const fields: Record<string, FieldValue | FieldValue[]> = {
    legalName: { value: seed.name },
    taxId: { value: seed.taxId },
    industry: { value: seed.industry },
    contactName: { value: seed.contact.name },
    contactEmail: { value: seed.contact.email },
    contactPhone: { value: seed.contact.phone },
    billingAddress: {
      value: address?.label ?? seed.addressRef,
      ref: seed.addressRef,
      lookup: 'address',
    },
    creditLimit: { value: String(seed.creditLimit) },
    owner: {
      value: owner?.label ?? seed.ownerRef,
      ref: seed.ownerRef,
      lookup: 'owner',
    },
    serviceTags: seed.tags.map((tag) => ({ value: tag })),
  };

  return {
    id,
    source,
    row,
    keys,
    fields,
    relations: {
      identityRef: seed.identityRef,
      contactRef: seed.contact.ref,
    },
  };
}

function createRecords(): SourceRecord[] {
  const records: SourceRecord[] = [];
  let aRow = 0;
  let bRow = 0;

  CUSTOMERS.forEach((customer, customerIndex) => {
    records.push(
      makeRecord(
        'baseline',
        `BASE-${String(customerIndex + 1).padStart(2, '0')}`,
        customerIndex + 1,
        customer,
        resolveSeed(customer.baseline),
      ),
    );

    customer.a.forEach((row) => {
      aRow += 1;
      records.push(
        makeRecord(
          'a',
          `A-${String(aRow).padStart(2, '0')}`,
          aRow,
          customer,
          resolveSeed(customer.baseline, row),
        ),
      );
    });

    customer.b.forEach((row) => {
      bRow += 1;
      records.push(
        makeRecord(
          'b',
          `B-${String(bRow).padStart(2, '0')}`,
          bRow,
          customer,
          resolveSeed(customer.baseline, row),
        ),
      );
    });
  });

  return records;
}

export const DEMO_RECORDS = createRecords();

export function recordLocation(record: SourceRecord): string {
  const source = SOURCES[record.source];
  return `${source.short} · ${source.table} · 第 ${record.row} 行`;
}

export function recordFieldPath(record: SourceRecord, fieldId: string): string {
  return `${record.source}.${record.id}.fields.${fieldId}`;
}
