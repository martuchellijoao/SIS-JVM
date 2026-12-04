// Service worker: guarda os arquivos do app para abrir rápido.
// Busca sempre a versão nova primeiro e usa o cache só se estiver sem internet.
const CACHE = 'jvm-v6';
const ARQUIVOS = [
  './', './index.html', './style.css?v=6', './app.js?v=6', './config.js?v=6', './supabase.js?v=6',
  './js/base.js?v=6', './js/api.js?v=6', './js/financeiro.js?v=6', './js/comissoes.js?v=6', './js/usuarios.js?v=6',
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
