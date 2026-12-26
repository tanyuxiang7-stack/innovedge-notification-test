/* Shows what arrives, opens the right page when it is tapped, and keeps the pages' own files so that they open without internet.
   It asks nobody for anything: the only requests are for the page's own files. */
const FILES = ["./","./test.html","./manifest.webmanifest","./icon-192.png","./assets/hanken-grotesk-latin-wght-normal-CaVRRdDk.woff2","./assets/index-Dvovh6Ij.js","./assets/red-hat-display-latin-wght-normal-BX-N26TK.woff2","./assets/style-C4j68L8R.css"];
const CACHE = 'innovedge-page-c9e79fb4e7';
const KEEP = 'innovedge-arrived';

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((all) => Promise.all(all.filter((k) => k.startsWith('innovedge-page-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);
/** A page comes fresh from its address, so that a change, and a change back, shows at the next opening. Without internet, or when it takes too long, the kept one. */
async function page(e, u) {
  const c = await caches.open(CACHE);
  const kept = () => c.match(u.pathname).then((r) => r || c.match('./'));
  const fresh = fetch(u.pathname, { cache: 'no-cache' }).then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    e.waitUntil(c.put(u.pathname, r.clone()));
    return r;
  });
  const late = new Promise((ok) => setTimeout(ok, 2500)).then(kept);
  return Promise.race([fresh.catch(kept), late.then((r) => r || fresh)]);
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  if (e.request.mode === 'navigate') return e.respondWith(page(e, u));
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});

/** Only an address of this page. Anything else opens the page itself. */
function own(url) {
  try {
    const u = new URL(url, self.registration.scope);
    if (u.href.startsWith(self.registration.scope)) return u.href;
  } catch {
    // not an address
  }
  return self.registration.scope;
}
// The page reads these when it opens: some iPhones open an app at its start page and lose the address.
const keep = (name, value) => caches.open(KEEP).then((c) => c.put(name, new Response(JSON.stringify(value))));
const pages = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });

self.addEventListener('push', (e) => {
  let n = {};
  let tag;
  try {
    const m = e.data.json();
    n = m.notification || {};
    tag = m.tag;
  } catch {
    // unreadable: iOS still wants to see a notification, so there is one
  }
  const open = own(n.navigate || './');
  e.waitUntil(
    (async () => {
      await self.registration.showNotification(n.title || 'Innovedge', { body: n.body || 'Open the app to see it.', tag, icon: 'icon-192.png', lang: 'en-MY', data: { open } });
      const badge = Number(n.app_badge);
      if (badge > 0 && self.navigator.setAppBadge) await self.navigator.setAppBadge(badge).catch(() => undefined);
      await keep('arrived', { open });
      for (const c of await pages()) c.postMessage({ arrived: open });
    })(),
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const open = own(e.notification.data && e.notification.data.open);
  e.waitUntil(
    (async () => {
      await keep('tapped', { open });
      const [c] = await pages();
      if (!c) return self.clients.openWindow(open);
      c.postMessage({ tapped: open });
      return c.focus().catch(() => undefined);
    })(),
  );
});
