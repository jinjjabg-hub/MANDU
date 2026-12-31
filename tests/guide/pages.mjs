// 책자에 실을 내용: 쪽마다 어떤 화면을 띄워(go) 어디에 번호를 붙이고(m) 옆에 무슨 말을 적을지(t).
// 앱의 기능·문구가 바뀌면 여기를 고치고 `node guide.mjs` 를 다시 돌린다. 앱에 지금 보이는 기능만 싣는다.
//
// t 줄 맨 앞: '1 …' 빨간 번호, '> …' 보라 화살표(누른 다음), '| …' 덧붙이는 말. **굵게**, {mic} = 앱 단추 그림, [[id]] = 그 쪽 번호
// m: { 1: 선택자 } 또는 { 1: { s: 선택자나 여러 개, at: 'l'|'r'|'t'|'b'(번호 자리), pad, dx, dy } }
// y: [시작, 끝] 화면에서 보여 줄 높이(안 적으면 번호가 있는 곳을 가운데로 자동), max: 가장 크게 보일 높이, g: 그 줄이 차지할 비율
import { open, login, chat, browser, fontReply, BASE, NOW, ME, GUEST, DOCS, PHOTO, min } from './app.mjs';

export const BOOK = '만두(MANDU) 사용 안내', MAIL = 'jinjjabg@gmail.com';

// ── 화면 띄우기 도우미 ────────────────────────────────
const app = (fn, o) => async () => { const p = await open('/', o); await login(p); if (fn) await fn(p); return p; };
const run = (js, o) => app(p => p.evaluate(js), o);
const room = (id, fn, o) => app(async p => { await chat(p, id); if (fn) await fn(p); }, o);
const inRoom = (id, js, o) => room(id, p => p.evaluate(js), o);
const hold = (p, mid) => p.dispatchEvent(`[data-mid=${mid}] .msg-bubble`, 'contextmenu');
const tall = (p, h = 3100) => p.setViewportSize({ width: 390, height: h });
const settings = (fn, o) => app(async p => { await p.evaluate(() => switchTab('settings')); await tall(p); if (fn) await fn(p); }, o);
const store = (fn, o) => app(async p => { await p.evaluate(() => showStoreSettings()); await p.waitForTimeout(800); await tall(p); if (fn) await fn(p); }, o);
const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const kakao = 'Mozilla/5.0 (Linux; Android 14; SM-S921N; wv) AppleWebKit/537.36 Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 KAKAOTALK 25.9.0';
const setRow = t => `.settings-row:has-text("${t}")`;
const sheetBtn = t => `#mod-sheet .mod-sheet-btn:has-text("${t}")`;
const SHOP = '만두네 식당', GR = 'guest_' + GUEST + '_' + ME;
// 말하기 그림: 가짜 마이크 (아무 소리도 듣지 않는다)
const fakeMic = () => { window.SpeechRecognition = class { start() { window.__mic = this; } stop() { this.onend && this.onend(); } abort() {} }; };
const hear = (p, text) => p.evaluate(t => { const r = [{ transcript: t }]; r.isFinal = true; const e = { resultIndex: 0, results: [r] }; __mic.onresult(e); __mic.onend && __mic.onend(); }, text);

// ── 휴대폰·다른 앱 화면은 비슷하게 그린 그림으로 ──────
const FONT = `html,body{height:100%}*{box-sizing:border-box;margin:0;padding:0}body{font-family:"Noto Sans CJK KR",sans-serif;background:#fff;color:#1b1b1f;font-size:16px;width:390px}
.ms{font-family:'Material Symbols Outlined';font-size:24px;line-height:1;display:inline-block;font-weight:400}`;
const draw = (body, css = '', h = 420) => async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: h }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ctx.route(u => u.host.startsWith('fonts.'), fontReply);
  const p = await ctx.newPage(); p.errors = [];
  await p.setContent(`<!doctype html><html><head><meta name="viewport" content="width=device-width"><link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" rel="stylesheet"><style>${FONT}${css}</style></head><body>${body}</body></html>`, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  return p;
};
const ICON = BASE + '/icon-192.png';
const addrBar = `<div style="background:#eceaf2;padding:12px 14px;display:flex;align-items:center;gap:12px"><span class="ms">home</span><div id="addr" style="flex:1;background:#fff;border-radius:22px;padding:10px 18px;font-size:17px">mandu.bizmy.net/home</div><span class="ms">more_vert</span></div>`;
// 화면 위에 휴대폰의 알림 허용 창을 얹기
const permission = p => p.evaluate(() => {
  const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#0007;display:flex;align-items:center;justify-content:center;font-family:"Noto Sans CJK KR"';
  d.innerHTML = '<div style="background:#fff;border-radius:26px;width:318px;padding:26px 22px 14px;text-align:center"><div style="font-size:30px">🔔</div><div style="font-size:18px;font-weight:700;margin:12px 0 18px;line-height:1.5">MANDU에서 알림을 보내도록<br>허용하시겠습니까?</div><div id="g-allow" style="padding:14px;font-size:17px;font-weight:700;color:#1a5fd0;border-top:1px solid #e5e5ea">허용</div><div style="padding:14px;font-size:17px;color:#1a5fd0;border-top:1px solid #e5e5ea">허용 안 함</div></div>';
  document.body.appendChild(d);
});

// ── 표지·처음에 할 일 ─────────────────────────────────
export const COVER = { key: 'cover', go: room('r-emma') };
export const TOP5 = [
  ['만두를 휴대폰에 받습니다. 갤럭시는 **앱 받기**, 아이폰은 **홈 화면에 만들기**입니다', ['android', 'iphone']],
  ['**카카오**나 **Google**로 로그인합니다', ['login']],
  ['**내 언어**가 한국어인지 확인합니다', ['lang']],
  ['**알림**을 켜고 소리가 나는지 시험합니다', ['push']],
  ['상대에게 **내 링크**를 보냅니다', ['mylink']],
];

const EN = { locale: 'en-US', user: { uid: 'emma', displayName: 'Emma', photoURL: PHOTO('emma'), email: 'emma@example.com' }, local: { mandu_ui_lang_emma: 'en' },
  docs: { 'users/emma': { uid: 'emma', manduid: 'emma_nyc', displayName: 'Emma', photoURL: PHOTO('emma'), trLang: 'en', uiLang: 'en' } } };
const STORE_DOC = st => ({ docs: { ['users/' + ME]: { ...DOCS['users/' + ME], displayName: SHOP, store: st }, ['public_profiles/' + ME]: { ...DOCS['public_profiles/' + ME], displayName: SHOP, store: st } }, user: { uid: ME, email: 'kim@example.com', displayName: SHOP, photoURL: PHOTO('me') } });

