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

addRoute();
cleanupOutdatedCaches();
