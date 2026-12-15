// Keeps the last downloaded (still encrypted) copy of the site so it opens without a connection.
// Online: always tries the network first, so updates arrive as before.
const C = "study-v1", FILES = ["./", "app.enc", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "favicon.ico"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).catch(() => {})); });
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;
  u.search = ""; u.hash = "";
  if (u.pathname.endsWith("/index.html")) u.pathname = u.pathname.slice(0, -10);
  e.respondWith((async () => {
    const c = await caches.open(C), old = await c.match(u.href);
    const ctl = new AbortController(), t = old && setTimeout(() => ctl.abort(), 5000);
    try {
      const res = await fetch(u.href, { cache: "no-cache", signal: ctl.signal });
      if (res.ok) c.put(u.href, res.clone());
      return res.ok || !old ? res : old;
    } catch (err) { if (old) return old; throw err; }
    finally { clearTimeout(t); }
  })());
});
