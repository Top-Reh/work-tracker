import { randomBytes } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { calculateRecord, calculateMonthlySummary } from './shared/salaryCalculations.js';
import { firstName, quickLogMessage, reminderMessage } from './messages.js';
import { addDaysToDateKey, getLocalParts, nextReminderTime } from './time.js';

initializeApp();

const db = getFirestore();
const messaging = getMessaging();

const REGION = 'asia-northeast3';
/** If a reminder is this overdue (e.g. after an outage), skip it instead of sending it late. */
const LATE_LIMIT_MS = 60 * 60 * 1000;
/** How long the "Same as last" button in a notification keeps working. */
const QUICK_TOKEN_TTL_MS = 36 * 60 * 60 * 1000;
const STREAK_LOOKBACK_DAYS = 30;
/** Same fallbacks as the app's Dashboard when neither a month override nor a profile rate exists. */
const FALLBACK_HOURLY_RATE = 10000;
const FALLBACK_TAX_RATE = 3.3;

function quickLogUrl() {
  return `https://${REGION}-${process.env.GCLOUD_PROJECT}.cloudfunctions.net/quickLogWork`;
}

/** Counts consecutive logged days ending the day before `dateKey`. `dates` must be sorted newest first. */
function countStreak(dates, dateKey) {
  let streak = 0;
  let expected = addDaysToDateKey(dateKey, -1);
  for (const date of dates) {
    if (date !== expected) break;
    streak += 1;
    expected = addDaysToDateKey(expected, -1);
  }
  return streak;
}

/** The duration of the most recent time entry, offered as the one-tap "Same as last" choice. */
function lastEntryOf(recentDocs) {
  for (const recordDoc of recentDocs) {
    const entries = recordDoc.get('entries');
    const last = Array.isArray(entries) ? entries[entries.length - 1] : null;
    if (last && Number.isFinite(last.hours) && Number.isFinite(last.minutes) && last.hours * 60 + last.minutes > 0) {
      return { hours: last.hours, minutes: last.minutes, startTime: last.startTime ?? null, endTime: last.endTime ?? null };
    }
  }
  return null;
}

async function sendReminder(userRef, settings, localDate, now) {
  const [dayRecord, profileSnap, tokenSnapshot, recentSnapshot] = await Promise.all([
    userRef.collection('workRecords').doc(localDate).get(),
    userRef.get(),
    userRef.collection('pushTokens').get(),
    userRef.collection('workRecords')
      .where('date', '<', localDate)
      .orderBy('date', 'desc')
      .limit(STREAK_LOOKBACK_DAYS)
      .get(),
  ]);
  if (dayRecord.exists) return false;

  const installations = tokenSnapshot.docs
    .map((tokenDoc) => ({ ref: tokenDoc.ref, fid: tokenDoc.get('fid') }))
    .filter(({ fid }) => typeof fid === 'string' && fid.length > 0);
  if (!installations.length) return false;

  const language = settings.language === 'my' ? 'my' : 'en';
  const usual = lastEntryOf(recentSnapshot.docs);
  const message = reminderMessage(language, {
    name: firstName(profileSnap.get('name')),
    streak: countStreak(recentSnapshot.docs.map((d) => d.get('date')), localDate),
    dateKey: localDate,
    usual,
  });

  // FCM data values must all be strings.
  const data = {
    title: message.title,
    body: message.body,
    url: `#/?add=${localDate}`,
    addLabel: message.addLabel,
  };

  if (usual) {
    const token = randomBytes(24).toString('base64url');
    await db.collection('quickLogTokens').doc(token).set({
      uid: userRef.id,
      date: localDate,
      language,
      ...usual,
      expiresAt: Timestamp.fromMillis(now.getTime() + QUICK_TOKEN_TTL_MS),
    });
    Object.assign(data, { quickLabel: message.quickLabel, quickToken: token, quickUrl: quickLogUrl() });
  }

  let sent = false;
  for (let start = 0; start < installations.length; start += 500) {
    const batch = installations.slice(start, start + 500);
    const response = await messaging.sendEachForMulticast({
      fids: batch.map(({ fid }) => fid),
      data,
      webpush: { headers: { TTL: '86400', Urgency: 'high' } },
    });

    sent ||= response.successCount > 0;
    await Promise.all(response.responses.map((result, index) => (
      !result.success && result.error?.code === 'messaging/installation-id-not-registered'
        ? batch[index].ref.delete()
        : null
    )));
  }
  return sent;
}

