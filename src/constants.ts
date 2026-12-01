import type { PageSettings, PageSize, TableDataset } from './types';

export const PX_PER_MM = 96 / 25.4;

export const PAGE_DIMENSIONS_MM: Record<PageSize, { width: number; height: number }> = {
  A4: { width: 210, height: 297 },
  Letter: { width: 215.9, height: 279.4 },
  Legal: { width: 215.9, height: 355.6 },
};

export const DEFAULT_SETTINGS: PageSettings = {
  pageSize: 'A4',
  orientation: 'portrait',
  marginTopMm: 18,
  marginBottomMm: 18,
  marginLeftMm: 16,
  marginRightMm: 16,
  fontSizePx: 13,
  cellPaddingPx: 6,
  lineHeight: 1.45,
  repeatHeader: true,
};

const DEPARTMENTS = ['华东销售部', '华南销售部', '华北销售部', '西南渠道部', '海外事业部'];
const CITIES = ['上海', '杭州', '南京', '广州', '深圳', '厦门', '北京', '天津', '成都', '重庆', '新加坡', '迪拜'];
const PRODUCTS = [
  '企业级协同办公平台年度订阅',
  '云端数据备份与容灾服务',
  '智能客服坐席授权（标准版）',
  '私有化部署网关设备',
  '数据分析看板定制开发',
  '安全审计与合规咨询服务',
];
const STATUSES = ['已签约', '履约中', '待验收', '已回款', '风险预警'];
const OWNERS = ['王磊', '李娜', '张伟', '陈静', '刘洋', '赵敏', '孙浩', '周婷'];

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

export function buildSampleDataset(): TableDataset {
  const random = seededRandom(20261201);
  const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
  const rows = [];
  for (let index = 0; index < 86; index += 1) {
    const groupKey = DEPARTMENTS[Math.floor(index / 6) % DEPARTMENTS.length];
    const amount = (random() * 480 + 20).toFixed(2);
    const quantity = Math.floor(random() * 40) + 1;
    rows.push({
      id: `R${String(index + 1).padStart(3, '0')}`,
      groupKey,
      cells: {
        orderNo: `SO-2026-${String(1000 + index)}`,
        customer: `${pick(CITIES)}${pick(['宏远', '恒泰', '瑞丰', '嘉禾', '启明'])}科技有限公司`,
        product: pick(PRODUCTS),
        quantity: String(quantity),
        amount,
        owner: pick(OWNERS),
        status: pick(STATUSES),
        remark:
          random() > 0.72
            ? '该客户为年度战略合作伙伴，合同附带现场实施与两期培训安排，交付周期较长，需要项目经理持续跟进里程碑节点。'
            : '按标准流程履约，按月对账。',
      },
    });
  }
  return {
    columns: [
      { key: 'orderNo', title: '订单编号', width: 120 },
      { key: 'customer', title: '客户名称', width: 190 },
      { key: 'product', title: '产品 / 服务', width: 210 },
      { key: 'quantity', title: '数量', width: 60 },
      { key: 'amount', title: '金额（万元）', width: 100 },
      { key: 'owner', title: '负责人', width: 80 },
      { key: 'status', title: '状态', width: 90 },
      { key: 'remark', title: '备注', width: 260 },
    ],
    rows,
    groupLabels: Object.fromEntries(DEPARTMENTS.map((name) => [name, name])),
  };
}
