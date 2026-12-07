const scope = self.registration.scope;
const prefix = 'bilsem:' + scope + ':';
const shellName = prefix + 'shell-v12';
const indexName = prefix + 'lesson-index-v1';
const at = path => new URL(path, scope).href;
const shell = [
  './index.html','./review.html','./manifest.json','./assets/icons/studio.svg',
  './assets/icons/studio-192.png','./assets/icons/studio-512.png',
  ...['base','tokens','components','dashboard','lesson','question','responsive'].map(name => './css/' + name + '.css'),
  ...['app','router','family','lessons','questions','speech','exam','progress','storage','review','analytics','settings','pwa','ui'].map(name => './js/' + name + '.js')
].map(at);
const publishedManifest = at('dersler/dersler.json');
const privateManifest = at('dersler/yerel.json');
const generatedManifest = at('olusturulan-sinavlar/sinavlar.json');
const pending = new Map();

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(shellName);
    await cache.addAll(shell.map(url => new Request(url, {cache: 'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(names => Promise.all(names.filter(name => name.startsWith(prefix + 'shell-') && name !== shellName).map(name => caches.delete(name)))),
    self.clients.claim()
  ]));
});

function pointer(id) { return at('dersler/__offline__/' + id); }
async function current(id) {
  const cache = await caches.open(indexName);
  return (await cache.match(pointer(id)))?.json();
}
function manifestFor(entry) {
  if (entry.icerik_turu === 'olusturulan_sinav') return generatedManifest;
  return entry.yayin_durumu === 'yerel' ? privateManifest : publishedManifest;
}

async function offlineCatalog(manifest) {
  const index = await caches.open(indexName);
  const rows = await Promise.all((await index.keys()).map(async request => (await index.match(request)).json()));
  const available = [];
  for (const row of rows) {
    if (manifestFor(row.entry) === manifest && await caches.has(row.cacheName)) available.push(row.entry);
  }
  return Response.json(available);
}

async function manifestResponse(request, manifest) {
  try {
    const response = await fetch(request, {cache: 'no-cache'});
    if (response.status >= 500) throw new Error('Ders listesi açılamadı.');
    return response;
  }
  catch { return offlineCatalog(manifest); }
}

async function lessonAsset(request, id) {
  const descriptor = await current(id);
  const version = /\/v(\d+)\//.exec(new URL(request.url).pathname)?.[1];
  const name = descriptor?.versions?.[version] ?? descriptor?.cacheName;
  if (name && await caches.has(name)) {
    const cache = await caches.open(name);
    const response = await cache.match(request);
    if (response && request.headers.has('range') && request.url.endsWith('.mp3')) {
      const bytes = await response.arrayBuffer();
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range'));
      if (range) {
        const start = Number(range[1]);
        const end = Math.min(range[2] ? Number(range[2]) : bytes.byteLength - 1, bytes.byteLength - 1);
        if (start > end) return new Response(null, {status: 416, headers: {'Content-Range': 'bytes */' + bytes.byteLength}});
        return new Response(bytes.slice(start, end + 1), {status: 206, headers: {
          'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Length': String(end - start + 1),
          'Content-Range': 'bytes ' + start + '-' + end + '/' + bytes.byteLength
        }});
      }
    }
    if (response) return response;
  }
  return fetch(request);
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const parsed = new URL(request.url);
  const documentUrl = parsed.origin + parsed.pathname;
  if ([publishedManifest, privateManifest, generatedManifest].includes(documentUrl)) {
    event.respondWith(manifestResponse(request, documentUrl));
    return;
  }
  const relative = request.url.slice(scope.length);
  const lessonId = /^(?:dersler\/(ders\d{3,})|olusturulan-sinavlar\/(sinav\d{3,}))\//.exec(relative)?.slice(1).find(Boolean);
  if (lessonId) { event.respondWith(lessonAsset(request, lessonId)); return; }
  const target = request.mode === 'navigate' ?
    (documentUrl === scope ? at('index.html') : documentUrl) : request.url;
  if (shell.includes(target)) {
    event.respondWith((async () => {
      const cache = await caches.open(shellName);
      return await cache.match(target) || fetch(request);
    })());
  }
});

async function cacheLesson(entry, resources) {
  const scopeDirectory = entry?.icerik_turu === 'olusturulan_sinav' ? 'olusturulan-sinavlar/' : 'dersler/';
  const validId = scopeDirectory === 'dersler/' ? /^ders\d{3,}$/ : /^sinav\d{3,}$/;
  if (!validId.test(entry?.id) || !Number.isInteger(entry.icerik_surumu) ||
      !Array.isArray(resources) || !resources.includes(at(entry.ders_dosyasi)) ||
      resources.some(url => !url.startsWith(at(scopeDirectory + entry.id + '/')))) {
    throw new Error('Ders dosyası listesi geçersiz.');
  }
  const name = prefix + 'lesson-' + entry.id + '-v' + entry.icerik_surumu + '-' + crypto.randomUUID();
  const cache = await caches.open(name);
  try {
    const index = await caches.open(indexName);
    const old = await current(entry.id);
    if (old?.entry.icerik_surumu > entry.icerik_surumu) throw new Error('Daha yeni bir ders sürümü zaten cihazda.');
    for (const url of new Set(resources)) {
      const response = await fetch(url, {cache: 'reload'});
      const mime = response.headers.get('content-type') ?? '';
      if (!response.ok || (url.endsWith('.json') ? !mime.includes('json') : url.endsWith('.mp3') ? !mime.startsWith('audio/') : !mime.startsWith('image/'))) {
        throw new Error('Bir ders dosyası alınamadı. Önceki tam sürüm korunuyor.');
      }
      if (url.endsWith('.json')) await response.clone().json();
      if (mime.startsWith('image/')) {
        if (mime.startsWith('image/svg+xml')) {
          const svg = await response.clone().text();
          if (!svg.startsWith('<svg ') || !svg.trimEnd().endsWith('</svg>')) throw new Error('Bir sınav çizimi geçersiz.');
        } else {
          const bitmap = await createImageBitmap(await response.clone().blob());
          bitmap.close();
        }
      }
      await cache.put(url, response);
    }
    const versions = {...old?.versions};
    if (old && !versions[old.entry.icerik_surumu]) versions[old.entry.icerik_surumu] = old.cacheName;
    const replaced = versions[entry.icerik_surumu];
    versions[entry.icerik_surumu] = name;
    await index.put(pointer(entry.id), Response.json({entry, cacheName: name, versions}));
    if (replaced) await caches.delete(replaced).catch(() => {});
    return true;
  } catch (error) {
    await caches.delete(name);
    throw error;
  }
}

self.addEventListener('message', event => {
  const {id, version, type, entry, resources} = event.data ?? {};
  const port = event.ports[0];
  if (!port) return;
  async function work() {
    if (type === 'ready') {
      const descriptor = await current(id);
      return descriptor?.entry.icerik_surumu === version && await caches.has(descriptor.cacheName);
    }
    if (type !== 'download') throw new Error('İşlem bulunamadı.');
    if (pending.has(entry?.id)) throw new Error('Bu ders için bir indirme zaten sürüyor.');
    const download = cacheLesson(entry, resources);
    pending.set(entry?.id, download);
    try { return await download; } finally { pending.delete(entry?.id); }
  }
  event.waitUntil(work().then(value => port.postMessage({ok: true, value}), error =>
    port.postMessage({ok: false, error: error.message || 'Ders çevrimdışı kaydedilemedi.'})));
});
