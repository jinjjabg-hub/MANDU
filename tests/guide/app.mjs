// 사용 안내 책자 — 진짜 만두 화면을 보기 자료(가짜 로그인·가짜 대화)로 띄운다. 진짜 서버·데이터베이스에는 아무것도 보내지 않는다.
// 가짜 Firebase 는 브라우저 검사와 같은 것(tests/frontend/fake-firebase.js)을 쓴다.
import http from 'http';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '../..');
export const OUT = path.join(HERE, 'out');
const CACHE = path.join(OUT, 'cache');
fs.mkdirSync(CACHE, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const full = path.join(ROOT, p);
  if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream' });
  fs.createReadStream(full).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
export const BASE = `http://127.0.0.1:${server.address().port}`;
export const browser = await chromium.launch();
export const stop = async () => { await browser.close(); server.close(); };

// 화면 글꼴·아이콘은 구글에서 한 번 받아 둔다
const UA = 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
function cached(url) {
  const f = path.join(CACHE, createHash('sha1').update(url).digest('hex'));
  if (!fs.existsSync(f)) execFileSync('curl', ['-sSfL', '-A', UA, '-o', f, url]);
  return fs.readFileSync(f);
}

// 구글 글꼴·아이콘 요청이면 받아 둔 것으로 답한다
export function fontReply(route) {
  const u = new URL(route.request().url());
  if (!/^fonts\.(googleapis|gstatic)\.com$/.test(u.host)) return null;
  return route.fulfill({ status: 200, contentType: u.host.includes('googleapis') ? 'text/css' : 'font/woff2', headers: { 'Access-Control-Allow-Origin': '*' }, body: cached(u.href) });
}

const FAKE_FB = fs.readFileSync(path.join(ROOT, 'tests/frontend/fake-firebase.js'), 'utf8')
  .replace("makeUser({ uid: 'teacher-' + email.split('@')[0], email, displayName: '테스트 교수', emailVerified: true })", 'makeUser(Object.assign({ email, emailVerified: true }, window.__GUIDE_USER))');
if (!FAKE_FB.includes('__GUIDE_USER')) throw new Error('fake-firebase.js 의 이메일 로그인 부분이 바뀌었어요 — app.mjs 의 바꿔 넣기를 맞춰 주세요');

// ── 보기 자료: 지어낸 사람들 ──────────────────────────
export const NOW = Date.parse('2027-01-05T14:10:00+09:00');
export const min = m => ({ __ts: NOW - m * 60e3 });
export const ME = 'teacher-me';
const face = (bg, skin, hair, top, style) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${bg}"/>
<path d="M18 120c2-24 20-32 42-32s40 8 42 32z" fill="${top}"/><rect x="50" y="74" width="20" height="22" rx="9" fill="${skin}"/>
${style === 'long' ? `<path d="M28 54c0-24 14-36 32-36s32 12 32 36v34c-6 4-12 3-14-2V52H42v34c-2 5-8 6-14 2z" fill="${hair}"/>` : ''}
<ellipse cx="60" cy="57" rx="23" ry="26" fill="${skin}"/>
${style === 'long' ? `<path d="M36 54c2-18 12-25 25-25 14 0 22 8 23 25-10-3-18-8-23-15-5 8-14 13-25 15z" fill="${hair}"/>` : style === 'bun' ? `<circle cx="60" cy="18" r="11" fill="${hair}"/><path d="M35 56c0-20 10-29 25-29s25 9 25 29c-5-9-12-14-25-14s-20 5-25 14z" fill="${hair}"/>` : `<path d="M35 54c-2-22 9-32 26-32s27 10 24 32c-3-7-6-11-10-13-9 3-22 3-30 0-5 2-8 6-10 13z" fill="${hair}"/>`}
<circle cx="51" cy="59" r="2.6" fill="#2b2030"/><circle cx="69" cy="59" r="2.6" fill="#2b2030"/><path d="M52 70q8 7 16 0" stroke="#b5533c" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg>`;
const FACES = {
  me: face('#e9ddff', '#f3cfb1', '#2e2430', '#6b38d4', 'short'),
  emma: face('#ffe7d1', '#f7d7c0', '#c98a3d', '#3d7ea6', 'long'),
  linh: face('#d8f3e4', '#eec39c', '#1f1a22', '#e06a7b', 'bun'),
  sakura: face('#ffdfe9', '#f6d5bd', '#3a2a2a', '#f0a43c', 'long'),
  sam: face('#dce9ff', '#b98055', '#201a18', '#2f8f6b', 'short'),
  jiho: face('#fff3c9', '#f0c8a4', '#2b2525', '#44506b', 'short'),
};
const photo = k => `https://res.cloudinary.com/mandu-guide/${k}.svg`;
export const PHOTO = photo;
const PEOPLE = { emma: ['Emma', 'en', 'emma_nyc'], linh: ['Linh', 'vi', 'linh_hanoi'], sakura: ['Sakura', 'ja', 'sakura77'], sam: ['Sam', 'en', 'sam_cook'], jiho: ['박지호', 'ko', 'jiho_park'] };
const room = (keys, extra) => ({
  type: keys.length > 1 ? 'group' : 'dm', members: [ME, ...keys], unreadCount: {}, readBy: Object.fromEntries([ME, ...keys].map(k => [k, min(0)])),
  memberNames: Object.fromEntries([[ME, '김만두'], ...keys.map(k => [k, PEOPLE[k][0]])]),
  memberPhotos: Object.fromEntries([[ME, photo('me')], ...keys.map(k => [k, photo(k)])]),
  memberLangs: Object.fromEntries([[ME, 'ko'], ...keys.map(k => [k, PEOPLE[k][1]])]), createdAt: min(9000), ...extra,
});
const last = (text, uid, m) => ({ lastMessage: text, lastMessageUid: uid, lastMessageTime: min(m) });
const say = (uid, text, m, tr, extra) => ({ uid, displayName: uid === ME ? '김만두' : (PEOPLE[uid] || [uid])[0], text, createdAt: min(m), trMode: 'send', trDone: true, translations: tr || {}, trEngine: Object.fromEntries(Object.keys(tr || {}).map(k => [k, 'ai'])), ...extra });
export const GUEST = 'guestsakura';
export const DOCS = {
  ['users/' + ME]: { uid: ME, manduid: 'kim_mandu', displayName: '김만두', photoURL: photo('me'), trLang: 'ko', uiLang: 'ko', idSearch: true },
  ['public_profiles/' + ME]: { displayName: '김만두', photoURL: photo('me'), manduid: 'kim_mandu' },
  ...Object.fromEntries(Object.entries(PEOPLE).map(([k, p]) => ['public_profiles/' + k, { displayName: p[0], photoURL: photo(k), manduid: p[2] }])),
  ...Object.fromEntries(Object.entries(PEOPLE).map(([k, p]) => ['manduid_index/' + p[2], { uid: k }])),
  'manduid_index/kim_mandu': { uid: ME },
  ['friends/' + ME]: { added: { sam: true, jiho: true }, fav: { emma: true } },
  'rooms/r-emma': room(['emma'], last('See you at 3 tomorrow!', 'emma', 8)),
  'rooms/r-linh': room(['linh'], { ...last('Cảm ơn anh nhiều!', 'linh', 65), readBy: { [ME]: min(100) }, unreadCount: { [ME]: 2 } }),
  'rooms/r-team': room(['emma', 'linh', 'jiho'], { name: '주말 등산 모임', ...last('내일은 9시까지 모여 주세요.', ME, 180) }),
  ['rooms/guest_' + GUEST + '_' + ME]: { type: 'group', isGuestRoom: true, storeUid: ME, customerUid: GUEST, name: 'Sakura', members: [GUEST, ME], memberNames: { [ME]: '만두네 식당', [GUEST]: 'Sakura' }, memberPhotos: { [ME]: photo('me'), [GUEST]: photo('sakura') }, memberLangs: { [ME]: 'ko', [GUEST]: 'ja' }, readBy: { [ME]: min(0) }, unreadCount: {}, createdAt: min(40), ...last('辛さはどれくらいですか？', GUEST, 25) },
  'rooms/r-emma/messages/a1': say('emma', 'Hi! Are you free tomorrow afternoon?', 20, { ko: '안녕하세요! 내일 오후에 시간 있으세요?' }),
  'rooms/r-emma/messages/a2': say(ME, '네, 3시 괜찮아요. 어디서 만날까요?', 15, { en: 'Yes, 3 o’clock works. Where shall we meet?' }),
  'rooms/r-emma/messages/a3': say('emma', "Let's meet at the cafe in front of the station.", 11, { ko: '역 앞 카페에서 만나요.' }),
  'rooms/r-emma/messages/a4': say(ME, '좋아요! 그때 봬요.', 9, { en: 'Sounds good! See you then.' }),
  'rooms/r-emma/messages/a5': say('emma', 'See you at 3 tomorrow!', 8, { ko: '내일 3시에 봬요!' }),
  'rooms/r-team/messages/b1': say('emma', 'What time are we meeting tomorrow?', 200, { ko: '내일 몇 시에 모여요?', vi: 'Ngày mai mấy giờ gặp nhau?' }),
  'rooms/r-team/messages/b2': say('linh', 'Tôi có thể mang theo nước uống.', 190, { ko: '제가 마실 물을 가져갈 수 있어요.', en: 'I can bring some water.' }),
  'rooms/r-team/messages/b3': say(ME, '내일은 9시까지 모여 주세요.', 180, { en: 'Please gather by 9 tomorrow.', vi: 'Ngày mai hãy tập trung trước 9 giờ.' }),
  ['rooms/guest_' + GUEST + '_' + ME + '/messages/c1']: say(ME, '어서 오세요! 궁금한 점을 편하게 물어보세요.', 30, { ja: 'いらっしゃいませ！お気軽にお尋ねください。' }, { auto: 'greet', displayName: '만두네 식당' }),
  ['rooms/guest_' + GUEST + '_' + ME + '/messages/c2']: say(GUEST, '辛さはどれくらいですか？', 25, { ko: '얼마나 매운가요?' }, { displayName: 'Sakura' }),
};

// 운영 서버(/api/ping)가 지금 알려 주는 값과 같게 — 로그인 단추·AI 번역·대화 보관 기간 메뉴가 실제 앱과 같이 보인다(2026-12-31 확인)
const DASH = { ok: true, periodStart: '2027-01-01T00:00:00+09:00', periodEnd: '2027-02-01T00:00:00+09:00', customers: 12, guestChars: 1840, used: 2460, limit: 5000, extra: 0, remaining: 2540, autoExtend: false,
  langs: [{ lang: 'ja', chars: 820 }, { lang: 'en', chars: 610 }, { lang: 'vi', chars: 410 }] };
const PING = { ok: true, ai: true, roomKeep: false, logins: ['kakao'], kakaoClientId: 'guide', overageFrom: null, planLimits: { free: 5000, soft: 35000, light: 105000, business: 505000, premium: 505000 } };

// ── 화면 띄우기 ───────────────────────────────────────
export async function open(url = '/', o = {}) {
  const ctx = await browser.newContext({
    viewport: { width: o.width || 390, height: o.height || 720 }, deviceScaleFactor: 3, locale: o.locale || 'ko-KR', timezoneId: 'Asia/Seoul',
    serviceWorkers: 'block', userAgent: o.ua || UA, hasTouch: true, isMobile: true, permissions: ['notifications'],
  });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  await page.clock.setFixedTime(new Date(o.now || NOW));
  await ctx.addInitScript(([docs, langs, keep, user]) => {
    window.__FAKE_FB = { docs }; window.__GUIDE_USER = user;
    try { localStorage.setItem('mandu_onboarding_done', '1'); for (const [k, v] of Object.entries(langs)) localStorage.setItem('mandu_lang_' + k, v); for (const [k, v] of Object.entries(keep)) localStorage.setItem(k, v); } catch (e) {}
    // 알림음·설치 배너·움직임은 책자에 필요 없다
    addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '*,*::before,*::after{animation-duration:0s!important;transition-duration:0s!important;caret-color:transparent!important}::-webkit-scrollbar{display:none}body{font-family:"Plus Jakarta Sans","Noto Sans CJK KR",sans-serif}body.e2e-fix,body.e2e-fix .one-screen{padding:0!important}body.e2e-fix .fab{bottom:90px!important}body.e2e-fix .bottom-sheet{padding-bottom:0!important}' + (window.__guideCss || ''); document.head.appendChild(s); });
  }, [{ ...DOCS, ...o.docs }, o.langs || { [ME]: 'ko', emma: 'en', linh: 'vi', sakura: 'ja', sam: 'en', [GUEST]: 'ja' }, { mandu_install_dismissed_at: String(NOW), ...o.local }, o.user || { uid: ME, email: 'kim@example.com', displayName: '김만두', photoURL: photo('me') }]);
  if (o.init) await ctx.addInitScript(o.init);
  await ctx.route(u => u.href.startsWith(BASE + '/lib/firebase'), r => r.fulfill({ status: 200, contentType: 'text/javascript', body: /firebase-app-compat/.test(r.request().url()) ? FAKE_FB : '' }));
  await ctx.route(u => !u.href.startsWith(BASE) && /^http/.test(u.protocol), async route => {
    const u = new URL(route.request().url());
    if (/^fonts\./.test(u.host)) return fontReply(route);
    const m = u.pathname.match(/mandu-guide\/(\w+)\.svg/);
    if (m && FACES[m[1]]) return route.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'Access-Control-Allow-Origin': '*' }, body: FACES[m[1]] });
    if (o.images && o.images[u.pathname]) return route.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'Access-Control-Allow-Origin': '*' }, body: o.images[u.pathname] });
    if (u.host === 'mandu-server.onrender.com') {
      const body = (o.reply && o.reply(u.pathname, route.request().postData())) || ({ '/api/ping': PING, '/api/store/dashboard': DASH })[u.pathname] || { ok: true };
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, body: JSON.stringify(body) });
    }
    return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
  });
  await page.goto(BASE + url, { waitUntil: 'load' });
  // 그림 속 QR 을 진짜로 찍어도 지어낸 아이디(@kim_mandu)로 이어지지 않게 — 만두 소개 홈페이지로 간다
  await page.evaluate(() => { const Q = window.QRCode; if (!Q) return; window.QRCode = function (el, o) { return new Q(el, { ...o, text: 'https://mandu.bizmy.net/home/' }); }; window.QRCode.CorrectLevel = Q.CorrectLevel; });
  await page.waitForTimeout(700);
  return page;
}
export async function login(page) {
  await page.waitForFunction(() => document.getElementById('login-screen').style.display === 'flex', null, { timeout: 8000 });
  await page.evaluate(() => auth.signInWithEmailAndPassword('me@example.com', 'x'));
  await page.waitForFunction(() => document.getElementById('main-screen').style.display === 'flex', null, { timeout: 8000 });
  await page.waitForTimeout(500);
}
export async function chat(page, id) {
  await page.evaluate(r => { const d = _cachedRoomData(r), g = d.type === 'group', p = d.members.find(u => u !== currentUser.uid); openRoom(r, _roomTitle(r, d), g ? '' : d.memberPhotos[p], g); }, id);
  await page.waitForFunction(r => currentRoomId === r && _currentRoomData, id, { timeout: 8000 });
  await page.waitForTimeout(700);
}
