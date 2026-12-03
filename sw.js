// arc.app.hub Service Worker
// ・同じサイトのファイル: ネットワーク優先(更新がすぐ反映される)、繋がらないときだけ保存済みを使う
// ・supabase-js(CDN): 保存済みを先に返し、裏で更新する
// ・Supabase のデータ通信などそれ以外: 一切触らない(常に最新を取得)
// 見た目やファイル構成を大きく変えたときは、VERSION を上げてください。
const VERSION = "v1";
const SHELL_CACHE = "arc-hub-shell-" + VERSION;
const CDN_CACHE = "arc-hub-cdn-" + VERSION;
const SHELL = [
  "./",
  "index.html",
  "config.js",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== SHELL_CACHE && k !== CDN_CACHE).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then(c => c.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then(hit => {
            if (hit) return hit;
            // 講師用ページは通信が必要なので、生徒用ページに差し替えない
            if (req.mode === "navigate" && !url.pathname.endsWith("admin.html")) {
              return caches.match("index.html");
            }
            return Response.error();
          })
        )
    );
    return;
  }

  if (url.hostname === "cdn.jsdelivr.net") {
    event.respondWith(
      caches.open(CDN_CACHE).then(cache =>
        cache.match(req).then(hit => {
          const update = fetch(req)
            .then(res => {
              if (res.ok || res.type === "opaque") cache.put(req, res.clone());
              return res;
            })
            .catch(() => hit);
          return hit || update;
        })
      )
    );
  }
});
