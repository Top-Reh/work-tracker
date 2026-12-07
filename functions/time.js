/**
 * Time-zone helpers for reminders. Built on Intl only (no date library), and they
 * handle daylight-saving changes, because each user's reminder time is a local
 * wall-clock time in that user's own IANA time zone.
 */

/** Returns { date: 'YYYY-MM-DD', time: 'HH:MM' } for an instant, as seen in a time zone. */
export function getLocalParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
    second: Number(values.second),
  };
}

/** How far ahead of UTC (in ms) a time zone's wall clock is at a given instant. */
function zoneOffsetMs(utcMs, timeZone) {
  const local = getLocalParts(new Date(utcMs), timeZone);
  const [year, month, day] = local.date.split('-').map(Number);
  const [hour, minute] = local.time.split(':').map(Number);
  const wallClockAsUtc = Date.UTC(year, month - 1, day, hour, minute, local.second);
  return wallClockAsUtc - Math.floor(utcMs / 1000) * 1000;
}

/** The UTC instant (ms) when the wall clock in `timeZone` reads `dateKey` + `time`. */
export function zonedTimeToUtc(dateKey, time, timeZone) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const wallClockAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  const firstGuess = wallClockAsUtc - zoneOffsetMs(wallClockAsUtc, timeZone);
  // Re-check the offset at the guessed instant, in case a DST change falls between the two.
  return wallClockAsUtc - zoneOffsetMs(firstGuess, timeZone);
}

/** Pure calendar arithmetic on 'YYYY-MM-DD' keys (UTC is used only as a neutral calendar). */
export function addDaysToDateKey(dateKey, days) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** The next instant strictly after `after` when the local time in `timeZone` is `time` ("HH:MM"). */
export function nextReminderTime(time, timeZone, after) {
  const today = getLocalParts(after, timeZone).date;
  for (let offset = 0; offset <= 2; offset += 1) {
    const candidate = zonedTimeToUtc(addDaysToDateKey(today, offset), time, timeZone);
    if (candidate > after.getTime()) return new Date(candidate);
  }
  throw new Error(`Could not compute next reminder time for ${time} in ${timeZone}`);
}