async function processReminder(settingsDoc, now) {
  const settings = settingsDoc.data();
  const userRef = settingsDoc.ref.parent.parent;
  if (!userRef) return;

  if (!settings.enabled || !settings.time || !settings.timeZone) {
    await settingsDoc.ref.update({ nextSendAt: FieldValue.delete() });
    return;
  }

  let next;
  try {
    next = nextReminderTime(settings.time, settings.timeZone, now);
  } catch {
    logger.warn('Skipping reminder with invalid time zone', { path: settingsDoc.ref.path });
    await settingsDoc.ref.update({ nextSendAt: FieldValue.delete() });
    return;
  }

  const scheduledAt = settings.nextSendAt.toDate();
  const localDate = getLocalParts(scheduledAt, settings.timeZone).date;
  const update = { nextSendAt: Timestamp.fromDate(next) };

  const tooLate = now.getTime() - scheduledAt.getTime() > LATE_LIMIT_MS;
  if (!tooLate && settings.lastSentLocalDate !== localDate) {
    if (await sendReminder(userRef, settings, localDate, now)) update.lastSentLocalDate = localDate;
  }
  await settingsDoc.ref.update(update);
}

async function deleteExpiredQuickTokens(now) {
  const expired = await db.collection('quickLogTokens')
    .where('expiresAt', '<', Timestamp.fromDate(now))
    .limit(400)
    .get();
  if (expired.empty) return;
  const batch = db.batch();
  expired.docs.forEach((tokenDoc) => batch.delete(tokenDoc.ref));
  await batch.commit();
}

/**
 * Runs every 5 minutes. Each reminder document carries `nextSendAt` (the next UTC
 * instant it is due), so a run reads only the reminders that are due right now,
 * not every user's settings.
 */
export const sendDailyWorkReminders = onSchedule({
  schedule: 'every 5 minutes',
  timeZone: 'Etc/UTC',
  region: REGION,
  maxInstances: 1,
}, async () => {
  const now = new Date();
  const due = await db.collectionGroup('reminderSettings')
    .where('nextSendAt', '<=', Timestamp.fromDate(now))
    .get();

  for (const settingsDoc of due.docs) {
    try {
      await processReminder(settingsDoc, now);
    } catch (error) {
      logger.error('Could not send daily work reminder', {
        path: settingsDoc.ref.path,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  try {
    await deleteExpiredQuickTokens(now);
  } catch (error) {
    logger.warn('Could not clean up expired quick-log tokens', { error: String(error) });
  }
});

/**
 * Called by the service worker when the user taps "Same as last" on a reminder.
 * Authorization is the single-use random token that came inside that notification:
 * it is valid for one user, one date, and 36 hours.
 */
export const quickLogWork = onRequest({
  region: REGION,
  cors: true,
  invoker: 'public',
  maxInstances: 5,
}, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ status: 'error' });
    return;
  }
  const token = typeof req.body?.token === 'string' ? req.body.token : '';
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) {
    res.status(400).json({ status: 'invalid', ...quickLogMessage('en', { status: 'invalid' }) });
    return;
  }

  try {
    const tokenRef = db.collection('quickLogTokens').doc(token);
    const result = await db.runTransaction(async (tx) => {
      const tokenSnap = await tx.get(tokenRef);
      if (!tokenSnap.exists) return { status: 'invalid', language: 'en' };
      const grant = tokenSnap.data();
      if (grant.expiresAt.toMillis() < Date.now()) {
        tx.delete(tokenRef);
        return { status: 'expired', language: grant.language };
      }

      const userRef = db.collection('users').doc(grant.uid);
      const dayRef = userRef.collection('workRecords').doc(grant.date);
      const monthRef = userRef.collection('monthSettings').doc(grant.date.slice(0, 7));
      const [daySnap, profileSnap, monthSnap] = await Promise.all([tx.get(dayRef), tx.get(userRef), tx.get(monthRef)]);
      tx.delete(tokenRef);
      if (daySnap.exists) return { status: 'exists', language: grant.language };

      // Same rate precedence as the app: month override, then profile default, then fallback.
      const hourlyRate = monthSnap.get('hourlyRate') ?? profileSnap.get('hourlyRate') ?? FALLBACK_HOURLY_RATE;
      const taxRate = monthSnap.get('taxRate') ?? profileSnap.get('taxRate') ?? FALLBACK_TAX_RATE;
      const calc = calculateRecord(grant.hours, grant.minutes, hourlyRate, taxRate);
      const entry = {
        id: `${Date.now().toString(36)}${randomBytes(3).toString('hex')}`,
        hours: grant.hours,
        minutes: grant.minutes,
        totalHours: calc.totalHours,
        hourlyRate,
        grossSalary: calc.grossSalary,
        taxRate,
        taxAmount: calc.taxAmount,
        netSalary: calc.netSalary,
        note: '',
        startTime: grant.startTime ?? null,
        endTime: grant.endTime ?? null,
      };
      const totals = calculateMonthlySummary([entry]);
      tx.set(dayRef, {
        date: grant.date,
        entries: [entry],
        totalHours: totals.totalHours,
        grossSalary: totals.grossSalary,
        taxAmount: totals.taxAmount,
        netSalary: totals.netSalary,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { status: 'saved', language: grant.language, hours: grant.hours, minutes: grant.minutes };
    });

    res.json({ status: result.status, ...quickLogMessage(result.language, result) });
  } catch (error) {
    logger.error('Quick log failed', { error: error instanceof Error ? error.message : String(error) });
    res.status(500).json({ status: 'error', ...quickLogMessage('en', { status: 'error' }) });
  }
});
