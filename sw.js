const CACHE = 'mandu-v43';
// 앱 화면에 필요한 파일 — index.html이 불러오는 파일(style.css, i18n/core.js 등)을 새로 만들면 여기에도 추가한다
// (언어 파일 i18n/<언어>.js 는 17개를 모두 미리 받지 않고, 그 기기가 실제로 받은 것만 아래 fetch 에서 저장한다)
const ASSETS = ['/', '/index.html', '/style.css', '/i18n/core.js',
  '/lib/firebase-12.6.0/firebase-app-compat.js', '/lib/firebase-12.6.0/firebase-auth-compat.js', '/lib/firebase-12.6.0/firebase-firestore-compat.js', '/lib/firebase-12.6.0/firebase-messaging-compat.js', '/lib/qrcode-1.0.0.min.js',
  '/js/core.js', '/js/error-report.js', '/js/account.js', '/js/settings.js', '/js/discover.js', '/js/rooms.js', '/js/store.js', '/js/photo-translate.js', '/js/login-extra.js', '/js/room-invite.js', '/js/room-list.js', '/js/friends.js', '/js/room-create.js', '/js/room-names.js', '/js/chat.js', '/js/notif-sound.js', '/js/lang-detect.js', '/js/translate-base.js', '/js/referral.js', '/js/xlsx-lite.js', '/js/lang-compare.js', '/js/tr-reports.js', '/js/translate.js', '/js/chat-tools.js', '/js/mydict.js', '/js/ui-lang.js', '/js/billing.js', '/js/open-in-app.js', '/js/send-translate.js', '/js/store-dashboard.js', '/js/store-qr-print.js', '/js/community.js', '/js/guest-exit.js', '/js/guest-link.js', '/js/help.js', '/js/voice-auto.js', '/js/msg-delete.js', '/js/msg-edit.js', '/js/outbox.js', '/js/reactions.js', '/js/one-screen.js', '/js/room-keep.js', '/js/chat-export.js', '/js/peer-nick.js', '/js/server-wake.js', '/js/app-start.js', '/js/pwa.js', '/js/ready.js',
  '/manifest.json', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', e => {
  // 저장할 파일은 꼭 새로 받는다(cache:'reload'): 브라우저는 받은 파일을 10분쯤 그대로 다시 써서, 새 버전이 나온 직후에는
  // 예전 index.html 이 섞여 저장되고 인터넷 없이 열 때 화면이 안 떴다(감사 ST-02). lib/ 는 주소에 버전이 있어 섞일 일이 없다 → 받아 둔 것을 쓴다
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(a => a.startsWith('/lib/') ? a : new Request(a, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
  ));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  // 필수 라이브러리(Firebase·QR): 주소에 버전이 들어 있어 내용이 바뀌지 않는다 → 저장해 둔 것을 먼저 쓴다(매번 받지 않아 빠르고, 인터넷이 약해도 앱이 열린다. 감사 ST-02)
  if (url.origin === self.location.origin && url.pathname.startsWith('/lib/')) {
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
    return;
  }
  // 언어 파일: 받은 것을 ? 없는 주소로 저장해 둔다(새 버전이 덮어씀) → 오프라인에서도 그 언어로 보인다
  if (url.origin === self.location.origin && url.pathname.startsWith('/i18n/')) {
    e.respondWith(fetch(e.request).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(url.origin + url.pathname, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })));
    return;
  }
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request, { ignoreSearch: true }))   // style.css?v=1 처럼 버전 표시가 붙어도 오프라인에서 찾도록
  );
});
