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

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var link = (e.notification.data && e.notification.data.link) || './';
  var url = new URL(link, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf(self.registration.scope) === 0 && 'focus' in c) {
        c.postMessage({ ntOpen: url });   // 이미 열린 앱: 그 화면에서 推薦 탭·飯團 방으로 이동
        return c.focus();
      }
    }
    return self.clients.openWindow(url);
  }));
});
