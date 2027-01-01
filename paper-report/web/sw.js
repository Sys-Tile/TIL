// アプリ本体（HTML/CSS/JS/アイコン）だけをキャッシュします。レポートのデータは毎回取得し、
// オフライン時は app.js 側で前回のデータを表示します。
const CACHE = "paper-report-v13";
const SHELL = ["./", "./index.html", "./style.css", "./app.js", "./manifest.webmanifest",
  "./apple-touch-icon.png", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  // 新しい版を優先し、取れなければキャッシュ
  e.respondWith(
    // ブラウザの HTTP キャッシュ（GitHub Pages は最大10分）を使わず、毎回サーバーに確認する
    fetch(e.request, { cache: "no-cache" })
      .then((res) => {
        // エラー画面をオフライン用に残さない
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("./index.html")))
  );
});
