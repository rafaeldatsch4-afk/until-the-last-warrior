/// <reference lib="webworker" />
import { addRoute, cleanupOutdatedCaches, createHandlerBoundToURL, precache } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<string | { url: string; revision: string | null }>;
};

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});

precache(self.__WB_MANIFEST);
const offlineShell = createHandlerBoundToURL('/index.html');

// Register before the precache route so it also takes precedence for / and /index.html.
// Only a navigation checks the network. Existing matches don't reload, and
// content-hashed assets still use the fast offline cache.
registerRoute(new NavigationRoute(async (options) => {
  try {
    const response = await fetch(options.request, {
      cache: 'no-store',
      signal: AbortSignal.timeout(4_000),
    });
    if (response.status < 500) return response;
  } catch {
    // No connection or a stalled server: start the installed version offline.
  }
  return offlineShell(options);
}, { denylist: [/^\/api(?:\/|$)/] }));

// Installed players fetch new illustrated atlases only when their fighter
// is picked. Keep a small offline cache of those hashed files, not the roster.
registerRoute(({ sameOrigin, url }) =>
  sameOrigin && url.pathname.startsWith('/assets/fighter-illustration/'),
async ({ event, request }) => {
  const cache = await caches.open('utlw-fighter-illustrations').catch(() => null);
  const cached = await cache?.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (cache && response.ok) {
    const clone = response.clone();
    event.waitUntil((async () => {
      await cache.put(request, clone);
      const fileKeys = await cache.keys();
      await Promise.all(fileKeys.slice(0, Math.max(0, fileKeys.length - 18)).map(key => cache.delete(key)));
    })().catch(() => undefined));
  }
  return response;
});

// Cache on-demand HD motion sheets as the player picks fighters, avoiding a 50-sheet install burst.
registerRoute(({ sameOrigin, url }) =>
  sameOrigin && url.pathname.startsWith('/assets/fighter-motion/'),
async ({ event, request }) => {
  const cache = await caches.open('utlw-fighter-motion').catch(() => null);
  const cached = await cache?.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (cache && response.ok) {
    const clone = response.clone();
    event.waitUntil((async () => {
      await cache.put(request, clone);
      const fileKeys = await cache.keys();
      await Promise.all(fileKeys.slice(0, Math.max(0, fileKeys.length - 40)).map(key => cache.delete(key)));
    })().catch(() => undefined));
  }
  return response;
});

addRoute();
cleanupOutdatedCaches();
