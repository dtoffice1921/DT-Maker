// Lưu sẵn mọi tệp của trang để chấm được khi không có mạng.
// Có mạng: lấy bản mới nhất từ máy chủ (chờ tối đa 4 giây), rồi cất lại vào bộ nhớ.
// Mất mạng hoặc mạng quá chậm: dùng bản đã cất.
const VERSION = '2027-01-01-1';
const CACHE = 'dt-maker-' + VERSION;
const FILES = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'vendor/jsQR.js',
  'js/tuong-thich.js', 'js/app.js', 'js/version.js', 'js/chupthem.js', 'js/dockhung.js', 'js/luongdoc.js', 'js/saochep.js', 'js/tobai.js', 'js/camera.js', 'js/keys.js', 'js/qr.js', 'js/scoring.js', 'js/store.js', 'js/worker.js', 'js/xlsx.js', 'js/marks.js', 'js/bokiemtra.js', 'js/congthuc.js', 'js/dethi.js', 'js/phantich.js',
  'js/phieu/index.js', 'js/phieu/tnmaker2025/index.js', 'js/phieu/tnmaker2025/doc-phieu.js', 'js/phieu/tnmaker2025/omr.js', 'js/phieu/tnmaker2025/template.js',
  'js/phieu/tnmakerso/index.js', 'js/phieu/tnmakerso/doc-phieu.js', 'js/phieu/tnmakerso/omr.js', 'js/phieu/tnmakerso/template.js',
  'js/phieu/bgd1239/index.js', 'js/phieu/bgd1239/doc-phieu.js', 'js/phieu/bgd1239/omr.js', 'js/phieu/bgd1239/template.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/icon-maskable-192.png', 'icons/icon-maskable-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('dt-maker') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => { if (e.data === 'version' && e.source) e.source.postMessage({ version: VERSION }); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // Số phiên bản luôn hỏi thẳng máy chủ, không lưu, để trang biết có bản mới.
  if (url.pathname.endsWith('/version.json')) return;
  // Trang cài đặt và tệp APK luôn lấy thẳng từ mạng, không thay bằng trang chính.
  if (/\/(cai-dat\.html|tai\/[^/]*)$/.test(url.pathname)) return;
  const nav = req.mode === 'navigate';
  // Trang chính luôn tra theo './' để mở được dù đường dẫn có thêm ?... hay #...
  const key = nav ? new URL('./', self.registration.scope).href : url.origin + url.pathname;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const net = fetch(new Request(nav ? key : req.url, { cache: 'no-cache', credentials: 'same-origin' }))
      .then((r) => { if (r.ok) cache.put(key, r.clone()); return r; });
    net.catch(() => {});
    const cached = await cache.match(key, { ignoreSearch: true });
    if (!cached) return net.catch(() => new Response('Không có mạng và chưa lưu tệp này.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }));
    const timeout = new Promise((res) => setTimeout(() => res(null), 4000));
    try {
      const r = await Promise.race([net, timeout]);
      if (r && r.ok) return r;
    } catch {}
    return cached;
  })());
});
