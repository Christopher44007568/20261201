import { describe, expect, it } from 'vitest';
import { sha256Hex } from '../src/core/sha256.js';
import { Pseudonymizer, BatchAbortedError } from '../src/core/pseudonymizer.js';
import { TokenVault } from '../src/core/vault.js';
import { sampleTables } from '../src/core/sample-data.js';
import type { EngineConfig, LocalTable } from '../src/core/types.js';

const config = (overrides: Partial<EngineConfig> = {}): EngineConfig => ({
  salt: 'test-salt',
  policies: { name: 'fpe', id: 'fpe', address: 'fpe' },
  ...overrides,
});

describe('sha256', () => {
  it('匹配标准测试向量', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(sha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });
});

describe('跨表一致性', () => {
  it('同一实体在多表中得到一致的姓名/编号/地址别名', () => {
    const tables = sampleTables();
    const run = new Pseudonymizer(config(), new TokenVault()).runBatch(tables);
    const [patients, visits, logistics] = run.results;

    // P1001 的姓名别名在患者主表与就诊记录中一致
    const nameInPatients = patients.rows[0][1];
    const nameInVisits1 = visits.rows[0][2];
    const nameInVisits2 = visits.rows[2][2];
    expect(nameInVisits1).toBe(nameInPatients);
    expect(nameInVisits2).toBe(nameInPatients);

    // P1001 的实体键别名跨表一致
    const keyAlias = patients.rows[0][0];
    expect(visits.rows[0][1]).toBe(keyAlias);
    expect(logistics.rows[0][1]).toBe(keyAlias);

    // P1001 的地址别名跨表一致
    expect(logistics.rows[0][3]).toBe(patients.rows[0][2]);

    // 别名不等于原值
    expect(nameInPatients).not.toBe('张伟');
  });

  it('固定盐下结果可重现；换盐结果改变', () => {
    const run1 = new Pseudonymizer(config(), new TokenVault()).runBatch(sampleTables());
    const run2 = new Pseudonymizer(config(), new TokenVault()).runBatch(sampleTables());
    expect(run1.results[0].rows).toEqual(run2.results[0].rows);

    const run3 = new Pseudonymizer(config({ salt: 'other' }), new TokenVault()).runBatch(sampleTables());
    expect(run3.results[0].rows[0][1]).not.toBe(run1.results[0].rows[0][1]);
  });
});

describe('碰撞与缺值', () => {
  it('不同实体不产生相同别名', () => {
    const run = new Pseudonymizer(config(), new TokenVault()).runBatch(sampleTables());
    const names = run.results[0].rows.map((r) => r[1]).filter((v) => v !== '');
    expect(new Set(names).size).toBe(names.length);
  });

  it('缺值原样保留并计数', () => {
    const run = new Pseudonymizer(config(), new TokenVault()).runBatch(sampleTables());
    // 患者主表 P1004 姓名为空、配送表 P1004 地址为空
    expect(run.results[0].rows[3][1]).toBe('');
    expect(run.results[2].rows[2][3]).toBe('');
    expect(run.skippedMissing).toBe(2);
  });

  it('fpe 碰撞时通过重派生解决（强制小样本空间）', () => {
    // 构造大量同角色不同实体，别名空间为 16*16=256 个姓名，必然碰撞
    const rows: string[][] = [];
    for (let i = 0; i < 300; i++) rows.push([`K${i}`, `姓名${i}`]);
    const table: LocalTable = {
      id: 't',
      name: '碰撞测试',
      columns: [
        { name: '编号', role: 'entityKey' },
        { name: '姓名', role: 'name' },
      ],
      rows,
    };
    const run = new Pseudonymizer(config(), new TokenVault()).runBatch([table]);
    const aliases = run.results[0].rows.map((r) => r[1]);
    expect(new Set(aliases).size).toBe(300);
    expect(run.collisionsResolved).toBeGreaterThan(0);
  });
});

describe('策略', () => {
  it('token 策略可逆且跨表一致', () => {
    const vault = new TokenVault();
    const cfg = config({ policies: { name: 'token', id: 'token', address: 'token' } });
    const run = new Pseudonymizer(cfg, vault).runBatch(sampleTables());
    const token = run.results[0].rows[0][1];
    expect(token).toMatch(/^N-\d{4}$/);
    // 跨表一致
    expect(run.results[1].rows[0][2]).toBe(token);
    // 令牌库可反查
    const entry = vault.entries().find((e) => e.token === token);
    expect(entry).toBeDefined();
    expect(entry!.original).toBe('entity:P1001');
  });

  it('hash 策略不可逆且确定', () => {
    const cfg = config({ policies: { name: 'hash', id: 'hash', address: 'hash' } });
    const run = new Pseudonymizer(cfg, new TokenVault()).runBatch(sampleTables());
    expect(run.results[0].rows[0][1]).toMatch(/^H:[0-9a-f]{12}$/);
    expect(run.results[1].rows[0][2]).toBe(run.results[0].rows[0][1]);
  });

  it('fpe 编号保留格式（字母/数字位）', () => {
    const run = new Pseudonymizer(config(), new TokenVault()).runBatch(sampleTables());
    const masked = run.results[1].rows[0][0] as string;
    expect(masked).toMatch(/^[A-Z]-\d{4}-\d{4}$/);
    expect(masked).not.toBe('V-2026-0001');
  });
});

describe('批量原子性', () => {
  it('任一步失败则回滚令牌库且不产生结果', () => {
    const vault = new TokenVault();
    const cfg = config({ policies: { name: 'token', id: 'token', address: 'token' } });
    const good = sampleTables()[0];
    const bad: LocalTable = {
      id: 'bad',
      name: '坏表',
      columns: [{ name: '姓名', role: 'name' }],
      rows: [['x']],
    };
    // 第一次成功运行，沉淀基线令牌
    new Pseudonymizer(cfg, vault).runBatch([good]);
    const before = vault.entries().length;

    // 构造会在 maskTable 内抛错的表（列数与行长度不一致导致越界列角色 none，不抛错；
    // 这里用 shouldAbort 模拟第二步失败）
    let calls = 0;
    expect(() =>
      new Pseudonymizer(cfg, vault).runBatch([good, bad], () => ++calls > 1),
    ).toThrow(BatchAbortedError);
    expect(vault.entries().length).toBe(before);
  });

  it('取消后已暂存令牌不提交', () => {
    const vault = new TokenVault();
    const cfg = config({ policies: { name: 'token', id: 'token', address: 'token' } });
    const tables = sampleTables();
    expect(() => new Pseudonymizer(cfg, vault).runBatch(tables, () => true)).toThrow(
      BatchAbortedError,
    );
    expect(vault.entries().length).toBe(0);
  });
});
