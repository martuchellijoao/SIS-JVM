// Service worker: guarda os arquivos do app para abrir rápido.
// Busca sempre a versão nova primeiro e usa o cache só se estiver sem internet.
const CACHE = 'jvm-v7';
const ARQUIVOS = [
  './', './index.html', './style.css?v=7', './app.js?v=7', './config.js?v=7', './supabase.js?v=7',
  './js/base.js?v=7', './js/api.js?v=7', './js/financeiro.js?v=7', './js/comissoes.js?v=7', './js/usuarios.js?v=7',
  './img/marca.png', './img/logo.png', './manifest.json', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  // Só arquivos do próprio app; dados do Supabase nunca ficam em cache
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
