// Keeps the page usable offline, and adds the headers browsers require for multi-core WebAssembly.
const CACHE = 'offline-coder';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'trim.js', 'lookup.js', 'py.js', 'vendor/wllama.js', 'vendor/wllama.wasm', 'vendor/marked.js', 'vendor/purify.js',
  ...['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'].map(f => 'vendor/pyodide/' + f)];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => e.waitUntil(clients.claim()));

self.addEventListener('fetch', e => {
  const { origin } = new URL(e.request.url);
  // jsdelivr serves the engine build that Safari needs; the model itself is cached by wllama.
  if (e.request.method === 'GET' && (origin === location.origin || origin === 'https://cdn.jsdelivr.net')) e.respondWith(respond(e.request));
});

async function respond(request) {
  const cache = await caches.open(CACHE);
  let res;
  try {
    // no-cache asks the server whether each file changed, so an update never mixes old and new files.
    res = await fetch(request, { cache: 'no-cache' });
    if (res.status === 200 && res.type !== 'opaque') await cache.put(request, res.clone());
  } catch (err) {
    res = await cache.match(request, { ignoreSearch: true });
    if (!res) throw err;
  }
  if (res.type === 'opaque') return res;
  const headers = new Headers(res.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
