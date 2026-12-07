import { deleteField, doc, getDoc, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { getMessaging, isSupported, onRegistered, register } from 'firebase/messaging';
import { app, db, firebaseConfig } from '@/services/firebase';

const settingsRef = (uid) => doc(db, 'users', uid, 'reminderSettings', 'daily');

function getReminderTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

/**
 * The next moment the device's clock reads `time` ("HH:MM"). The scheduled function
 * only reads reminders whose nextSendAt has passed, then moves it to the next day itself.
 */
function nextSendAt(time) {
  const [hours, minutes] = time.split(':').map(Number);
  const next = new Date();
  next.setHours(hours, minutes, 0, 0);
  if (next.getTime() <= Date.now()) next.setDate(next.getDate() + 1);
  return Timestamp.fromDate(next);
}

async function getMessagingRegistration() {
  if (!('serviceWorker' in navigator) || !('Notification' in window) || !(await isSupported())) {
    throw new Error('Push notifications are not supported by this browser.');
  }

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  if (!vapidKey) throw new Error('Add the Firebase Web Push certificate key to VITE_FIREBASE_VAPID_KEY.');

  const config = new URLSearchParams(Object.entries(firebaseConfig).filter(([, value]) => value));
  const workerUrl = new URL(`${import.meta.env.BASE_URL}firebase-messaging-sw.js`, window.location.origin);
  for (const [key, value] of config) workerUrl.searchParams.set(key, value);
  const registration = await navigator.serviceWorker.register(workerUrl, { scope: import.meta.env.BASE_URL });
  const messaging = getMessaging(app);
  return { registration, messaging, vapidKey };
}

function registerInstallation(messaging, vapidKey, serviceWorkerRegistration) {
  return new Promise((resolve, reject) => {
    let unsubscribe = () => {};
    let settled = false;
    const timeout = setTimeout(() => finish(new Error('Could not register this device for notifications.')), 20000);
    function finish(error, fid) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      unsubscribe();
      if (error) reject(error);
      else resolve(fid);
    }

    unsubscribe = onRegistered(messaging, (fid) => finish(null, fid));
    register(messaging, { vapidKey, serviceWorkerRegistration }).catch((error) => finish(error));
  });
}

export async function loadWorkReminder(uid) {
  const snapshot = await getDoc(settingsRef(uid));
  return snapshot.exists() ? snapshot.data() : { enabled: false, time: '20:00' };
}

export async function enableWorkReminder(uid, time, language) {
  if (Number(time.split(':')[1]) % 5 !== 0) {
    throw new Error('Choose a reminder time in five-minute increments.');
  }
  if (!('Notification' in window)) throw new Error('Push notifications are not supported by this browser.');
  const permission = Notification.permission === 'granted'
    ? 'granted'
    : await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Allow notifications in your browser to enable reminders.');

  const { registration, messaging, vapidKey } = await getMessagingRegistration();
  const fid = await registerInstallation(messaging, vapidKey, registration);

  await setDoc(doc(db, 'users', uid, 'pushTokens', fid), {
    fid,
    updatedAt: serverTimestamp(),
  });
  await setDoc(settingsRef(uid), {
    enabled: true,
    time,
    timeZone: getReminderTimeZone(),
    language,
    nextSendAt: nextSendAt(time),
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

/**
 * Keeps an enabled reminder in step with the app: its language (so notifications use the
 * user's language), its time zone (if the user travels), and nextSendAt (reminders saved
 * before nextSendAt existed have none, and the scheduler would never find them).
 */
export async function syncWorkReminder(uid, language) {
  const snapshot = await getDoc(settingsRef(uid));
  const reminder = snapshot.data();
  if (!reminder?.enabled || !reminder.time) return;
  const timeZone = getReminderTimeZone();
  if (reminder.nextSendAt && reminder.language === language && reminder.timeZone === timeZone) return;
  await setDoc(settingsRef(uid), {
    language,
    timeZone,
    nextSendAt: nextSendAt(reminder.time),
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

export async function disableWorkReminder(uid) {
  await setDoc(settingsRef(uid), {
    enabled: false,
    nextSendAt: deleteField(),
    updatedAt: serverTimestamp(),
  }, { merge: true });
}
