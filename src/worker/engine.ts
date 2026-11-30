import {
  EMPTY_COUNTS,
  type AppSnapshot,
  type BulkRequest,
  type DatasetSummary,
  type FilterState,
  type HistoryState,
  type ObservationRecord,
  type Reading,
  type RecordPage,
  type RecordUpdate,
  type RuleCode,
  type RuleCounts,
  type TransactionSummary,
} from '../types';
import {
  assessReading,
  assessRecord,
  convertValue,
  emptyCalibration,
  parseCalibration,
  unitsEqual,
  type CalibrationModel,
} from './calibration';
import { CsvStreamParser, mapHeaders, sniffDelimiter, type CsvHeaderMap } from './csv';

export type ProgressHandler = (event: {
  phase: 'reading' | 'parsing' | 'indexing' | 'filtering' | 'working';
  percent: number;
  message: string;
  rows: number;
  bytes: number;
}) => void;

interface InternalTransaction extends TransactionSummary {
  before: Map<number, ObservationRecord | null>;
  after: Map<number, ObservationRecord | null>;
}

interface IngestRow {
  station: string;
  device: string;
  timestamp: string;
  parameter: string;
  value: number | null;
  rawValue: string;
  unit: string;
  timezoneField: string;
}

const PAGE_SIZE = 40;

function text(value: string | undefined): string {
  return (value ?? '').trim();
}

function cloneRecord(record: ObservationRecord): ObservationRecord {
  return {
    ...record,
    flags: [...record.flags],
    readings: record.readings.map((reading) => ({ ...reading })),
  };
}

function hasExplicitZone(timestamp: string): boolean {
  return /(?:z|[+-]\d{2}:?\d{2})$/i.test(timestamp.trim());
}

function zoneLabel(timestamp: string): string {
  const match = timestamp.trim().match(/(z|[+-]\d{2}:?\d{2})$/i);
  if (!match) return '';
  if (match[1].toLowerCase() === 'z') return 'UTC';
  const raw = match[1];
  return `GMT${raw}`;
}

function parseOffsetMinutes(zone: string): number | null {
  const trimmed = zone.trim();
  if (/^(?:z|utc)$/i.test(trimmed)) return 0;
  const match = trimmed.match(/^(?:gmt|utc)?([+-])(\d{2}):?(\d{2})$/i);
  if (!match) return null;
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === '-' ? -minutes : minutes;
}

function wallClockUtc(timestamp: string): number | null {
  const match = timestamp
    .trim()
    .replace(' ', 'T')
    .match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return null;
  return Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6] ?? 0),
  );
}

function ianaOffsetMs(epoch: number, timezone: string): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(epoch));
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return (
      Date.UTC(
        Number(values.year),
        Number(values.month) - 1,
        Number(values.day),
        Number(values.hour),
        Number(values.minute),
        Number(values.second),
      ) - epoch
    );
  } catch {
    return null;
  }
}

