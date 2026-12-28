// 離線快取：先用網路拿最新版（每次都向伺服器確認有沒有更新，避開 GitHub 的 10 分鐘快取），沒網路時用快取
const C = '野球司令-v5a92f0759d', FILES = ["./", "index.html", "lab.html", "lab.js", "lz.js", "cloud.js", "p12.html", "p12.js", "p12_data.js", "wbc.html", "wbc.js", "wbc_data.js", "logo.png", "pvp.html", "pvpgame.html", "pvp.js", "pvp_news.js", "pvp_round.js", "data.js", "season_data.js", "cpbl_data.js", "legend_data.js", "league.js", "tw_data.js", "sci.js", "engine.js", "season.js", "anim.js", "app.js", "sfx/bat_hit1.mp3", "sfx/bat_hit2.mp3", "sfx/bat_hit3.mp3", "sfx/bat_hit4.mp3", "sfx/bat_out1.mp3", "sfx/bat_out2.mp3", "sfx/catch.mp3", "sfx/single_cheer.mp3", "sfx/ump_k.mp3", "sfx/ump_bb.mp3", "sfx/ump_out.mp3", "sfx/ump_safe.mp3", "libs.js", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && k.startsWith('野球司令-')).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
