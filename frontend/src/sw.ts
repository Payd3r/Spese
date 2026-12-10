/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { clientsClaim } from "workbox-core";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { StaleWhileRevalidate, CacheFirst } from "workbox-strategies";
import { ExpirationPlugin } from "workbox-expiration";
import { CacheableResponsePlugin } from "workbox-cacheable-response";

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<string | { url: string; revision: string | null }>;
};

// registerType 'prompt': a new worker waits until the UpdateSheet asks for it.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});
clientsClaim();

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

registerRoute(
  new NavigationRoute(createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/api\//],
  })
);

registerRoute(
  ({ url }) => url.hostname === "api.frankfurter.app",
  new CacheFirst({
    cacheName: "currency-cache",
    plugins: [
      new ExpirationPlugin({ maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

// Authenticated /api responses are NOT cached by the SW (privacy: Cache Storage outlives logout).
// Offline/instant-open data comes from the persisted react-query cache + Dexie instead.

// Fonts (same-origin ones are precached; this covers any external font host).
registerRoute(
  ({ request, url }) => request.destination === "font" || url.hostname === "fonts.gstatic.com" || url.hostname === "fonts.googleapis.com",
  new CacheFirst({
    cacheName: "font-cache",
    plugins: [
      new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

// Images not in the precache manifest (splash screens, avatars...), stale-while-revalidate.
registerRoute(
  ({ request, url }) => request.destination === "image" && url.origin === self.location.origin && !url.pathname.startsWith("/api/"),
  new StaleWhileRevalidate({
    cacheName: "image-cache",
    plugins: [
      new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

// Drop the old shared API cache left by previous versions.
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.delete("api-cache"));
});

self.addEventListener("push", (event) => {
  let data: { title?: string; body?: string; url?: string; transactionId?: number } = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Tracking Spese", body: event.data?.text() || "Nuova notifica" };
  }

  const title = data.title || "Tracking Spese";
  const options: NotificationOptions = {
    body: data.body || "Hai un aggiornamento",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    data: {
      url: data.url || (data.transactionId ? `/?tx=${data.transactionId}` : "/"),
      transactionId: data.transactionId,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/";

  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of allClients) {
        if ("focus" in client) {
          await client.focus();
          if ("navigate" in client) {
            await (client as WindowClient).navigate(targetUrl);
          } else {
            (client as WindowClient).postMessage({ type: "OPEN_TRANSACTION", url: targetUrl });
          }
          return;
        }
      }
      await self.clients.openWindow(targetUrl);
    })()
  );
});
