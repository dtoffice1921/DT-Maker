// Lưu sẵn các tệp của trang để dùng được khi mất mạng.
const CACHE = 'dt-maker-v4';
const FILES = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'vendor/jsQR.js',
  'js/app.js', 'js/camera.js', 'js/keys.js', 'js/omr.js', 'js/qr.js', 'js/scoring.js', 'js/store.js', 'js/template.js', 'js/worker.js', 'js/xlsx.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
// Có mạng thì hỏi máy chủ bản mới nhất (không dùng bản tạm của trình duyệt), mất mạng thì dùng bản đã lưu.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