const A = '처음 시작하기', B = '기본 사용법', C = '대화 시작하기', D = '대화하기', E = '번역 잘 쓰기', F = '친구', G = '매장 사장님', H = '설정', I = '도움말';
export const PAGES = [
  // ── A. 처음 시작하기 ──
  { ch: A, title: '만두는 이런 앱입니다', sub: '나는 한국어로, 상대는 자기 나라 말로 씁니다.', rows: [
    { pair: [{ key: 'both-me', cap: '내 휴대폰', go: room('r-emma'), y: [96, 640] }, { key: 'both-emma', cap: '상대 휴대폰', go: room('r-emma', null, EN), y: [96, 640] }] },
    { t: ['내가 쓴 한국어가 상대에게는 **상대 나라 말**로 보입니다.', '상대가 쓴 말은 나에게 **한국어**로 보입니다.'] },
  ], note: '25개 언어를 번역합니다. 상대는 앱을 받지 않아도 됩니다.' },

  { ch: A, id: 'android', title: '앱 받기 (갤럭시)', sub: '삼성·LG 등 안드로이드 휴대폰입니다.', rows: [
    { f: { key: 'a-addr', go: draw(addrBar + '<div style="padding:26px 22px;color:#77738a">주소를 넣고 키보드의 이동을 누릅니다</div>', '', 150), m: { 1: { s: '#addr', at: 'b' } } }, g: .62, t: ['1 인터넷 주소 칸에 **mandu.bizmy.net/home**을 넣으세요.'] },
    { f: { key: 'a-home', go: () => open('/home/'), m: { 2: 'a:has-text("Google Play에서 받기")' } }, g: 1.25, t: ['2 **Google Play에서 받기**를 누르세요.'] },
    { f: { key: 'a-play', go: draw(`<div style="padding:20px"><div style="display:flex;gap:16px;align-items:center"><img src="${ICON}" style="width:76px;border-radius:18px"><div><div style="font-size:23px;font-weight:700">MANDU</div><div style="color:#5f6368;margin-top:4px">번역 메신저</div></div></div><div id="inst" style="background:#0b57d0;color:#fff;border-radius:26px;text-align:center;padding:13px;margin-top:22px;font-weight:700;font-size:17px">설치</div></div>`, '', 200), m: { 3: '#inst' } }, g: .8, t: ['3 **설치**를 누르고, 끝나면 **열기**를 누르세요.'] },
  ], note: 'Google Play에서 **MANDU**를 찾아도 됩니다. 보라색 만두 얼굴 그림입니다.' },

  { ch: A, id: 'iphone', title: '홈 화면에 만들기 (아이폰)', sub: '나침반 모양 **사파리**로 여세요.', rows: [
    { f: { key: 'i-safari', go: async () => { const p = await open('/', { ua: ios }); await p.evaluate(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:104px;z-index:9999;background:#f6f6f8;border-top:1px solid #d5d5db;font-family:"Noto Sans CJK KR"'; d.innerHTML = '<div style="background:#fff;border-radius:12px;margin:9px 14px;padding:9px;text-align:center;font-size:16px">mandu.bizmy.net</div><div style="display:flex;justify-content:space-around;color:#0a7aff"><span class="ms">arrow_back_ios</span><span class="ms">arrow_forward_ios</span><span class="ms" id="g-share" style="font-size:30px">ios_share</span><span class="ms">menu_book</span><span class="ms">tab</span></div>'; document.body.appendChild(d); }); return p; }, m: { 1: { s: '#g-share', at: 't', pad: 6 } } }, t: ['| 사파리에서 **mandu.bizmy.net**을 여세요.', '1 아래쪽 **공유 단추**를 누르세요.'] },
    { f: { key: 'i-share', go: draw(`<div style="background:#f2f2f7;height:100%;padding:18px 16px"><div style="background:#fff;border-radius:14px;overflow:hidden">${[['content_copy', '복사'], ['bookmark', '책갈피 추가'], ['add_box', '홈 화면에 추가'], ['find_in_page', '페이지에서 찾기']].map(([i, t], k) => `<div ${k === 2 ? 'id="add"' : ''} style="display:flex;justify-content:space-between;padding:14px 18px;font-size:18px;border-bottom:1px solid #e5e5ea"><span>${t}</span><span class="ms">${i}</span></div>`).join('')}</div></div>`, '', 262), m: { 2: { s: '#add', pad: -1 } } }, t: ['2 목록을 위로 밀어 **홈 화면에 추가**를 누르세요.'] },
    { f: { key: 'i-add', go: draw(`<div style="background:#f2f2f7;height:100%;padding:0 0 20px"><div style="display:flex;justify-content:space-between;align-items:center;padding:18px;font-size:18px;color:#0a7aff"><span>취소</span><b style="color:#111">홈 화면에 추가</b><b id="ok">추가</b></div><div style="background:#fff;border-radius:14px;margin:6px 16px;padding:14px;display:flex;gap:14px;align-items:center"><img src="${ICON}" style="width:58px;border-radius:13px"><div style="font-size:18px">MANDU<div style="color:#8a8a8e;font-size:15px;margin-top:2px">https://mandu.bizmy.net/</div></div></div></div>`, '', 190), m: { 3: { s: '#ok', at: 'b', pad: 7 } } }, g: .82, t: ['3 오른쪽 위 **추가**를 누르세요.'] },
  ], note: '공유 단추가 안 보이면 주소 옆 **점 세 개(···)**를 먼저 누르세요.' },

  { ch: A, title: '다음부터는 이 그림을 누르세요', sub: '휴대폰 화면에 만두 그림이 생깁니다.', rows: [
    { f: { key: 'icon', go: draw(`<div class="g"><div><i style="background:#34c759"><span class="ms">call</span></i>전화</div><div><i style="background:#2f80ed"><span class="ms">sms</span></i>메시지</div><div><i style="background:#8e8e93"><span class="ms">photo_camera</span></i>카메라</div><div><i style="background:#f2994a"><span class="ms">photo_library</span></i>갤러리</div><div><i style="background:#5b8def"><span class="ms">calendar_month</span></i>달력</div><div><i style="background:#7f8c9b"><span class="ms">settings</span></i>설정</div><div id="mandu"><img src="${ICON}">MANDU</div><div></div></div>`, 'body{background:linear-gradient(160deg,#dfe7ff,#f6e8ff);height:100%}.g{display:grid;grid-template-columns:repeat(4,1fr);gap:34px 6px;padding:52px 18px;text-align:center;font-size:14.5px}.g i,.g img{display:flex;width:62px;height:62px;margin:0 auto 9px;border-radius:17px;color:#fff;align-items:center;justify-content:center;font-style:normal}.g .ms{font-size:32px}', 360), m: { 1: { s: '#mandu', at: 't', pad: 8 } } }, t: ['1 보라색 **만두 얼굴 그림**을 누르세요.', '> 한 번 로그인해 두면 바로 채팅 화면이 열립니다.'] },
  ], note: '컴퓨터에서는 크롬이나 엣지로 **mandu.bizmy.net**을 열면 됩니다. 같은 방법으로 로그인하면 대화가 그대로 보입니다.' },

  { ch: A, id: 'login', title: '로그인하기', sub: '처음이면 이때 저절로 가입됩니다.', rows: [
    { f: { key: 'login', go: async () => { const p = await open('/'); await p.check('#login-age-ok'); return p; }, m: { 1: '#login-age-wrap', 2: '#kakao-login-btn', 3: '#loginBtn' } }, t: ['1 **만 14세 이상** 글 앞의 네모를 누르세요.', '2 카카오톡을 쓰면 **카카오로 시작하기**를 누르세요.', '3 구글 계정을 쓰면 **Google로 시작하기**를 누르세요.', '| 둘 중 **하나만** 하면 됩니다.'] },
  ], note: '다음에도 **처음에 쓴 방법**으로 로그인하세요. 다른 방법으로 들어가면 새 계정이 됩니다.' },

  { ch: A, title: '이메일로 가입하기', sub: '카카오와 구글을 쓰지 않는 분만 하세요.', rows: [
    { f: { key: 'mail-1', go: () => open('/'), m: { 1: '#more-logins-btn' } }, g: .8, t: ['1 **다른 방법으로 시작하기**를 누르고, 아래쪽 **회원가입**을 누르세요.'] },
    { f: { key: 'mail-2', go: async () => { const p = await open('/', { height: 1000 }); await p.evaluate(() => { document.getElementById('login-age-ok').checked = true; openMoreLogins(); showEmailSignup(); }); await p.fill('#signup-name-input', '홍길동'); await p.fill('#signup-email-input', 'hong@example.com'); await p.fill('#signup-pw-input', '123456'); await p.evaluate(() => document.activeElement.blur()); return p; }, m: { 2: { s: ['#signup-name-input', '#signup-pw-input'] }, 3: '.login-go:has-text("가입하기")' } }, g: 1.2, t: ['2 **이름, 이메일, 비밀번호**를 넣으세요. 비밀번호는 6자 이상입니다.', '3 **가입하기**를 누르세요.'] },
  ] },

  { ch: A, title: '가입 메일 확인하기', sub: '이메일로 가입한 분만 한 번 합니다.', rows: [
    { f: { key: 'mail-3', go: async () => { const p = await open('/'); await p.evaluate(() => { show('verify-screen'); const e = document.getElementById('verify-email-txt') || document.querySelector('#verify-screen strong, #verify-screen b'); if (e && !e.textContent.trim()) e.textContent = 'hong@example.com'; }); return p; }, m: { 2: 'button[onclick="checkEmailVerified()"]' } }, t: ['1 내 메일함을 열어 만두가 보낸 메일의 **파란 주소**를 누르세요.', '2 만두로 돌아와 **인증했어요**를 누르세요.', '> 채팅 화면이 열립니다.'] },
  ], note: '메일이 안 보이면 **스팸함**을 보세요. 그래도 없으면 **인증 메일 다시 보내기**를 누르세요.' },

  { ch: A, id: 'inapp', title: '카카오톡 안에서 열렸을 때', sub: '카카오톡으로 받은 주소를 누르면 이렇게 열립니다.', rows: [
    { f: { key: 'kakao', go: () => open('/', { ua: kakao }), m: { 1: '#inapp-open-lnk' } }, t: ['1 **Chrome·Safari로 열기**를 누르세요.', '> 인터넷 앱에서 다시 열립니다. 거기서 로그인하세요.', '| **카카오로 시작하기**는 여기서 바로 눌러도 됩니다.'] },
  ], note: '카카오톡 안에서는 Google 로그인과 새 메시지 알림을 쓸 수 없습니다.' },

  { ch: A, id: 'lang', title: '내 언어 확인하기', sub: '휴대폰이 한국어면 이미 한국어로 되어 있습니다.', rows: [
    { f: { key: 'lang-1', go: app(), m: { 1: { s: '.my-avatar-btn', at: 'b' } } }, g: .7, t: ['1 오른쪽 위 **내 사진**을 누르세요.'] },
    { f: { key: 'lang-2', go: app(async p => { await p.evaluate(() => showProfile()); await tall(p, 2000); }), m: { 2: '#pe-lang', 3: '#pe-ui-lang' } }, g: 1.3, t: ['2 **기본 번역 언어**가 한국어인지 보세요. 상대의 말이 이 언어로 번역됩니다.', '3 **앱 화면 언어**입니다. 단추 이름이 이 언어로 나옵니다.'] },
  ], note: '다른 언어로 바꾸면 바로 저장됩니다.' },

  { ch: A, id: 'push', title: '알림 켜기', sub: '새 메시지가 오면 휴대폰이 알려 줍니다.', rows: [
    { f: { key: 'push-1', go: room('r-emma', permission), m: { 1: '#g-allow' } }, t: ['| 대화방에 처음 들어가면 이 창이 나옵니다.', '1 **허용**을 누르세요.'] },
    { f: { key: 'push-2', go: settings(), m: { 2: setRow('알림 테스트') } }, t: ['2 아래 **설정**에서 **알림 테스트**를 누르세요.', '> 몇 초 뒤 휴대폰에 알림이 하나 옵니다.'] },
  ], note: '아이폰은 **홈 화면에 만든 만두**에서만 알림이 옵니다. 알림이 안 오면 [[nopush]]을 보세요.' },

  // ── B. 기본 사용법 ──
  { ch: B, title: '아래 단추 네 개', sub: '어느 화면에서든 여기로 옮겨 다닙니다.', rows: [
    { wide: 1, f: { key: 'tabs', go: app(), y: [622, 720], m: { 1: { s: '#tab-chats', at: 't' }, 2: { s: '#tab-friends', at: 't' }, 3: { s: '#tab-discover', at: 't' }, 4: { s: '#tab-settings', at: 't' } } } },
    { t: ['1 **채팅**: 지금까지 나눈 대화가 모여 있습니다. 앱을 열면 처음 나옵니다.', '2 **친구**: 내 링크와 QR, 친구 목록이 있습니다.', '3 **탐색**: 사업 상대를 찾는 곳입니다. 사업 명함을 올린 회원이 나옵니다.', '4 **설정**: 알림음, 번역 사용량, 매장 설정이 있습니다.'] },
  ], note: '길을 잃으면 **채팅**을 누르세요. 처음 화면으로 돌아옵니다.' },

  { ch: B, title: '채팅 화면', sub: '대화가 새로 온 순서대로 나옵니다.', rows: [
    { f: { key: 'list', go: app(), m: { 1: { s: '.room-item:has-text("Emma")', pad: -5 }, 2: { s: '.room-item:has-text("Linh") .unread-badge', at: 'l', pad: 5, dx: -10 }, 3: { s: '.icon-btn[onclick="openSearch()"]', at: 'b' }, 4: { s: '.fab', at: 't' } }, y: [0, 720] }, t: ['1 **이름**을 누르면 대화방이 열립니다.', '2 **보라색 숫자**는 아직 안 읽은 메시지 수입니다.', '3 **돋보기**로 사람이나 대화방을 찾습니다.', '4 **더하기**로 새 대화를 만듭니다.'] },
  ], note: '이름 옆에 **게스트**라고 적힌 사람은 가입하지 않고 링크나 QR로 들어온 손님입니다.' },

  { ch: B, title: '대화방 단추', sub: '대화방 위와 아래에 있는 단추입니다.', rows: [
    { wide: 1, f: { key: 'room-top', go: room('r-emma'), y: [0, 100], m: { 1: { s: '#chat-screen .back-btn[onclick="handleBack()"]', at: 'b' }, 2: { s: '#chat-bell', at: 'b' }, 3: { s: '#chat-screen .back-btn[onclick="showAddMember()"]', at: 'b' }, 4: { s: '#chat-screen .back-btn[onclick="openChatSafetyMenu()"]', at: 'b' } } } },
    { cols: 1, t: ['1 채팅 목록으로', '2 이 방 알림 끄기', '3 사람 더 부르기', '4 메뉴 더 보기'] },
    { wide: 1, f: { key: 'room-bottom', go: room('r-emma'), y: [636, 720], m: { 5: { s: '#attach-menu-btn', at: 't' }, 6: { s: '#msg-input', at: 't', dx: -190 }, 7: { s: '#mic-btn', at: 't' }, 8: { s: '#chat-screen .send-btn', at: 't' } } } },
    { cols: 1, t: ['5 사진·파일·이모티콘', '6 글 쓰는 곳', '7 말로 보내기', '8 보내기'] },
  ], note: '글 쓰는 곳 위의 **이 방은 1개 언어로 번역됩니다**는 상대가 쓰는 언어가 한 가지라는 뜻입니다.' },

  { ch: B, title: '뒤로 가기와 끝내기', rows: [
    { f: { key: 'back-1', go: room('r-emma'), m: { 1: { s: '#chat-screen .back-btn[onclick="handleBack()"]', at: 'b' } } }, t: ['1 왼쪽 위 **화살표**를 누르면 앞 화면으로 갑니다.', '| 휴대폰의 **뒤로 단추**를 눌러도 됩니다.'] },
    { f: { key: 'back-2', go: run(() => showToast(_L('한 번 더 누르면 종료됩니다', 'Press back again to exit'))), m: { 2: { s: '.toast.show', at: 't' } } }, t: ['2 채팅 화면에서 **뒤로 단추**를 누르면 이 글이 나옵니다.', '> 바로 한 번 더 누르면 만두가 닫힙니다.'] },
  ], note: '만두를 닫아도 새 메시지가 오면 알림이 옵니다.' },

  // ── C. 대화 시작하기 ──
  { ch: C, id: 'mylink', title: '내 링크 보내기', sub: '받은 사람은 가입하지 않고 바로 대화할 수 있습니다.', rows: [
    { f: { key: 'link-1', go: run(() => switchTab('friends')), m: { 1: '[onclick="copyMyLink()"]' }, y: [0, 440] }, g: 1.5, t: ['| 아래 단추 네 개 가운데 **친구**를 누르면 이 화면이 나옵니다.', '1 **링크 복사**를 누르세요.'] },
    { f: { key: 'link-2', go: draw(`<div style="background:#bcd0e2;height:100%;padding:18px 14px"><div style="background:#fff;border-radius:16px;padding:12px 18px;display:inline-block">안녕하세요!</div><div id="paste" style="position:absolute;left:62px;bottom:74px;background:#2b2b30;color:#fff;border-radius:11px;padding:12px 24px;font-weight:700">붙여넣기</div><div style="position:absolute;left:0;right:0;bottom:0;background:#fff;padding:11px 14px;display:flex;gap:12px;align-items:center"><span class="ms">add</span><div style="flex:1;border-radius:20px;background:#f1f1f4;height:42px"></div><span class="ms">send</span></div></div>`, '', 236), m: { 2: '#paste' } }, t: ['2 카카오톡이나 문자의 글 쓰는 곳을 **길게 눌러 붙여넣기**를 하고 보내세요.'] },
  ], note: '상대가 링크를 누르고 이름을 적으면 내 **채팅** 목록에 나타납니다.' },

  { ch: C, title: 'QR 보여 주기', sub: '앞에 있는 사람에게는 이 방법이 빠릅니다.', rows: [
    { f: { key: 'qr-1', go: run(() => switchTab('friends')), m: { 1: '[onclick="showQR()"]' } }, g: .75, t: ['1 **친구** 화면에서 **QR 코드**를 누르세요.'] },
    { f: { key: 'qr-2', go: run(() => showQR()), m: { 2: '#qr-image', 3: '.qr-btn.primary' } }, g: 1.35, t: ['2 상대가 휴대폰 **카메라**로 이 그림을 비추게 하세요.', '> 상대 휴대폰에 나와 대화하는 화면이 열립니다.', '3 그림으로 저장해 보낼 수도 있습니다.'] },
  ] },

  { ch: C, title: '상대는 이렇게 들어옵니다', sub: '상대 휴대폰에는 상대 나라 말로 나옵니다.', rows: [
    { f: { key: 'guest-1', go: async () => { const p = await open('/?u=kim_mandu&dm=1', { locale: 'en-US', user: { uid: 'x' } }); await p.fill('#guest-name-input', 'Emma'); await p.evaluate(() => document.activeElement.blur()); return p; }, m: { 1: '#guest-name-input', 2: '#guest-start-btn' } }, g: 1.15, t: ['1 상대가 자기 **이름**을 적습니다.', '2 **Start chatting now**를 누릅니다. ‘바로 대화 시작하기’라는 뜻입니다.'] },
    { f: { key: 'guest-2', go: room('r-emma', null, EN), y: [96, 420] }, t: ['> 바로 대화방이 열립니다. 내가 쓴 한국어가 상대에게는 **상대 나라 말**로 보입니다.'] },
  ], note: '가입하지 않은 상대와의 대화방은 **7일** 동안 대화가 없으면 지워집니다. 상대가 가입하면 계속 남습니다.' },

  { ch: C, title: '만두 ID로 찾기', sub: '만두 ID는 @로 시작하는 이름표입니다.', rows: [
    { f: { key: 'find-1', go: app(), m: { 1: { s: '.icon-btn[onclick="openSearch()"]', at: 'b' } } }, g: .6, t: ['1 오른쪽 위 **돋보기**를 누르세요.'] },
    { f: { key: 'find-2', go: app(async p => { await p.evaluate(() => openSearch()); await p.fill('#search-input', '@sakura77'); await p.waitForTimeout(900); await p.evaluate(() => document.activeElement.blur()); }), m: { 2: '.search-box', 3: '#search-results .room-item' } }, t: ['2 상대의 **만두 ID**를 끝까지 넣으세요.', '3 나온 **이름**을 누르면 대화방이 열립니다.'] },
  ], note: '내 만두 ID는 **설정** 화면 맨 위, 내 이름 아래에 있습니다. 상대가 ID 찾기를 꺼 두었으면 나오지 않습니다.' },

  { ch: C, title: '친구에게 말 걸기', sub: '한 번 대화한 사람은 저절로 친구가 됩니다.', rows: [
    { f: { key: 'friend', go: app(async p => { await p.evaluate(() => switchTab('friends')); await tall(p, 980); await p.waitForTimeout(400); }), m: { 1: { s: '#user-list .user-item:has-text("박지호") .friend-acts .act-btn:last-child', at: 'b' } } }, t: ['1 **친구** 화면에서 이름 오른쪽 **말풍선**을 누르세요.', '> 대화방이 열립니다. 바로 글을 쓰면 됩니다.'] },
  ], note: '친구가 많으면 **이름 또는 @만두ID 검색** 칸에 이름을 넣으세요.' },

  { ch: C, title: '단체방 만들기', sub: '나라가 달라도 모두 자기 나라 말로 봅니다.', rows: [
    { f: { key: 'group-1', go: app(), m: { 1: { s: '.fab', at: 't' } } }, g: .5, t: ['1 **채팅** 화면의 **더하기**를 누르세요.'] },
    { f: { key: 'group-2', go: app(async p => { await p.evaluate(() => showCreate()); await p.waitForTimeout(600); await p.fill('#group-name', '주말 등산 모임'); await p.click('#select-user-list .user-item:has-text("Emma")'); await p.click('#select-user-list .user-item:has-text("Linh")'); await p.evaluate(() => document.activeElement.blur()); }, { height: 545 }), m: { 2: '#group-name', 3: { s: ['#select-user-list .user-item:has-text("Emma")', '#select-user-list .user-item:has-text("Linh")'], pad: -4 }, 4: '.create-done-btn' } }, g: 1.5, t: ['2 **방 이름**을 적으세요.', '3 함께할 **사람**을 누르세요.', '4 **채팅방 만들기**를 누르세요.'] },
  ], note: '한 사람만 고르면 둘이 하는 대화방이 열립니다.' },

  { ch: C, title: '단체방에 더 부르기', sub: '만두를 안 쓰는 사람도 부를 수 있습니다.', rows: [
    { f: { key: 'inv-1', go: inRoom('r-team', () => showAddMember()), m: { 1: '#addmember-invite-btn' } }, t: ['| 단체방 위쪽 {person_add}를 누르면 나옵니다.', '1 **링크·QR로 초대하기**를 누르세요.'] },
    { f: { key: 'inv-2', go: room('r-team', async p => { await p.evaluate(() => showRoomInvite()); await p.waitForSelector('#invite-sheet'); await p.waitForTimeout(500); }, { reply: u => u === '/api/rooms/invite' ? { ok: true, code: 'a1b2c3d4e5' } : null }), m: { 2: '#inv-copy', 3: '#room-invite-qr' } }, g: 1.35, t: ['2 **링크 복사**를 눌러 카카오톡으로 보내세요.', '3 앞에 있으면 **QR**을 보여 주세요.'] },
  ], note: '친구를 부를 때는 목록에서 이름을 고르고 **추가하기**를 누르면 됩니다.' },

  // ── D. 대화하기 ──
  { ch: D, title: '글 보내기', sub: '한국어로 쓰면 됩니다. 번역은 만두가 합니다.', rows: [
    { f: { key: 'send', go: room('r-emma', async p => { await p.fill('#msg-input', '비가 오면 어떻게 할까요?'); await p.evaluate(() => { document.activeElement.blur(); if (typeof autoResize === 'function') autoResize(document.getElementById('msg-input')); }); }), m: { 1: { s: '#msg-input', at: 't' }, 2: { s: '#chat-screen .send-btn', at: 't' } } }, t: ['1 **메시지 입력** 칸을 누르고 글을 쓰세요.', '2 **보내기**를 누르세요.', '> 보라색 말풍선으로 올라갑니다. 상대에게는 번역되어 보입니다.', '| 말풍선 아래 **{done_all}** 표시는 상대가 읽었다는 뜻입니다.'] },
  ], note: '한 번에 500자까지 쓸 수 있습니다. 짧게 나누어 쓰면 번역이 더 정확합니다.' },

  { ch: D, title: '받은 글 읽기', sub: '번역이 위에, 원래 글이 아래에 나옵니다.', rows: [
    { wide: 1, f: { key: 'read', go: room('r-emma'), y: [252, 402], m: { 1: { s: '[data-mid=a3] .msg-bubble', at: 't', dx: 60 }, 2: { s: '[data-mid=a3] .msg-translated', at: 'b' } } } },
    { t: ['1 말풍선 안의 글이 **한국어 번역**입니다.', '2 아래 작은 글이 상대가 **실제로 쓴 글**입니다.'] },
    { f: { key: 'read-lang', go: room('r-emma'), m: { 3: '#my-lang' }, max: 210 }, t: ['3 이 방에서만 **다른 언어로** 보고 싶으면 여기서 바꾸세요.'] },
  ], note: '사람 이름이나 숫자가 중요할 때는 아래 **원래 글**을 함께 보세요.' },

  { ch: D, id: 'voice', title: '말로 보내기', sub: '글자를 치지 않아도 됩니다.', rows: [
    { f: { key: 'voice-1', go: room('r-emma'), m: { 1: { s: '#mic-btn', at: 't' } } }, g: .7, t: ['1 **마이크**를 누르고 말하세요.'] },
    { f: { key: 'voice-2', go: room('r-emma', async p => { await p.evaluate(() => voiceAutoStart()); }, { init: fakeMic }), m: { 2: { s: '#voice-auto-bar .vab-t', at: 't', pad: 6, dx: -40 }, 3: { s: '#voice-auto-bar .vab-stop', at: 't', pad: 5 } } }, t: ['2 **내 차례**라고 나오면 말하세요. 말을 멈추면 **저절로 보내집니다**.', '3 그만하려면 **멈춤**을 누르세요.'] },
  ], note: '상대가 답하면 마이크가 저절로 다시 켜집니다. 처음 쓸 때 마이크를 써도 되는지 물으면 **허용**을 누르세요.' },

  { ch: D, title: '사진과 파일 보내기', sub: '휴대폰에 있는 사진과 문서를 보냅니다.', rows: [
    { f: { key: 'photo', go: inRoom('r-emma', () => toggleAttachMenu()), m: { 1: { s: '#attach-menu-btn', at: 'r' }, 2: '#attach-menu button:has-text("사진"), button[onclick*="img-input"]', 3: 'button[onclick*="file-input"]' } }, t: ['1 왼쪽 아래 **더하기**를 누르세요.', '2 **사진**을 누르고 보낼 사진을 고르세요.', '3 문서는 **파일**을 누르고 고르세요.', '> 고르면 바로 보내집니다.'] },
  ], note: '사진과 파일은 20MB까지 보낼 수 있습니다. 사진 속 글자는 번역되지 않습니다.' },

  { ch: D, title: '만두 그림 보내기', sub: '말이 안 통해도 마음은 전해집니다.', rows: [
    { f: { key: 'sticker', go: inRoom('r-emma', () => toggleEmojiPicker()), m: { 1: { s: 'img[src*="mandu-02"] >> nth=-1', at: 't', pad: 5 }, 2: { s: '.emoji-close-btn', at: 't' } } }, t: ['| **더하기**를 누르고 **이모티콘**을 누르면 나옵니다.', '1 마음에 드는 **그림**을 누르세요. 바로 보내집니다.', '2 닫으려면 **X**를 누르세요.'] },
  ], note: '위쪽 줄의 노란 얼굴을 누르면 다른 이모지를 고를 수 있습니다.' },

  { ch: D, title: '마음 표시하기', sub: '답을 쓰지 않아도 읽었다고 알려 줄 수 있습니다.', rows: [
    { f: { key: 'react-1', go: room('r-emma', p => hold(p, 'a5')), m: { 1: { s: '#mod-sheet .rx-bar', pad: 0 } } }, t: ['| 받은 글을 **길게 누르면** 이 창이 나옵니다.', '1 마음에 드는 **그림**을 누르세요.'] },
    { f: { key: 'react-2', go: room('r-emma', null, { docs: { 'rooms/r-emma/messages/a5': { ...DOCS['rooms/r-emma/messages/a5'], reactions: { [ME]: ['❤️'] } } } }), m: { 2: { s: '[data-mid=a5] .rx-chip', at: 'b', pad: 4 } } }, t: ['> 글 아래에 그림이 붙습니다.', '2 한 번 더 누르면 지워집니다.'] },
  ] },

  { ch: D, id: 'edit', title: '보낸 글 고치기', sub: '보낸 지 1시간 안에만 됩니다.', rows: [
    { f: { key: 'edit-1', go: room('r-emma', p => hold(p, 'a4')), m: { 1: { s: sheetBtn('메시지 수정'), pad: -2 } } }, t: ['| 내가 보낸 글을 **길게 누르세요**.', '1 **메시지 수정**을 누르세요.'] },
    { f: { key: 'edit-2', go: room('r-emma', async p => { await hold(p, 'a4'); await p.click(sheetBtn('메시지 수정')); await p.waitForTimeout(300); await p.fill('#msg-input', '좋아요! 내일 봬요.'); await p.evaluate(() => document.activeElement.blur()); }), m: { 2: { s: '#msg-input', at: 't', dx: 40 }, 3: { s: '#chat-screen .send-btn', at: 't' } } }, t: ['2 글을 고치세요.', '3 **보내기**를 누르세요.', '> 상대에게도 고친 글이 새로 번역되어 보입니다.'] },
  ], note: '고친 글 옆에는 **수정됨**이라고 나옵니다.' },

  { ch: D, title: '보낸 글 지우기', sub: '보낸 지 1시간 안에만 됩니다.', rows: [
    { f: { key: 'del-1', go: room('r-emma', p => hold(p, 'a4')), m: { 1: { s: sheetBtn('메시지 삭제'), pad: -2 } } }, t: ['| 내가 보낸 글을 **길게 누르세요**.', '1 **메시지 삭제**를 누르세요.'] },
    { f: { key: 'del-1b', go: room('r-emma', async p => { await hold(p, 'a4'); await p.click(sheetBtn('메시지 삭제')); await p.waitForTimeout(200); }), m: { 2: { s: sheetBtn('모두에게서 삭제'), pad: -2 } } }, g: .8, t: ['2 **모두에게서 삭제**를 누르세요.'] },
    { f: { key: 'del-2', go: room('r-emma', null, { docs: { 'rooms/r-emma/messages/a4': { uid: ME, displayName: '김만두', text: '', deleted: true, createdAt: min(9) } } }), m: { 3: { s: '[data-mid=a4] .msg-bubble', at: 't' } } }, t: ['3 상대 화면에서도 글이 지워지고 이렇게 나옵니다.'] },
  ], note: '되돌릴 수 없습니다. 상대가 이미 읽었을 수도 있습니다.' },

  { ch: D, title: '글 복사하기', sub: '다른 앱에 붙여 넣을 때 씁니다.', rows: [
    { f: { key: 'copy', go: room('r-emma', p => hold(p, 'a5')), m: { 1: { s: sheetBtn('복사') + ' >> nth=0', pad: -2 }, 2: { s: sheetBtn('번역문 복사'), pad: -2 } } }, t: ['| 받은 글을 **길게 누르세요**.', '1 **복사**는 상대가 실제로 쓴 글을 복사합니다.', '2 **번역문 복사**는 한국어 번역을 복사합니다.', '> 다른 곳에서 길게 눌러 **붙여넣기** 하세요.'] },
  ] },

  { ch: D, title: '이 방만 알림 끄기', sub: '다른 방 알림은 그대로 옵니다.', rows: [
    { f: { key: 'mute-1', go: room('r-team'), m: { 1: { s: '#chat-bell', at: 'b' } } }, t: ['1 대화방 위쪽 **종**을 누르세요.'] },
    { f: { key: 'mute-2', go: inRoom('r-team', () => toggleRoomMute()), m: { 2: { s: '#chat-bell', at: 'b' } } }, t: ['> 종에 줄이 그어지면 꺼진 것입니다.', '2 다시 누르면 켜집니다.'] },
  ] },

  { ch: D, title: '상대 이름 바꾸기', sub: '내 휴대폰에서만 바뀝니다. 상대는 모릅니다.', rows: [
    { f: { key: 'nick-1', go: inRoom('r-emma', () => openChatSafetyMenu()), m: { 1: { s: sheetBtn('상대 이름 바꾸기'), pad: -2 } } }, t: ['| 대화방 오른쪽 위 **점 세 개**를 누르세요.', '1 **상대 이름 바꾸기**를 누르세요.'] },
    { f: { key: 'nick-2', go: room('r-emma', async p => { await p.evaluate(() => openPeerNick('emma', 'Emma')); await p.waitForTimeout(120); await p.fill('.peer-nick-input', '뉴욕 엠마 사장님'); await p.evaluate(() => document.activeElement.blur()); }), m: { 2: '.peer-nick-input', 3: { s: sheetBtn('저장'), pad: -2 } } }, g: .85, t: ['2 알아보기 쉬운 **이름**을 적으세요.', '3 **저장**을 누르세요.'] },
  ], note: '외국 이름이 헷갈릴 때 “부산 바이어”처럼 적어 두면 편합니다.' },

  { ch: D, title: '대화를 파일로 저장하기', sub: '원래 글과 번역이 함께 저장됩니다.', rows: [
    { f: { key: 'export-1', go: inRoom('r-emma', () => openChatSafetyMenu()), m: { 1: { s: sheetBtn('대화 내보내기'), pad: -2 } } }, t: ['| 대화방 오른쪽 위 **점 세 개**를 누르세요.', '1 **대화 내보내기**를 누르세요.'] },
    { f: { key: 'export-2', go: inRoom('r-emma', () => openChatExport()), m: { 2: { s: [sheetBtn('최근 7일'), sheetBtn('날짜 직접 고르기')], pad: -2 } } }, g: 1.12, t: ['2 저장할 **기간**을 누르세요.', '> 날짜, 이름, 글, 번역이 적힌 파일이 생깁니다.'] },
  ], note: '번역을 새로 하지 않으므로 번역 글자는 줄지 않습니다.' },

  { ch: D, title: '대화방 지우기', sub: '내 목록에서만 사라집니다.', rows: [
    { f: { key: 'rmroom', go: app(), m: { 1: { s: '.room-item:has-text("Emma") .room-del', at: 'b', pad: 5 } }, y: [0, 720] }, t: ['1 **채팅** 목록에서 **휴지통**을 누르세요.', '> 정말 지울지 물으면 **확인**을 누르세요.', '| 상대에게는 대화가 그대로 남습니다.'] },
  ], note: '상대가 새 메시지를 보내면 그 방이 다시 나타납니다. 다시 받고 싶지 않으면 차단하세요([[block]]).' },

  { ch: D, id: 'fail', title: '글이 안 보내졌을 때', sub: '쓴 글은 없어지지 않습니다.', rows: [
    { f: { key: 'fail-1', go: room('r-emma', null, { local: { ['mandu_outbox_' + ME]: JSON.stringify([{ id: 'x1', room: 'r-emma', at: NOW - 60e3, msg: { uid: ME, displayName: '김만두', text: '우산을 가져갈게요.' } }]) } }), m: { 1: { s: '.msg-out-fail button:has-text("다시 보내기")', at: 'b', pad: -2, dx: -10 }, 2: { s: '.msg-out-fail button:has-text("삭제")', at: 'b', pad: -2, dx: 4 } } }, t: ['| 글 아래에 빨간 글씨로 **보내지 못했어요**라고 나옵니다.', '1 **다시 보내기**를 누르세요.', '2 보낼 필요가 없으면 **삭제**를 누르세요.'] },
  ], note: '인터넷이 잠깐 끊긴 때에는 다시 이어지면 저절로 보내집니다.' },

  // ── E. 번역 잘 쓰기 ──
  { ch: E, id: 'badtr', title: '번역이 이상할 때', sub: '알려 주시면 번역이 좋아집니다.', rows: [
    { f: { key: 'bad-1', go: room('r-emma', p => hold(p, 'a5')), m: { 1: { s: sheetBtn('번역이 이상해요'), pad: -2 } } }, t: ['| 받은 글을 **길게 누르세요**.', '1 **번역이 이상해요**를 누르세요.'] },
    { f: { key: 'bad-2', go: room('r-emma', async p => { await hold(p, 'a5'); await p.click(sheetBtn('번역이 이상해요')); }), m: { 2: { s: [sheetBtn('뜻이 틀려요'), sheetBtn('기타')], pad: -2 } } }, g: 1.1, t: ['2 **이유**를 하나 누르세요.', '> 고맙다는 글이 나오면 다 된 것입니다.'] },
  ], note: '**짧은 문장**으로, **누가 무엇을** 하는지 넣어 쓰면 번역이 훨씬 정확합니다.' },

  { ch: E, id: 'dict', title: '내 사전 만들기', sub: '자주 쓰는 말을 저장하면 늘 같은 번역으로 보입니다.', rows: [
    { f: { key: 'dict-1', go: settings(), m: { 1: setRow('자주 쓰는 표현 등록') } }, g: .62, t: ['1 **설정**에서 **자주 쓰는 표현 등록**을 누르세요.'] },
    { f: { key: 'dict-2', go: app(async p => { await p.evaluate(() => showDictSheet()); await p.fill('#dict-input', '포장해 드릴까요?'); await p.waitForTimeout(1200); await p.evaluate(() => document.activeElement.blur()); }, { width: 430, height: 760, docs: { ['users/' + ME + '/mydict/w1']: { orig: '많이 맵지 않아요.', trans: 'It’s not too spicy.', from: 'ko', to: 'en', createdAt: min(900) } }, reply: u => u === '/api/translate' ? { translated: 'Would you like it to go?', engine: 'ai' } : null }), m: { 2: { s: '#dict-to', at: 't' }, 3: '#dict-input', 4: { s: '.dict-add-btn', at: 'b' } } }, t: ['2 **어느 나라 말**로 바꿀지 고르세요.', '3 **자주 쓰는 말**을 적으세요. 아래에 번역이 나옵니다.', '4 **저장**을 누르세요.'] },
  ] },

  { ch: E, id: 'slow', title: '번역이 늦게 나올 때', sub: '기다리면 저절로 나옵니다.', rows: [
    { f: { key: 'slow-1', go: room('r-emma', async p => { await p.evaluate(() => { document.querySelector('[data-mid=a5]').remove(); const n = document.createElement('div'); document.querySelector('[data-mid=a4]').appendChild(n); _trSayNap(n, _trLine(n, '')); }); }), m: { 1: { s: '.msg-translated.nap', at: 'b', pad: 6, dy: 9 } } }, t: ['1 한동안 아무도 쓰지 않으면 이 글이 나올 수 있습니다. **1분쯤** 기다리세요.', '| 글은 이미 보내졌습니다. 다시 쓰지 않아도 됩니다.'] },
    { f: { key: 'slow-2', go: room('r-emma', async p => { await p.evaluate(() => { const w = document.querySelector('[data-mid=a5]'); w.querySelector('.msg-bubble').textContent = 'See you at 3 tomorrow!'; _trFailLine(w.querySelector('.msg-translated'), () => {}); }); }), m: { 2: { s: '.msg-tr-retry', at: 'b', pad: 3 } } }, g: .8, t: ['2 **번역하지 못했어요**라고 나오면 **다시 번역**을 누르세요.'] },
  ] },

  { ch: E, id: 'usage', title: '남은 번역 글자 보기', sub: '무료로 매달 5,000자를 번역할 수 있습니다.', rows: [
    { f: { key: 'usage', go: settings(null, { docs: { ['users/' + ME]: { ...DOCS['users/' + ME], usage: { '2027_1': 2460 } } } }), m: { 1: { s: ['#usage-used-lbl', '#usage-limit-lbl'], at: 't', pad: 4 }, 2: '#usage-log-btn' } }, t: ['| 아래 **설정**을 누르세요.', '1 **이번 달에 쓴 글자**와 **쓸 수 있는 글자**입니다.', '2 **이번 달 사용 내역**을 누르면 어디에 썼는지 나옵니다.'] },
  ], note: '**보낸 사람**의 글자가 줄어듭니다. 받는 사람은 줄지 않습니다. 언어가 두 가지인 방에서는 두 배로 줄어듭니다.' },

  // ── F. 친구 ──
  { ch: F, title: '즐겨찾기와 숨기기', rows: [
    { f: { key: 'fr-1', go: app(async p => { await p.evaluate(() => switchTab('friends')); await tall(p, 980); await p.waitForTimeout(400); }), m: { 1: { s: '#user-list .user-item:has-text("박지호") .friend-more', at: 'l', dx: -6 } } }, t: ['1 **친구** 화면에서 이름 옆 **점 세 개**를 누르세요.'] },
    { f: { key: 'fr-2', go: app(async p => { await p.evaluate(() => switchTab('friends')); await p.waitForTimeout(500); await p.evaluate(() => openFriendMenu(usersMap.jiho)); }), m: { 2: { s: sheetBtn('즐겨찾기에 추가'), pad: -2 }, 3: { s: sheetBtn('친구 숨기기'), pad: -2 } } }, t: ['2 **즐겨찾기에 추가**하면 맨 위에 나옵니다.', '3 **친구 숨기기**를 누르면 목록에서 안 보입니다.'] },
  ], note: '숨긴 친구는 **설정** 아래쪽 **숨긴 친구**에서 되돌립니다.' },

  { ch: F, id: 'block', title: '차단하고 신고하기', sub: '모르는 사람이 귀찮게 할 때 쓰세요.', rows: [
    { f: { key: 'block-1', go: inRoom('r-linh', () => openChatSafetyMenu()), m: { 1: { s: sheetBtn('이 사용자 신고하기'), pad: -2 }, 2: { s: sheetBtn('이 사용자 차단하기'), pad: -2 } } }, g: 1.1, t: ['| 대화방 오른쪽 위 **점 세 개**를 누르세요.', '1 **신고하기**는 만두 운영자에게 알립니다.', '2 **차단하기**를 누르면 그 사람의 메시지가 오지 않습니다.'] },
    { f: { key: 'block-2', go: settings(), m: { 3: setRow('차단한 사용자') } }, g: .75, t: ['3 차단을 풀려면 **설정** 아래쪽 **차단한 사용자**를 누르세요.'] },
  ], note: '차단해도 상대에게 알려 주지 않습니다.' },

  // ── G. 매장 사장님 ──
  { ch: G, id: 'store', title: '매장 설정 열기', sub: '외국인 손님이 오는 가게를 위한 기능입니다.', rows: [
    { f: { key: 'st-1', go: settings(), m: { 1: setRow('매장 설정') } }, g: .8, t: ['1 **설정**에서 **매장 설정**을 누르세요.'] },
    { f: { key: 'st-2', go: store(null, STORE_DOC({})), y: [0, 480] }, g: 1.2, t: ['> 손님 수, 테이블 QR, 통역, 자동 인사말이 한 화면에 있습니다. 위로 밀며 보세요.'] },
  ], note: '손님은 가입하지 않아도 되고, 손님의 번역 글자는 **사장님 것**에서 줄어듭니다.' },

  { ch: G, id: 'tableqr', title: '테이블 QR 만들기', sub: '손님이 찍으면 자기 나라 말로 말을 걸 수 있습니다.', rows: [
    { f: { key: 'tq-1', go: store(null, STORE_DOC({})), m: { 1: { s: '.store-qr-btns button:has-text("이미지 저장")', at: 't' }, 2: { s: '.store-qr-btns button:has-text("인쇄")', at: 't' } } }, g: .62, t: ['1 **이미지 저장**은 사진으로 저장합니다.', '2 **인쇄·PDF**는 바로 인쇄합니다.'] },
    { f: { key: 'tq-2', go: async () => { const p = await app(null, STORE_DOC({}))(); const src = await p.evaluate(() => buildQrPrintCanvas().toDataURL('image/png')); await p.setViewportSize({ width: 390, height: 550 }); await p.setContent(`<body style="margin:0"><img src="${src}" style="width:390px;display:block"></body>`); return p; } }, g: 1.4, t: ['> 가게 이름과 QR이 들어간 안내판이 나옵니다.', '| 크기는 엽서만 합니다(A6). 꽂이에 넣어 **테이블이나 계산대**에 세워 두세요.'] },
  ], note: '가게 이름은 내 이름으로 나옵니다. 바꾸려면 [[name]]을 보세요.' },

  { ch: G, title: '손님 첫 화면에 안내 넣기', sub: '손님이 이름을 적기 전에 보입니다.', rows: [
    { f: { key: 'wel-1', go: store(null, STORE_DOC({ welcomeOn: true, welcome: '어서 오세요! 메뉴와 예약을 편하게 물어보세요.\nWelcome! Ask us anything.' })), m: { 1: { s: '#store-welcome-toggle', at: 'l', pad: 5, dx: -10 }, 2: '#store-welcome' } }, t: ['1 **손님 첫 화면 안내**를 켜세요. 보라색이 켜진 것입니다.', '2 손님에게 할 **말**을 적으세요.', '> 맨 아래 **저장**을 꼭 누르세요.'] },
    { f: { key: 'wel-2', go: () => open('/?u=kim_mandu', { locale: 'ja-JP', user: { uid: 'x' }, docs: STORE_DOC({ welcomeOn: true, welcome: '어서 오세요! 메뉴와 예약을 편하게 물어보세요.\nWelcome! Ask us anything.' }).docs }), m: { 3: '#guest-welcome' } }, t: ['3 손님의 첫 화면에는 **적은 그대로** 나옵니다.', '> 대화방에 들어가면 손님 나라 말로 번역되어 한 번 더 나옵니다.'] },
  ], note: '첫 화면 글은 번역되지 않으니 **영어를 함께** 적으면 좋습니다.' },

  { ch: G, id: 'greet', title: '자동 인사말', sub: '손님이 들어오면 만두가 먼저 인사합니다.', rows: [
    { f: { key: 'gr-1', go: store(null, STORE_DOC({ greetOn: true, greeting: '어서 오세요! 궁금한 점을 편하게 물어보세요.' })), m: { 1: { s: '#store-greet-toggle', at: 'l', pad: 5, dx: -10 }, 2: '#store-greeting' } }, t: ['1 **자동 인사말**을 켜세요.', '2 **인사말**을 한국어로 적으세요.'] },
    { f: { key: 'gr-2', go: store(null, STORE_DOC({})), m: { 3: '.store-save' }, max: 230 }, g: .62, t: ['3 맨 아래 **저장**을 누르세요.'] },
    { f: { key: 'gr-3', go: room(GR), y: [98, 300] }, g: .8, t: ['> 손님이 들어오면 저절로 올라가고, 손님 나라 말로 번역됩니다.'] },
  ] },

  { ch: G, title: '자리를 비울 때', sub: '쉬는 날이나 문 닫은 뒤에 켜 두세요.', rows: [
    { f: { key: 'aw-1', go: store(null, STORE_DOC({ awayOn: true, awayMsg: '지금은 영업시간이 아니에요. 오전 11시에 다시 열어요.' })), m: { 1: { s: '#store-away-toggle', at: 'l', pad: 5, dx: -10 }, 2: '#store-away' } }, g: 1.4, t: ['1 **부재 중 자동 응답**을 켜세요.', '2 손님에게 할 **말**을 적으세요. 다시 여는 시간을 넣으면 좋습니다.'] },
    { f: { key: 'aw-2', go: store(null, STORE_DOC({})), m: { 3: '.store-save' }, max: 230 }, g: .7, t: ['3 맨 아래 **저장**을 누르세요.', '> 손님이 글을 보내면 저절로 답합니다.'] },
  ], note: '자리로 돌아오면 **꼭 끄고 저장**하세요. 같은 손님에게는 1시간에 한 번만 보냅니다.' },

  { ch: G, title: '자주 쓰는 답변 넣어 두기', sub: '같은 말을 여러 번 쓰지 않아도 됩니다.', rows: [
    { f: { key: 'qk-1', go: store(async p => { await p.fill('#store-quick-input', '와이파이 비밀번호는 벽에 있어요.'); await p.evaluate(() => document.activeElement.blur()); }, STORE_DOC({ quick: ['주차는 건물 뒤에 하시면 돼요.', '카드로 계산하실 수 있어요.'] })), m: { 1: '#store-quick-input', 2: { s: '.store-add button', at: 'r', dx: -4, dy: 26 } } }, g: 1.3, t: ['1 자주 하는 **말**을 적으세요.', '2 **추가**를 누르세요. 20개까지 넣을 수 있습니다.'] },
    { f: { key: 'qk-2', go: store(null, STORE_DOC({})), m: { 3: '.store-save' }, max: 230 }, g: .7, t: ['3 맨 아래 **저장**을 누르세요.'] },
  ], note: '가격, 주차, 화장실, 와이파이, 예약처럼 매일 듣는 질문부터 넣어 보세요.' },

  { ch: G, title: '자주 쓰는 답변 보내기', rows: [
    { f: { key: 'qr-1a', go: inRoom(GR, () => toggleAttachMenu()), m: { 1: { s: '#attach-menu-btn', at: 'r' }, 2: '#quick-reply-menu-btn' } }, g: 1.12, t: ['1 손님 대화방에서 **더하기**를 누르세요.', '2 **자주 쓰는 답변**을 누르세요.'] },
    { f: { key: 'qr-2a', go: room(GR, async p => { await p.evaluate(() => openQuickReplies()); await p.waitForTimeout(300); }, STORE_DOC({ quick: ['주차는 건물 뒤에 하시면 돼요.', '카드로 계산하실 수 있어요.', '와이파이 비밀번호는 벽에 있어요.'] })), m: { 3: { s: sheetBtn('카드로 계산'), pad: -2 } } }, g: .85, t: ['3 보낼 **답변**을 누르세요.', '> 글 쓰는 곳에 들어갑니다. **보내기**를 누르면 번역되어 갑니다.'] },
  ] },

  { ch: G, title: '직원과 함께 답하기', sub: '손님 대화방에 직원도 함께 들어갑니다.', rows: [
    { f: { key: 'sf-1', go: store(async p => { await p.evaluate(() => { const e = [...document.querySelectorAll('#store-staff-list > *')].find(x => /박지호/.test(x.textContent)); (e.querySelector('input') || e).click(); }); }, STORE_DOC({})), m: { 1: '#store-staff-list > *:has-text("박지호")' } }, g: 1.35, t: ['| 먼저 직원과 만두로 대화를 한 번 하세요. 그래야 목록에 나옵니다.', '1 함께할 **직원**을 누르세요. 10명까지 됩니다.'] },
    { f: { key: 'sf-2', go: store(null, STORE_DOC({})), m: { 2: '.store-save' }, max: 230 }, g: .7, t: ['2 맨 아래 **저장**을 누르세요.'] },
  ], note: '저장한 뒤 **새로 들어오는 손님**부터 직원에게도 보입니다.' },

  { ch: G, id: 'one', title: '한 화면으로 대화하기', sub: '손님과 휴대폰 하나를 같이 보며 말합니다.', rows: [
    { f: { key: 'one-1', go: room(GR), m: { 1: { s: '#one-screen-btn', at: 'b' } } }, g: .6, t: ['1 QR로 들어온 손님 대화방에서 **한 화면으로 대화**를 누르세요.'] },
    { f: { key: 'one-2', go: inRoom(GR, () => openOneScreen(), { init: fakeMic, height: 520 }), m: { 2: { s: '.one-side.guest .one-mic', at: 't' }, 3: { s: '.one-side.host .one-mic', at: 't' }, 4: { s: '.one-end', at: 'b' } } }, g: 1.6, t: ['2 **손님**은 왼쪽 단추를 누르고 말합니다.', '3 **나**는 오른쪽 단추를 누르고 말합니다.', '> 말을 멈추면 글과 번역이 크게 나옵니다.', '4 다 끝나면 **끝내기**를 누르세요.'] },
  ] },

  { ch: G, id: 'talk', title: '마주보기 통역 열기', sub: '손님이 QR을 찍지 않아도 됩니다. 말로만 합니다.', rows: [
    { f: { key: 'tk-1', go: store(null, STORE_DOC({})), m: { 1: 'button:has-text("통역 화면 열기")' } }, t: ['1 **매장 설정**에서 **통역 화면 열기**를 누르세요.'] },
    { f: { key: 'tk-2', go: async () => { const p = await open('/talk/', { init: fakeMic }); await p.waitForSelector('#gate:not(.hidden)'); await p.evaluate(() => auth.signInWithEmailAndPassword('me@example.com', 'x')); await p.waitForFunction(() => document.getElementById('gate').classList.contains('hidden')); await p.waitForTimeout(600); return p; }, m: { 2: { s: '#pickGrid button:has-text("日本語"), #pickGrid > *:has-text("日本語")', at: 't' } } }, g: 1.25, t: ['2 **손님 나라 말**을 누르세요.', '> 통역 화면이 열립니다.'] },
  ], note: '영업을 시작할 때 켜 두면 손님이 왔을 때 바로 번역됩니다.' },

  { ch: G, title: '마주보기 통역 하기', sub: '휴대폰을 손님과 나 사이에 눕혀 놓으세요.', rows: [
    { f: { key: 'tk-3', go: async () => {
      const say = { '몇 분이세요?': '何名様ですか？', '二人です。': '두 명이에요.' };
      const p = await open('/talk/', { init: () => { sessionStorage.setItem('talk_picked', '1'); localStorage.setItem('talk_langs', '{"A":"ko","B":"ja"}'); window.SpeechRecognition = class { start() { window.__mic = this; } stop() { this.onend(); } abort() {} }; Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speak() {} } }); }, reply: (u, b) => u === '/api/translate' ? { translated: say[JSON.parse(b).text] || '', engine: 'ai' } : null });
      await p.waitForSelector('#gate:not(.hidden)'); await p.evaluate(() => auth.signInWithEmailAndPassword('me@example.com', 'x')); await p.waitForFunction(() => document.getElementById('gate').classList.contains('hidden')); await p.waitForTimeout(300);
      for (const [s, t] of [['A', '몇 분이세요?'], ['B', '二人です。']]) { await p.click('#mic' + s); await hear(p, t); await p.waitForTimeout(700); }
      return p;
    }, m: { 1: { s: '#micA', at: 'r' }, 2: { s: '#micB', at: 'l' }, 3: { s: '#chipB', at: 'l', dx: -8 }, 4: { s: '#btnClear', at: 'b' } }, y: [0, 720] }, t: ['1 **나**는 아래쪽 마이크를 누르고 말합니다.', '2 **손님**은 위쪽 마이크를 누르고 말합니다. 손님 쪽은 거꾸로 나옵니다.', '> 번역이 크게 나오고 소리로도 읽어 줍니다.', '3 손님 **언어**를 바꾸는 곳입니다.', '4 다음 손님을 받기 전에 **지우세요**.'] },
  ], note: '번역 글자는 내 것에서 줄어듭니다. 통역한 말은 대화방에 남지 않습니다.' },

  { ch: G, title: '손님 수와 하루 한도 보기', sub: '번역 글자가 언제 다 떨어질지 미리 봅니다.', rows: [
    { f: { key: 'da-1', go: store(null, STORE_DOC({})), m: { 1: { s: '#store-dash', pad: 7 } } }, g: 1.15, t: ['1 이번 달 **번역한 손님 수**, 손님 나라, **남은 글자**가 나옵니다.'] },
    { f: { key: 'da-2', go: store(null, STORE_DOC({})), m: { 2: '#store-guest-daily' } }, t: ['2 손님 **한 명이 하루에** 쓸 수 있는 글자를 정합니다. 처음에는 2천 자입니다.', '> 바꾸면 **저장**을 누르세요.'] },
  ], note: '무료로 쓸 때는 손님이 한 달 한도의 **절반**까지만 씁니다. 나머지는 사장님 몫으로 남습니다.' },

  // ── H. 설정 ──
  { ch: H, id: 'name', title: '내 이름과 사진 바꾸기', rows: [
    { f: { key: 'nm-1', go: run(() => switchTab('settings')), m: { 1: { s: '.spc-edit', at: 'b' } } }, g: .7, t: ['1 **설정** 맨 위 **EDIT**를 누르세요.'] },
    { f: { key: 'nm-2', go: run(() => showProfile()), m: { 2: { s: '#pe-photo-label', at: 'r', pad: 4, dx: 8 }, 3: '#pe-name', 4: { s: '.pe-save-btn', at: 'b' } } }, g: 1.25, t: ['2 **사진기**를 누르고 새 사진을 고르세요.', '3 **이름**을 고치세요.', '4 **저장**을 누르세요.'] },
  ], note: '가게를 하시면 이름에 **가게 이름**을 적으세요. 테이블 QR에도 이 이름이 나옵니다.' },

  { ch: H, title: '알림 소리 바꾸기', rows: [
    { f: { key: 'sd-1', go: settings(), m: { 1: setRow('알림음') + ' >> nth=0' } }, g: .7, t: ['1 **설정**에서 **알림음**을 누르세요.'] },
    { f: { key: 'sd-2', go: run(() => { switchTab('settings'); openSoundPicker(); }), m: { 2: { s: sheetBtn('밝은 여자 목소리'), pad: -2 } } }, g: 1.3, t: ['2 마음에 드는 **소리**를 누르세요.', '> 소리가 한 번 나고 바로 바뀝니다. 마음에 안 들면 다시 열어 다른 것을 고르세요.'] },
  ], note: '방마다 다른 소리를 쓰려면 대화방의 **점 세 개**를 누르고 **이 방 알림음**을 고르세요.' },

  { ch: H, title: '어두운 화면으로 바꾸기', sub: '밤에 눈이 부실 때 쓰세요.', rows: [
    { f: { key: 'dk-1', go: settings(), m: { 1: setRow('다크 모드') } }, g: .8, t: ['1 **설정**에서 **다크 모드**를 누르세요.'] },
    { f: { key: 'dk-2', go: room('r-emma', p => p.evaluate(() => toggleTheme())), y: [0, 460] }, g: 1.2, t: ['> 화면이 이렇게 어두워집니다.', '| 한 번 더 누르면 밝은 화면으로 돌아옵니다.'] },
  ] },

  { ch: H, id: 'ref', title: '친구에게 만두 소개하기', sub: '친구가 번역 글자 5,000자를 더 받습니다.', rows: [
    { f: { key: 'rf-1', go: settings(), m: { 1: setRow('내 추천 링크 복사') } }, t: ['1 **설정**에서 **내 추천 링크 복사**를 누르세요.', '> 카카오톡에 **붙여넣기** 해서 친구에게 보내세요.', '| 친구가 그 링크로 가입하면 30일 동안 쓸 수 있는 **5,000자**를 받습니다.'] },
  ], note: '링크로 가입하지 못했으면, 가입하고 **7일 안에** 친구가 설정에서 내 만두 ID를 넣어도 됩니다.' },

  { ch: H, title: '로그아웃과 탈퇴', sub: '보통은 하지 않아도 됩니다.', rows: [
    { f: { key: 'out-1', go: settings(), m: { 1: '.signout-btn' } }, g: .85, t: ['1 **설정** 아래쪽 **로그아웃**을 누르세요.', '| 휴대폰을 바꾸거나 남에게 줄 때만 하세요.'] },
    { f: { key: 'out-2', go: settings(), m: { 2: setRow('회원 탈퇴') } }, t: ['2 **회원 탈퇴**는 맨 아래에 있습니다. 내 계정과 사전이 지워지고 **되돌릴 수 없습니다**.'] },
  ], note: '새 휴대폰에서 **같은 방법**으로 로그인하면 대화가 그대로 나옵니다.' },

  // ── I. 도움말 ──
  { ch: I, title: '앱에서 사용방법 보기', sub: '이 책자가 없을 때 보세요.', rows: [
    { f: { key: 'hp-1', go: settings(), m: { 1: setRow('사용방법') } }, g: .8, t: ['1 **설정** 위쪽 **사용방법**을 누르세요.'] },
    { f: { key: 'hp-2', go: run(() => openHelp()), y: [0, 480] }, g: 1.2, t: ['> 궁금한 것을 누르면 설명이 펼쳐집니다.'] },
  ] },
  { ch: I, id: 'nopush', title: '자주 묻는 질문 1', faq: [
    ['새 메시지 알림이 안 와요', '휴대폰 **설정 → 애플리케이션 → MANDU → 알림**이 켜져 있는지 보세요. 그다음 만두에서 **알림 테스트**를 해 보세요([[push]]).'],
    ['한 사람 알림만 안 와요', '그 대화방 위쪽 **종**에 줄이 그어져 있으면 누르세요. 다시 켜집니다.'],
    ['알림은 오는데 소리가 안 나요', '휴대폰이 **진동이나 무음**인지 보세요. 휴대폰 설정에서 MANDU 알림을 **소리**로 바꾸세요.'],
    ['번역이 안 나오고 원래 글만 보여요', '보낸 사람의 이번 달 **번역 글자**가 다 떨어졌을 수 있습니다([[usage]]). 늦게 나오는 때도 있습니다([[slow]]).'],
    ['상대도 돈을 내야 하나요', '아닙니다. 상대는 무료이고 가입하지 않아도 됩니다.'],
  ] },
  { ch: I, title: '자주 묻는 질문 2', faq: [
    ['예전 대화가 안 보여요', '**다른 방법으로 로그인**했을 수 있습니다. 로그아웃하고 처음 가입한 방법(카카오나 Google)으로 다시 들어가세요.'],
    ['손님과의 대화가 사라졌어요', '가입하지 않은 손님과의 방은 **7일** 동안 대화가 없으면 지워집니다. **설정 → 게스트 대화방 자동 삭제**에서 바꿀 수 있습니다.'],
    ['Google 로그인이 안 돼요', '카카오톡 안에서 열면 막혀 있습니다([[inapp]]).'],
    ['비밀번호를 잊었어요', '로그인 화면에서 **다른 방법으로 시작하기**를 누르고 **비밀번호 찾기**를 누르세요. 이메일로 가입한 분만 해당됩니다.'],
    ['글이 안 보내져요', '와이파이나 데이터가 켜져 있는지 보세요. 쓴 글은 남아 있습니다([[fail]]).'],
  ] },
  { ch: I, title: '자주 묻는 질문 3', faq: [
    ['번역 글자가 다 떨어졌어요', '다음 달이 되면 다시 채워집니다. 더 필요하면 **mandu.bizmy.net**의 설정에서 요금제를 고를 수 있습니다.'],
    ['모르는 사람이 말을 걸어요', '차단하세요([[block]]). 설정에서 **@만두ID로 나를 찾을 수 있어요**를 끄면 모르는 사람이 찾지 못합니다.'],
    ['화면이 이상하거나 멈췄어요', '만두를 완전히 닫았다가 다시 여세요. 휴대폰을 껐다 켜도 됩니다.'],
    ['말한 것이 잘못 적혀요', '조용한 곳에서 휴대폰을 가까이 두고 **천천히** 말하세요. 잘못 보낸 글은 1시간 안에 고칠 수 있습니다([[edit]]).'],
  ], end: '그래도 안 되면 메일로 물어보세요.<br>3영업일 안에 답해 드립니다.' },
];
