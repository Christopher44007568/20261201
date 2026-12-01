import { parseCsvTable } from './csv';
import type { Round } from './types';
import { detectDuplicates } from './align';

const ROUND_1 = [
  '设施编号,检查项,位置,规格型号,状态,巡检员,备注',
  'SS-1001,井盖,人民路 12 号,Φ700,正常,张伟,无',
  'SS-1002,路灯,中山路 8 号,LED-120W,正常,李娜,亮度达标',
  'SS-1003,消防栓,解放路 3 号,SN65,正常,王强,水压正常',
  'SS-1004,井盖,建设大道 21 号,Φ600,破损,赵敏,边缘开裂',
  'SS-1005,护栏,滨河路 5 号,H-1.1m,正常,陈杰,无',
].join('\n');

const ROUND_2 = [
  '设施编号,检查项,位置,规格型号,状态,巡检员,备注',
  'SS-1001,井盖,人民路 12 号,Φ700,正常,张伟,复核无变化',
  'SS-1002,路灯,中山路 8 号,LED-150W,维修中,李娜,驱动电源故障',
  'SS-1003,消防栓,解放路 3 号,SN65,正常,刘洋,季度复检',
  'SS-1004,井盖,建设大道 21 号,Φ600,正常,赵敏,已更换防坠网',
  'SS-1006,标志牌,人民广场,T-铝板,正常,周涛,新增导向牌',
  'SS-1007,井盖,人民中路 9 号,Φ700,已报废,孙磊,井体坍塌报废',
  'SS-1007,井盖,人民中路 9 号,Φ700,破损,孙磊,待拆除重复上报',
].join('\n');

const ROUND_3 = [
  '设施编号,检查项,位置,规格型号,状态,巡检员,备注',
  'SS-1001,井盖,人民路 12 号,Φ700,正常,张伟,无',
  'SS-1002,路灯,中山路 8 号,LED-150W,正常,李娜,维修完成',
  'SS-1003,消防栓,解放路 17 号,SN80,正常,刘洋,口径与位置存疑',
  'SS-1004,井盖,建设大道 21 号,Φ600,正常,赵敏,运行平稳',
  'SS-1006,标志牌,人民广场,T-铝板,正常,周涛,无',
  'SS-1007,井盖,人民中路 9 号,Φ700,正常,孙磊,报废后又恢复需核实',
  'SS-1008,护栏,城南大道 2 号,H-1.1m,正常,陈杰,新装护栏',
].join('\n');

let counter = 0;

function makeRound(name: string, csv: string): Round {
  const parsed = parseCsvTable(csv);
  const idColumn = '设施编号';
  const itemColumn = parsed.headers.includes('检查项') ? '检查项' : null;
  counter += 1;
  return {
    id: `sample-${Date.now()}-${counter}`,
    name,
    fileLabel: `示例数据（${name}）`,
    importedAt: Date.now() + counter,
    headers: parsed.headers,
    rows: parsed.rows,
    idColumn,
    itemColumn,
    duplicateGroups: detectDuplicates(parsed.rows, idColumn, itemColumn),
    resolutions: {},
  };
}

export function buildSampleRounds(): Round[] {
  return [makeRound('第 1 轮', ROUND_1), makeRound('第 2 轮', ROUND_2), makeRound('第 3 轮', ROUND_3)];
}
