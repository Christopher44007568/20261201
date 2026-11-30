import type { LocalTable } from './types.js';

/** 三张互相引用同一批实体的示例表 */
export function sampleTables(): LocalTable[] {
  return [
    {
      id: 'sample-patients',
      name: '患者主表.csv',
      columns: [
        { name: '患者编号', role: 'entityKey' },
        { name: '姓名', role: 'name' },
        { name: '住址', role: 'address' },
        { name: '血型', role: 'none' },
      ],
      rows: [
        ['P1001', '张伟', '北京市朝阳区建国路88号', 'A'],
        ['P1002', '王芳', '上海市徐汇区漕溪路120号', 'B'],
        ['P1003', '李军', '广州市天河区体育西路5号', 'O'],
        ['P1004', '', '深圳市南山区科技园路1号', 'AB'],
      ],
    },
    {
      id: 'sample-visits',
      name: '就诊记录.csv',
      columns: [
        { name: '就诊号', role: 'id' },
        { name: '患者编号', role: 'entityKey' },
        { name: '患者姓名', role: 'name' },
        { name: '科室', role: 'none' },
      ],
      rows: [
        ['V-2026-0001', 'P1001', '张伟', '心内科'],
        ['V-2026-0002', 'P1002', '王芳', '呼吸科'],
        ['V-2026-0003', 'P1001', '张伟', '心内科'],
        ['V-2026-0004', 'P1003', '李军', '消化科'],
      ],
    },
    {
      id: 'sample-logistics',
      name: '药品配送.csv',
      columns: [
        { name: '配送单号', role: 'id' },
        { name: '患者编号', role: 'entityKey' },
        { name: '收件人', role: 'name' },
        { name: '配送地址', role: 'address' },
      ],
      rows: [
        ['D-88001', 'P1001', '张伟', '北京市朝阳区建国路88号'],
        ['D-88002', 'P1002', '王芳', '上海市徐汇区漕溪路120号'],
        ['D-88003', 'P1004', '刘敏', ''],
      ],
    },
  ];
}
