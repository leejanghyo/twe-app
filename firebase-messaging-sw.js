// 푸시 알림 전용 service worker (今天又吃什麼). 범위 = /twe-app/ (이 파일이 있는 폴더).
// 화면 요청(fetch)은 가로채지 않는다 — 기존 화면 갱신 방식(version.json 배너) 그대로.
// 서버(GAS Notify.gs)는 FCM data 메시지 {title, body, link, tag}를 보낸다. 여기서 알림을 그리고, 누르면 link를 연다.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function (e) {
  var j = {};
  try { j = e.data ? e.data.json() : {}; } catch (x) { j = {}; }
  var d = j.data || {}, n = j.notification || {};
  var title = n.title || d.title || '今天又吃什麼';
  var opt = { body: n.body || d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', data: { link: d.link || (j.fcmOptions && j.fcmOptions.link) || './' } };
  if (d.tag) { opt.tag = d.tag; opt.renotify = false; }
  e.waitUntil(self.registration.showNotification(title, opt));
});

// 알림을 누르면: ① 열 링크를 Cache Storage('twe-nt' / 'pending')에 시각과 함께 남기고(앱이 메시지를 놓치거나
// iOS가 openWindow 주소를 무시하고 시작 화면으로 열어도, 앱이 시작·복귀할 때 이것을 읽어 그 화면으로 간다)
// ② 열린 앱 창이 있으면 postMessage + focus, 없으면 새 창(openWindow)으로 링크를 연다.
var NT_CACHE = 'twe-nt', NT_KEY = 'pending';
function ntPendingUrl() { return new URL(NT_KEY, self.registration.scope).href; }
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var link = (e.notification.data && e.notification.data.link) || './';
  var url = new URL(link, self.registration.scope).href;
  var save = caches.open(NT_CACHE).then(function (c) {
    return c.put(ntPendingUrl(), new Response(JSON.stringify({ url: url, ms: Date.now() }), { headers: { 'Content-Type': 'application/json' } }));
  }).catch(function () {});
  e.waitUntil(save.then(function () {
    return self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf(self.registration.scope) === 0 && 'focus' in c) {
        c.postMessage({ ntOpen: url });   // 이미 열린 앱: 그 화면에서 推薦 탭·飯團 방·첫 화면으로 이동
        return c.focus().catch(function () {});
      }
    }
    return self.clients.openWindow(url);
  }));
});
