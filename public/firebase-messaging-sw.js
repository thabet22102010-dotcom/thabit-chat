/* eslint-disable no-undef */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { notification: { title: 'ثابت شات', body: event.data ? event.data.text() : '' } };
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const callId = data.callId || '';
  const callerName = data.fromName || '';
  const title = notif.title || (callerName ? `${callerName} يتصل بك` : 'ثابت شات');
  const body = notif.body || (callId ? 'اضغط للرد على المكالمة الآن' : 'لديك إشعار جديد في ثابت شات');
  const targetUrl = callId ? `/?call=${encodeURIComponent(callId)}` : '/';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: callId ? `call_${callId}` : 'thabet_chat_notif',
      renotify: true,
      requireInteraction: Boolean(callId),
      data: { url: targetUrl, callId },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};
  const targetUrl = data.url || (data.callId ? `/?call=${encodeURIComponent(data.callId)}` : '/');

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus().then((focusedClient) => {
            if (focusedClient && 'navigate' in focusedClient && targetUrl !== '/') {
              return focusedClient.navigate(targetUrl).catch(() => focusedClient);
            }
            return focusedClient;
          });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
