import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  calculateDurationFromTimes,
  calculateMonthlySummary,
  calculateRecord,
  formatHoursMinutes,
  toTotalHours,
} from '../src/utils/salaryCalculations.js';
import { SHARED_HEADER, sourceUrl, targetUrl } from '../scripts/sync-functions-shared.mjs';

test('duration from start/end times, including overnight shifts', () => {
  assert.deepEqual(calculateDurationFromTimes('09:00', '17:30'), { hours: 8, minutes: 30 });
  assert.deepEqual(calculateDurationFromTimes('22:00', '06:00'), { hours: 8, minutes: 0 });
  assert.deepEqual(calculateDurationFromTimes('', '06:00'), { hours: 0, minutes: 0 });
});

test('total hours are rounded to 2 decimals', () => {
  assert.equal(toTotalHours(8, 30), 8.5);
  assert.equal(toTotalHours(1, 20), 1.33);
});

test('gross, tax and net for one entry', () => {
  assert.deepEqual(calculateRecord(8, 30, 10000, 3.3), {
    totalHours: 8.5,
    grossSalary: 85000,
    taxAmount: 2805,
    netSalary: 82195,
  });
  assert.deepEqual(calculateRecord(0, 0, 10000, 3.3), { totalHours: 0, grossSalary: 0, taxAmount: 0, netSalary: 0 });
});

test('monthly summary adds entries up', () => {
  const a = calculateRecord(8, 0, 10000, 10);
  const b = calculateRecord(4, 30, 10000, 10);
  assert.deepEqual(calculateMonthlySummary([a, b]), {
    totalHours: 12.5,
    grossSalary: 125000,
    taxAmount: 12500,
    netSalary: 112500,
    recordCount: 2,
  });
});

test('hours format', () => {
  assert.equal(formatHoursMinutes(8), '8h');
  assert.equal(formatHoursMinutes(0.5), '30m');
  assert.equal(formatHoursMinutes(8.5), '8h 30m');
});

test('Cloud Functions use the same salary math as the app', async () => {
  const [source, copy] = await Promise.all([readFile(sourceUrl, 'utf8'), readFile(targetUrl, 'utf8')]);
  assert.equal(copy, SHARED_HEADER + source, 'functions/shared/salaryCalculations.js is stale: run `npm run sync:functions`');
});
