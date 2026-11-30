import type { CsvTable } from './types';
import { parseCsv } from './csv';

function fromText(fileName: string, text: string): CsvTable {
  const rows = parseCsv(text);
  const headers = rows[0] ?? [];
  return { fileName, headers, rows: rows.slice(1) };
}

export function sampleLeft(): CsvTable {
  return fromText(
    'orders_sample.csv',
    [
      'order_id,cust_id,region,amount',
      'A001,C01,华东,120',
      'A002,C02,华北,80',
      'A003,C01,华东,60',
      'A004,C03,华南,200',
      'A005,,华北,45',
      'A006,C04,华东,75',
      'A007,C02,华北,90',
      'A008,C99,华南,30',
      'A009,C01,华东,120',
      'A010,C05,西南,55',
    ].join('\n'),
  );
}

export function sampleRight(): CsvTable {
  return fromText(
    'customers_sample.csv',
    [
      'cust_id,region,cust_name',
      'C01,华东,张三',
      'C02,华北,李四',
      'C03,华南,王五',
      'C04,华东,赵六',
      'C04,华东,赵六(重复)',
      'C06,西北,钱七',
      ',华北,匿名',
    ].join('\n'),
  );
}
