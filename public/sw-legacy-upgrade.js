// Loaded by the generated /sw.js. One-time rescue for browsers that still hold the
// previous worker, which kept the page itself in its cache: pages it opened run the
// old app and cannot ask for an update, so this worker reopens them once.
// After that the page is never precached again, so this never fires a second time.
let hadCachedPage = false;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const names = await caches.keys();
        for (const name of names) {
          if (!/(^|-)precache-v\d+-/.test(name) || !name.endsWith(self.registration.scope)) continue;
          const keys = await (await caches.open(name)).keys();
          if (keys.some((request) => new URL(request.url).pathname === "/index.html")) hadCachedPage = true;
        }
      } catch (_) {
        /* nothing to rescue */
      }
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      if (!hadCachedPage) return;
      await self.clients.claim();
      const windows = await self.clients.matchAll({ type: "window" });
      // Not awaited: the reopened page is answered by this worker only after activation
      // ends, so waiting for it here would never finish.
      windows.forEach((client) => client.navigate(client.url).catch(() => {}));
    })(),
  );
});
