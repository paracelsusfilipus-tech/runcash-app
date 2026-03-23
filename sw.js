/* =====================================================
   RunCash — Service Worker v1.0
   Soporte offline + cache inteligente
   ===================================================== */

const CACHE_NAME = 'runcash-v1';
const CACHE_STATIC = 'runcash-static-v1';

// Archivos a cachear para funcionamiento offline
const STATIC_FILES = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  'https://fonts.googleapis.com/css2?family=Syne:wght@600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.0/chart.umd.min.js'
];

/* ===== INSTALL — cachea todos los archivos estáticos ===== */
self.addEventListener('install', event => {
  console.log('[RunCash SW] Instalando...');
  event.waitUntil(
    caches.open(CACHE_STATIC)
      .then(cache => {
        console.log('[RunCash SW] Cacheando archivos estáticos');
        return cache.addAll(STATIC_FILES.map(url => {
          // Para URLs externas usamos no-cors
          if (url.startsWith('http')) {
            return new Request(url, { mode: 'no-cors' });
          }
          return url;
        }));
      })
      .then(() => self.skipWaiting())
      .catch(err => console.warn('[RunCash SW] Error en install:', err))
  );
});

/* ===== ACTIVATE — limpia caches viejos ===== */
self.addEventListener('activate', event => {
  console.log('[RunCash SW] Activando...');
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys
          .filter(key => key !== CACHE_STATIC && key !== CACHE_NAME)
          .map(key => {
            console.log('[RunCash SW] Eliminando cache viejo:', key);
            return caches.delete(key);
          })
      );
    }).then(() => self.clients.claim())
  );
});

/* ===== FETCH — estrategia Cache First con fallback a red ===== */
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Solo manejamos GET
  if (request.method !== 'GET') return;

  // Para navegación (HTML) usamos Network First
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          // Guardamos respuesta fresca en cache
          const clone = response.clone();
          caches.open(CACHE_STATIC).then(cache => cache.put(request, clone));
          return response;
        })
        .catch(() => {
          // Sin red: servimos desde cache
          return caches.match('/index.html')
            .then(cached => cached || offlinePage());
        })
    );
    return;
  }

  // Para recursos estáticos: Cache First
  event.respondWith(
    caches.match(request)
      .then(cached => {
        if (cached) return cached;
        return fetch(request)
          .then(response => {
            if (!response || response.status !== 200) return response;
            const clone = response.clone();
            caches.open(CACHE_STATIC).then(cache => cache.put(request, clone));
            return response;
          })
          .catch(() => {
            console.warn('[RunCash SW] Sin red para:', request.url);
          });
      })
  );
});

/* ===== OFFLINE FALLBACK PAGE ===== */
function offlinePage() {
  return new Response(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>RunCash — Sin conexión</title>
      <style>
        * { margin:0; padding:0; box-sizing:border-box }
        body {
          font-family: 'JetBrains Mono', monospace;
          background: #060910; color: #e2eaf4;
          display: flex; align-items: center; justify-content: center;
          min-height: 100vh; text-align: center; padding: 20px;
        }
        .icon { font-size: 4rem; margin-bottom: 20px }
        h1 { font-size: 1.5rem; color: #00f5a0; margin-bottom: 10px }
        p { color: #5a7a99; font-size: .85rem; line-height: 1.7; margin-bottom: 20px }
        button {
          padding: 13px 28px; border-radius: 12px;
          background: linear-gradient(135deg, #00f5a0, #00d9f5);
          color: #060910; font-weight: 800; border: none; cursor: pointer; font-size: .9rem;
        }
      </style>
    </head>
    <body>
      <div>
        <div class="icon">📡</div>
        <h1>Sin conexión</h1>
        <p>RunCash necesita conexión para cargar.<br>Verifica tu internet e intenta de nuevo.</p>
        <button onclick="location.reload()">Reintentar</button>
      </div>
    </body>
    </html>
  `, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  });
}

/* ===== BACKGROUND SYNC — para guardar datos offline ===== */
self.addEventListener('sync', event => {
  if (event.tag === 'sync-data') {
    console.log('[RunCash SW] Sincronizando datos pendientes...');
  }
});

/* ===== PUSH NOTIFICATIONS (preparado para futuro) ===== */
self.addEventListener('push', event => {
  if (!event.data) return;
  const data = event.data.json();
  self.registration.showNotification(data.title || 'RunCash', {
    body: data.body || 'Tienes una notificación',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-96.png',
    vibrate: [200, 100, 200],
    data: { url: data.url || '/' }
  });
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    clients.openWindow(event.notification.data.url || '/')
  );
});

console.log('[RunCash SW] Service Worker cargado ✅');
