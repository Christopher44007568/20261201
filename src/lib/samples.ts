export interface SampleSpec {
  id: 'commerce' | 'references' | 'deep';
  label: string;
  shortLabel: string;
  description: string;
  fileName: string;
  format: string;
  build: () => string;
}

const FIRST_NAMES = ['林岚', '周遇', '陈序', '沈知', '顾遥', '许青', '唐宁', '陆川', '苏禾', '程野'];
const LAST_NAMES = ['山', '海', '川', '原', '野', '庭', '舟', '桥'];
const CITIES = ['杭州', '上海', '成都', '深圳', '南京', '厦门', '武汉', '苏州'];
const TIERS = ['标准', '银卡', '金卡', '企业'];
const STATUSES = ['paid', 'fulfilled', 'refunded', 'pending'];
const PRODUCTS = [
  ['云杉木收纳盒', 'HOME-1042', 129],
  ['苔藓香氛蜡烛', 'SCENT-2241', 89],
  ['手冲咖啡套装', 'BREW-3180', 268],
  ['亚麻旅行袋', 'BAG-4092', 219],
  ['岩灰陶瓷杯', 'CUP-5114', 68],
  ['黄铜阅读灯', 'LAMP-6027', 399]
] as const;

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

function pad(value: number, size = 4): string {
  return String(value).padStart(size, '0');
}

function makeCommerceSample(): string {
  const random = seededRandom(20261201);
  const customers = Array.from({ length: 96 }, (_, index) => {
    const name = `${LAST_NAMES[index % LAST_NAMES.length]}${FIRST_NAMES[(index * 3) % FIRST_NAMES.length]}`;
    return {
      id: `CUS-${pad(index + 1)}`,
      name,
      email: `customer.${pad(index + 1)}@example.local`,
      phone: `1${3 + (index % 6)}${pad(20000000 + index * 7919, 8)}`,
      tier: TIERS[index % TIERS.length],
      joinedAt: `202${index % 5}-${pad((index % 12) + 1, 2)}-${pad((index % 27) + 1, 2)}`,
      tags: index % 3 === 0 ? ['高价值', '复购'] : index % 3 === 1 ? ['新客'] : ['沉默'],
      address: {
        city: CITIES[index % CITIES.length],
        district: `云栖街道 ${18 + (index % 60)} 号`,
        postalCode: `31${pad(1000 + index)}`,
        geo: { lat: 22.3 + random() * 8, lng: 104.2 + random() * 15 }
      },
      preferences: {
        locale: index % 4 === 0 ? 'zh-CN' : 'en-US',
        newsletter: index % 2 === 0,
        smsOptIn: index % 5 === 0,
        theme: index % 2 === 0 ? 'light' : 'dark'
      },
      internalNote:
        index % 7 === 0
          ? '客服备注：优先处理，勿发送促销短信。'
          : '来源：公开示例数据，不含真实个人信息。'
    };
  });

  const orders = Array.from({ length: 280 }, (_, index) => {
    const customer = customers[(index * 11) % customers.length];
    const itemCount = 1 + (index % 4);
    const items = Array.from({ length: itemCount }, (_, itemIndex) => {
      const product = PRODUCTS[(index + itemIndex) % PRODUCTS.length];
      const quantity = 1 + ((index + itemIndex) % 3);
      return {
        sku: product[1],
        name: product[0],
        category: product[1].split('-')[0],
        quantity,
        unitPrice: product[2],
        lineTotal: product[2] * quantity,
        fulfillment: {
          warehouse: ['HZ-01', 'SH-02', 'CD-03'][itemIndex % 3],
          promisedDays: 1 + ((index + itemIndex) % 4),
          giftWrap: itemIndex === 0 && index % 5 === 0
        }
      };
    });
    const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
    return {
      id: `ORD-${pad(index + 1, 5)}`,
      customerId: customer.id,
      status: STATUSES[index % STATUSES.length],
      createdAt: `2026-${pad((index % 11) + 1, 2)}-${pad((index % 28) + 1, 2)}T0${index % 10}:24:18+08:00`,
      channel: index % 3 === 0 ? 'wechat' : index % 3 === 1 ? 'web' : 'store',
      currency: 'CNY',
      subtotal,
      shippingFee: subtotal > 500 ? 0 : 12,
      total: subtotal + (subtotal > 500 ? 0 : 12),
      items,
      shipping: {
        recipient: customer.name,
        phone: customer.phone,
        city: customer.address.city,
        address: customer.address.district,
        method: index % 2 === 0 ? 'standard' : 'express',
        trackingNo: `SF${pad(780000000 + index * 137, 10)}`
      },
      payment: {
        method: index % 4 === 0 ? 'corporate' : index % 2 === 0 ? 'card' : 'wallet',
        brand: ['unionpay', 'visa', 'alipay'][index % 3],
        cardLast4: pad(1200 + index, 4),
        transactionId: `TX-${pad(index + 1, 8)}-${pad((index * 37) % 9999)}`,
        riskScore: Math.round(random() * 100) / 10,
        invoiceTitle: index % 4 === 0 ? `${customer.name}工作室` : '个人'
      },
      operations: {
        createdBy: `agent-${pad((index % 12) + 1, 2)}`,
        reviewed: index % 4 === 0,
        internalNote:
          index % 9 === 0 ? '风控复核：已验证收货人与付款人关系。' : '标准履约流程。',
        auditTrail: Array.from({ length: 2 + (index % 3) }, (_, step) => ({
          at: `2026-11-${pad((index % 27) + 1, 2)}T${pad(8 + step, 2)}:12:00+08:00`,
          action: ['created', 'paid', 'packed', 'shipped'][step % 4],
          actor: `system-${(step % 3) + 1}`
        }))
      }
    };
  });

  const events = Array.from({ length: 420 }, (_, index) => ({
    id: `EVT-${pad(index + 1, 6)}`,
    type: ['page_view', 'search', 'add_to_cart', 'checkout'][index % 4],
    customerId: customers[(index * 7) % customers.length].id,
    sessionId: `sess-${pad((index * 13) % 1000)}`,
    occurredAt: `2026-11-30T${pad(index % 24, 2)}:${pad((index * 7) % 60, 2)}:00Z`,
    context: {
      device: index % 3 === 0 ? 'ios' : index % 3 === 1 ? 'android' : 'desktop',
      locale: index % 2 === 0 ? 'zh-CN' : 'en-US',
      experiment: `exp-${(index % 6) + 1}`,
      metadata: {
        referrer: index % 5 === 0 ? 'campaign-spring' : 'direct',
        utmSource: index % 3 === 0 ? 'newsletter' : null,
        debug: false
      }
    }
  }));

  return JSON.stringify(
    {
      export: {
        id: 'EXP-2026-1130-A7',
        schema: 'commerce.records/v3',
        generatedAt: '2026-11-30T23:58:12+08:00',
        region: 'cn-east',
        description: '本地静态示例：订单、客户与行为事件快照。'
      },
      stats: {
        customers: customers.length,
        orders: orders.length,
        events: events.length,
        currency: 'CNY'
      },
      customers,
      orders,
      events,
      annotations: {
        pii: ['customers[].email', 'customers[].phone', 'orders[].shipping.phone'],
        retention: '演示数据，无真实用户信息。',
        owner: 'data-platform'
      }
    },
    null,
    2
  );
}

