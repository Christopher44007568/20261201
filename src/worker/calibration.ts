import type { CalibrationInfo, ObservationRecord, Reading, RuleCode } from '../types';

export interface CalibrationRule {
  id: string;
  station: string;
  device: string;
  parameter: string;
  unit: string;
  min: number | null;
  max: number | null;
  scale: number;
  offset: number;
  timezone: string;
  acceptedUnits: string[];
}

interface UnitDef {
  family: string;
  factor: number;
  offset: number;
  canonical: string;
}

const UNIT_TABLE: Record<string, UnitDef> = {
  c: { family: 'temperature', factor: 1, offset: 0, canonical: '°C' },
  '°c': { family: 'temperature', factor: 1, offset: 0, canonical: '°C' },
  celsius: { family: 'temperature', factor: 1, offset: 0, canonical: '°C' },
  f: { family: 'temperature', factor: 5 / 9, offset: -32 * (5 / 9), canonical: '°F' },
  '°f': { family: 'temperature', factor: 5 / 9, offset: -32 * (5 / 9), canonical: '°F' },
  fahrenheit: { family: 'temperature', factor: 5 / 9, offset: -32 * (5 / 9), canonical: '°F' },
  k: { family: 'temperature', factor: 1, offset: -273.15, canonical: 'K' },
  kelvin: { family: 'temperature', factor: 1, offset: -273.15, canonical: 'K' },
  pa: { family: 'pressure', factor: 1, offset: 0, canonical: 'Pa' },
  hpa: { family: 'pressure', factor: 100, offset: 0, canonical: 'hPa' },
  mbar: { family: 'pressure', factor: 100, offset: 0, canonical: 'hPa' },
  kpa: { family: 'pressure', factor: 1000, offset: 0, canonical: 'kPa' },
  bar: { family: 'pressure', factor: 100000, offset: 0, canonical: 'bar' },
  psi: { family: 'pressure', factor: 6894.757293, offset: 0, canonical: 'psi' },
  mmhg: { family: 'pressure', factor: 133.322387, offset: 0, canonical: 'mmHg' },
  m: { family: 'length', factor: 1, offset: 0, canonical: 'm' },
  km: { family: 'length', factor: 1000, offset: 0, canonical: 'km' },
  cm: { family: 'length', factor: 0.01, offset: 0, canonical: 'cm' },
  mm: { family: 'length', factor: 0.001, offset: 0, canonical: 'mm' },
  ft: { family: 'length', factor: 0.3048, offset: 0, canonical: 'ft' },
  'm/s': { family: 'speed', factor: 1, offset: 0, canonical: 'm/s' },
  'km/h': { family: 'speed', factor: 1 / 3.6, offset: 0, canonical: 'km/h' },
  kph: { family: 'speed', factor: 1 / 3.6, offset: 0, canonical: 'km/h' },
  mph: { family: 'speed', factor: 0.44704, offset: 0, canonical: 'mph' },
  v: { family: 'voltage', factor: 1, offset: 0, canonical: 'V' },
  mv: { family: 'voltage', factor: 0.001, offset: 0, canonical: 'mV' },
  kv: { family: 'voltage', factor: 1000, offset: 0, canonical: 'kV' },
  a: { family: 'current', factor: 1, offset: 0, canonical: 'A' },
  ma: { family: 'current', factor: 0.001, offset: 0, canonical: 'mA' },
  '%': { family: 'ratio', factor: 1, offset: 0, canonical: '%' },
  percent: { family: 'ratio', factor: 1, offset: 0, canonical: '%' },
  ppm: { family: 'ppb', factor: 1000, offset: 0, canonical: 'ppm' },
  ppb: { family: 'ppb', factor: 1, offset: 0, canonical: 'ppb' },
  'µg/m³': { family: 'mass-conc', factor: 1, offset: 0, canonical: 'µg/m³' },
  'ug/m3': { family: 'mass-conc', factor: 1, offset: 0, canonical: 'µg/m³' },
  'mg/m3': { family: 'mass-conc', factor: 1000, offset: 0, canonical: 'mg/m³' },
};

const UNIT_ALIASES: Record<string, string> = {
  'degc': '°c',
  'deg f': '°f',
  'degf': '°f',
  'degrees c': '°c',
  'degrees f': '°f',
  'm s-1': 'm/s',
  'm·s-1': 'm/s',
  'km h-1': 'km/h',
  'km·h-1': 'km/h',
  'ug/m³': 'µg/m3',
  'μg/m³': 'µg/m³',
  'μg/m3': 'µg/m3',
  'mg/m³': 'mg/m3',
  'pct': '%',
};

export function normalizeUnit(unit: string): string {
  const raw = (unit || '').trim().toLowerCase();
  const alias = UNIT_ALIASES[raw] ?? raw;
  const def = UNIT_TABLE[alias];
  return def?.canonical.toLowerCase() ?? alias;
}

export function unitsEqual(a: string, b: string): boolean {
  return normalizeUnit(a) === normalizeUnit(b);
}

