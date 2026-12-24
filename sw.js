// Si cambias algún archivo, sube el número de versión aquí y en los ?v=
const CACHE = "boda-v37";
const ARCHIVOS = ['album1.webp?v=37', 'album2.webp?v=37', 'album3.webp?v=37', 'index.html', 'app.js?v=37', 'album1.webp?v=37', 'album2.webp?v=37', 'album3.webp?v=37', 'config.js?v=37', 'fiesta.webp?v=37', 'flores/ramo-cascada.webp?v=37', 'flores/rosas-esmeralda.webp?v=37', 'flores/rosas-blancas.webp?v=37', 'flores/rosas-helechos.webp?v=37', 'foto1.webp?v=37', 'fotografo.webp?v=37', 'styles.css?v=37'];
self.addEventListener("install", e => {
  self.skipWaiting();
  // Uno por uno: si la señal falla en uno, los demás igual se guardan
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(ARCHIVOS.map(u => c.add(u)))));
});
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n))))
));
self.addEventListener("fetch", e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || !(url.origin === location.origin || url.hostname.startsWith("fonts."))) return;
  const pagina = req.mode === "navigate";
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const clave = pagina ? "index.html" : req;
    const guardado = await c.match(clave);
    if (guardado && !pagina) return guardado;
    const red = fetch(req).then(r => {
      if (r.ok || r.type === "opaque") c.put(clave, r.clone());
      return r;
    });
    if (!guardado) return red;
    // La página: se intenta actualizar, pero no se espera más de 3 segundos
    return Promise.race([red.catch(() => guardado), new Promise(ok => setTimeout(() => ok(guardado), 3000))]);
  })());
});
