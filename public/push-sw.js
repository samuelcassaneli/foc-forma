/* FOC Forma — handlers de Web Push (importado pelo Service Worker gerado pelo Workbox). */
self.addEventListener('push', function (event) {
  var data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : '' };
  }
  var title = data.title || 'FOC Forma';
  var options = {
    body: data.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: data.tag || undefined,
    data: { url: data.url || '/app' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

function safeAppUrl(raw) {
  try {
    var u = new URL(raw || '/app', self.location.origin);
    if (u.origin !== self.location.origin) return '/app';
    if (u.pathname !== '/app' && u.pathname.indexOf('/app/') !== 0) return '/app';
    return u.pathname + u.search + u.hash;
  } catch (e) {
    return '/app';
  }
}

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var target = safeAppUrl(event.notification.data && event.notification.data.url);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var client = list[i];
        if (client.url.indexOf(self.location.origin) === 0 && 'focus' in client) {
          return client.focus().then(function (c) {
            return c && 'navigate' in c ? c.navigate(target) : undefined;
          });
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
