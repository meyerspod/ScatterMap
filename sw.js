// Keeps a copy of the app on the device so it still opens if the Wi-Fi drops.
// Network first: when online you always get the newest version.
// Bump CACHE whenever the app changes so devices pick up the new copy.
var CACHE = 'scattermap-v19';
var FILES = ['./', 'index.html', 'css/app.css', 'js/icons.js', 'js/sound.js', 'js/quickadd.js', 'js/weather.js', 'js/app.js', 'js/sync.js', 'js/firebase-config.js', 'js/vendor/firebase.js', 'manifest.webmanifest', 'img/icon-180.png', 'img/icon-512.png', 'img/logo.svg'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // no-cache: always ask GitHub whether the file changed, instead of reusing the browser's copy for 10 minutes.
  e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
    var copy = res.clone();
    caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
    return res;
  }).catch(function () {
    return caches.match(e.request, { ignoreSearch: true });
  }));
});
