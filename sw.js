/*
 * Service Worker: macht BrickTracker offline-fähig.
 * Strategie "stale-while-revalidate": Die App startet sofort aus dem Speicher und
 * lädt im Hintergrund die neueste Version nach (aktiv ab dem nächsten Start).
 * Bei neuen/umbenannten Dateien die VERSION erhöhen.
 */
const VERSION = 'v1';
const CACHE = 'bricktracker-' + VERSION;
const ASSETS = [
    './',
    './index.html',
    './styles.css',
    './data.js',
    './app.js',
    './manifest.webmanifest',
    './icons/apple-touch-icon.png',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/icon-maskable-512.png',
    './icons/icon.svg',
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k.startsWith('bricktracker-') && k !== CACHE).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

    const network = fetch(req)
        .then(res => {
            if (res && res.ok && res.type === 'basic') {
                const copy = res.clone();
                caches.open(CACHE).then(cache => cache.put(req, copy));
            }
            return res;
        })
        .catch(() => null);
    event.waitUntil(network.then(() => undefined));

    event.respondWith(
        caches.match(req, { ignoreSearch: true }).then(cached => {
            if (cached) return cached;
            return network.then(res => {
                if (res) return res;
                if (req.mode === 'navigate') return caches.match('./index.html');
                return Response.error();
            });
        })
    );
});
