const CACHE = 'ghasil-v102';
const SHELL = [
  './', './index.html',
  './style.css?v=43', './app.js?v=43',
  './xlsx.full.min.js?v=43', './pdf.min.js?v=43','./html2canvas.min.js?v=43','./jspdf.umd.min.js?v=43', './pdf.worker.min.js?v=43',
  './manifest.webmanifest', './icon-192.png', './icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', e => { if(e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // صفحات HTML: من الشبكة الأول عشان أي تحديث يبان فورًا
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').indexOf('text/html') >= 0) {
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then(resp => { const cp = resp.clone(); caches.open(CACHE).then(c => c.put('./index.html', cp)).catch(()=>{}); return resp; })
        .catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
    );
    return;
  }

  // أصول ثابتة (بنسخة ?v=): كاش سريع + تحديث في الخلفية
  e.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req).then(resp => {
        const cp = resp.clone();
        caches.open(CACHE).then(c => c.put(req, cp)).catch(()=>{});
        return resp;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
