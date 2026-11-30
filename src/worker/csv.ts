export type CsvRowHandler = (fields: string[], rowNumber: number) => void;

export class CsvStreamParser {
  private delimiter = ',';
  private fields: string[] = [];
  private field = '';
  private inQuotes = false;
  private pendingQuote = false;
  private rowNumber = 0;
  private started = false;

  constructor(private readonly onRow: CsvRowHandler) {}

  setDelimiter(delimiter: string): void {
    this.delimiter = delimiter;
  }

  get rows(): number {
    return this.rowNumber;
  }

  push(text: string): void {
    for (let index = 0; index < text.length; index += 1) {
      const char = text[index];
      if (this.inQuotes) {
        if (this.pendingQuote) {
          this.pendingQuote = false;
          if (char === '"') {
            this.field += '"';
            continue;
          }
          this.inQuotes = false;
        } else if (char === '"') {
          this.pendingQuote = true;
          continue;
        } else {
          this.field += char;
          continue;
        }
      }

      if (char === '"' && this.field.length === 0) {
        this.inQuotes = true;
      } else if (char === this.delimiter) {
        this.fields.push(this.field);
        this.field = '';
      } else if (char === '\n') {
        this.fields.push(this.field);
        this.field = '';
        this.emit();
      } else if (char !== '\r') {
        this.field += char;
      }
    }
  }

  finish(): void {
    if (this.field.length > 0 || this.fields.length > 0) {
      this.fields.push(this.field);
      this.field = '';
      this.emit();
    }
  }

  private emit(): void {
    if (this.fields.length === 1 && this.fields[0] === '') {
      this.fields = [];
      return;
    }
    const fields = this.fields;
    this.fields = [];
    if (!this.started) {
      this.started = true;
      fields[0] = fields[0].replace(/^\uFEFF/, '');
    }
    this.rowNumber += 1;
    this.onRow(fields, this.rowNumber);
  }
}

export function sniffDelimiter(headerLine: string): string {
  const counts = new Map<string, number>([
    [',', 0],
    [';', 0],
    ['\t', 0],
    ['|', 0],
  ]);
  let quoted = false;
  for (let index = 0; index < headerLine.length; index += 1) {
    const char = headerLine[index];
    if (char === '"') {
      quoted = !quoted;
      continue;
    }
    if (!quoted && counts.has(char)) {
      counts.set(char, (counts.get(char) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

const HEADER_ALIASES: Record<string, string[]> = {
  station: ['station', 'station_id', 'stationid', 'site', 'site_id', 'siteid', '站点', '站号'],
  device: ['device', 'device_id', 'deviceid', 'sensor', 'sensor_id', 'sensorid', '设备'],
  timestamp: [
    'timestamp',
    'datetime',
    'date_time',
    'observed_at',
    'observedat',
    'time',
    'date',
    '时间',
    '观测时间',
  ],
  parameter: [
    'parameter',
    'parameter_name',
    'metric',
    'variable',
    'channel',
    'indicator',
    '参数',
    '指标',
  ],
  value: ['value', 'reading', 'observed_value', 'measurement', 'val', '数值', '值'],
  unit: ['unit', 'units', 'uom', '单位'],
  timezone: ['timezone', 'tz', 'zone', '时区'],
};

export interface CsvHeaderMap {
  station: number;
  device: number;
  timestamp: number;
  parameter: number;
  value: number;
  unit: number;
  timezone: number;
}

function normalizedHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^\uFEFF/, '')
    .replace(/[\s-]+/g, '_');
}

export function mapHeaders(fields: string[]): CsvHeaderMap {
  const normalized = fields.map(normalizedHeader);
  const find = (aliases: string[]) =>
    normalized.findIndex((header) => aliases.includes(header));
  const map: CsvHeaderMap = {
    station: find(HEADER_ALIASES.station),
    device: find(HEADER_ALIASES.device),
    timestamp: find(HEADER_ALIASES.timestamp),
    parameter: find(HEADER_ALIASES.parameter),
    value: find(HEADER_ALIASES.value),
    unit: find(HEADER_ALIASES.unit),
    timezone: find(HEADER_ALIASES.timezone),
  };
  const missing = [
    map.station < 0 ? 'station' : '',
    map.device < 0 ? 'device' : '',
    map.timestamp < 0 ? 'timestamp' : '',
    map.parameter < 0 ? 'parameter' : '',
    map.value < 0 ? 'value' : '',
  ].filter(Boolean);
  if (missing.length > 0) {
    throw new Error(`CSV 缺少必需列：${missing.join(', ')}`);
  }
  return map;
}
