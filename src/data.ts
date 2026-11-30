import type { IssueType, RuleDefinition, ShipmentStatus } from "./types";

export const STATUS_META: Record<
  ShipmentStatus,
  { rank: number; label: string; short: string; color: string }
> = {
  CREATED: { rank: 10, label: "已创建", short: "创建", color: "#8b96a5" },
  PICKED_UP: { rank: 20, label: "已揽收", short: "揽收", color: "#3b82f6" },
  IN_TRANSIT: { rank: 30, label: "运输中", short: "在途", color: "#e8a33d" },
  ARRIVED: { rank: 40, label: "已到港", short: "到港", color: "#8b5cf6" },
  CUSTOMS: { rank: 50, label: "清关中", short: "清关", color: "#ec6b4f" },
  DELIVERED: { rank: 60, label: "已交付", short: "交付", color: "#14a37f" },
};

export const STATUS_ALIASES: Record<string, ShipmentStatus> = {
  CREATED: "CREATED",
  CREATE: "CREATED",
  已创建: "CREATED",
  创建: "CREATED",
  下单: "CREATED",
  已下单: "CREATED",
  PICKED_UP: "PICKED_UP",
  PICKEDUP: "PICKED_UP",
  PICKUP: "PICKED_UP",
  已揽收: "PICKED_UP",
  揽收: "PICKED_UP",
  已提货: "PICKED_UP",
  提货: "PICKED_UP",
  IN_TRANSIT: "IN_TRANSIT",
  INTRANSIT: "IN_TRANSIT",
  TRANSIT: "IN_TRANSIT",
  运输中: "IN_TRANSIT",
  在途: "IN_TRANSIT",
  已发运: "IN_TRANSIT",
  ARRIVED: "ARRIVED",
  ARRIVE: "ARRIVED",
  已到港: "ARRIVED",
  到港: "ARRIVED",
  已到达: "ARRIVED",
  CUSTOMS: "CUSTOMS",
  CUSTOMS_CLEARANCE: "CUSTOMS",
  清关中: "CUSTOMS",
  清关: "CUSTOMS",
  报关: "CUSTOMS",
  DELIVERED: "DELIVERED",
  DELIVERY: "DELIVERED",
  已交付: "DELIVERED",
  已签收: "DELIVERED",
  签收: "DELIVERED",
};

export interface PortDefinition {
  code: string;
  name: string;
  country: string;
}

export const PORT_MASTER: PortDefinition[] = [
  { code: "CNSHA", name: "上海港", country: "中国" },
  { code: "CNNGB", name: "宁波舟山港", country: "中国" },
  { code: "CNSZX", name: "深圳港", country: "中国" },
  { code: "CNGZU", name: "广州港", country: "中国" },
  { code: "CNTAO", name: "青岛港", country: "中国" },
  { code: "CNXMN", name: "厦门港", country: "中国" },
  { code: "HKHKG", name: "香港港", country: "中国香港" },
  { code: "SGSIN", name: "新加坡港", country: "新加坡" },
  { code: "JPYOK", name: "横滨港", country: "日本" },
  { code: "KRPUS", name: "釜山港", country: "韩国" },
  { code: "USLAX", name: "洛杉矶港", country: "美国" },
  { code: "USNYC", name: "纽约港", country: "美国" },
  { code: "NLRTM", name: "鹿特丹港", country: "荷兰" },
  { code: "DEHAM", name: "汉堡港", country: "德国" },
  { code: "AEJEA", name: "杰贝阿里港", country: "阿联酋" },
  { code: "AUMEL", name: "墨尔本港", country: "澳大利亚" },
];

export const PORT_BY_CODE = new Map(PORT_MASTER.map((port) => [port.code, port]));

