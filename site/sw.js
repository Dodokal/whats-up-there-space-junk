// sw.js — lets the site work offline after one visit (handy for schools with weak internet).
// Pages, code and the lite data are stored on first visit; everything else is stored when first used.
// Bump VERSION whenever the site files change so phones pick up the new version.
const VERSION = 'wut-v3';
const CORE = [
  './', 'index.html', 'teacher.html', 'css/style.css',
  'js/main.js', 'js/globe.js', 'js/orbit.js', 'js/ui.js', 'js/i18n.js', 'js/passes.js',
  'vendor/three.module.min.js', 'vendor/satellite.min.js',
  'lang/en.json', 'lang/ny.json', 'lang/am.json', 'lang/ne.json',
  'data/stats.json', 'data/world.json', 'data/bright.json', 'data/objects-lite.json',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Data: try the network first (fresh numbers), fall back to the stored copy.
// Everything else: stored copy first, refreshed in the background.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const isData = new URL(req.url).pathname.includes('/data/');
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') cache.put(req, res.clone()); return res; });
    if (isData) return net.catch(() => hit || Response.error());
    net.catch(() => {});
    return hit || net;
  }));
});
