const sharedCacheName = 'goNotes-shared-data';
let delivery = Promise.resolve();

const getSharedUrl = (id) =>
  new URL(`/shared-data/${encodeURIComponent(id)}`, self.location.origin);

const offlineShell = self.goNotesOfflineShell;
const shellCachePrefix = 'goNotes-shell-';
const shellCacheName = shellCachePrefix + offlineShell?.version;

if (offlineShell) {
  self.addEventListener('install', (event) => {
    event.waitUntil(
      (async () => {
        const cache = await self.caches.open(shellCacheName);
        await cache.addAll(offlineShell.urls.map((url) => new Request(url, {cache: 'reload'})));
        await self.skipWaiting();
      })(),
    );
  });

  self.addEventListener('activate', (event) => {
    event.waitUntil(
      (async () => {
        const keys = await self.caches.keys();
        await Promise.all(
          keys
            .filter((key) => key.startsWith(shellCachePrefix) && key !== shellCacheName)
            .map((key) => self.caches.delete(key)),
        );
        await self.clients.claim();
      })(),
    );
  });
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (offlineShell && event.request.method === 'GET' && url.origin === self.location.origin) {
    if (event.request.mode === 'navigate' && url.pathname === '/') {
      event.respondWith(
        fetch(event.request)
          .then(async (response) => {
            if (![502, 503, 504].includes(response.status)) return response;
            const cache = await self.caches.open(shellCacheName);
            return (await cache.match('/')) ?? response;
          })
          .catch(async () => {
            const cache = await self.caches.open(shellCacheName);
            return (await cache.match('/')) ?? Response.error();
          }),
      );
      return;
    }
    if (offlineShell.urls.includes(url.pathname) && url.pathname !== '/') {
      event.respondWith(
        self.caches.open(shellCacheName).then(async (cache) => {
          return (await cache.match(event.request)) ?? fetch(event.request);
        }),
      );
      return;
    }
  }

  if (event.request.method === 'POST' && url.pathname === '/share') {
    event.respondWith(
      (async () => {
        const formData = await event.request.formData();

        const id = self.crypto.randomUUID();
        const cache = await self.caches.open(sharedCacheName);
        // Keep the payload across worker termination and slow application startup.
        await cache.put(getSharedUrl(id), new Response(formData));

        const redirectUrl = new URL('/', self.location.origin);
        redirectUrl.searchParams.set('shared', id);
        return Response.redirect(redirectUrl, 303);
      })(),
    );
  }
});

self.addEventListener('message', (event) => {
  if (event.data?.action !== 'GET_SHARED_DATA' || !event.source) return;

  // Older UI versions send only the action; their redirect URL still identifies the share.
  const id = event.data.shareId || new URL(event.source.url).searchParams.get('shared');
  if (!id) return;

  delivery = delivery
    .catch(() => {})
    .then(async () => {
      const cache = await self.caches.open(sharedCacheName);
      const sharedUrl = getSharedUrl(id);
      const response = await cache.match(sharedUrl);
      if (!response) return;

      const formData = await response.formData();
      event.source.postMessage({
        action: 'load-shared-files',
        text: formData.get('text') || formData.get('url') || formData.get('title') || '',
        files: formData.getAll('attachments'),
      });
      await cache.delete(sharedUrl);
    });
  event.waitUntil(delivery);
});