export function convertValue(
  value: number,
  fromUnit: string,
  toUnit: string,
): number | null {
  const from = UNIT_TABLE[normalizeUnit(fromUnit)];
  const to = UNIT_TABLE[normalizeUnit(toUnit)];
  if (!from || !to || from.family !== to.family) {
    return unitsEqual(fromUnit, toUnit) ? value : null;
  }
  const base = value * from.factor + from.offset;
  return (base - to.offset) / to.factor;
}

function numeric(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function idPart(value: string): string {
  return value.trim().toLowerCase();
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && !!item.trim());
}

function makeRule(raw: Record<string, unknown>, fallbackTimezone = ''): CalibrationRule {
  const station = text(raw.station ?? raw.stationId ?? raw.site ?? raw.siteId);
  const device = text(raw.device ?? raw.deviceId ?? raw.sensor ?? raw.sensorId);
  const parameter = text(
    raw.parameter ?? raw.parameterName ?? raw.metric ?? raw.variable ?? raw.channel,
  );
  const unit = text(raw.unit ?? raw.canonicalUnit ?? raw.targetUnit);
  const accepted = [
    ...stringList(raw.acceptedUnits),
    ...stringList(raw.allowedUnits),
    ...(unit ? [unit] : []),
  ];
  return {
    id: text(raw.id) || `${station}|${device}|${parameter}`,
    station,
    device,
    parameter,
    unit,
    min: numeric(raw.min ?? raw.minimum ?? raw.lowerBound ?? raw.validMin),
    max: numeric(raw.max ?? raw.maximum ?? raw.upperBound ?? raw.validMax),
    scale: numeric(raw.scale ?? raw.multiplier ?? raw.factor) ?? 1,
    offset: numeric(raw.offset ?? raw.bias ?? raw.addend) ?? 0,
    timezone: text(raw.timezone ?? raw.tz) || fallbackTimezone,
    acceptedUnits: [...new Set(accepted.map((item) => item.trim()).filter(Boolean))],
  };
}

function readNested(raw: Record<string, unknown>): {
  rules: CalibrationRule[];
  timezones: Map<string, string>;
  defaultTimezone: string;
} {
  const rules: CalibrationRule[] = [];
  const timezones = new Map<string, string>();
  const defaultTimezone = text(raw.defaultTimezone ?? raw.timezone ?? raw.tz);
  const stations = raw.stations;
  if (!stations || Array.isArray(stations) || typeof stations !== 'object') {
    return { rules, timezones, defaultTimezone };
  }
  for (const [stationName, stationValue] of Object.entries(stations)) {
    if (!stationValue || typeof stationValue !== 'object') continue;
    const station = stationValue as Record<string, unknown>;
    const timezone = text(station.timezone ?? station.tz) || defaultTimezone;
    if (timezone) timezones.set(idPart(stationName), timezone);
    const devices = station.devices;
    if (!devices || typeof devices !== 'object' || Array.isArray(devices)) continue;
    for (const [deviceName, deviceValue] of Object.entries(devices)) {
      if (!deviceValue || typeof deviceValue !== 'object') continue;
      const device = deviceValue as Record<string, unknown>;
      const parameters = device.parameters;
      if (!parameters || typeof parameters !== 'object' || Array.isArray(parameters)) {
        continue;
      }
      for (const [parameterName, parameterValue] of Object.entries(parameters)) {
        if (!parameterValue || typeof parameterValue !== 'object') continue;
        const parameter = parameterValue as Record<string, unknown>;
        rules.push(
          makeRule(
            {
              ...parameter,
              station: stationName,
              device: deviceName,
              parameter: parameterName,
            },
            timezone,
          ),
        );
      }
    }
  }
  return { rules, timezones, defaultTimezone };
}

export interface CalibrationModel {
  info: CalibrationInfo;
  defaultTimezone: string;
  lookup: (station: string, device: string, parameter: string) => CalibrationRule | null;
  timezoneFor: (station: string) => string;
  acceptedUnits: (rule: CalibrationRule) => string[];
  fingerprint: string;
}