function timestampEpoch(timestamp: string, timezone: string): number | null {
  if (hasExplicitZone(timestamp)) {
    const parsed = Date.parse(timestamp.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  const wall = wallClockUtc(timestamp);
  if (wall === null || !timezone) return null;
  const offset = parseOffsetMinutes(timezone);
  if (offset !== null) return wall - offset * 60_000;
  const guessOffset = ianaOffsetMs(wall, timezone);
  if (guessOffset === null) return null;
  const firstPass = wall - guessOffset;
  const actualOffset = ianaOffsetMs(firstPass, timezone);
  return actualOffset === null ? firstPass : wall - actualOffset;
}

function parseNumber(raw: string): number | null {
  if (raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function emptyCounts(): RuleCounts {
  return { ...EMPTY_COUNTS };
}

function addFlags(counts: RuleCounts, flags: RuleCode[], amount: number): void {
  for (const flag of flags) counts[flag] += amount;
}

function hashValue(hash: number, value: string | number | null): number {
  const input = String(value ?? '');
  let next = hash;
  for (let index = 0; index < input.length; index += 1) {
    next ^= input.charCodeAt(index);
    next = Math.imul(next, 16777619);
  }
  next ^= 0x1f;
  return Math.imul(next, 16777619);
}

function mergeTimezone(
  current: Pick<ObservationRecord, 'timezone' | 'timezoneState'>,
  incoming: Pick<ObservationRecord, 'timezone' | 'timezoneState'>,
): Pick<ObservationRecord, 'timezone' | 'timezoneState'> {
  if (incoming.timezoneState === 'explicit') {
    return { timezone: incoming.timezone || current.timezone, timezoneState: 'explicit' };
  }
  if (incoming.timezoneState === 'inferred' && current.timezoneState === 'missing') {
    return { timezone: incoming.timezone || current.timezone, timezoneState: 'inferred' };
  }
  return { timezone: current.timezone || incoming.timezone, timezoneState: current.timezoneState };
}

export class RepairEngine {
  private records = new Map<number, ObservationRecord>();
  private keyIndex = new Map<string, number>();
  private keyCache = new Map<string, string>();
  private order: number[] = [];
  private filteredIds: number[] = [];
  private filter: FilterState = {
    search: '',
    rules: [],
    unit: '',
    onlyFlagged: false,
  };
  private calibration: CalibrationModel = emptyCalibration();
  private counts = emptyCounts();
  private flaggedCount = 0;
  private readingCount = 0;
  private nextRecordId = 1;
  private nextReadingId = 1;
  private history: InternalTransaction[] = [];
  private cursor = 0;
  private nextTransactionId = 1;
  private csvName = '';
  private sourceBytes = 0;
  private importedAt: number | null = null;
  private importMs = 0;
  private fingerprint = 'fnv1a-00000000:empty';

  constructor(private readonly progress: ProgressHandler) {}

  reset(): void {
    this.records.clear();
    this.keyIndex.clear();
    this.keyCache.clear();
    this.order = [];
    this.filteredIds = [];
    this.filter = { search: '', rules: [], unit: '', onlyFlagged: false };
    this.calibration = emptyCalibration();
    this.counts = emptyCounts();
    this.flaggedCount = 0;
    this.readingCount = 0;
    this.nextRecordId = 1;
    this.nextReadingId = 1;
    this.history = [];
    this.cursor = 0;
    this.nextTransactionId = 1;
    this.csvName = '';
    this.sourceBytes = 0;
    this.importedAt = null;
    this.importMs = 0;
    this.fingerprint = 'fnv1a-00000000:empty';
  }

  async importFiles(csv: File, calibrationFile: File | null): Promise<void> {
    const started = performance.now();
    this.reset();
    this.csvName = csv.name;
    this.sourceBytes = csv.size;
    if (calibrationFile) {
      this.progress({
        phase: 'reading',
        percent: 1,
        message: '读取校准参数',
        rows: 0,
        bytes: 0,
      });
      try {
        this.calibration = parseCalibration(JSON.parse(await calibrationFile.text()));
      } catch (error) {
        throw new Error(
          `校准 JSON 解析失败：${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    await this.ingestFile(csv);
    this.importMs = performance.now() - started;
    this.importedAt = Date.now();
    this.finishIngest();
  }

  async importSynthetic(sizeMb: number): Promise<void> {
    const started = performance.now();
    this.reset();
    this.csvName = `synthetic-${sizeMb}mb.csv`;
    this.sourceBytes = sizeMb * 1024 * 1024;
    this.calibration = parseCalibration(syntheticCalibration());
    await this.ingestSynthetic(sizeMb);
    this.importMs = performance.now() - started;
    this.importedAt = Date.now();
    this.finishIngest();
  }

  private async ingestFile(file: File): Promise<void> {
    const reader = file.stream().getReader();
    const decoder = new TextDecoder();
    let headerMap: CsvHeaderMap | null = null;
    let parser: CsvStreamParser | null = null;
    let bytes = 0;
    let rows = 0;
    let lastProgress = 0;

    const handleRow = (fields: string[], rowNumber: number) => {
      if (!headerMap) {
        headerMap = mapHeaders(fields);
        return;
      }
      rows += 1;
      this.ingestRow(fields, headerMap, rowNumber);
      if (rows - lastProgress >= 100_000) {
        lastProgress = rows;
        this.progress({
          phase: 'parsing',
          percent: Math.min(88, 4 + (bytes / Math.max(file.size, 1)) * 84),
          message: '流式归并观测记录',
          rows,
          bytes,
        });
      }
    };

    while (true) {
      const result = await reader.read();
      if (result.done) break;
      const chunk = decoder.decode(result.value, { stream: true });
      bytes += result.value.byteLength;
      if (!parser) {
        const newline = chunk.indexOf('\n');
        if (newline < 0) continue;
        parser = new CsvStreamParser(handleRow);
        parser.setDelimiter(sniffDelimiter(chunk.slice(0, newline)));
      }
      parser.push(chunk);
    }
    const tail = decoder.decode();
    if (!parser && tail) {
      parser = new CsvStreamParser(handleRow);
    }
    if (parser) {
      if (tail) parser.push(tail);
      parser.finish();
    }
    if (!headerMap) throw new Error('CSV 文件为空或缺少表头。');
    if (rows === 0) throw new Error('CSV 中没有可导入的数据行。');
    this.progress({
      phase: 'indexing',
      percent: 92,
      message: '计算规则命中与数据指纹',
      rows,
      bytes,
    });
  }

  private ingestRow(fields: string[], map: CsvHeaderMap, rowNumber: number): void {
    const station = text(fields[map.station]);
    const device = text(fields[map.device]);
    const timestamp = text(fields[map.timestamp]);
    const parameter = text(fields[map.parameter]);
    const rawValue = text(fields[map.value]);
    if (!station || !device || !timestamp || !parameter) return;
    const unit = map.unit >= 0 ? text(fields[map.unit]) : '';
    const timezoneField = map.timezone >= 0 ? text(fields[map.timezone]) : '';
    this.ingestObservation(
      {
        station,
        device,
        timestamp,
        parameter,
        value: parseNumber(rawValue),
        rawValue,
        unit,
        timezoneField,
      },
      rowNumber,
    );
  }

  private ingestObservation(row: IngestRow, sourceRow: number): void {
    const effectiveTimezone =
      row.timezoneField || this.calibration.timezoneFor(row.station);
    const key = this.keyFor(row.station, row.device, row.timestamp, effectiveTimezone);
    let record = this.records.get(this.keyIndex.get(key) ?? -1);
    if (!record) {
      const timezoneState = row.timezoneField
        ? 'explicit'
        : hasExplicitZone(row.timestamp)
          ? 'explicit'
          : this.calibration.timezoneFor(row.station)
            ? 'inferred'
            : 'missing';
      record = {
        id: this.nextRecordId++,
        station: row.station,
        device: row.device,
        timestamp: row.timestamp,
        timezone:
          row.timezoneField || zoneLabel(row.timestamp) || this.calibration.timezoneFor(row.station),
        timezoneState,
        readings: [],
        flags: [],
        sourceStartRow: sourceRow,
      };
      this.records.set(record.id, record);
      this.keyIndex.set(key, record.id);
      this.order.push(record.id);
    } else {
      const incomingState = row.timezoneField
        ? 'explicit'
        : hasExplicitZone(row.timestamp)
          ? 'explicit'
          : this.calibration.timezoneFor(row.station)
            ? 'inferred'
            : 'missing';
      const merged = mergeTimezone(record, {
        timezone:
          row.timezoneField || zoneLabel(row.timestamp) || this.calibration.timezoneFor(row.station),
        timezoneState: incomingState,
      });
      record.timezone = merged.timezone;
      record.timezoneState = merged.timezoneState;
    }
    const rule = this.calibration.lookup(row.station, row.device, row.parameter);
    const reading: Reading = {
      id: this.nextReadingId++,
      parameter: row.parameter,
      value: row.value,
      unit: row.unit || rule?.unit || '',
      rawValue: row.rawValue,
      sourceRow,
      ruleId: rule?.id ?? null,
    };
    record.readings.push(reading);
  }

  private finishIngest(): void {
    this.progress({
      phase: 'indexing',
      percent: 95,
      message: '评估校验规则',
      rows: 0,
      bytes: this.sourceBytes,
    });
    this.recomputeStats();
    this.runFilter({ ...this.filter });
    this.progress({
      phase: 'indexing',
      percent: 100,
      message: '数据集就绪',
      rows: 0,
      bytes: this.sourceBytes,
    });
  }

  async loadDemoFiles(): Promise<void> {
    const [csvResponse, calibrationResponse] = await Promise.all([
      fetch('/demo/observations.csv'),
      fetch('/demo/calibration.json'),
    ]);
    if (!csvResponse.ok || !calibrationResponse.ok) {
      throw new Error('无法读取内置演示数据。');
    }
    const [csvBlob, calibrationBlob] = await Promise.all([
      csvResponse.blob(),
      calibrationResponse.blob(),
    ]);
    await this.importFiles(
      new File([csvBlob], 'demo-observations.csv', { type: 'text/csv' }),
      new File([calibrationBlob], 'demo-calibration.json', { type: 'application/json' }),
    );
  }

  private async ingestSynthetic(sizeMb: number): Promise<void> {
    const target = sizeMb * 1024 * 1024;
    const parameters = ['temperature', 'humidity', 'pressure', 'pm25'];
    const units = ['°C', '%', 'hPa', 'µg/m³'];
    let written = 0;
    let rowNumber = 1;
    let headerMap: CsvHeaderMap | null = null;
    let parser: CsvStreamParser | null = null;
    let rows = 0;
    let chunk: string[] = [];
    let chunkSize = 0;
    const base = Date.UTC(2026, 0, 1, 0, 0, 0);

    const handleRow = (fields: string[], sourceRow: number) => {
      if (!headerMap) {
        headerMap = mapHeaders(fields);
        return;
      }
      rows += 1;
      this.ingestRow(fields, headerMap, sourceRow);
    };
    const flush = async (force = false) => {
      if (!parser || (!force && chunkSize < 768 * 1024)) return;
      const textChunk = chunk.join('');
      written += textChunk.length;
      parser.push(textChunk);
      chunk = [];
      chunkSize = 0;
      this.progress({
        phase: 'parsing',
        percent: Math.min(88, 5 + (written / target) * 82),
        message: '生成并流式归并 200MB 级合成数据',
        rows,
        bytes: written,
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
    };

    const header =
      'station,device,timestamp,parameter,value,unit,timezone\n';
    chunk.push(header);
    chunkSize += header.length;
    parser = new CsvStreamParser(handleRow);
    parser.setDelimiter(',');

    while (written + chunkSize < target) {
      const group = Math.floor((rowNumber - 2) / 5);
      const readingIndex = (rowNumber - 2) % 5;
      const isExtra = readingIndex === 4;
      const parameterIndex = isExtra ? 0 : readingIndex;
      const station = `ST-${String((group * 7) % 12 + 1).padStart(2, '0')}`;
      const device = `DV-${String((group * 3) % 5 + 1).padStart(2, '0')}`;
      const parameter = isExtra && group % 3 !== 0
        ? 'battery_voltage'
        : parameters[parameterIndex];
      let value: number;
      if (parameter === 'battery_voltage') value = 3.62 + (group % 9) / 100;
      else if (parameter === 'temperature') value = 18 + Math.sin(group / 9) * 7;
      else if (parameter === 'humidity') value = 43 + (group % 37);
      else if (parameter === 'pressure') value = 1008 + (group % 19);
      else value = 6 + (group % 23) / 2;
      let unit = parameter === 'battery_voltage' ? 'V' : units[parameterIndex];
      if (parameter === 'temperature' && group % 11 === 0) {
        value = value * (9 / 5) + 32;
        unit = '°F';
      }
      if (parameter === 'pressure' && group % 13 === 0) value = 1210;
      if (parameter === 'pm25' && group % 17 === 0) value = 190;

      const time = new Date(base + group * 30_000).toISOString().slice(0, 19);
      const timestamp = group % 7 === 0 ? time : `${time}Z`;
      const timezone = group % 7 === 0 ? (group % 19 === 0 ? '' : 'Asia/Shanghai') : '';
      const line = `${station},${device},${timestamp},${parameter},${value.toFixed(
        3,
      )},${unit},${timezone}\n`;
      chunk.push(line);
      chunkSize += line.length;
      rowNumber += 1;
      if (chunkSize >= 768 * 1024) await flush();
    }
    await flush(true);
    if (parser) parser.finish();
    this.progress({
      phase: 'indexing',
      percent: 92,
      message: '计算规则命中与数据指纹',
      rows,
      bytes: written,
    });
  }

  query(filter: FilterState, page = 0): AppSnapshot {
    this.runFilter(filter);
    return this.snapshot(page);
  }

  private runFilter(filter: FilterState): void {
    const started = performance.now();
    this.filter = {
      search: filter.search,
      rules: [...filter.rules],
      unit: filter.unit,
      onlyFlagged: filter.onlyFlagged,
    };
    const search = filter.search.trim().toLowerCase();
    const rules = filter.rules;
    const unit = filter.unit.trim().toLowerCase();
    this.filteredIds = [];
    for (const id of this.order) {
      const record = this.records.get(id);
      if (!record) continue;
      if (filter.onlyFlagged && record.flags.length === 0) continue;
      if (rules.length > 0 && !rules.some((rule) => record.flags.includes(rule))) continue;
      if (unit && !record.readings.some((reading) => reading.unit.toLowerCase() === unit)) {
        continue;
      }
      if (search) {
        const searchable = `${record.station} ${record.device} ${record.timestamp} ${
          record.timezone
        } ${record.readings.map((reading) => reading.parameter).join(' ')}`.toLowerCase();
        if (!searchable.includes(search)) continue;
      }
      this.filteredIds.push(id);
    }
    const elapsed = performance.now() - started;
    if (elapsed > 80) {
      this.progress({
        phase: 'filtering',
        percent: 100,
        message: `已筛选 ${this.filteredIds.length.toLocaleString('zh-CN')} 条记录`,
        rows: 0,
        bytes: 0,
      });
    }
  }

  snapshot(page = 0): AppSnapshot {
    return {
      summary: this.summary(),
      page: this.page(page),
      history: this.historyState(),
      filter: { ...this.filter, rules: [...this.filter.rules] },
    };
  }

  private page(page: number): RecordPage {
    const total = this.filteredIds.length;
    const safePage = Math.max(0, Math.min(page, Math.max(0, Math.ceil(total / PAGE_SIZE) - 1)));
    const start = safePage * PAGE_SIZE;
    const ids = this.filteredIds.slice(start, start + PAGE_SIZE);
    const records = ids
      .map((id) => this.records.get(id))
      .filter((record): record is ObservationRecord => !!record);
    return {
      records,
      total,
      filteredCount: this.records.size,
      page: safePage,
      pageSize: PAGE_SIZE,
    };
  }

  private summary(): DatasetSummary {
    return {
      recordCount: this.records.size,
      readingCount: this.readingCount,
      flaggedCount: this.flaggedCount,
      ruleCounts: { ...this.counts },
      calibration: this.importedAt ? { ...this.calibration.info } : null,
      csvName: this.csvName,
      importedAt: this.importedAt,
      sourceBytes: this.sourceBytes,
      importMs: this.importMs,
      fingerprint: this.fingerprint,
    };
  }

  private historyState(): HistoryState {
    const entries = this.history.map(({ before: _before, after: _after, ...summary }) => summary);
    return {
      canUndo: this.cursor > 0,
      canRedo: this.cursor < this.history.length,
      undoLabel: this.cursor > 0 ? this.history[this.cursor - 1].label : null,
      redoLabel: this.cursor < this.history.length ? this.history[this.cursor].label : null,
      entries,
      cursor: this.cursor,
    };
  }

  currentFingerprint(): {
    fingerprint: string;
    ruleCounts: RuleCounts;
    readingCount: number;
  } {
    this.recomputeStats();
    return {
      fingerprint: this.fingerprint,
      ruleCounts: { ...this.counts },
      readingCount: this.readingCount,
    };
  }

  private recomputeStats(): void {
    const counts = emptyCounts();
    let flagged = 0;
    let readings = 0;
    let hash = 2166136261;
    for (const id of this.order) {
      const record = this.records.get(id);
      if (!record) continue;
      const flags = assessRecord(record, this.calibration);
      record.flags = flags;
      if (flags.length > 0) flagged += 1;
      addFlags(counts, flags, 1);
      readings += record.readings.length;
      hash = hashValue(hash, record.id);
      hash = hashValue(hash, record.station);
      hash = hashValue(hash, record.device);
      hash = hashValue(hash, record.timestamp);
      hash = hashValue(hash, record.timezone);
      hash = hashValue(hash, record.timezoneState);
      hash = hashValue(hash, record.sourceStartRow);
      hash = hashValue(hash, flags.join(','));
      for (const reading of record.readings) {
        hash = hashValue(hash, reading.id);
        hash = hashValue(hash, reading.parameter);
        hash = hashValue(hash, reading.value === null ? 'null' : reading.value);
        hash = hashValue(hash, reading.rawValue);
        hash = hashValue(hash, reading.unit);
        hash = hashValue(hash, reading.sourceRow);
        hash = hashValue(hash, reading.ruleId);
      }
    }
    this.counts = counts;
    this.flaggedCount = flagged;
    this.readingCount = readings;
    this.fingerprint = `fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}:${readings}`;
  }

  updateRecord(update: RecordUpdate): AppSnapshot {
    const source = this.records.get(update.id);
    if (!source) throw new Error('记录不存在，可能已被其他事务移走。');
    const nextStation = update.station.trim();
    const nextDevice = update.device.trim();
    const nextTimestamp = update.timestamp.trim();
    if (!nextStation || !nextDevice || !nextTimestamp) {
      throw new Error('站点、设备和时间不能为空。');
    }
    const oldKey = this.keyFor(
      source.station,
      source.device,
      source.timestamp,
      source.timezone,
    );
    const newKey = this.keyFor(
      nextStation,
      nextDevice,
      nextTimestamp,
      update.timezone || source.timezone,
    );
    const targetId = oldKey === newKey ? null : this.keyIndex.get(newKey) ?? null;
    const affected = new Set<number>([source.id]);
    if (targetId && targetId !== source.id) affected.add(targetId);

    this.commit(
      '逐条修复记录',
      targetId ? `编辑并归并至 #${targetId}` : `${source.station} / ${source.device}`,
      null,
      affected,
      () => {
        const edited = cloneRecord(source);
        edited.station = nextStation;
        edited.device = nextDevice;
        edited.timestamp = nextTimestamp;
        const nextTimezone = update.timezone.trim();
        if (update.timezoneConfirmed) {
          edited.timezoneState = 'explicit';
        } else if (nextTimezone !== source.timezone) {
          edited.timezoneState = nextTimezone ? 'explicit' : hasExplicitZone(nextTimestamp)
            ? 'explicit'
            : 'missing';
        } else if (hasExplicitZone(nextTimestamp)) {
          edited.timezoneState = 'explicit';
        }
        edited.timezone = nextTimezone || zoneLabel(nextTimestamp);

        const edits = new Map(update.readings.map((reading) => [reading.id, reading]));
        const nextReadings: Reading[] = [];
        for (const reading of edited.readings) {
          const edit = edits.get(reading.id);
          if (!edit) {
            nextReadings.push(reading);
            continue;
          }
          if (edit.delete) continue;
          nextReadings.push({
            ...reading,
            parameter: edit.parameter.trim() || reading.parameter,
            value: parseNumber(edit.value),
            rawValue: edit.value,
            unit: edit.unit.trim(),
          });
        }
        edited.readings = nextReadings;
        edited.flags = assessRecord(edited, this.calibration);
        edited.sourceStartRow = Math.min(...edited.readings.map((r) => r.sourceRow), source.sourceStartRow);

        if (edited.readings.length === 0) {
          this.setRecord(source.id, null);
          return;
        }
        if (targetId && targetId !== source.id) {
          const target = this.records.get(targetId);
          if (!target) {
            this.setRecord(source.id, edited);
            this.keyIndex.set(newKey, source.id);
            return;
          }
          const merged = cloneRecord(target);
          merged.readings.push(...edited.readings);
          merged.timezoneState = mergeTimezone(merged, edited).timezoneState;
          merged.timezone = mergeTimezone(merged, edited).timezone;
          merged.flags = assessRecord(merged, this.calibration);
          this.setRecord(source.id, null);
          this.setRecord(targetId, merged);
        } else {
          this.setRecord(source.id, edited);
        }
      },
      () => true,
    );
    this.runFilter(this.filter);
    return this.snapshot(0);
  }

  applyBulk(request: BulkRequest): AppSnapshot {
    const started = performance.now();
    this.progress({
      phase: 'working',
      percent: 5,
      message: '准备批量事务',
      rows: 0,
      bytes: 0,
    });
    const candidates = request.scope === 'filtered' ? this.filteredIds : this.order;
    const affected = new Set<number>();
    const prepared = new Map<number, ObservationRecord>();
    for (const id of candidates) {
      const record = this.records.get(id);
      if (!record || record.flags.length === 0) continue;
      if (!record.flags.includes(request.rule)) continue;
      const next = cloneRecord(record);
      if (this.transformForBulk(next, request)) {
        next.flags = assessRecord(next, this.calibration);
        prepared.set(id, next);
        affected.add(id);
      }
    }
    if (affected.size === 0) {
      return this.snapshot(0);
    }
    this.progress({
      phase: 'working',
      percent: 80,
      message: `提交 ${affected.size.toLocaleString('zh-CN')} 条记录的批量转换`,
      rows: 0,
      bytes: 0,
    });
    const labels: Record<RuleCode, string> = {
      duplicate: '去重',
      timezone: '补全时区',
      unit: '统一单位',
      range: '越界值收敛',
    };
    const details: Record<RuleCode, string> = {
      duplicate: request.operation.rule === 'duplicate' ? request.operation.strategy : '',
      timezone: request.operation.rule === 'timezone' ? request.operation.timezone : '',
      unit: request.operation.rule === 'unit' ? request.operation.targetUnit ?? '校准标准单位' : '',
      range: '按校准上下限截断',
    };
    this.commit(
      `批量${labels[request.rule]}`,
      `${request.scope === 'filtered' ? '当前筛选内' : '全数据集'} · ${details[request.rule]}`,
      request.rule,
      affected,
      () => {
        for (const [id, record] of prepared) this.setRecord(id, record);
      },
      () => true,
    );
    this.runFilter(this.filter);
    this.progress({
      phase: 'working',
      percent: 100,
      message: `批量事务完成，用时 ${Math.round(performance.now() - started)}ms`,
      rows: 0,
      bytes: 0,
    });
    return this.snapshot(0);
  }

  private transformForBulk(record: ObservationRecord, request: BulkRequest): boolean {
    switch (request.operation.rule) {
      case 'timezone': {
        if (!record.flags.includes('timezone')) return false;
        record.timezone = request.operation.timezone;
        record.timezoneState = 'explicit';
        return true;
      }
      case 'duplicate': {
        if (!record.flags.includes('duplicate')) return false;
        const keepFirst = request.operation.strategy === 'keep-first';
        const byParameter = new Map<string, Reading[]>();
        for (const reading of record.readings) {
          const key = reading.parameter.trim().toLowerCase();
          const list = byParameter.get(key) ?? [];
          list.push(reading);
          byParameter.set(key, list);
        }
        const keep = new Set<number>();
        for (const readings of byParameter.values()) {
          if (readings.length === 1) {
            keep.add(readings[0].id);
            continue;
          }
          const sorted = [...readings].sort((a, b) => a.sourceRow - b.sourceRow);
          keep.add((keepFirst ? sorted[0] : sorted[sorted.length - 1]).id);
        }
        const before = record.readings.length;
        record.readings = record.readings.filter((reading) => keep.has(reading.id));
        return record.readings.length !== before;
      }
      case 'unit': {
        if (!record.flags.includes('unit')) return false;
        let changed = false;
        for (const reading of record.readings) {
          const rule = this.calibration.lookup(record.station, record.device, reading.parameter);
          const target = request.operation.targetUnit || rule?.unit;
          if (!target || reading.value === null) continue;
          if (unitsEqual(reading.unit, target)) continue;
          const converted = convertValue(reading.value, reading.unit, target);
          if (converted === null) continue;
          reading.value = Math.round(converted * 1e6) / 1e6;
          reading.rawValue = String(reading.value);
          reading.unit = target;
          changed = true;
        }
        return changed;
      }
      case 'range': {
        if (!record.flags.includes('range')) return false;
        let changed = false;
        for (const reading of record.readings) {
          const assessment = assessReading(
            reading,
            this.calibration,
            record.station,
            record.device,
          );
          if (!assessment.outOfRange || reading.value === null) continue;
          const rule = this.calibration.lookup(record.station, record.device, reading.parameter);
          if (!rule) continue;
          const canonical = convertValue(reading.value, reading.unit, rule.unit);
          if (canonical === null) continue;
          const normalized = canonical * rule.scale + rule.offset;
          const clamped = Math.max(rule.min ?? normalized, Math.min(rule.max ?? normalized, normalized));
          const rawCanonical = rule.scale === 0 ? clamped : (clamped - rule.offset) / rule.scale;
          const back = convertValue(rawCanonical, rule.unit, reading.unit);
          if (back === null) continue;
          reading.value = Math.round(back * 1e6) / 1e6;
          reading.rawValue = String(reading.value);
          changed = true;
        }
        return changed;
      }
      default:
        return false;
    }
  }

  undo(): AppSnapshot {
    if (this.cursor === 0) return this.snapshot(0);
    const transaction = this.history[this.cursor - 1];
    this.restore(transaction.before, transaction.after);
    this.cursor -= 1;
    this.afterRestore();
    return this.snapshot(0);
  }

  redo(): AppSnapshot {
    if (this.cursor >= this.history.length) return this.snapshot(0);
    const transaction = this.history[this.cursor];
    this.restore(transaction.after, transaction.before);
    this.cursor += 1;
    this.afterRestore();
    return this.snapshot(0);
  }

  private afterRestore(): void {
    this.recomputeStats();
    this.runFilter(this.filter);
    this.progress({
      phase: 'working',
      percent: 100,
      message: `历史位置 ${this.cursor}/${this.history.length}`,
      rows: 0,
      bytes: 0,
    });
  }

  private restore(
    restoreSet: Map<number, ObservationRecord | null>,
    clearSet: Map<number, ObservationRecord | null>,
  ): void {
    const ids = new Set([...restoreSet.keys(), ...clearSet.keys()]);
    for (const id of ids) this.setRecord(id, null);
    for (const [id, record] of restoreSet) {
      this.setRecord(id, record ? cloneRecord(record) : null);
    }
  }

  private commit(
    label: string,
    detail: string,
    rule: RuleCode | null,
    affectedIds: Set<number>,
    mutate: () => void,
    changed: () => boolean,
  ): number {
    const before = new Map<number, ObservationRecord | null>();
    for (const id of affectedIds) {
      const record = this.records.get(id);
      before.set(id, record ? cloneRecord(record) : null);
    }
    const beforeCounts = { ...this.counts };
    const beforeFingerprint = this.fingerprint;
    mutate();
    if (!changed()) return 0;
    this.recomputeStats();
    const after = new Map<number, ObservationRecord | null>();
    for (const id of affectedIds) {
      const record = this.records.get(id);
      after.set(id, record ? cloneRecord(record) : null);
    }
    const transaction: InternalTransaction = {
      id: this.nextTransactionId++,
      label,
      detail,
      rule,
      affected: affectedIds.size,
      createdAt: Date.now(),
      beforeFingerprint,
      afterFingerprint: this.fingerprint,
      beforeRuleCounts: beforeCounts,
      afterRuleCounts: { ...this.counts },
      before,
      after,
    };
    this.history = this.history.slice(0, this.cursor);
    this.history.push(transaction);
    this.cursor += 1;
    return affectedIds.size;
  }

  private setRecord(id: number, record: ObservationRecord | null): void {
    const current = this.records.get(id);
    if (current) {
      const currentKey = this.keyFor(
        current.station,
        current.device,
        current.timestamp,
        current.timezone,
      );
      if (this.keyIndex.get(currentKey) === id) this.keyIndex.delete(currentKey);
    }
    if (!record) {
      this.records.delete(id);
      return;
    }
    const nextKey = this.keyFor(
      record.station,
      record.device,
      record.timestamp,
      record.timezone,
    );
    const collision = this.keyIndex.get(nextKey);
    if (collision !== undefined && collision !== id) {
      this.records.delete(collision);
    }
    this.records.set(id, record);
    this.keyIndex.set(nextKey, id);
  }

  private keyFor(
    station: string,
    device: string,
    timestamp: string,
    timezone: string,
  ): string {
    const cacheKey = `${station.trim().toLowerCase()}\u001f${device
      .trim()
      .toLowerCase()}\u001f${timestamp.trim().toLowerCase()}\u001f${timezone
      .trim()
      .toLowerCase()}`;
    const cached = this.keyCache.get(cacheKey);
    if (cached) return cached;
    const parts = cacheKey.split('\u001f');
    const epoch = timestampEpoch(timestamp, timezone);
    const normalizedTime = epoch !== null ? `epoch:${epoch}` : `wall:${parts[2]}`;
    const key = `${parts[0]}\u001f${parts[1]}\u001f${normalizedTime}`;
    this.keyCache.set(cacheKey, key);
    return key;
  }
}

function syntheticCalibration(): unknown {
  const parameters: Array<{
    parameter: string;
    unit: string;
    min: number;
    max: number;
    acceptedUnits: string[];
  }> = [
    {
      parameter: 'temperature',
      unit: '°C',
      min: -40,
      max: 60,
      acceptedUnits: ['°C', '°F'],
    },
    { parameter: 'humidity', unit: '%', min: 0, max: 100, acceptedUnits: ['%'] },
    { parameter: 'pressure', unit: 'hPa', min: 850, max: 1100, acceptedUnits: ['hPa'] },
    {
      parameter: 'pm25',
      unit: 'µg/m³',
      min: 0,
      max: 150,
      acceptedUnits: ['µg/m³'],
    },
  ];
  return {
    version: 'benchmark',
    defaultTimezone: 'Asia/Shanghai',
    rules: parameters.map((item, index) => ({
      id: `bench-${index}`,
      ...item,
      scale: 1,
      offset: 0,
    })),
  };
}