export const PORT_ALIASES: Record<string, string> = {
  上海: "CNSHA",
  SHANGHAI: "CNSHA",
  SHA: "CNSHA",
  宁波: "CNNGB",
  NINGBO: "CNNGB",
  NGB: "CNNGB",
  深圳: "CNSZX",
  SHENZHEN: "CNSZX",
  广州: "CNGZU",
  GUANGZHOU: "CNGZU",
  青岛: "CNTAO",
  QINGDAO: "CNTAO",
  厦门: "CNXMN",
  XIAMEN: "CNXMN",
  香港: "HKHKG",
  HONGKONG: "HKHKG",
  "HONG KONG": "HKHKG",
  新加坡: "SGSIN",
  SINGAPORE: "SGSIN",
  横滨: "JPYOK",
  YOKOHAMA: "JPYOK",
  釜山: "KRPUS",
  BUSAN: "KRPUS",
  洛杉矶: "USLAX",
  "LOS ANGELES": "USLAX",
  纽约: "USNYC",
  "NEW YORK": "USNYC",
  鹿特丹: "NLRTM",
  ROTTERDAM: "NLRTM",
  汉堡: "DEHAM",
  HAMBURG: "DEHAM",
  杰贝阿里: "AEJEA",
  JEBELALI: "AEJEA",
  "JEBEL ALI": "AEJEA",
  墨尔本: "AUMEL",
  MELBOURNE: "AUMEL",
};

export const RULES: Record<string, RuleDefinition> = {
  "R-STATUS-01": {
    id: "R-STATUS-01",
    type: "STATUS_REGRESSION",
    name: "状态时间链回退校正",
    description: "按事件时间排序后，若状态阶段低于已到达的最高阶段，则回填为当前最高阶段。",
  },
  "R-TIME-01": {
    id: "R-TIME-01",
    type: "TIME_OVERLAP",
    name: "同刻冲突事件错峰",
    description: "同一时刻出现不同状态时，为后一事件顺延 60 秒，消除时间桶冲突。",
  },
  "R-TIME-02": {
    id: "R-TIME-02",
    type: "TIME_OVERLAP",
    name: "作业区间重叠裁剪",
    description: "后一事件作业区间与前一事件重叠时，将后一区间起点裁剪到前一区间终点。",
  },
  "R-WEIGHT-01": {
    id: "R-WEIGHT-01",
    type: "WEIGHT_UNIT",
    name: "重量单位归一",
    description: "将磅、吨及大小写变体换算为千克，统一保留三位小数并使用 KG。",
  },
  "R-PORT-01": {
    id: "R-PORT-01",
    type: "PORT_CODE",
    name: "目的港主数据归一",
    description: "依据本地港口主数据，将港口名称、别名和大小写变体替换为标准 UN/LOCODE。",
  },
  "R-PORT-02": {
    id: "R-PORT-02",
    type: "PORT_CODE",
    name: "同单目的港多数统一",
    description: "同一运单出现多个有效目的港时，以出现次数最多且时间最新的港口为基准统一。",
  },
  "R-MANUAL-01": {
    id: "R-MANUAL-01",
    type: "PORT_CODE",
    name: "人工审核修正",
    description: "无法由本地规则自动判定的异常，由操作员逐单核对后修正。",
  },
};

export const ISSUE_META: Record<
  IssueType,
  { label: string; short: string; color: string; surface: string; icon: string }
> = {
  STATUS_REGRESSION: {
    label: "状态倒退",
    short: "状态",
    color: "#d9573f",
    surface: "#fff0ec",
    icon: "↩",
  },
  TIME_OVERLAP: {
    label: "时间重叠",
    short: "时间",
    color: "#b57512",
    surface: "#fff8e6",
    icon: "◷",
  },
  WEIGHT_UNIT: {
    label: "重量单位",
    short: "重量",
    color: "#2867b2",
    surface: "#edf5ff",
    icon: "⚖",
  },
  PORT_CODE: {
    label: "目的港代码",
    short: "港口",
    color: "#6f4ab5",
    surface: "#f4efff",
    icon: "⌖",
  },
};

