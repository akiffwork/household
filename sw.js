// Offline support: the app files are cached on the phone. Household data syncs through Firestore's own offline cache.
const V = 'rumah-v90';
const SHELL = ['./', './index.html', './style.css', './app.js', './avatars.js', './config.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon.svg', './icons/favicon-32.png', './favicon.ico'];
const FB = 'https://www.gstatic.com/firebasejs/10.14.1/';
const CDN = [FB + 'firebase-app.js', FB + 'firebase-auth.js', FB + 'firebase-firestore.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(async c => { await c.addAll(SHELL); await Promise.all(CDN.map(u => c.add(u).catch(() => {}))); }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // Also clear notifications left by older versions (one per chore that stayed and kept alerting).
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('rumah-') && k !== V).map(k => caches.delete(k))))
    .then(() => self.registration.getNotifications().then(ns => ns.forEach(n => n.close())).catch(() => {}))
    .then(() => self.clients.claim()));
});

const cacheable = u => u.origin === location.origin || u.href.startsWith(FB) || u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url); if (!cacheable(u) || u.pathname.includes('/__/')) return;
  if (u.origin === location.origin) {
    // Network first so updates show straight away; cached copy when offline.
    e.respondWith(fetch(req, {cache: 'no-cache'}).then(r => { if (r.ok) { const cp = r.clone(); caches.open(V).then(c => c.put(req, cp)); } return r; })
      .catch(() => caches.match(req, {ignoreSearch: true}).then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
  } else {
    // Libraries and fonts never change at a fixed version: cache first.
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(V).then(c => c.put(req, cp)); } return res; })));
  }
});

// Tapping a notification opens the app where it points (Chores by default).
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(cs => { const url = (e.notification.data && e.notification.data.url) || './#chores'; const c = cs[0]; if (c) { c.navigate(url).catch(() => {}); return c.focus(); } return self.clients.openWindow(url); }));
});

// Push from the sender (functions/index.js). Shown only when no app window is in front,
// because the open app has the bell. Each kind has one tag, so a newer push replaces the older one.
self.addEventListener('push', e => {
  let p = {}; try { p = e.data ? e.data.json() : {}; } catch (_) {}
  const d = p.data || p; const n = p.notification || {};
  const title = d.title || n.title || 'Rumah'; const body = d.body || n.body || '';
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(cs => {
    if (d.always !== '1' && cs.some(c => c.visibilityState === 'visible')) return;
    try { if (self.navigator.setAppBadge) self.navigator.setAppBadge().catch(() => {}); } catch (_) {}
    return self.registration.showNotification(title, {body, icon: 'icons/icon-192.png', badge: 'icons/favicon-32.png', tag: d.tag || 'rumah', data: {url: d.url || './#chores'}});
  }));
});
