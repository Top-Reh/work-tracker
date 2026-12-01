import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getMessaging, isSupported, onRegistered, register } from 'firebase/messaging';
import { app, db, firebaseConfig } from '@/services/firebase';

const settingsRef = (uid) => doc(db, 'users', uid, 'reminderSettings', 'daily');

function getReminderTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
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

export async function enableWorkReminder(uid, time) {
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
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

export async function disableWorkReminder(uid) {
  await setDoc(settingsRef(uid), {
    enabled: false,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}