export const SAMPLE_CSV = `提运单号,事件时间,状态,重量,重量单位,目的港代码,开始时间,结束时间
WB-2026-1001,2026-11-28 08:30,已揽收,1200,KG,CNSHA,,
WB-2026-1001,2026-11-28 14:10,运输中,1200,KG,CNSHA,,
WB-2026-1001,2026-11-29 09:20,已到港,1200,KG,CNSHA,,
WB-2026-1001,2026-11-29 18:40,运输中,1200,KG,CNSHA,,
WB-2026-1002,2026-11-27 10:00,已创建,650,KG,CNNGB,,
WB-2026-1002,2026-11-27 10:00,已揽收,650,KG,宁波,,
WB-2026-1002,2026-11-27 15:30,运输中,650,KG,CNNGB,,
WB-2026-1003,2026-11-26 08:00,运输中,800,LB,洛杉矶,2026-11-26 08:00,2026-11-27 08:00
WB-2026-1003,2026-11-26 22:00,已到港,800,lb,USLAX,2026-11-26 22:00,2026-11-27 10:00
WB-2026-1004,2026-11-25 07:10,已创建,3000,KG,CNNGB,,
WB-2026-1004,2026-11-25 12:00,运输中,3000,KG,CNSHA,,
WB-2026-1004,2026-11-25 20:00,已到港,3000,KG,宁波,,
WB-2026-1005,2026-11-24 09:00,已揽收,2.4,吨,CNZZZ,,
WB-2026-1005,2026-11-25 16:20,已到港,2.4,T,USLAX,,
WB-2026-1006,2026-11-29 06:10,已创建,1800,KG,CNSHA,,
WB-2026-1006,2026-11-29 11:35,已揽收,1800,KG,CNSHA,,
WB-2026-1006,2026-11-30 02:40,运输中,1800,KG,CNSHA,,
WB-2026-1007,2026-11-23 10:00,已到港,950,KG,SGSIN,,
WB-2026-11-23 08:00,运输中,2094.39,lbs,SGSIN,,
WB-2026-1008,2026-11-22 14:00,已创建,2200,KG,DEHAM,,
WB-2026-1008,2026-11-22 14:00,已到港,2200,KG,DEHAM,,
WB-2026-1008,2026-11-23 09:15,运输中,2200,KG,DEHAM,,`;

export const SAMPLE_NDJSON = [
  '{"waybillNo":"WB-2026-1009","eventTime":"2026-11-28T03:20:00+08:00","status":"CREATED","weight":420,"weightUnit":"KG","destinationPort":"NLRTM"}',
  '{"waybillNo":"WB-2026-1009","eventTime":"2026-11-28T10:05:00+08:00","status":"PICKED_UP","weight":420,"weightUnit":"KG","destinationPort":"NLRTM"}',
  '{"waybillNo":"WB-2026-1009","eventTime":"2026-11-29T18:40:00+08:00","status":"IN_TRANSIT","weight":420,"weightUnit":"KG","destinationPort":"NLRTM"}',
  '{"waybillNo":"WB-2026-1010","eventTime":"2026-11-27T08:00:00+08:00","status":"ARRIVED","weight":1260,"weightUnit":"KG","destinationPort":"AEJEA"}',
  '{"waybillNo":"WB-2026-1010","eventTime":"2026-11-27T13:25:00+08:00","status":"PICKED_UP","weight":1260,"weightUnit":"KG","destinationPort":"AEJEA"}',
  '{"waybillNo":"WB-2026-1011","eventTime":"2026-11-26T09:30:00+08:00","status":"PICKED_UP","weight":3.8,"weightUnit":"T","destinationPort":"Melbourne"}',
  '{"waybillNo":"WB-2026-1011","eventTime":"2026-11-27T16:15:00+08:00","status":"IN_TRANSIT","weight":3800,"weightUnit":"KG","destinationPort":"AUMEL"}',
  '{"waybillNo":"WB-2026-1012","eventTime":"2026-11-30T07:00:00+08:00","status":"CREATED","weight":560,"weightUnit":"KG","destinationPort":"JPYOK"}',
  '{"waybillNo":"WB-2026-1012","eventTime":"2026-11-30T11:20:00+08:00","status":"PICKED_UP","weight":560,"weightUnit":"KG","destinationPort":"JPYOK"}',
  '{"waybillNo":"WB-2026-1012","eventTime":"2026-12-01T03:15:00+08:00","status":"IN_TRANSIT","weight":560,"weightUnit":"KG","destinationPort":"JPYOK"}',
].join("\n");

export const SAMPLE_SOURCES = ["示例提运单事件.csv", "示例补充事件.ndjson"];
