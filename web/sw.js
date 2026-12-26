// 인터넷이 없어도 앱이 열리게 합니다. 인터넷이 되면 항상 새 버전을 먼저 받습니다.
const CACHE = 'my-book', FILES = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
addEventListener('activate', e => e.waitUntil(self.clients.claim()));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const late = new Promise((_, no) => setTimeout(no, 5000)); // 느린 연결에서는 저장해 둔 앱을 먼저 엽니다.
  const net = fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; });
  e.respondWith(caches.match(e.request).then(old => old ? Promise.race([net, late]).catch(() => old) : net));
});
