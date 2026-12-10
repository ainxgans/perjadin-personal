const SHARE_CACHE_NAME = 'perjadin-share-target';
const SHARED_PDF_KEY = '/_shared_pdf';
const ASSET_CACHE_NAME = 'perjadin-assets-v3';
const API_CACHE_NAME = 'perjadin-api-v1';
const MAX_ASSET_CACHE_ENTRIES = 80;
const MAX_API_CACHE_ENTRIES = 40;

const CACHEABLE_API_PREFIXES = [
  '/api/dashboard',
  '/api/trips',
  '/api/categories',
  '/api/payment-methods',
  '/api/sbm',
];

async function trimCache(cache, maxEntries) {
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const excess = keys.length - maxEntries;
  for (let i = 0; i < excess; i++) {
    await cache.delete(keys[i]);
  }
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const keep = new Set([SHARE_CACHE_NAME, ASSET_CACHE_NAME, API_CACHE_NAME]);
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => !keep.has(k))
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

async function handleShareTarget(request) {
  try {
    const formData = await request.formData();
    const rawFile = formData.get('file');
    const file = Array.isArray(rawFile) ? rawFile[0] : rawFile;

    if (file && typeof file !== 'string') {
      const cache = await caches.open(SHARE_CACHE_NAME);
      const filename = file.name && file.name.trim() ? file.name.trim() : 'dokumen.pdf';
      const normalizedName = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;

      await cache.put(
        SHARED_PDF_KEY,
        new Response(file, {
          headers: {
            'Content-Type': file.type || 'application/pdf',
            'X-Shared-Filename': encodeURIComponent(normalizedName),
          },
        })
      );
      return Response.redirect('/trips/new?shared=1', 303);
    }
  } catch {
    // Fall through to default redirect if formData parsing fails
  }

  return Response.redirect('/trips/new', 303);
}

function isCacheableApiPath(pathname) {
  if (pathname.endsWith('/dokumen')) return false;
  return CACHEABLE_API_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'));
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (event.request.method === 'POST' && url.pathname === '/share-target') {
    event.respondWith(handleShareTarget(event.request));
    return;
  }

  if (event.request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  // Never intercept auth routes
  if (url.pathname.startsWith('/auth/')) {
    return;
  }

  // Static assets & icons: cache-first
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.open(ASSET_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const res = await fetch(event.request);
        if (res.ok) {
          await cache.put(event.request, res.clone());
          trimCache(cache, MAX_ASSET_CACHE_ENTRIES).catch(() => {});
        }
        return res;
      })
    );
    return;
  }

  // SPA navigation: network-first with cached shell fallback
  if (event.request.mode === 'navigate') {
    event.respondWith(
      caches.open(ASSET_CACHE_NAME).then(async (cache) => {
        try {
          const res = await fetch(event.request);
          if (res.ok) {
            await cache.put('/', res.clone());
          }
          return res;
        } catch {
          const cached = await cache.match('/');
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // Read-only API GETs: network-first with workspace-scoped cache fallback
  if (isCacheableApiPath(url.pathname)) {
    const wsId = event.request.headers.get('X-Workspace-ID') || 'default';
    const cacheKey = `/__api_cache__?k=${encodeURIComponent(url.pathname + url.search + '::ws=' + wsId)}`;
    event.respondWith(
      caches.open(API_CACHE_NAME).then(async (cache) => {
        try {
          const res = await fetch(event.request);
          if (res.ok) {
            await cache.put(cacheKey, res.clone());
            trimCache(cache, MAX_API_CACHE_ENTRIES).catch(() => {});
          }
          return res;
        } catch {
          const cached = await cache.match(cacheKey);
          return cached || Response.error();
        }
      })
    );
  }
});
