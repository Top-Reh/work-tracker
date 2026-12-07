/* Firebase Cloud Messaging worker. The Firebase web config is supplied at registration time. */
const firebaseConfig = Object.fromEntries(new URL(self.location.href).searchParams.entries());

// Keep this version in step with the "firebase" package in package.json.
importScripts('https://www.gstatic.com/firebasejs/12.17.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.17.1/firebase-messaging-compat.js');

firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

const TAG = 'daily-work-reminder';
const iconUrl = () => new URL('logofavicon.png', self.registration.scope).toString();
const appUrl = (path) => new URL(path || '', self.registration.scope).toString();

/**
 * Shows a reminder. `data` comes from the scheduled Cloud Function: title, body, url,
 * addLabel, and, when the user has a previous entry, quickLabel/quickToken/quickUrl for
 * the one-tap "Same as last" button. Android/desktop Chrome show the buttons; iPhone
 * shows no buttons, and tapping the notification opens today's add screen instead.
 */
function showReminder(data) {
  const actions = [];
  if (data.quickToken && data.quickUrl && data.quickLabel) actions.push({ action: 'quick-log', title: data.quickLabel });
  if (data.addLabel) actions.push({ action: 'add', title: data.addLabel });

  return self.registration.showNotification(data.title || 'Work Tracker reminder', {
    body: data.body || "It's time to add today's work time.",
    icon: iconUrl(),
    tag: TAG,
    renotify: true,
    actions,
    data: {
      url: appUrl(data.url),
      quickToken: data.quickToken || null,
      quickUrl: data.quickUrl || null,
    },
  });
}

messaging.onBackgroundMessage((payload) => showReminder(payload.data || {}));

// While the app is open, the page receives the push and hands it here so it looks the same.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'show-reminder') event.waitUntil(showReminder(event.data.data || {}));
});

async function openApp(target) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of windows) {
    if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
      await client.focus();
      await client.navigate(target);
      return;
    }
  }
  await self.clients.openWindow(target);
}

/** Saves the same hours as last time without opening the app, then confirms with a new notification. */
async function quickLog(data) {
  try {
    const response = await fetch(data.quickUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: data.quickToken }),
    });
    const result = await response.json();
    if (result.status === 'saved' || result.status === 'exists') {
      await self.registration.showNotification(result.title, {
        body: result.body,
        icon: iconUrl(),
        tag: TAG,
        data: { url: appUrl() },
      });
      return;
    }
  } catch {
    // Network problem: fall through and let the user add the time in the app.
  }
  await openApp(data.url);
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  if (event.action === 'quick-log' && data.quickToken && data.quickUrl) {
    event.waitUntil(quickLog(data));
    return;
  }
  event.waitUntil(openApp(data.url || self.registration.scope));
});