export function parseCalibration(rawValue: unknown): CalibrationModel {
  const warnings: string[] = [];
  let raw: Record<string, unknown> = {};
  if (Array.isArray(rawValue)) {
    raw = { rules: rawValue };
  } else if (rawValue && typeof rawValue === 'object') {
    raw = rawValue as Record<string, unknown>;
  } else {
    warnings.push('校准文件不是对象或数组，已忽略。');
  }

  const nested = readNested(raw);
  const flatCandidates = [
    ...(Array.isArray(raw.rules) ? raw.rules : []),
    ...(Array.isArray(raw.calibrations) ? raw.calibrations : []),
    ...(Array.isArray(raw.parameters) ? raw.parameters : []),
    ...(Array.isArray(raw.channels) ? raw.channels : []),
  ];
  const rules = [...nested.rules];
  for (const candidate of flatCandidates) {
    if (!candidate || typeof candidate !== 'object') continue;
    rules.push(makeRule(candidate as Record<string, unknown>, nested.defaultTimezone));
  }
  for (const rule of rules) {
    if (!rule.parameter) warnings.push(`规则 ${rule.id} 缺少 parameter，已跳过。`);
    if (!rule.unit) warnings.push(`规则 ${rule.id} 未声明标准单位。`);
  }

  const exact = new Map<string, CalibrationRule>();
  const byStationParameter = new Map<string, CalibrationRule>();
  const byDeviceParameter = new Map<string, CalibrationRule>();
  const byParameter = new Map<string, CalibrationRule>();
  for (const rule of rules) {
    if (!rule.parameter) continue;
    const parameter = idPart(rule.parameter);
    const station = idPart(rule.station);
    const device = idPart(rule.device);
    const preciseKey = `${station}|${device}|${parameter}`;
    if (!exact.has(preciseKey)) exact.set(preciseKey, rule);
    if (station && !device && !byStationParameter.has(`${station}|${parameter}`)) {
      byStationParameter.set(`${station}|${parameter}`, rule);
    }
    if (device && !station && !byDeviceParameter.has(`${device}|${parameter}`)) {
      byDeviceParameter.set(`${device}|${parameter}`, rule);
    }
    if (!station && !device && !byParameter.has(parameter)) {
      byParameter.set(parameter, rule);
    }
  }

  const timezoneFor = (station: string) =>
    nested.timezones.get(idPart(station)) ||
    nested.defaultTimezone ||
    '';
  const lookup = (station: string, device: string, parameter: string) => {
    const p = idPart(parameter);
    return (
      exact.get(`${idPart(station)}|${idPart(device)}|${p}`) ||
      byStationParameter.get(`${idPart(station)}|${p}`) ||
      byDeviceParameter.get(`${idPart(device)}|${p}`) ||
      byParameter.get(p) ||
      null
    );
  };

  const stationCount = new Set(rules.map((rule) => idPart(rule.station)).filter(Boolean)).size;
  const deviceCount = new Set(rules.map((rule) => idPart(rule.device)).filter(Boolean)).size;
  const parameterCount = new Set(
    rules.map((rule) => idPart(rule.parameter)).filter(Boolean),
  ).size;
  const info: CalibrationInfo = {
    ruleCount: rules.length,
    stationCount,
    deviceCount,
    parameterCount,
    defaultTimezone: nested.defaultTimezone,
    warnings: warnings.slice(0, 12),
  };
  return {
    info,
    defaultTimezone: nested.defaultTimezone,
    lookup,
    timezoneFor,
    acceptedUnits: (rule) =>
      rule.acceptedUnits.length > 0 ? rule.acceptedUnits : [rule.unit].filter(Boolean),
    fingerprint: rules
      .map(
        (rule) =>
          `${rule.id}:${rule.unit}:${rule.min}:${rule.max}:${rule.scale}:${rule.offset}`,
      )
      .join(';'),
  };
}

export function emptyCalibration(): CalibrationModel {
  return parseCalibration({ rules: [] });
}

export interface ReadingAssessment {
  normalized: number | null;
  outOfRange: boolean;
  badUnit: boolean;
}

export function assessReading(
  reading: Reading,
  model: CalibrationModel,
  station: string,
  device: string,
): ReadingAssessment {
  const rule = model.lookup(station, device, reading.parameter);
  if (!rule || reading.value === null) {
    return { normalized: null, outOfRange: false, badUnit: false };
  }
  const badUnit = !!rule.unit && !unitsEqual(rule.unit, reading.unit);
  let normalized = convertValue(reading.value, reading.unit, rule.unit);
  if (normalized === null && unitsEqual(reading.unit, rule.unit)) normalized = reading.value;
  if (normalized === null) {
    return { normalized: null, outOfRange: false, badUnit: true };
  }
  normalized = normalized * rule.scale + rule.offset;
  const outOfRange =
    (rule.min !== null && normalized < rule.min) ||
    (rule.max !== null && normalized > rule.max);
  return { normalized, outOfRange, badUnit };
}

export function assessRecord(
  record: Pick<
    ObservationRecord,
    'station' | 'device' | 'timezoneState' | 'readings'
  >,
  model: CalibrationModel,
): RuleCode[] {
  const flags = new Set<RuleCode>();
  if (record.timezoneState !== 'explicit') flags.add('timezone');

  const parameterUnits = new Map<string, Set<string>>();
  const parameterCounts = new Map<string, number>();
  for (const reading of record.readings) {
    const key = idPart(reading.parameter);
    parameterCounts.set(key, (parameterCounts.get(key) ?? 0) + 1);
    const units = parameterUnits.get(key) ?? new Set<string>();
    units.add(normalizeUnit(reading.unit));
    parameterUnits.set(key, units);
    const assessment = assessReading(reading, model, record.station, record.device);
    if (assessment.badUnit) flags.add('unit');
    if (assessment.outOfRange) flags.add('range');
  }
  for (const count of parameterCounts.values()) {
    if (count > 1) flags.add('duplicate');
  }
  for (const units of parameterUnits.values()) {
    if (units.size > 1) flags.add('unit');
  }
  return [...flags].sort();
}