function makeReferenceSample(): string {
  const sample = {
    dataset: 'support-reference-graph',
    generatedAt: '2026-11-30T20:14:00+08:00',
    note: '引用使用 JSON Pointer（$ref）表达；界面会标出可解析、失效与循环三类状态。',
    records: [
      {
        id: 'USR-001',
        name: '林岚',
        email: 'lin.lan@example.local',
        manager: { $ref: '#/records/1' },
        delegates: [{ $ref: '#/records/2' }, { $ref: '#/records/3' }],
        profile: {
          team: 'Customer Success',
          timezone: 'Asia/Shanghai',
          privateNote: '仅用于内部升级流程。'
        }
      },
      {
        id: 'USR-002',
        name: '周遇',
        email: 'zhou.yu@example.local',
        manager: { $ref: '#/records/0' },
        delegates: [{ $ref: '#/records/3' }],
        profile: {
          team: 'Support',
          timezone: 'Asia/Shanghai',
          privateNote: '夜班协调人。'
        }
      },
      {
        id: 'USR-003',
        name: '陈序',
        email: 'chen.xu@example.local',
        manager: { $ref: '#/records/1' },
        delegates: [],
        profile: {
          team: 'Billing',
          timezone: 'Asia/Singapore',
          privateNote: '账单争议升级联系人。'
        }
      },
      {
        id: 'USR-004',
        name: '沈知',
        email: 'shen.zhi@example.local',
        manager: { $ref: '#/records/0' },
        delegates: [],
        profile: {
          team: 'Platform',
          timezone: 'Asia/Tokyo',
          privateNote: '平台事故值守。'
        }
      }
    ],
    redirects: {
      entry: { $ref: '#/redirects/primary' },
      primary: { $ref: '#/redirects/secondary' },
      secondary: { $ref: '#/redirects/primary' },
      orphan: { $ref: '#/records/99' }
    },
    shared: {
      policy: {
        name: 'support-escalation',
        severity: 3,
        reviewers: ['USR-001', 'USR-002']
      },
      defaultPolicy: { $ref: '#/shared/policy' },
      backupPolicy: { $ref: '#/shared/policy' }
    }
  };
  return JSON.stringify(sample, null, 2);
}

function makeDeepSample(): string {
  const leaf = {
    deepLeaf: '到达最深字段',
    secret: 'deep-nested-secret',
    checksum: '9f31a7',
    note: '用于验证超深路径搜索、规则命中与取消操作。'
  };
  let node: Record<string, unknown> = { level: 1200, segment: 'node-1200', terminal: leaf };
  for (let level = 1199; level >= 1; level -= 1) {
    node = {
      level,
      segment: `node-${level}`,
      traceId: `TRACE-${pad(level, 5)}`,
      child: node
    };
  }
  return JSON.stringify({
    dataset: 'deep-nesting-stress',
    depth: 1200,
    note: '路径树默认折叠；使用搜索可直接定位最深字段。',
    root: node
  });
}

export const SAMPLE_SPECS: SampleSpec[] = [
  {
    id: 'commerce',
    label: '业务记录大样',
    shortLabel: '业务大样',
    description: '客户、订单与行为事件，含常见 PII 字段',
    fileName: 'commerce-records.json',
    format: 'JSON',
    build: makeCommerceSample
  },
  {
    id: 'references',
    label: '循环引用图',
    shortLabel: '循环引用',
    description: '4 类引用状态与循环链，验证引用预览',
    fileName: 'reference-graph.json',
    format: 'JSON',
    build: makeReferenceSample
  },
  {
    id: 'deep',
    label: '1,200 层深嵌套',
    shortLabel: '超深嵌套',
    description: '默认折叠，搜索与规则操作保持响应',
    fileName: 'deep-nesting.json',
    format: 'JSON',
    build: makeDeepSample
  }
];
