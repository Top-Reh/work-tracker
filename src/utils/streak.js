import { fromDateKey, toDateKey } from './dateUtils.js';

function previousDateKey(dateKey) {
  const date = fromDateKey(dateKey);
  date.setDate(date.getDate() - 1);
  return toDateKey(date);
}

/**
 * Consecutive logged days ending today, or ending yesterday if today isn't logged yet
 * (so the streak doesn't look broken before the user has had a chance to log today).
 */
export function computeStreak(dateKeys, today) {
  const logged = new Set(dateKeys);
  let cursor = logged.has(today) ? today : previousDateKey(today);
  let streak = 0;
  while (logged.has(cursor)) {
    streak += 1;
    cursor = previousDateKey(cursor);
  }
  return streak;
}

/**
 * The most recent time entry with a duration, used for the one-tap "Same as last" button.
 * `records` may be in any order. Returns { hours, minutes, startTime, endTime } or null.
 */
export function lastEntry(records) {
  const sorted = [...records].sort((a, b) => b.date.localeCompare(a.date));
  for (const record of sorted) {
    const entries = record.entries ?? [];
    const last = entries[entries.length - 1];
    if (last && last.hours * 60 + last.minutes > 0) {
      return { hours: last.hours, minutes: last.minutes, startTime: last.startTime ?? null, endTime: last.endTime ?? null };
    }
  }
  return null;
}

/** Calendar heat-map shade (0 = nothing logged … 4 = a full day or more). */
export function heatLevel(totalHours) {
  if (!totalHours) return 0;
  if (totalHours < 4) return 1;
  if (totalHours < 6) return 2;
  if (totalHours < 8) return 3;
  return 4;
}
