// Prima la rete (così gli aggiornamenti arrivano subito), poi la copia salvata se manca il segnale.
const CACHE = 'allenamenti-v1';
const FILE = ['./', 'index.html', 'stile.css', 'app.js', 'font.woff2', 'manifest.webmanifest', 'icona-192.png', 'icona-512.png', 'piani/elenco.json'];

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(FILE);
  const piani = await (await c.match('piani/elenco.json')).json();
  await c.addAll(piani.map(p => `piani/${p}.json`));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const stop = new AbortController();
    const t = setTimeout(() => stop.abort(), 3000);
    try {
      const r = await fetch(e.request.url, { signal: stop.signal, cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      await c.put(e.request.url, r.clone());
      return r;
    } catch (err) {
      return (await c.match(e.request.url, { ignoreSearch: true })) || Response.error();
    } finally { clearTimeout(t); }
  })());
});
