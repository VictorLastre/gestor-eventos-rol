// Service Worker para PWA / Google Play (TWA) + Notificaciones Push + Pantalla Offline limpia
const OFFLINE_CACHE = 'rollapampa-offline-v2';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(OFFLINE_CACHE).then((cache) => cache.add(OFFLINE_URL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== OFFLINE_CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Network-first: nunca atrapa versiones viejas; solo muestra offline.html si no hay internet en una navegación
self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(OFFLINE_URL))
    );
  }
});

// Recibir notificaciones Push en segundo plano (incluso con la app cerrada)
self.addEventListener('push', (event) => {
  let data = {
    title: 'Rol La Pampa',
    body: 'Tienes una nueva notificación del Gremio.',
    url: '/',
    icon: '/icon-192.png',
    badge: '/icon-192.png'
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      data = { ...data, ...parsed };
    } catch {
      data.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.icon || '/icon-192.png',
      badge: data.badge || '/icon-192.png',
      vibrate: [150, 75, 150],
      data: { url: data.url || '/' }
    })
  );
});

// Abrir o enfocar la app al tocar la notificación (compatible con Android TWA, Chrome y escritorio)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification.data?.url || '/';
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    (async () => {
      try {
        const clientList = await self.clients.matchAll({
          type: 'window',
          includeUncontrolled: true
        });

        // Priorizar una ventana del mismo origen ya visible; si no, cualquiera del origen
        const visibleClient = clientList.find(
          (c) => c.url && c.url.startsWith(self.location.origin) && c.visibilityState === 'visible'
        );
        const anyOriginClient = clientList.find(
          (c) => c.url && c.url.startsWith(self.location.origin)
        );
        const chosen = visibleClient || anyOriginClient;

        if (chosen) {
          try {
            if (rawUrl !== '/' && chosen.url !== targetUrl && 'navigate' in chosen) {
              await chosen.navigate(targetUrl);
            }
            if ('focus' in chosen) {
              await chosen.focus();
              return;
            }
          } catch {
            // En Android TWA un cliente suspendido puede rechazar focus(); caemos a openWindow
          }
        }
      } catch {
        // Ignoramos error de matchAll y abrimos ventana nueva
      }

      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })()
  );
});
