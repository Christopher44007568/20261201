import { describe, expect, it } from 'vitest';
import type { ObservationRecord } from '../types';
import { assessRecord, convertValue, parseCalibration } from './calibration';

const model = parseCalibration({
  defaultTimezone: 'Asia/Shanghai',
  rules: [
    {
      station: 'ST-01',
      device: 'TH-01',
      parameter: 'temperature',
      unit: '°C',
      min: -40,
      max: 60,
      acceptedUnits: ['°C', '°F'],
    },
  ],
});

function record(reading: {
  parameter: string;
  value: number;
  unit: string;
}): ObservationRecord {
  return {
    id: 1,
    station: 'ST-01',
    device: 'TH-01',
    timestamp: '2026-01-01T00:00:00',
    timezone: 'Asia/Shanghai',
    timezoneState: 'inferred',
    sourceStartRow: 2,
    readings: [
      {
        id: 1,
        rawValue: String(reading.value),
        sourceRow: 2,
        ruleId: 'temperature',
        ...reading,
      },
    ],
    flags: [],
  };
}

describe('calibration rules', () => {
  it('converts compatible units reversibly', () => {
    const celsius = convertValue(68, '°F', '°C');
    expect(celsius).toBeCloseTo(20);
    expect(convertValue(celsius!, '°C', '°F')).toBeCloseTo(68);
  });

  it('marks inferred timezone, non-canonical units, and range violations', () => {
    expect(assessRecord(record({ parameter: 'temperature', value: 190, unit: '°F' }), model)).toEqual(
      ['range', 'timezone', 'unit'],
    );
    expect(assessRecord(record({ parameter: 'temperature', value: 20, unit: '°C' }), model)).toEqual(
      ['timezone'],
    );
  });
});
