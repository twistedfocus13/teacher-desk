// Lets the teacher dashboard install as an app and open even with weak school Wi-Fi.
// Pages: try the network first (so updates show right away), fall back to the saved copy when offline.
// Other files from this site (icons, PDFs): use the saved copy, and refresh it in the background.
// Nothing from other sites (Google Calendar, sync storage) is saved here.
const CACHE = 'teacher-desk-v1';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'manifest.json', 'icon-192.png', 'icon-512.png']).catch(() => {})));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    // 12-03: other pages on this site (team.html, gaming.html) are passed straight through, never saved as the app's page
    if (!/\/(index\.html)?$/.test(url.pathname)) return;
    e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./', copy)); return res; })
      .catch(() => caches.match('./')));
    return;
  }
  // Recovery and classroom controls should not be one page load behind the published copy.
  // (Codex's 8107d93, 12-17; Peeko's auto-upload had wiped it twice. sw.js is GUARDED in github_link now: keep this.)
  if (url.pathname.endsWith('/td-recovery-patch.js')) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
      if (!res.ok) throw new Error('patch unavailable');
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req)));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; }).catch(() => hit);
    return hit || net;
  }));
});
