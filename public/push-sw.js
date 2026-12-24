function readNitxPushPayload(event) {
  if (!event.data) return {};
  const text = event.data.text();
  try {
    const payload = JSON.parse(text);
    return payload && typeof payload === 'object' ? payload : {};
  } catch {
    return { body: text };
  }
}

self.addEventListener('push', (event) => {
  const payload = readNitxPushPayload(event);
  const notificationId = payload.notification_id ?? payload.notificationId;
  const title =
    typeof payload.title === 'string' && payload.title.trim()
      ? payload.title
      : 'Neue Mitteilung auf nit-x';
  const options = {
    body:
      typeof payload.body === 'string' && payload.body.trim()
        ? payload.body
        : 'Öffne nit-x, um die neue Mitteilung zu lesen.',
    icon: typeof payload.icon === 'string' ? payload.icon : '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: notificationId === undefined ? `nitx-${Date.now()}` : String(notificationId),
    data: { url: '/?view=notifications' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = new URL('/?view=notifications', self.location.origin).href;
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        const client =
          clientList.find((candidate) => candidate.focused) ||
          clientList.find((candidate) => candidate.visibilityState === 'visible') ||
          clientList[0];
        if (client && typeof client.navigate === 'function') {
          return client
            .navigate(targetUrl)
            .then((navigatedClient) => (navigatedClient || client).focus())
            .catch(() => self.clients.openWindow(targetUrl));
        }
        return self.clients.openWindow(targetUrl);
      }),
  );
});
