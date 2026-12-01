/* Firebase Cloud Messaging worker. The Firebase web config is supplied at registration time. */
const firebaseConfig = Object.fromEntries(new URL(self.location.href).searchParams.entries());

importScripts('https://www.gstatic.com/firebasejs/12.17.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.17.1/firebase-messaging-compat.js');

firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.data?.title || 'Work Tracker reminder';
  const body = payload.data?.body || "It's time to add today's work time.";
  self.registration.showNotification(title, {
    body,
    icon: new URL('logofavicon.png', self.registration.scope).toString(),
    data: { url: self.registration.scope },
    tag: 'daily-work-reminder',
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data?.url || self.registration.scope;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
        await client.navigate(target);
        await client.focus();
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
