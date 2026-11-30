import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, inferZone } from './inference';

describe('inferZone', () => {
  it('优先使用设备固定偏移', () => {
    const r = inferZone('gw-fixed', '柏林', DEFAULT_CONFIG);
    expect(r.source).toBe('profile-fixed');
    expect(r.fixedOffset).toBe(480);
    expect(r.zone).toBeNull();
  });

  it('其次使用设备绑定的 IANA 时区', () => {
    const r = inferZone('SENSOR-EU', '未知区域', DEFAULT_CONFIG);
    expect(r.source).toBe('profile-zone');
    expect(r.zone).toBe('Europe/Berlin');
  });

  it('设备未知时回退到区域别名（含中文）', () => {
    const r = inferZone('', '纽约', DEFAULT_CONFIG);
    expect(r.source).toBe('region');
    expect(r.zone).toBe('America/New_York');
    const r2 = inferZone('MYSTERY', 'sydney', DEFAULT_CONFIG);
    expect(r2.zone).toBe('Australia/Sydney');
  });

  it('全部失败时返回 none，交由调用方保留原值', () => {
    const r = inferZone('UNKNOWN-DEVICE', '火星基地', DEFAULT_CONFIG);
    expect(r.source).toBe('none');
    expect(r.zone).toBeNull();
    expect(r.fixedOffset).toBeNull();
  });
});
