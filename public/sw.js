const CACHE_NAME = 'onlypadel-static-v2';
const OFFLINE_URL = '/offline.html';
const PRECACHE = [OFFLINE_URL, '/globe_192.png', '/globe_512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // Las agendas, sesiones y páginas del admin nunca se guardan: siempre deben
  // representar el estado actual del servidor.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
    return;
  }

  // Next genera assets con hash, por lo que cache-first es seguro únicamente
  // para esos archivos inmutables y los íconos locales.
  const isImmutableAsset = url.pathname.startsWith('/_next/static/') || PRECACHE.includes(url.pathname);
  if (!isImmutableAsset) return;

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok) {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
      }
      return response;
    }))
  );
});

self.addEventListener('push', (event) => {
  if (!event.data) return;
  let data;
  try {
    data = event.data.json();
  } catch {
    data = { title: 'OnlyPadel Admin', body: event.data.text(), url: '/admin/dashboard' };
  }

  const icon = data.icon || '/globe_192.png';
  const badge = data.badge || '/globe_192.png';

  event.waitUntil(
    self.registration.showNotification(data.title || 'OnlyPadel Admin', {
      body: data.body || '',
      icon,
      badge,
      tag: data.tag || `onlypadel-${Date.now()}`,
      renotify: true,
      vibrate: [200, 100, 200],
      data: { url: data.url || '/admin/dashboard' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = new URL(event.notification.data?.url || '/admin/dashboard', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const exact = clients.find((client) => client.url === targetUrl);
      if (exact && 'focus' in exact) return exact.focus();

      const sameOriginAdmin = clients.find((client) => client.url.startsWith(`${self.location.origin}/admin`));
      if (sameOriginAdmin && 'focus' in sameOriginAdmin) {
        if ('navigate' in sameOriginAdmin) {
          return sameOriginAdmin.navigate(targetUrl).then((c) => (c ? c.focus() : sameOriginAdmin.focus()));
        }
        return sameOriginAdmin.focus();
      }

      return self.clients.openWindow(targetUrl);
    })
  );
});
