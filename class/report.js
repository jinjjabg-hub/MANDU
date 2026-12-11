// 만두 클래스·마주보기 통역 — 화면 오류를 운영자에게 알리기 (감사 ST-01)
// 왜: 실시간 수업은 다시 할 수 없다. 강의실에서 자막이 멈춰도 지금까지는 운영자가 교수님 연락 전까지 몰랐고, 원인을 알 자료도 없었다.
// 어디로: 1) 만두 서버 /api/errors/report → 운영자 화면 '최근 7일 오류' (메신저 js/error-report.js 와 같은 곳·같은 기준)
//         2) Sentry(tm-link/mandu-web) — 처리 못 한 코드 오류는 화면의 Sentry Loader 가 알아서 보낸다.
//            화면 코드가 알린 오류(classReport)는 만두 서버에 못 보냈을 때만 보낸다(서버가 멈췄을 때도 알 수 있게, Sentry 무료 한도 아끼기).
// 개인정보: 오류 이름·코드만 보낸다. 자막·수업 이름·이메일은 보내지 않고, 주소의 ? 뒤(수업 코드)와 긴 숫자는 지운다.
//           학생 화면은 로그인 토큰을 보내지 않는다(익명 계정은 누구나 만들 수 있어 서버가 '로그인 없는 신고' 한도로 센다).
// 한 번 열 때 같은 오류는 1번, 모두 10건까지만 보낸다.
// 쓰는 법: 각 화면 <head> 맨 위에서 이 파일 → Sentry Loader 순서로 불러오고, 화면 코드는 classReport('어디서', 오류)로 알린다.
//          자막 글은 넘기지 않는다(오류 객체나 'HTTP 503' 같은 짧은 글만).
(() => {
  const SERVER = 'https://mandu-server.onrender.com';
  // 마주보기 통역(talk/index.html)도 이 파일을 함께 쓴다 — 로그인한 사장님 화면이라 교수님 화면처럼 토큰을 보낸다
  const TALK = /\/talk\/(index\.html)?$/.test(location.pathname);
  const TEACHER = TALK || /teacher\.html$/.test(location.pathname);   // TEACHER = 로그인한 사람이 쓰는 화면
  const PAGE = TALK ? '마주보기 통역' : TEACHER ? '만두 클래스(교수님)' : '만두 클래스(학생)';   // 운영자 화면에 이대로 보인다
  const TAG = TALK ? 'talk' : TEACHER ? 'class-teacher' : 'class-student';                    // Sentry 에서 거르는 이름
  const OURS = /^https?:\/\/(mandu\.bizmy\.net|jinjjabg-hub\.github\.io|localhost|127\.0\.0\.1)(:\d+)?\//;
  const strip = u => String(u || '').split(/[?#]/)[0];
  const file = u => strip(u).replace(OURS, '');
  const clean = (s, n) => String(s || '').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '<email>').replace(/\d{4,}/g, '#')
    .replace(/\s+/g, ' ').trim().slice(0, n);

  // Sentry 설정 — 메신저 index.html 맨 위와 같게 유지한다(사용자 정보 X, 화면 행동 기록 X, 주소의 ? 뒤 값 X)
  window.sentryOnLoad = () => {
    const S = window.Sentry; if (!S || !S.init) return;
    S.init({
      environment: 'production',
      sendDefaultPii: false,
      initialScope: {tags: {page: TAG}},
      beforeBreadcrumb: () => null,
      beforeSend: ev => {
        try {
          if (ev.request) { ev.request.url = strip(ev.request.url); delete ev.request.query_string; delete ev.request.headers; delete ev.request.cookies; }
          delete ev.user;
          ((ev.exception && ev.exception.values) || []).forEach(v => {
            ((v.stacktrace && v.stacktrace.frames) || []).forEach(f => { if (f.filename) f.filename = strip(f.filename); if (f.abs_path) f.abs_path = strip(f.abs_path); });
          });
        } catch (e) {}
        return ev;
      }
    });
  };

  const sent = {}; let count = 0;
  function send(kind, msg, src, sentryIfFail) {
    msg = clean(msg, 300); src = clean(src, 120);
    if (!msg) return;
    const key = kind + '|' + src + '|' + msg;
    if (sent[key] || count >= 10) return;
    sent[key] = 1; count++;
    const body = JSON.stringify({kind, msg, src, page: PAGE});
    const toSentry = () => {
      if (!sentryIfFail) return;
      try { if (window.Sentry && window.Sentry.captureMessage) window.Sentry.captureMessage(TAG + ' ' + src + ': ' + msg, 'error'); } catch (e) {}
    };
    const post = tok => {
      const h = {'Content-Type': 'application/json'};
      if (tok) h.Authorization = 'Bearer ' + tok;
      fetch(SERVER + '/api/errors/report', {method: 'POST', headers: h, keepalive: true, body})
        .then(r => { if (!r.ok) toSentry(); }, toSentry);
    };
    // 교수님 화면은 로그인 토큰을 같이 보낸다 — 서버가 사람마다 따로 세서, 같은 강의실 와이파이의 학생 신고에 밀리지 않는다
    let u = null;
    try { u = TEACHER && window.firebase && firebase.apps.length ? firebase.auth().currentUser : null; } catch (e) {}
    if (u && !u.isAnonymous && u.getIdToken) u.getIdToken().then(post, () => post(null));
    else post(null);
  }

  // 화면 코드가 직접 알리는 오류 — where: 어디서(예: '번역 요청'), err: 오류 객체나 짧은 글
  window.classReport = (where, err) => {
    try {
      const code = err && typeof err === 'object' && (err.code || err.name) ? String(err.code || err.name) : '';
      const text = err && typeof err === 'object' ? String(err.message || '') : String(err || '');
      send('js', [code, text].filter(Boolean).join(' ') || 'unknown', where, true);
    } catch (e) {}
  };

  // 처리 못 한 코드 오류 — 메신저 js/error-report.js 와 같은 기준(우리 사이트 파일만, 인터넷 끊김은 제외)
  window.addEventListener('error', e => {
    if (!e || !e.message || e.message === 'Script error.' || /ResizeObserver loop/.test(e.message)) return;
    if (e.filename && !OURS.test(e.filename)) return;   // 남의 스크립트·브라우저 확장
    send('js', e.message, e.filename ? file(e.filename) + (e.lineno ? ':' + e.lineno : '') : '', false);
  });
  window.addEventListener('unhandledrejection', e => {
    const r = e && e.reason;
    const msg = r && (r.message || r.code) ? ((r.name ? r.name + ': ' : '') + (r.message || r.code)) : String(r || '');
    if (/network|Failed to fetch|Load failed|offline|unavailable/i.test(msg)) return;   // 인터넷 끊김은 오류로 세지 않음
    const st = r && r.stack ? String(r.stack).match(/(https?:\/\/[^\s)]+?):(\d+):\d+/) : null;   // 처음 나온 '주소:줄:칸'
    if (st && !OURS.test(st[1])) return;
    send('promise', msg, st ? file(st[1]) + ':' + st[2] : '', false);
  });
})();
