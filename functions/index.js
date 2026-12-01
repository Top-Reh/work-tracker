import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';

initializeApp();

const db = getFirestore();
const messaging = getMessaging();

function getLocalDateTime(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
  };
}

async function sendReminderForUser(settingsDoc, now) {
  const settings = settingsDoc.data();
  const userRef = settingsDoc.ref.parent.parent;
  if (!userRef || !settings.enabled || !settings.time || !settings.timeZone) return;

  let local;
  try {
    local = getLocalDateTime(now, settings.timeZone);
  } catch {
    logger.warn('Skipping reminder with invalid time zone', { path: settingsDoc.ref.path });
    return;
  }

  if (local.time !== settings.time || settings.lastSentLocalDate === local.date) return;

  const dayRecord = await userRef.collection('workRecords').doc(local.date).get();
  if (dayRecord.exists) {
    await settingsDoc.ref.update({ lastSentLocalDate: local.date });
    return;
  }

  const tokenSnapshot = await userRef.collection('pushTokens').get();
  const installations = tokenSnapshot.docs.map((tokenDoc) => ({ ref: tokenDoc.ref, fid: tokenDoc.get('fid') }))
    .filter(({ fid }) => typeof fid === 'string' && fid.length > 0);
  if (!installations.length) return;

  let sent = false;
  for (let start = 0; start < installations.length; start += 500) {
    const batch = installations.slice(start, start + 500);
    const response = await messaging.sendEachForMulticast({
      fids: batch.map(({ fid }) => fid),
      data: {
        title: 'Work Tracker reminder',
        body: "It's time to add today's work time.",
      },
      webpush: { headers: { TTL: '86400' } },
    });

    sent ||= response.successCount > 0;
    const expiredTokenDeletes = [];
    response.responses.forEach((result, index) => {
      if (!result.success && [
        'messaging/installation-id-not-registered',
      ].includes(result.error?.code)) {
        expiredTokenDeletes.push(batch[index].ref.delete());
      }
    });
    await Promise.all(expiredTokenDeletes);
  }

  if (sent) await settingsDoc.ref.update({ lastSentLocalDate: local.date });
}

export const sendDailyWorkReminders = onSchedule({
  schedule: 'every 5 minutes',
  timeZone: 'Etc/UTC',
  region: 'asia-northeast3',
  maxInstances: 1,
}, async () => {
  const activeSettings = await db.collectionGroup('reminderSettings')
    .where('enabled', '==', true)
    .get();
  const now = new Date();

  for (const settingsDoc of activeSettings.docs) {
    try {
      await sendReminderForUser(settingsDoc, now);
    } catch (error) {
      logger.error('Could not send daily work reminder', {
        path: settingsDoc.ref.path,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
});
