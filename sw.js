// Параметры приглашений и коды входа не должны попадать в кеш.
const CACHE_STATIC = 'sportapp-v44-static';
const PRECACHE_URLS = [
    "./",
    "./index.html",
    "./style.css",
    "./devices.css",
    "./inbox.css",
    "./manifest.json",
    "./sounds/3-2-1.mp3",
    "./sounds/timer-finisf.mp3",
    "./sounds/sms.mp3",
    "./firebase-settings.js",
    "./firebase-config.js",
    "./vendor/qrcode-1.4.4.js",
    "./exercises-catalog.js",
    "./programs-data.js",
    "./exercise-preload.js",
    "./first-run.js",
    "./auth-flow.js",
    "./js/security.js",
    "./js/core.js",
    "./js/storage.js",
    "./js/navigation.js",
    "./js/appearance.js",
    "./js/catalog.js",
    "./js/layout.js",
    "./js/progress.js",
    "./js/workout-session.js",
    "./js/cooperative.js",
    "./js/workouts.js",
    "./js/workout-editor.js",
    "./js/history.js",
    "./js/statistics.js",
    "./js/measurements.js",
    "./js/profile.js",
    "./js/account.js",
    "./js/notifications.js",
    "./js/friends.js",
    "./js/friends-history.js",
    "./js/rankings.js",
    "./js/premium.js",
    "./js/tutorial.js",
    "./js/tasks.js",
    "./js/daily-tasks.js",
    "./js/programs.js",
    "./js/program-editor.js",
    "./js/carousel.js",
    "./js/support.js",
    "./js/profile-sharing.js",
    "./js/legal.js",
    "./js/sharing.js",
    "./js/feed.js",
    "./js/post-editor.js",
    "./js/pwa.js",
    "./js/changelog.js",
    "./js/challenges.js",
    "./personal-workout-exit.js",
    "./workout-audio.js",
    "./exercise-info.js",
    "./js/muscle-map.js",
    "./muscle-map.css",
    "./images/muscle-map.webp",
    "./images/muscle-map-female.webp",
    "./push-notifications.js",
    "./challenge-sync.js",
    "./inbox.js",
    "./devices.js",
    "./weekly-plan.css",
    "./js/weekly-plan.js",
    "./app.js"
];
self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE_STATIC)
        .then(cache => cache.addAll(PRECACHE_URLS.map(path => new Request(path, {cache:'reload'}))))
        .then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
    event.waitUntil(caches.keys().then(keys => Promise.all(
        keys.filter(key => /^sportapp-v[0-9]+-static$/.test(key) && key !== CACHE_STATIC)
            .map(key => caches.delete(key))
    )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
    const req = event.request, url = new URL(req.url);
    if (req.method !== 'GET' || !url.href.startsWith(self.registration.scope) ||
        url.search || req.headers.has('range') || req.headers.has('Authorization')) return;
    const asset = /\.(png|jpe?g|webp|svg|gif|ico|woff2?|ttf|mp3)$/i.test(url.pathname);
    if (!asset && req.mode !== 'navigate' && !/\.(js|css|html|json)$/.test(url.pathname)) return;
    event.respondWith((async () => {
        const cache = await caches.open(CACHE_STATIC);
        if (asset) {
            const cached = await cache.match(req);
            if (cached) return cached;
        }
        let response;
        try { response = await fetch(req); }
        catch (error) {
            const cached = await cache.match(req);
            if (cached) return cached;
            throw error;
        }
        if (response.status === 200 && response.type === 'basic' && !response.redirected &&
            !/private|no-store/i.test(response.headers.get('cache-control') || '')) {
            cache.put(req, response.clone()).catch(() => {});
        }
        return response;
    })());
});
self.addEventListener('message', event => {
    if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
