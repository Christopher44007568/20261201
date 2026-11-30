import type { DataSourceConfig } from '../types';

export const DEFAULT_CONFIG: DataSourceConfig = {
  // 固定偏移设备：工业网关等手动配置 UTC 偏移、不参与夏令时
  fixedOffsets: {
    'GW-FIXED': 480, // UTC+08:00
    'LOGGER-UTC': 0,
  },
  // 设备型号 -> IANA 时区（随当地夏令时切换）
  deviceZones: {
    'SENSOR-EU': 'Europe/Berlin',
    'SENSOR-US': 'America/New_York',
    'SENSOR-CN': 'Asia/Shanghai',
    'SENSOR-AU': 'Australia/Sydney',
  },
  // 区域别名（大小写/空格不敏感）
  regionAliases: {
    berlin: 'Europe/Berlin',
    'frankfurt': 'Europe/Berlin',
    germany: 'Europe/Berlin',
    '柏林': 'Europe/Berlin',
    '法兰克福': 'Europe/Berlin',
    '德国': 'Europe/Berlin',
    'new york': 'America/New_York',
    nyc: 'America/New_York',
    '纽约': 'America/New_York',
    '美国东部': 'America/New_York',
    shanghai: 'Asia/Shanghai',
    '上海': 'Asia/Shanghai',
    '中国': 'Asia/Shanghai',
    sydney: 'Australia/Sydney',
    '悉尼': 'Australia/Sydney',
    '澳大利亚': 'Australia/Sydney',
    singapore: 'Asia/Singapore',
    '新加坡': 'Asia/Singapore',
  },
};

export interface ZoneInference {
  fixedOffset: number | null;
  zone: string | null;
  source: 'profile-fixed' | 'profile-zone' | 'region' | 'none';
  note: string;
}

/**
 * 推断优先级：
 * 1. 设备配置的固定偏移（明确不随 DST 变化）
 * 2. 设备配置的 IANA 时区
 * 3. 记录区域字段映射
 * 都失败时返回 none，调用方不得自动改写该记录。
 */
export function inferZone(
  deviceProfile: string,
  region: string,
  config: DataSourceConfig = DEFAULT_CONFIG,
): ZoneInference {
  const profile = deviceProfile.trim().toUpperCase();
  if (profile && config.fixedOffsets[profile] !== undefined) {
    const fixedOffset = config.fixedOffsets[profile];
    return {
      fixedOffset,
      zone: null,
      source: 'profile-fixed',
      note: `设备配置固定偏移 ${formatFixed(fixedOffset)}，不参与夏令时`,
    };
  }
  if (profile && config.deviceZones[profile]) {
    const zone = config.deviceZones[profile];
    return {
      fixedOffset: null,
      zone,
      source: 'profile-zone',
      note: `设备型号 ${profile} 绑定时区 ${zone}`,
    };
  }
  const key = region.trim().toLowerCase();
  if (key && config.regionAliases[key]) {
    const zone = config.regionAliases[key];
    return {
      fixedOffset: null,
      zone,
      source: 'region',
      note: `区域「${region.trim()}」映射到时区 ${zone}`,
    };
  }
  return {
    fixedOffset: null,
    zone: null,
    source: 'none',
    note: '设备型号与区域均无法匹配时区配置，保留原值，不做自动改写',
  };
}

function formatFixed(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? '-' : '+';
  const abs = Math.abs(offsetMinutes);
  return `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(
    abs % 60,
  ).padStart(2, '0')}`;
}
