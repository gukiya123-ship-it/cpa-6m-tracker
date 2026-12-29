/* CPA 6개월 점검 PWA 서비스 워커
   - 앱 껍데기(HTML/CSS/JS/아이콘)와 Pretendard 폰트만 캐시한다. (공부 기록은 localStorage에만 있음)
   - 새 버전은 대기 상태(waiting)로 두었다가 앱의 "업데이트" 신호(SKIP_WAITING)를 받으면 즉시 교체한다.
   - 버전을 올릴 때: 이 파일의 VERSION + index.html 의 ?v= 쿼리 + plan-data.js appVersion 을 함께 올린다. */
const VERSION = '2.1.3';
const CACHE = 'cpa6m-v' + VERSION;
const SHELL = [
  './',
  './index.html',
  './styles.css?v=2.1.3',
  './plan-data.js?v=2.1.3',
  './app.js?v=2.1.3',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];
const FONT_URL = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/packages/pretendard/dist/web/variable/woff2/PretendardVariable.woff2';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })));
    // 첫 방문은 SW가 제어하기 전이므로 글꼴도 보관하되 CDN 지연으로 설치가 멈추지 않게 한다.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      await cache.add(new Request(FONT_URL, { mode: 'cors', cache: 'force-cache', signal: controller.signal }));
    } catch (_) {
      // 다음 온라인 요청이 성공할 때까지 시스템 글꼴을 사용한다.
    } finally {
      clearTimeout(timeout);
    }
    // 새 버전은 바로 활성화하지 않고 기다린다(앱이 업데이트 토스트를 띄우고 SKIP_WAITING을 보냄)
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.indexOf('cpa6m-') === 0 && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING' || (event.data && event.data.type === 'SKIP_WAITING')) {
    self.skipWaiting();
  }
});

function putCache(req, res) {
  if (!res || !(res.ok || res.type === 'opaque')) return;
  caches.open(CACHE).then(c => c.put(req, res)).catch(() => {});
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 같은 출처: 페이지 이동은 네트워크 우선(실패 시 캐시), 자산은 캐시 우선 + 백그라운드 갱신
  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') {
      event.respondWith(
        fetch(req, { cache: 'no-store' })
          .then(res => {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put('./index.html', copy)).catch(() => {});
            return res;
          })
          .catch(() => caches.match('./index.html').then(hit => hit || caches.match('./')))
      );
      return;
    }
    event.respondWith(
      caches.match(req, { ignoreSearch: false }).then(hit => {
        const net = fetch(req).then(res => {
          putCache(req, res.clone());
          return res;
        }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  // Pretendard 폰트(CDN): 캐시 우선 → 처음 받은 뒤 오프라인에서도 유지
  if (url.href === FONT_URL) {
    event.respondWith(
      caches.match(req).then(hit => {
        if (hit) return hit;
        return fetch(req).then(res => {
          putCache(req, res.clone());
          return res;
        }).catch(() => hit);
      })
    );
  }
});
