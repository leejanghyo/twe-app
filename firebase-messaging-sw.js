// 푸시 알림 전용 service worker (今天又吃什麼). 범위 = /twe-app/ (이 파일이 있는 폴더).
// 화면 요청(fetch)은 가로채지 않는다 — 기존 화면 갱신 방식(version.json 배너) 그대로.
// 서버(GAS Notify.gs)는 FCM data 메시지 {title, body, link, tag}를 보낸다. 여기서 알림을 그리고, 누르면 link를 연다.
// 앱이 화면에 떠 있으면(보이는 창이 있으면) 알림센터 대신 그 창에 {ntFg:{title, body, link}}를 보내 앱 안 토스트로 보여 준다.
// 단 Safari(WebKit)는 푸시마다 알림을 보여 주지 않으면 구독을 끊을 수 있어서, 알림을 띄운 뒤 곧바로 닫는다(토스트는 똑같이).
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

// @sw-fg-begin
function ntIsWebKit(ua) { ua = String(ua || ''); return /AppleWebKit/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS|Android/.test(ua); }
/** 화면에 보이는 이 앱 창(범위 안, visibilityState 'visible') 하나, 없으면 null */
function ntVisibleClient(list, scope) {
  for (var i = 0; i < (list || []).length; i++) {
    var c = list[i];
    if (c && String(c.url || '').indexOf(scope) === 0 && c.visibilityState === 'visible') return c;
  }
  return null;
}
// @sw-fg-end

self.addEventListener('push', function (e) {
  var j = {};
  try { j = e.data ? e.data.json() : {}; } catch (x) { j = {}; }
  var d = j.data || {}, n = j.notification || {};
  var title = n.title || d.title || '今天又吃什麼';
  var link = d.link || (j.fcmOptions && j.fcmOptions.link) || './';
  var opt = { body: n.body || d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', data: { link: link } };
  if (d.tag) { opt.tag = d.tag; opt.renotify = false; }
  var scope = self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    var c = ntVisibleClient(list, scope);
    if (!c) return self.registration.showNotification(title, opt);   // 뒤에 있거나 닫힘: 지금 그대로 알림센터
    c.postMessage({ ntFg: { title: title, body: opt.body, link: new URL(link, scope).href } });
    if (!ntIsWebKit(self.navigator && self.navigator.userAgent)) return;
    var tag = opt.tag || 'twe-fg-' + Date.now();
    opt.tag = tag; opt.silent = true;
    return self.registration.showNotification(title, opt).then(function () {
      return self.registration.getNotifications({ tag: tag });
    }).then(function (ns) { (ns || []).forEach(function (x) { x.close(); }); });
  }).catch(function () { return self.registration.showNotification(title, opt); }));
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
