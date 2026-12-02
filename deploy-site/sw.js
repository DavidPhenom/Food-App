/* FoodVerse service worker.
   1. Push: shows a message even when the app is closed.
   2. Offline: keeps the app shell, so the app opens with no signal (live data still needs the network).
   3. Updates: a new version waits until the person taps "Reload" in the app, so nothing changes under their hands.
   Host this file at the root of the site, next to index.html. Bump VERSION when you ship a new build (the app does this for you if you serve it from the same folder: the page checks sw.js on every open). */
const VERSION = 'fv-d6f5b1a6';
const SHELL = `shell-${VERSION}`, ASSETS = `assets-${VERSION}`, FONTS = 'fonts-v1';
const PRECACHE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => Promise.allSettled(PRECACHE.map(u => c.add(new Request(u, { cache: 'reload' }))))));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== SHELL && k !== ASSETS && k !== FONTS) await caches.delete(k);
    if (self.registration.navigationPreload) { try { await self.registration.navigationPreload.enable(); } catch (x) { /* */ } }
    await self.clients.claim();
  })());
});
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); if (e.data === 'VERSION') e.source && e.source.postMessage({ version: VERSION }); });

const isFont = u => /(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  // Fonts: show the saved copy straight away, refresh in the background.
  if (isFont(u)) { e.respondWith(staleWhileRevalidate(req, FONTS)); return; }
  // Everything else is only handled when it is this site's own page or file. Live data (the server API, other sites) is never saved here.
  if (u.origin !== self.location.origin) return;
  if (req.headers.get('authorization') || req.headers.has('x-fv-device')) return;
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try { const pre = await e.preloadResponse; const res = pre || await fetch(req); if (res && res.ok) { const c = await caches.open(SHELL); c.put('./index.html', res.clone()); } return res; }
      catch (x) { return (await caches.match('./index.html')) || (await caches.match('./')) || new Response('<h1>You are offline</h1><p>Open FoodVerse again when you have a connection.</p>', { headers: { 'content-type': 'text/html' } }); }
    })());
    return;
  }
  if (['script', 'style', 'image', 'font', 'manifest'].includes(req.destination)) e.respondWith(staleWhileRevalidate(req, ASSETS));
});
async function staleWhileRevalidate(req, name) {
  const c = await caches.open(name), hit = await c.match(req);
  const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; }).catch(() => null);
  return hit || (await net) || Response.error();
}

self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: 'FoodVerse', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'FoodVerse', { body: d.body || '', tag: d.tag || undefined, icon: './icon-192.png', badge: './icon-192.png', data: { url: d.url || '/' }, requireInteraction: true, vibrate: [200, 100, 200, 100, 400], renotify: !!d.tag }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => { for (const c of list) { if ('focus' in c) return c.focus(); } return self.clients.openWindow(url); }));
});
