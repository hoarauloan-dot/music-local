'use strict';
// Cache limité à cette application : ne touche pas aux autres sites du compte GitHub.
const BASE = new URL('./', self.location.href).href;
const PREFIX = 'music-local:' + BASE + ':';
const CACHE = PREFIX + 'v7.5-recaps1';
const ASSETS = ['index.html', 'manifest.webmanifest', 'icon.png?v=4', 'apple-touch-icon.png', 'style.css', 'recap.css', 'recap.js', 'metadata.js', 'player.js', 'app.js', 'pc-sync.js', 'cloud-sync.js', 'favorites-heart.jpg', 'artists/aurora.jpg', 'artists/barth.jpg', 'artists/billieeilish.jpg', 'artists/booba.jpg', 'artists/brulux.jpg', 'artists/cherrypie.jpg', 'artists/damso.jpg', 'artists/enk.jpg', 'artists/indila.jpg', 'artists/jaade.jpg', 'artists/joerem.jpg', 'artists/kalash.jpg', 'artists/khalid.jpg', 'artists/larvfleuze.jpg', 'artists/leto.jpg', 'artists/lrb490.jpg', 'artists/nairod.jpg', 'artists/nans.jpg', 'artists/ndji.jpg', 'artists/ninho.jpg', 'artists/nonolagrinta.jpg', 'artists/plk.jpg', 'artists/r2bz.jpg', 'artists/sdm.jpg', 'artists/skaya.jpg', 'artists/smith.jpg', 'artists/tidem.jpg', 'artists/vacra.jpg', 'artists/zola.jpg'].map(path => new URL(path, BASE).href);
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);

    // Récupère les fichiers en rafraîchissant le cache HTTP.
    const requests = ASSETS.map(url =>
      new Request(url, { cache: 'reload' })
    );

    await cache.addAll(requests);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
 event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
 const url = new URL(event.request.url);
 if(event.request.method !== 'GET' || !url.href.startsWith(BASE))return;
 if(event.request.mode === 'navigate') {
  event.respondWith(caches.open(CACHE).then(cache => cache.match(new URL('index.html',BASE).href)).then(response => response || fetch(event.request)));
 }else if(ASSETS.includes(url.href)) {
  event.respondWith(caches.open(CACHE).then(cache => cache.match(event.request)).then(response => response || fetch(event.request)));
 }
});
self.addEventListener('message', event => {
 if(event.data !== 'CHECK_READY' || !event.ports[0])return;
 event.waitUntil(caches.open(CACHE).then(async cache => {
  const responses = await Promise.all(ASSETS.map(url => cache.match(url)));
  if(responses.every(Boolean))event.ports[0].postMessage('READY');
 }));
});

