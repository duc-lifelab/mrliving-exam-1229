'use strict';
/* 課程內容（c/ 底下的題庫、課文、圖片）放在私有空間，不跟網頁一起公開。
   這裡帶著登入權杖去拿；檔案一改，網址後面的 ?v= 就會換，所以拿過的可以一直用手機上的。 */
const STORE = 'mr-training-1';
self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL(self.registration.scope).pathname;
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(base + 'c/')) return;
  e.respondWith(serve(u, u.pathname.slice(base.length + 2), e.clientId));
});
async function ask(id) {
  const c = (id && await self.clients.get(id)) || (await self.clients.matchAll({ type: 'window' }))[0]; if (!c) return null;
  return new Promise(ok => { const ch = new MessageChannel(), t = setTimeout(() => ok(null), 10000); ch.port1.onmessage = e => { clearTimeout(t); ok(e.data) }; c.postMessage({ type: 'mr-auth' }, [ch.port2]) });
}
async function serve(u, path, id) {
  const a = await ask(id); if (!a) return new Response('', { status: 401 });   // 沒登入，連手機上存的也不給
  const box = await caches.open(STORE), hit = await box.match(u.href); if (hit && u.search) return hit;
  try {
    const r = await fetch(`${a.base}/storage/v1/object/authenticated/${a.bucket}/${a.folder}/${path}`, { headers: { apikey: a.key, Authorization: 'Bearer ' + a.token }, cache: 'no-cache' });
    if (!r.ok) return hit || r; const body = await r.blob(), out = () => new Response(body, { headers: { 'Content-Type': r.headers.get('content-type') || body.type } });
    await box.put(u.href, out()).catch(() => { }); return out();
  } catch { return hit || Response.error() }
}
