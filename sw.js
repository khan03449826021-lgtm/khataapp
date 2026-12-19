// App ki files phone mein rakhta hai taake app bina internet ke khul sake.
// (Hisaab ka data hamesha internet se aata hai, yahan nahi rakha jata.)
const CACHE = 'khata-v9';
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/app.js', 'js/api.js', 'js/auth.js', 'js/billimage.js', 'js/statement.js', 'js/xlsx.js', 'js/pdf.js', 'js/config.js', 'js/customers.js', 'js/dashboard.js',
  'js/db.js', 'js/i18n.js', 'js/khata.js', 'js/lock.js', 'js/payments.js', 'js/products.js', 'js/settings.js',
  'js/ui.js', 'js/util.js', 'js/units.js', 'js/backupnote.js',
  'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Internet ho to nayi file, na ho to phone mein rakhi hui file. Supabase ko haath nahi lagate.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || caches.match('index.html'))),
  );
});
