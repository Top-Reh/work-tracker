import test from 'node:test';
import assert from 'node:assert/strict';
import { computeStreak, heatLevel, lastEntry } from '../src/utils/streak.js';

test('streak counts back from today when today is logged', () => {
  assert.equal(computeStreak(['2026-12-08', '2026-12-07', '2026-12-06'], '2026-12-08'), 3);
});

test('streak counts back from yesterday when today is not logged yet', () => {
  assert.equal(computeStreak(['2026-12-07', '2026-12-06', '2026-12-04'], '2026-12-08'), 2);
});

test('streak is 0 after a missed day, and crosses month/year ends', () => {
  assert.equal(computeStreak(['2026-12-05'], '2026-12-08'), 0);
  assert.equal(computeStreak(['2027-01-01', '2026-12-31', '2026-12-30'], '2027-01-01'), 3);
});

test('"Same as last" uses the newest entry of the newest day', () => {
  const records = [
    { date: '2026-12-05', entries: [{ hours: 4, minutes: 0 }] },
    { date: '2026-12-07', entries: [{ hours: 2, minutes: 0 }, { hours: 6, minutes: 30, startTime: '09:00', endTime: '15:30' }] },
  ];
  assert.deepEqual(lastEntry(records), { hours: 6, minutes: 30, startTime: '09:00', endTime: '15:30' });
  assert.equal(lastEntry([]), null);
});

test('heat-map shade grows with hours', () => {
  assert.deepEqual([0, 2, 4.5, 7, 8, 12].map(heatLevel), [0, 1, 2, 3, 4, 4]);
});
