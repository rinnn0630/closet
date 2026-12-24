// 離線使用：有網路時一律先抓最新版，抓不到才用手機裡留的那份。
// 衣服資料存在 IndexedDB，這個檔案不會讀取或修改。
const CACHE = 'closet-app-v1', FONTS = 'closet-fonts-v1';
const FILES = ['./', 'icon.png', 'manifest.webmanifest'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // 同網域還有其他網站，只清自己的舊快取
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('closet-') && k !== CACHE && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function latest(req, key) {
  const cache = await caches.open(CACHE), saved = await cache.match(key);
  const net = fetch(req.url, { cache: 'no-cache' }).then(async r => {
    if (!r.ok) throw new Error(r.status);
    await cache.put(key, r.clone());
    return r;
  });
  if (!saved) return net;
  net.catch(() => {});
  // 網路很慢時，3 秒後先用手機裡那份，新版留給下次打開
  return Promise.race([net, new Promise(ok => setTimeout(ok, 3000, saved.clone()))]).catch(() => saved);
}
async function font(req) {
  const cache = await caches.open(FONTS), saved = await cache.match(req);
  if (saved) return saved;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') await cache.put(req, r.clone());
  return r;
}
self.addEventListener('fetch', e => {
  const { request: q } = e, u = new URL(q.url);
  if (q.method !== 'GET') return;
  if (u.origin === location.origin) {
    if (q.mode === 'navigate') e.respondWith(latest(q, './'));
    else if (/\/(icon\.png|manifest\.webmanifest)$/.test(u.pathname)) e.respondWith(latest(q, u.pathname.split('/').pop()));
  } else if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) e.respondWith(font(q));
});
