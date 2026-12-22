/* uRead 离线外壳。
 *
 * 策略（2026-12 修订）：
 *  - 页面导航：网络优先，成功即写有限导航缓存；断网先回落到访问过的同一地址，再回落首页壳；
 *  - /uRead/assets/ 下带 hash 的静态资源：Cache First，有限条目；
 *  - 目录 JSON：Stale While Revalidate，有限条目 + 体积上限；
 *  - 笔记详情 JSON：访问过才缓存（Cache First），有限条目——「读过的那篇离线还能读」；
 *  - 正文 notes.json / 搜索全文 / 书籍文件 / 音频 / EPUB/PDF：一律直连，不进 Cache Storage。
 *
 * 2026-12 修复：旧版在 respondWith 返回响应之后才 clone 写入缓存，此时响应体已被
 * 浏览器消费，put 永远抛「Response body is already used」——运行时缓存实际从未
 * 生效（离线深链白屏的根因）。现在 clone 在上交响应之前同步完成。
 *
 * 更早的版本会把 /uRead/notes/ 下所有请求（包括 22 MB 的 notes.json 和上千个 detail
 * 文件）写进缓存，且 manifest 的 ?t= 时间戳让每个请求都变成新 key。本版本通过
 * 白名单 + query 归一化 + 容量上限守住这两点。
 */
const SHELL_CACHE = 'uread-shell-v5';
const DATA_CACHE = 'uread-data-v5';
const ASSET_CACHE = 'uread-assets-v5';
const NAV_CACHE = 'uread-nav-v5';
const DETAIL_CACHE = 'uread-detail-v5';
const ALL_CACHES = [SHELL_CACHE, DATA_CACHE, ASSET_CACHE, NAV_CACHE, DETAIL_CACHE];
const SHELL = ['/uRead/', '/uRead/index.html', '/uRead/404.html', '/uRead/manifest.webmanifest'];

// 由 scripts/build-sw-precache.mjs 在构建期注入真实的首屏 JS/CSS 哈希文件。
const PRECACHE = [];

/** 只缓存这些体积可控的目录 JSON；正文与详情不进这里。 */
const DIRECTORY_JSON = new Set([
  '/uRead/notes/manifest.json',
  '/uRead/notes/index.json',
  '/uRead/notes/slugs.json',
  '/uRead/notes/id-map.json',
  '/uRead/books/aggregate.json',
  '/uRead/media/manifest.json',
  '/uRead/lists/themes.json',
  '/uRead/lists/booklists.json',
  '/uRead/publishing/homepage.json',
  '/uRead/publishing/policy.json',
]);

/** 笔记详情：单文件约十几 KB，只缓存真正打开过的，上限 80 篇。 */
const DETAIL_PATH = /^\/uRead\/notes\/detail\/[^/]+\.json$/;
const DETAIL_MAX_ENTRIES = 80;

const MAX_JSON_BYTES = 2 * 1024 * 1024;

/** 去掉 cache-busting 查询串，避免每次轮询都生成一个新的缓存 key。 */
function cacheKey(request) {
  const url = new URL(request.url);
  url.search = '';
  return new Request(url.toString(), { method: 'GET' });
}

/** 调用方必须先克隆响应（在上交响应之前），这里只负责写入与容量裁剪。 */
async function putBounded(cacheName, request, response, maxEntries) {
  const cache = await caches.open(cacheName);
  await cache.put(cacheKey(request), response);
  const keys = await cache.keys();
  if (keys.length > maxEntries) {
    await Promise.all(keys.slice(0, keys.length - maxEntries).map((key) => cache.delete(key)));
  }
}

self.addEventListener('install', (event) => {
  // 不自动 skipWaiting：新外壳先等待，由页面上的「立即更新」提示决定何时切换，
  // 避免正在阅读的标签页被换成新旧混合的资源。
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll([...SHELL, ...PRECACHE])));
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('uread-') && !ALL_CACHES.includes(key))
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return;

  // 页面导航：网络优先；断网时先回落到访问过的同一地址（静态书页/文档也一样），
  // 再回落缓存的首页壳（SPA 深链也能打开）。
  if (event.request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(event.request);
        if (response.ok) {
          event.waitUntil(putBounded(NAV_CACHE, event.request, response.clone(), 20));
        }
        return response;
      } catch (error) {
        const visited = await caches.match(cacheKey(event.request), { cacheName: NAV_CACHE });
        return visited || caches.match('/uRead/index.html', { cacheName: SHELL_CACHE });
      }
    })());
    return;
  }

  // 带 hash 的构建资源：一次缓存，长期复用。
  if (url.pathname.startsWith('/uRead/assets/')) {
    event.respondWith((async () => {
      // 首屏资源由构建期写进 SHELL_CACHE，后续按需资源在 ASSET_CACHE，两处都要查。
      const cached = await caches.match(cacheKey(event.request), { cacheName: SHELL_CACHE })
        || await caches.match(cacheKey(event.request), { cacheName: ASSET_CACHE });
      if (cached) return cached;
      const response = await fetch(event.request);
      if (response.ok) {
        event.waitUntil(putBounded(ASSET_CACHE, event.request, response.clone(), 60));
      }
      return response;
    })());
    return;
  }

  // 目录 JSON：先给缓存，后台更新；超过体积上限的响应不写入。
  if (DIRECTORY_JSON.has(url.pathname)) {
    event.respondWith((async () => {
      const cached = await caches.match(cacheKey(event.request), { cacheName: DATA_CACHE });
      const network = fetch(event.request).then((response) => {
        const declared = Number(response.headers.get('content-length')) || 0;
        if (response.ok && declared < MAX_JSON_BYTES) {
          event.waitUntil(putBounded(DATA_CACHE, event.request, response.clone(), 24));
        }
        return response;
      }).catch(() => cached);
      return cached || network;
    })());
    return;
  }

  // 笔记详情：打开过才缓存，离线可继续读同一篇。
  if (DETAIL_PATH.test(url.pathname)) {
    event.respondWith((async () => {
      const cached = await caches.match(cacheKey(event.request), { cacheName: DETAIL_CACHE });
      if (cached) return cached;
      const response = await fetch(event.request);
      if (response.ok) {
        event.waitUntil(putBounded(DETAIL_CACHE, event.request, response.clone(), DETAIL_MAX_ENTRIES));
      }
      return response;
    })());
    return;
  }

  // 其余请求（正文 notes.json、搜索全文、音频、书籍文件、EPUB/PDF）全部直连，不缓存。
});
