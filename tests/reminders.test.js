import test from 'node:test';
import assert from 'node:assert/strict';
import { addDaysToDateKey, getLocalParts, nextReminderTime, zonedTimeToUtc } from '../functions/time.js';
import { firstName, quickLogMessage, reminderMessage } from '../functions/messages.js';

test('local wall-clock time converts to the right UTC instant', () => {
  // Seoul is UTC+9 all year.
  assert.equal(new Date(zonedTimeToUtc('2026-12-08', '20:00', 'Asia/Seoul')).toISOString(), '2026-12-08T11:00:00.000Z');
  // New York: winter UTC-5, summer UTC-4.
  assert.equal(new Date(zonedTimeToUtc('2026-01-15', '20:00', 'America/New_York')).toISOString(), '2026-01-16T01:00:00.000Z');
  assert.equal(new Date(zonedTimeToUtc('2026-07-15', '20:00', 'America/New_York')).toISOString(), '2026-07-16T00:00:00.000Z');
});

test('next reminder is later today, or tomorrow once today has passed', () => {
  const before = new Date('2026-12-08T10:00:00Z'); // 19:00 in Seoul
  assert.equal(nextReminderTime('20:00', 'Asia/Seoul', before).toISOString(), '2026-12-08T11:00:00.000Z');
  const after = new Date('2026-12-08T11:00:00Z'); // exactly 20:00 in Seoul, so it is now due: next is tomorrow
  assert.equal(nextReminderTime('20:00', 'Asia/Seoul', after).toISOString(), '2026-12-09T11:00:00.000Z');
});

test('next reminder stays at the same local time across a DST change', () => {
  // US clocks spring forward on 2026-03-08.
  const next = nextReminderTime('20:00', 'America/New_York', new Date('2026-03-08T02:00:00Z'));
  assert.equal(getLocalParts(next, 'America/New_York').time, '20:00');
  assert.equal(getLocalParts(next, 'America/New_York').date, '2026-03-08');
});

test('calendar day arithmetic crosses month and year ends', () => {
  assert.equal(addDaysToDateKey('2026-12-31', 1), '2027-01-01');
  assert.equal(addDaysToDateKey('2026-03-01', -1), '2026-02-28');
});

test('reminder text is localized, uses the streak, and offers "Same as last"', () => {
  const en = reminderMessage('en', { name: 'Top', streak: 4, dateKey: '2026-12-08', usual: { hours: 8, minutes: 30 } });
  assert.equal(en.title, '🔥 4-day streak, Top!');
  assert.equal(en.quickLabel, '✅ Same as last: 8h 30m');

  const my = reminderMessage('my', { name: '', streak: 0, dateKey: '2026-12-08', usual: null });
  assert.equal(my.addLabel, '✏️ အချိန်ထည့်ရန်');
  assert.equal(my.quickLabel, null);
  assert.ok(my.title.length > 0 && my.body.length > 0);

  // Unknown languages fall back to English.
  assert.equal(reminderMessage('xx', { name: '', streak: 0, dateKey: '2026-12-08' }).addLabel, '✏️ Enter hours');
});

test('quick-log confirmation text', () => {
  assert.deepEqual(quickLogMessage('en', { status: 'saved', hours: 8, minutes: 0 }), { title: 'Saved! 🎉', body: '8h added for today. Great work!' });
  assert.equal(quickLogMessage('en', { status: 'exists' }).title, 'Already logged ✅');
});

test('first name for notifications', () => {
  assert.equal(firstName('  Top Reh '), 'Top');
  assert.equal(firstName(undefined), '');
});
