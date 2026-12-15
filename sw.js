/* ============================================================
   더현장 경매임장센터 — 서비스 워커 (PWA)
   · 목적: 안드로이드 Chrome '앱 설치' 조건(서비스 워커 + fetch 핸들러) 충족,
           홈 화면 앱으로 실행할 때 기본 화면을 오프라인에서도 열리게 함
   · 전략: 페이지(HTML)는 네트워크 우선 → 실패하면 캐시, 그 밖의 파일은 캐시 우선
   · 배포 후 내용을 바꾸면 CACHE_VERSION 숫자를 올려 주세요.
   ============================================================ */
const CACHE_VERSION = 'thehyunjang-v29';
const CACHE_NAME = CACHE_VERSION;

/* 미리 저장할 파일 (설치 시) — 하나가 실패해도 설치는 계속 진행 */
const PRECACHE = [
  './',
  './index.html',
  './auction.html',
  './privacy.html',
  './auction-data.js',
  './grants.html',
  './benefits.html',
  './assets/gate.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-192-maskable.png',
  './icon-512-maskable.png',
  './apple-touch-icon.png',
  './og-image.png',
  './sample-report.pdf',
  './img-growth-landmark.jpg',
  './img-rebuild-value.jpg',
  './img-analysis-rise.jpg',
  './img-location-night.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(PRECACHE.map((url) =>
      cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
    ));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;      // 외부 도메인은 그대로 통과
  if (url.pathname.indexOf('/thehyunjang-auction/') !== 0) return;

  /* 페이지 이동: 네트워크 우선, 끊겼으면 저장된 첫 화면 */
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(CACHE_NAME);
        cache.put('./index.html', fresh.clone()).catch(() => {});
        return fresh;
      } catch (e) {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })());
    return;
  }

  /* 물건 데이터: 네트워크 우선(항상 최신 목록), 오프라인이면 캐시 */
  if (url.pathname.indexOf('auction-data.js') !== -1) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req, { cache: 'no-cache' });
        if (fresh && fresh.ok) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(req, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch (e) {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(req)) || Response.error();
      }
    })());
    return;
  }

  /* 그 밖의 파일: 캐시 우선, 없으면 네트워크(성공하면 저장) */
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const hit = await cache.match(req);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => {});
      return res;
    } catch (e) {
      return Response.error();
    }
  })());
});
