// 앱 화면 브라우저 검사 — 실제 브라우저(Chromium)로 첫 화면들을 열어 오류 없이 뜨는지 본다.
// 사용: (tests/frontend 에서) npm install && npx playwright install chromium && node smoke.mjs
//       node smoke.mjs app / node smoke.mjs class — 메신저 앱만 / 만두 클래스만 (만두 클래스는 인터넷 없이도 돈다)
// 메신저 앱: 로그인이 필요한 화면은 검사하지 않는다(테스트 계정 없음). 서버 연결 오류(네트워크·CORS)는 환경 탓이라 무시한다.
// 만두 클래스(class/): 진짜 Firebase·서버 대신 가짜(fake-firebase.js)를 넣어 로그인 뒤 화면까지 본다 — 맨 아래.
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const full = path.join(ROOT, p);
  if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream' });
  fs.createReadStream(full).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;
const ONLY = process.argv[2];   // 'app' 또는 'class'

const CASES = [
  { name: '첫 방문 → 바로 로그인 화면(소개 화면 없음)', path: '/', expect: 'login-screen' },
  { name: '온보딩 본 뒤 → 로그인 화면', path: '/', onboarded: true, expect: 'login-screen' },
  { name: '손님 링크 → 손님 화면', path: '/?u=testshop', onboarded: true, expect: 'guest-screen' },
  { name: '영어 휴대폰 → 로그인 화면', path: '/', onboarded: true, locale: 'en-US', expect: 'login-screen', lang: 'en', packs: [] },
  // 언어 파일 나눠 받기(i18n/core.js + 그 언어 하나): 다른 언어 파일은 받지 않고, 처음부터 그 언어로 그려져야 한다
  { name: '일본어 휴대폰 → 로그인 화면(일본어 파일만)', path: '/', locale: 'ja-JP', expect: 'login-screen', lang: 'ja', packs: ['ja'] },
  { name: '태국어 손님 링크 → 손님 화면(태국어)', path: '/?u=testshop', onboarded: true, locale: 'th-TH', expect: 'guest-screen', lang: 'th', packs: ['th'],
    text: ['guest-start-btn', 'GUEST_T.th.start'] },
  { name: '한국어 휴대폰 → 언어 파일 안 받음', path: '/', onboarded: true, expect: 'login-screen', lang: 'ko', packs: [] },
  { name: '로그인 화면에서 화면 언어를 베트남어로 → 받은 뒤 적용', path: '/', onboarded: true, locale: 'en-US', expect: 'login-screen', switchTo: 'vi' },
  // 메시지 공감(js/reactions.js): 저장(_saveReaction)만 가짜로 바꿔 칩·합계·내 것 표시·고르기·누른 사람 목록을 본다
  { name: '메시지 공감 → 칩 표시·누르기·누른 사람 목록', path: '/', onboarded: true, expect: 'login-screen', reactions: true },
  // 한 화면으로 대화(js/one-screen.js): 음성 인식·저장·번역 요청만 가짜로 바꿔, 차례가 넘어가는 순서와 두 언어 말풍선·손님 폰의 저장 안내를 본다
  { name: '한 화면으로 대화 → 두 언어 말풍선·차례 넘기기·손님 폰 저장 안내', path: '/', onboarded: true, expect: 'login-screen', oneScreen: true },
];
const IGNORE = /net::ERR|Failed to load resource|CORS policy|ERR_NAME_NOT_RESOLVED|identitytoolkit|firestore\.googleapis|onrender\.com/i;

const browser = await chromium.launch();
let failed = 0;
for (const c of ONLY === 'class' ? [] : CASES) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, locale: c.locale || 'ko-KR', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errs = [], missing = [];
  page.on('pageerror', e => errs.push('스크립트 오류: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !IGNORE.test(m.text())) errs.push('콘솔 오류: ' + m.text().slice(0, 200)); });
  page.on('response', r => { if (r.url().startsWith(BASE) && r.status() >= 400) missing.push(r.url().slice(BASE.length) + ' ' + r.status()); });
  const packs = [];
  page.on('request', r => { const pm = r.url().match(/\/i18n\/([\w-]+)\.js/); if (pm && pm[1] !== 'core') packs.push(pm[1]); });
  if (c.onboarded) await page.addInitScript(() => { try { localStorage.setItem('mandu_onboarding_done', '1'); } catch (e) {} });
  await page.goto(BASE + c.path, { waitUntil: 'load' });
  await page.waitForTimeout(3500);
  const r = await page.evaluate(() => ({
    vis: ['login-screen', 'guest-screen', 'main-screen', 'verify-screen'].filter(id => { const e = document.getElementById(id); return e && getComputedStyle(e).display !== 'none'; }),
    lang: document.documentElement.lang,
    styled: getComputedStyle(document.body).backgroundColor !== 'rgba(0, 0, 0, 0)',   // style.css 가 적용됐는지
  }));
  const why = [];
  if (c.packs && packs.join() !== c.packs.join()) why.push(`받은 언어 파일 [${packs}] (기대: [${c.packs}])`);
  if (c.text) {
    const [id, expr] = c.text;
    const tx = await page.evaluate(([id, expr]) => ({ got: (document.getElementById(id) || {}).textContent, want: eval(expr) }), c.text);
    if (!tx.want || tx.got !== tx.want) why.push(`#${id} 글자 "${tx.got}" (기대: ${expr} = "${tx.want}")`);
  }
  if (c.switchTo) {
    const sw = await page.evaluate(async l => {
      if (typeof applyUILanguage !== 'function') return { error: '앱 코드가 준비되지 않음' };
      const before = typeof UI_T[l];
      applyUILanguage(l);
      for (let i = 0; i < 50 && !UI_T[l]; i++) await new Promise(res => setTimeout(res, 100));
      await new Promise(res => setTimeout(res, 100));
      return { before, loaded: typeof UI_T[l], uiLang: _uiLang, sample: t('lang_label'), want: UI_T[l] && UI_T[l].lang_label };
    }, c.switchTo).catch(e => ({ error: e.message.split('\n')[0] }));
    if (sw.error) why.push(`화면 언어 바꾸기 오류: ${sw.error}`);
    else if (sw.before !== 'undefined') why.push(`${c.switchTo} 파일을 처음부터 받아 둠(바꿀 때만 받아야 함)`);
    else if (sw.loaded !== 'object' || sw.uiLang !== c.switchTo || sw.sample !== sw.want) why.push(`화면 언어 바꾸기 실패: ${JSON.stringify(sw)}`);
  }
  if (c.reactions) {
    const rx = await page.evaluate(() => {
      const saved = [], q = s => document.querySelector('[data-mid=m1]').querySelectorAll(s);
      currentUser = { uid: 'me' }; currentRoomId = 'r1'; _currentRoomData = { members: ['me', 'you'], memberNames: { me: '나', you: '<b>너</b>' } };
      window._saveReaction = (room, msg, r, on) => { saved.push([room, msg, r, on].join()); return Promise.resolve(); };
      const time = firebase.firestore.Timestamp.now();
      renderMsg({ _id: 'm1', uid: 'you', text: '안녕', createdAt: time, trMode: 'send', trDone: true, reactions: { you: ['❤️', '<img>', 'mandu-06'], me: ['❤️'] } });
      const chips = [...q('.rx-chip:not(.rx-tool)')].map(e => e.querySelector('.rx-n').textContent + (e.classList.contains('on') ? '*' : ''));
      q('.rx-chip')[0].click();                                          // 내 ❤️ 취소
      q('.rx-add')[0].click();                                           // 고르기 열기
      const picks = document.querySelectorAll('.rx-grid .rx-pick').length;
      document.querySelectorAll('.rx-grid .rx-pick')[1].click();         // 👍 남기기
      q('.rx-tool')[1].click();                                          // 누른 사람
      const people = [...document.querySelectorAll('.rx-person .rm-name')].map(e => e.textContent);
      closeModSheet();
      currentUser = null; currentRoomId = null; _currentRoomData = null;
      return { chips: chips.join(), saved: saved.join(' '), all: picks === REACTIONS.length, people: people.join() };
    }).catch(e => ({ error: e.message.split('\n')[0] }));
    const want = { chips: '2*,1', saved: 'r1,m1,❤️,false r1,m1,👍,true', all: true, people: '<b>너</b>,나' };
    if (JSON.stringify(rx) !== JSON.stringify(want)) why.push(`공감 결과 ${JSON.stringify(rx)} (기대: ${JSON.stringify(want)})`);
  }
  if (c.oneScreen) {
    const one = await page.evaluate(() => {
      const recs = [], asked = [], docs = [], ended = [], room = 'guest_c1_shop', time = firebase.firestore.Timestamp.now();
      window.SpeechRecognition = class { start() { recs.push(this); } stop() { this.onend(); } abort() {} };
      window.requestSendTranslate = (r, id, text, src) => { asked.push(src + ':' + text); };
      window.syncMyRoomLang = window.markRead = window._funnel = () => {};
      const ref = id => ({ id: id || 'm' + docs.length, collection: () => ({ doc: ref }), set: d => { ended.push(Object.keys(d).join()); return Promise.resolve(); } });
      db.collection = () => ({ doc: ref });                                // 진짜 Firestore 에는 아무것도 쓰지 않는다
      db.batch = () => ({ set: (rf, d) => { if (d.text) docs.push({ id: rf.id, d: Object.assign({}, d, { createdAt: null }) }); }, commit: () => ({ then: f => { f(); return { catch() {} }; } }) });
      const arrive = () => oneScreenOnMessages(room, { docs: docs.map(x => ({ id: x.id, data: () => x.d })) });
      const mic = () => recs[recs.length - 1];
      const say = text => { mic().onresult({ results: [[{ transcript: text }]] }); mic().onend(); arrive(); };
      const translated = tr => { Object.assign(docs[docs.length - 1].d, { translations: tr, trDone: true }); arrive(); };
      const shown = () => document.getElementById('one-screen-btn').style.display !== 'none';
      const data = { storeUid: 'shop', customerUid: 'c1', members: ['c1', 'shop'], memberNames: { shop: '가게', c1: '<b>Emma</b>' }, memberLangs: { c1: 'en' } };
      // 가게 기기
      localStorage.setItem('mandu_lang_shop', 'ko');
      currentUser = { uid: 'shop' }; currentRoomId = room; _currentRoomData = data;
      oneScreenOnRoom(data); const button = shown();
      openOneScreen(); oneMic('host'); say('맵기는 어떻게 해 드릴까요?');
      const waits = recs.length;                                           // 번역이 오기 전에는 손님 마이크를 켜지 않는다
      translated({ en: 'How <i>spicy</i>?' }); say('Medium, please.'); translated({ ko: '중간 맛으로 주세요.' });
      const bubbles = [...document.querySelectorAll('#one-screen .one-list .one-msg')].map(e => e.classList[1] + ': ' + [...e.querySelectorAll('.one-who,.one-orig,.one-tr')].map(x => x.textContent).join(' / '));
      const from = docs.map(x => x.d.uid + (x.d.spokenBy ? '→' + x.d.spokenBy : '')).join();
      closeOneScreen(); const closed = !document.getElementById('one-screen');
      // 손님 폰: 단추는 없고, 끝났다는 표시가 오면 저장 안내가 한 번만 뜬다
      isGuest = true; currentUser = { uid: 'c1', isAnonymous: true };
      const save = () => { oneScreenOnRoom(Object.assign({ oneEndedAt: time }, data)); const e = !!document.getElementById('guest-exit'); _guestExitClose(); return e; };
      const guest = [save(), save(), shown()].join();
      isGuest = false; currentUser = null; currentRoomId = null; _currentRoomData = null;
      return { button, waits, mics: recs.map(x => x.lang).join(), asked: asked.join(' | '), bubbles, from, ended: ended.join(), closed, guest };
    }).catch(e => ({ error: e.message.split('\n')[0] }));
    const want = { button: true, waits: 1, mics: 'ko-KR,en-US,ko-KR', asked: 'ko:맵기는 어떻게 해 드릴까요? | en:Medium, please.',
      bubbles: ['host: 가게 / 맵기는 어떻게 해 드릴까요? / How <i>spicy</i>?', 'guest: <b>Emma</b> / Medium, please. / 중간 맛으로 주세요.'],
      from: 'shop,shop→c1', ended: 'oneEndedAt', closed: true, guest: 'true,false,false' };
    if (JSON.stringify(one) !== JSON.stringify(want)) why.push(`한 화면 대화 결과 ${JSON.stringify(one)}\n     (기대: ${JSON.stringify(want)})`);
  }
  if (!r.vis.includes(c.expect)) why.push(`보여야 할 화면 ${c.expect} 대신 [${r.vis}]`);
  if (c.lang && r.lang !== c.lang) why.push(`화면 언어 ${r.lang} (기대: ${c.lang})`);
  if (!r.styled) why.push('디자인(style.css)이 적용되지 않음');
  if (missing.length) why.push('못 불러온 파일: ' + missing.join(', '));
  why.push(...errs);
  console.log(`${why.length ? '❌' : '✅'} ${c.name}${why.length ? '\n   - ' + why.join('\n   - ') : ''}`);
  if (why.length) failed++;
  await ctx.close();
}

// ── 만두 클래스 (감사 CQ-02, B-12) ─────────────────────────────────────
// 교수님 화면(class/teacher.html)·학생 화면(class/student.html)을 가짜 Firebase(fake-firebase.js)와 가짜 서버 답으로 띄워
// 흐름마다 보여야 할 화면이 뜨는지, 그리고 스크립트 오류·콘솔 오류·화면 코드의 오류 알림(classReport → /api/errors/report)·
// 모르는 바깥 주소 요청·못 불러온 파일이 하나도 없는지 본다. 인터넷이 필요 없어 늘 같은 결과가 나온다.
// 마이크(음성 인식)가 필요한 [시작] 뒤 송출과 번역은 보지 않는다(서버 시험 mandu-server tests/test_class.py 가 본다).
// 두 창 동시 송출 막기(B-16)만 가짜 마이크(켜짐·꺼짐 기록)로 [시작]을 누른다 — 말은 하지 않는다.
const FAKE_FB = fs.readFileSync(path.join(ROOT, 'tests/frontend/fake-firebase.js'), 'utf8');
const FAKE_QR = 'window.QRCode = function (el) { el.appendChild(document.createElement("canvas")); }; QRCode.CorrectLevel = {L: 1, M: 0, Q: 3, H: 2};';
const T0 = Date.now();
const CLASS_DOCS = {
  // 진행 중인 수업(학생이 들어갈 곳) — 자막 2문장, 두 번째는 영어 번역 실패
  // (교수님 이름 ownerName 은 예전 화면이 저장하던 것 — 새 교수님 화면은 수업을 다시 열면 지운다, 감사 SC-03)
  'classes/123456': { owner: 'teacher-prof', ownerName: '김교수', title: '경영학원론', status: 'live', createdAt: { __ts: T0 - 3600e3 }, updatedAt: { __ts: T0 - 60e3 } },
  'classes/123456/stats/usage': { segments: 2, langs: ['en'], srcChars: 30, trChars: 60, aiInTokens: 1200, aiOutTokens: 300, googleChars: 0, model: 'claude-haiku-5-5' },
  'classes/123456/segments/s1': { t: T0 - 120e3, ko: '오늘은 수요와 공급을 배웁니다.', tr: { en: 'Today we will learn about supply and demand.' } },
  'classes/123456/segments/s2': { t: T0 - 60e3, ko: '가격이 오르면 수요는 줄어듭니다.', tr: {}, why: { en: 'fail' } },
  // 끝난 내 수업(교수님 '지난 수업 자막'에 보임) · 다른 교수님 수업(안 보여야 함)
  'classes/111111': { owner: 'teacher-prof', title: '지난주 수업', status: 'ended', createdAt: { __ts: T0 - 3 * 864e5 }, updatedAt: { __ts: T0 - 3 * 864e5 } },
  'classes/222222': { owner: 'someone-else', title: '남의 수업', status: 'ended', createdAt: { __ts: T0 - 864e5 }, updatedAt: { __ts: T0 - 864e5 } },
  // 일시정지 중이고 아직 자막이 없는 수업(다른 교수님 것 — 위 교수님의 지난 수업 목록 줄 수는 그대로)
  'classes/654321': { owner: 'someone-else', title: '쉬는 시간', status: 'paused', createdAt: { __ts: T0 - 600e3 }, updatedAt: { __ts: T0 - 60e3 } },
  // 늦게 들어온 학생이 볼 수업(감사 UX-02, B-15) — 4문장 중 마지막 1문장만 영어 번역이 있다(앞 3문장은 들어오기 전에 말함)
  'classes/333333': { owner: 'someone-else', title: '늦게 온 수업', status: 'live', createdAt: { __ts: T0 - 900e3 }, updatedAt: { __ts: T0 - 60e3 } },
  'classes/333333/segments/c1': { t: T0 - 400e3, ko: '시장에는 수요와 공급이 있습니다.', tr: {} },
  'classes/333333/segments/c2': { t: T0 - 300e3, ko: '가격은 둘이 만나는 곳에서 정해집니다.', tr: {}, why: { en: 'cap' } },
  'classes/333333/segments/c3': { t: T0 - 200e3, ko: '이것을 균형 가격이라고 합니다.', tr: {} },
  'classes/333333/segments/c4': { t: T0 - 100e3, ko: '다음 시간에는 탄력성을 배웁니다.', tr: { en: 'Next time we will learn about elasticity.' } },
  // 어제 끝난 수업(감사 UX-01, B-17) — 끝난 시각이 있고 다시 보기 허용(칸 없음 = 허용) → 학생이 새로 열어도 3일 동안 자막을 다시 본다
  'classes/444444': { owner: 'someone-else', title: '어제 수업', status: 'ended', createdAt: { __ts: T0 - 864e5 - 3600e3 }, updatedAt: { __ts: T0 - 864e5 }, endedAt: { __ts: T0 - 864e5 } },
  'classes/444444/segments/r1': { t: T0 - 864e5 - 120e3, ko: '오늘 배운 내용을 정리합니다.', tr: { en: 'Let us review what we learned today.' } },
  'classes/444444/segments/r2': { t: T0 - 864e5 - 60e3, ko: '시험은 다음 주입니다.', tr: { en: 'The exam is next week.' } },
};
// 끝난 수업 다시 보기 적용일(class/teacher.js REVIEW_FROM, 2027-01-04 0시 한국 시각) 앞뒤로 시계를 맞춘다 — 실제 날짜와 상관없이 늘 같은 결과
const REVIEW_FROM = Date.UTC(2027, 0, 3, 15);
const BEFORE_REVIEW = REVIEW_FROM - 864e5, AFTER_REVIEW = REVIEW_FROM + 864e5 + 3600e3;   // 1월 3일 0시 · 1월 5일 1시(한국 시각)
const NEW_CODE = '345678';   // 가짜 서버가 [수업 만들기]에 답하는 코드 (수업은 서버가 만든다, 감사 SC-02)
const LANG_COUNT = 23;   // 학생 언어 버튼: 한국어(자막만) + 번역 언어 22개 (class/student.js LANGS)
// 보여야 할 화면(#id)이 뜰 때까지 기다린다 — 안 뜨면 그때 보이는 화면을 알려 준다
const VIEWS = ['vLogin', 'vHome', 'vRoom', 'teachWarn', 'vCode', 'vLang', 'vSubs'];
async function waitView(page, id) {
  try { await page.waitForSelector(`#${id}:not(.hidden)`, { timeout: 8000 }); }
  catch (e) {
    const now = await page.evaluate(ids => ids.filter(x => { const el = document.getElementById(x); return el && !el.classList.contains('hidden'); }), VIEWS);
    throw new Error(`보여야 할 화면 #${id} 대신 [${now}]`);
  }
}
const expect = (ok, msg) => { if (!ok) throw new Error(msg); };
const wrote = (page, kind, re) => page.evaluate(([k, s]) => window.__FAKE_FB_WRITES.some(([a, p]) => a === k && new RegExp(s).test(p)), [kind, re.source]);
const CLASS_CASES = [
  { name: '만두 클래스 교수님: 로그인 전 → 로그인 화면 · 구글 로그인 창이 막히면 한국어 안내', path: '/class/teacher.html',
    async run(page) {
      await waitView(page, 'vLogin');
      // 로그인 오류는 쉬운 한국어로, 영문 코드 없이 (감사 UX-06) — 가짜 Firebase 의 구글 로그인은 늘 '팝업 막힘'
      await page.click('#btnGoogle');
      await page.waitForFunction(() => document.getElementById('loginErr').textContent.length > 0, null, { timeout: 8000 })
        .catch(() => { throw new Error('구글 로그인 창이 막혔는데 안내가 없음'); });
      const t = await page.textContent('#loginErr');
      expect(/팝업 차단/.test(t) && !/auth\//.test(t), `로그인 오류 문구 "${t}" (기대: 한국어 안내, 영문 코드 없이)`);
    } },
  { name: '만두 클래스 교수님: 이메일 로그인 → 지난 수업 목록 → [수업 만들기] → 수업 화면(코드·QR)', path: '/class/teacher.html',
    async run(page, srv) {
      await waitView(page, 'vLogin');
      await page.fill('#email', 'prof@example.ac.kr'); await page.fill('#pw', 'test-password'); await page.click('#btnEmail');
      await waitView(page, 'vHome');
      await waitView(page, 'pastBox');
      const rows = await page.locator('#pastList .past').count();
      expect(rows === 2, `지난 수업 목록 ${rows}줄 (기대: 내 수업 2줄 — 남의 수업은 안 보여야 함)`);
      await page.fill('#title', '스모크 수업'); await page.click('#btnCreate');
      await waitView(page, 'vRoom');
      const code = await page.textContent('#codeText');
      expect(code === NEW_CODE, `수업 코드 "${code}" (기대: 서버가 준 ${NEW_CODE})`);
      expect(await page.textContent('#classTitle') === '스모크 수업', '수업 화면에 수업 이름이 안 보임');
      expect(await page.locator('#qr canvas').count() === 1, 'QR 을 그리지 않음');
      // 수업은 서버가 만든다(감사 SC-02) — 화면은 로그인 정보와 이름·저장 허용만 보내고, 수업 문서를 직접 쓰지 않는다
      expect(srv.creates.length === 1, `서버에 수업 만들기 요청 ${srv.creates.length}번 (기대: 1번)`);
      const [rq] = srv.creates;
      expect(rq.body.title === '스모크 수업' && rq.body.allowSave === true && rq.body.allowReview === true && /^Bearer \S/.test(rq.auth), `보낸 요청 ${JSON.stringify(rq)}`);
      expect(await page.isChecked('#allowSave') && await page.isChecked('#allowReview'), '새 수업인데 저장 허용·다시 보기 허용 스위치가 꺼져 있음(처음 설정은 허용)');
      expect(!(await wrote(page, 'set', /^classes\/\d{6}$/)), '화면이 수업 문서를 직접 만들었음(서버가 만들어야 함)');
      expect(await page.textContent('#createMsg') === '', '수업 화면으로 넘어갔는데 안내 글이 남아 있음');
    } },
  { name: '만두 클래스 교수님: [수업 만들기] 때 서버가 늦으면(잠든 서버) "기다리는 중" 안내 → 답이 오면 수업 화면', path: '/class/teacher.html',
    clock: true, gate: true, init: () => { localStorage.setItem('mandu_class_allow_save', '0'); localStorage.setItem('mandu_class_allow_review', '0'); },
    async run(page, srv) {
      await waitView(page, 'vLogin');
      await page.fill('#email', 'prof@example.ac.kr'); await page.fill('#pw', 'test-password'); await page.click('#btnEmail');
      await waitView(page, 'vHome');
      await page.click('#btnCreate');
      await page.waitForFunction(() => /만드는 중/.test(document.getElementById('createMsg').textContent), null, { timeout: 8000 })
        .catch(() => { throw new Error('[수업 만들기]를 눌렀는데 "만드는 중" 안내가 없음'); });
      expect(await page.isDisabled('#btnCreate'), '서버를 기다리는 동안 [수업 만들기]를 또 누를 수 있음(수업이 두 개 생김)');
      await page.clock.fastForward(6000);
      await page.waitForFunction(() => /기다리는 중/.test(document.getElementById('createMsg').textContent), null, { timeout: 8000 })
        .catch(() => { throw new Error('5초가 넘었는데 "서버를 기다리는 중" 안내가 없음'); });
      srv.release();
      await waitView(page, 'vRoom');
      expect(srv.creates.length === 1 && srv.creates[0].body.allowSave === false && srv.creates[0].body.allowReview === false,
        `학생 자막 저장·끝난 뒤 다시 보기를 끈 교수님인데 보낸 요청 ${JSON.stringify(srv.creates)}`);
      expect(!(await page.isChecked('#allowSave')) && !(await page.isChecked('#allowReview')), '끈 값으로 만든 수업인데 수업 화면 스위치가 켜져 있음');
      expect(!(await page.isDisabled('#btnCreate')), '끝난 뒤에도 [수업 만들기]가 눌리지 않음');
    } },
  { name: '만두 클래스 교수님: 서버가 수업 만들기를 거절(명단 밖) → 명단 안내 · 수업 문서 없음', path: '/class/teacher.html',
    createReply: () => ({ status: 403, body: { detail: { code: 'NOT_TEACHER', message: 'This account cannot run a class' } } }),
    allowConsole: /Failed to load resource: the server responded with a status of 403/,
    async run(page, srv) {
      await waitView(page, 'vLogin');
      await page.fill('#email', 'prof@example.ac.kr'); await page.fill('#pw', 'test-password'); await page.click('#btnEmail');
      await waitView(page, 'vHome');
      await page.click('#btnCreate');
      await waitView(page, 'teachWarn');
      expect(await page.isHidden('#vHome'), '거절됐는데 [수업 만들기] 화면이 그대로 보임');
      expect((await page.textContent('#teachWho')).includes('prof@example.ac.kr'), '안내에 지금 로그인한 계정이 안 보임');
      expect(srv.creates.length === 1 && !(await wrote(page, 'set', /^classes\//)), '거절됐는데 화면이 수업 문서를 썼음');
    } },
  { name: '만두 클래스 교수님: 서버 오류(503)면 "다시 눌러 주세요" 안내 · 버튼 다시 누를 수 있음', path: '/class/teacher.html',
    createReply: () => ({ status: 503, body: { detail: { code: 'NO_FREE_CODE', message: 'try again' } } }), allowReports: /수업 만들기/,
    allowConsole: /Failed to load resource: the server responded with a status of 503/,
    async run(page, srv) {
      await waitView(page, 'vLogin');
      await page.fill('#email', 'prof@example.ac.kr'); await page.fill('#pw', 'test-password'); await page.click('#btnEmail');
      await waitView(page, 'vHome');
      await page.click('#btnCreate');
      await page.waitForFunction(() => /만들지 못했어요/.test(document.getElementById('createMsg').textContent), null, { timeout: 8000 })
        .catch(() => { throw new Error('서버 오류인데 안내가 없음'); });
      expect(await page.isVisible('#vHome') && !(await page.isDisabled('#btnCreate')), '오류 뒤 다시 누를 수 없음');
      expect((await page.getAttribute('#createMsg', 'class')).includes('err'), '오류 안내가 오류 색(빨강)이 아님');
      expect(srv.reports.some(r => /수업 만들기/.test(r) && /503/.test(r)), '오류 알림(classReport)에 이유(HTTP 503)가 없음');
      expect(!(await wrote(page, 'set', /^classes\//)), '서버가 실패했는데 화면이 수업 문서를 직접 만들었음');
    } },
  { name: '만두 클래스 교수님: [이어서 하기] → 사용량은 문장·번역 언어 수만 → [종료] 뒤 학생 수·사용량 받기를 끊음', path: '/class/teacher.html',
    clock: true, clockAt: BEFORE_REVIEW, init: () => localStorage.setItem('mandu_class_last', '123456'),
    async run(page) {
      page.on('dialog', d => d.accept());   // '수업을 종료할까요?'
      await waitView(page, 'vLogin');
      await page.fill('#email', 'prof@example.ac.kr'); await page.fill('#pw', 'test-password'); await page.click('#btnEmail');
      await waitView(page, 'resumeBox');
      await page.click('#btnResume');
      await waitView(page, 'vRoom');
      // 교수님 화면에는 번역 원가·AI 토큰이 없고 문장 수·번역 언어 수만 (감사 FN-13 — 원가는 운영자 화면)
      await page.waitForFunction(() => document.getElementById('stats').textContent.length > 0, null, { timeout: 8000 })
        .catch(() => { throw new Error('사용량이 안 보임'); });
      const stats = await page.textContent('#stats');
      expect(stats === '문장 2개 · 번역 언어 1개', `사용량 "${stats}" (기대: "문장 2개 · 번역 언어 1개", 원가·토큰 없이)`);
      // 진행 중이던 수업을 다시 열면 일시정지로 바꾸며 예전 수업에 남은 교수님 이름을 지운다 (감사 SC-03)
      const cls = await page.evaluate(async () => (await db.collection('classes').doc('123456').get()).data());
      expect(cls.status === 'paused' && !('ownerName' in cls), `수업 문서: 상태 ${cls.status} · 교수님 이름 ${'ownerName' in cls ? '남음' : '없음'} (기대: paused · 없음)`);
      const on = p => page.evaluate(x => window.__FAKE_FB_LISTENING(x), p);
      expect(await on('classes/123456/languages') === 1 && await on('classes/123456/stats/usage') === 1, '학생 수·사용량을 받지 않음');
      expect(await on('classes/123456') === 1, '수업 상태(다른 창의 송출·종료)를 받지 않음');
      // [종료] → 마지막 문장 번역을 기다린 뒤(10초 + 5초) 학생 수·사용량 받기를 끊는다 (감사 CQ-03)
      await page.click('#btnEnd');
      // 종료 처리를 끝까지 마칠 때까지(수업 상태 저장 → 이어서 하기 기록 지우기 → 15초 뒤 끊기 예약) 기다린 뒤 시간을 감는다
      await page.waitForFunction(() => document.getElementById('bannerText').textContent === '수업 종료' && localStorage.getItem('mandu_class_last') === null, null, { timeout: 8000 })
        .catch(() => { throw new Error('[종료]를 눌러도 수업이 끝나지 않음'); });
      expect(await on('classes/123456/languages') === 1, '수업을 끝내자마자 학생 수 받기를 끊음(마지막 문장 번역을 기다려야 함)');
      // 끝난 수업 다시 보기 적용일(2027-01-04) 전에 끝냄 → 끝난 시각을 적지 않는다(다시 보기 없음), 스위치 설명에 '1월 4일부터' (감사 B-17)
      const ended = await page.evaluate(async () => (await db.collection('classes').doc('123456').get()).data());
      expect(ended.status === 'ended' && !('endedAt' in ended), `적용일 전에 끝냈는데 수업 문서 ${JSON.stringify({ status: ended.status, endedAt: ended.endedAt })} (기대: ended · 끝난 시각 없음)`);
      expect(await page.textContent('#reviewNote') === '' && /1월 4일부터/.test(await page.textContent('#reviewFrom')),
        `적용일 전 안내: 종료 "${await page.textContent('#reviewNote')}" · 스위치 "${await page.textContent('#reviewFrom')}"`);
      await page.clock.fastForward(16000);
      await page.waitForFunction(() => /더 세지 않아요/.test(document.getElementById('viewers').textContent), null, { timeout: 8000 })
        .catch(() => { throw new Error('수업을 끝내고 15초가 지나도 학생 수 받기를 끊지 않음'); });
      expect(await on('classes/123456/languages') === 0 && await on('classes/123456/stats/usage') === 0, '수업을 끝냈는데 학생 수·사용량을 계속 받음');
      expect(await on('classes/123456') === 0, '수업을 끝냈는데 수업 상태를 계속 받음');
    } },
  // 다른 컴퓨터에서 이어서 하기 + 두 창 동시 송출 막기 (감사 UX-05, B-16) — 이 브라우저에는 이어서 하기 기록이 없다(강의실 PC에서 시작한 수업을
  // 연구실 노트북에서 여는 경우). 마이크는 가짜 음성 인식(켜짐·꺼짐만 기록), '다른 창'은 가짜 Firebase 의 수업 문서를 바꿔 넣어 흉내 낸다.
  { name: '만두 클래스 교수님: 다른 컴퓨터에서 [이어서 하기] → 다른 창이 송출 중이면 안내만 → [다시 시작] → 다른 창이 [시작]하면 이 창은 일시정지 → 다른 창이 [종료]하면 이 창도 종료', path: '/class/teacher.html',
    init: () => {
      window.SpeechRecognition = class {
        start() { window.__micOn = true; setTimeout(() => this.onstart && this.onstart(), 10); }
        stop() { window.__micOn = false; setTimeout(() => this.onend && this.onend(), 10); }
        abort() { window.__micOn = false; setTimeout(() => this.onend && this.onend(), 10); }
      };
    },
    async run(page) {
      await waitView(page, 'vLogin');
      await page.fill('#email', 'prof@example.ac.kr'); await page.fill('#pw', 'test-password'); await page.click('#btnEmail');
      await waitView(page, 'resumeBox');
      // 끝나지 않은 내 수업만 보인다 — 끝난 내 수업(111111)·남의 수업(654321·333333)은 없다
      const btns = await page.locator('#resumeBox button').allTextContents();
      expect(btns.length === 1 && /123456/.test(btns[0]) && /경영학원론/.test(btns[0]), `[이어서 하기] 버튼 ${JSON.stringify(btns)} (기대: 내 진행 중 수업 123456 하나)`);
      const A = '0123456789abcdef', B = 'fedcba9876543210';   // 다른 창들의 번호
      const otherWin = patch => page.evaluate(d => window.__FAKE_FB_SERVER_WRITE('classes/123456', d), { ...CLASS_DOCS['classes/123456'], ...patch, updatedAt: { __ts: Date.now() } });
      const cls = () => page.evaluate(async () => (await db.collection('classes').doc('123456').get()).data());
      const updates = () => page.evaluate(() => window.__FAKE_FB_WRITES.filter(([k, p]) => k === 'update' && p === 'classes/123456').length);
      const warn = async () => (await page.isVisible('#micWarn')) ? await page.textContent('#micWarn') : '';
      const red = async () => ((await page.getAttribute('#micWarn', 'class')) || '').includes('bad');
      const banner = () => page.textContent('#bannerText');
      const waitBanner = (t, why) => page.waitForFunction(x => document.getElementById('bannerText').textContent === x, t, { timeout: 8000 })
        .catch(async () => { throw new Error(`${why} (배너 "${await banner()}", 안내 "${await warn()}")`); });
      // ① 다른 창(강의실 PC)이 송출 중인 수업을 연다 → 안내만, 그 창의 송출(수업 상태)은 건드리지 않는다
      await otherWin({ status: 'live', castTab: A });
      await page.click('#btnResume');
      await waitView(page, 'vRoom');
      await page.waitForFunction(() => /송출 중일 수 있어요/.test(document.getElementById('micWarn').textContent), null, { timeout: 8000 })
        .catch(async () => { throw new Error(`다른 창이 송출 중인 수업을 열었는데 안내가 없음 ("${await warn()}")`); });
      expect(!(await red()) && await banner() === '⏸ 일시정지', `안내 색(빨강 ${await red()}) · 배너 "${await banner()}" (기대: 보통 안내 · ⏸ 일시정지)`);
      await page.waitForTimeout(300);
      const c0 = await cls();
      expect(c0.status === 'live' && c0.castTab === A && await updates() === 0, `다른 창이 송출 중인데 수업 상태를 바꿈 (${c0.status} · 고친 횟수 ${await updates()})`);
      // ② 여기서 [다시 시작] → 이 창 번호를 적고 송출, 안내는 지운다
      await page.click('#btnStart');
      await page.waitForFunction(() => window.__micOn === true, null, { timeout: 8000 }).catch(() => { throw new Error('[다시 시작]을 눌렀는데 마이크가 켜지지 않음'); });
      const c1 = await cls(), mine = c1.castTab;
      expect(c1.status === 'live' && /^[0-9a-f]{16}$/.test(mine || '') && mine !== A, `[다시 시작] 뒤 수업 문서 ${JSON.stringify({ status: c1.status, castTab: mine })} (기대: live · 이 창 번호 16자리)`);
      expect(await warn() === '' && await banner() === '🔴 송출 중', `[다시 시작] 뒤 배너 "${await banner()}" · 안내 "${await warn()}"`);
      // ③ 다른 창(복제한 탭 등)이 이 수업을 열어 일시정지로 바꿈 → 이 창도 멈춘다(학생 화면은 '일시정지'인데 자막이 계속 나가지 않게)
      await otherWin({ status: 'paused', castTab: mine });
      await waitBanner('⏸ 일시정지', '수업이 다른 창에서 일시정지됐는데 이 창은 계속 송출');
      expect(/이 창도 멈췄어요/.test(await warn()) && await red() && await page.evaluate(() => window.__micOn) === false, `안내 "${await warn()}" · 마이크 ${await page.evaluate(() => window.__micOn)}`);
      await page.click('#btnStart');
      await page.waitForFunction(() => window.__micOn === true && document.getElementById('bannerText').textContent === '🔴 송출 중', null, { timeout: 8000 })
        .catch(async () => { throw new Error(`[다시 시작]을 눌렀는데 송출하지 않음 (배너 "${await banner()}", 안내 "${await warn()}")`); });
      expect(await warn() === '', `다시 송출하는데 안내 "${await warn()}" 가 남음`);
      // ④ 다른 창이 [시작] → 이 창은 마이크를 끄고 일시정지 + 빨간 안내(탭 제목 ⚠). 수업 상태는 그 창 것이라 고치지 않는다
      const n1 = await updates();
      await otherWin({ status: 'live', castTab: B });
      await waitBanner('⏸ 일시정지', '다른 창이 [시작]했는데 이 창이 일시정지하지 않음(같은 말이 두 번 올라감)');
      expect(/송출을 시작해서 이 창은 일시정지/.test(await warn()) && await red(), `안내 "${await warn()}" (기대: 빨간 '다른 창에서 송출을 시작' 안내)`);
      expect(await page.evaluate(() => window.__micOn) === false, '일시정지했는데 마이크가 켜져 있음');
      expect(await page.evaluate(() => document.title.startsWith('⚠')), '탭 제목에 ⚠ 가 없음(발표 화면을 보고 있으면 모름)');
      expect(!(await page.isDisabled('#btnStart')) && await page.textContent('#btnStart') === '▶ 다시 시작', '이 창에서 [다시 시작]을 누를 수 없음');
      await page.waitForTimeout(300);
      const c2 = await cls();
      expect(await updates() === n1 && c2.status === 'live' && c2.castTab === B, `이 창이 수업 상태를 바꿈 (${c2.status} · ${c2.castTab} · 고친 횟수 ${n1} → ${await updates()})`);
      // ⑤ 그 창이 일시정지해도 이 창이 멈춘 까닭(안내)은 남는다
      await otherWin({ status: 'paused', castTab: B });
      await page.waitForTimeout(300);
      expect(/이 창은 일시정지/.test(await warn()), '다른 창이 일시정지하자 이 창이 멈춘 까닭(안내)이 사라짐');
      // ⑥ 그 창이 [종료] → 이 창도 종료 · 이 브라우저의 이어서 하기 기록을 지운다
      await otherWin({ status: 'ended', castTab: B });
      await waitBanner('수업 종료', '다른 창이 [종료]했는데 이 창은 끝나지 않음');
      expect(/종료했어요/.test(await warn()) && await page.evaluate(() => localStorage.getItem('mandu_class_last')) === null, `종료 뒤 안내 "${await warn()}" · 이어서 하기 기록 ${await page.evaluate(() => localStorage.getItem('mandu_class_last'))}`);
      expect(await updates() === n1, '다른 창이 종료한 수업을 이 창이 또 고침');
    } },
  // 이어서 하기 목록(감사 UX-05 ①, B-16): 끝나지 않은 내 수업이 여러 개면 이 브라우저의 마지막 수업이 맨 위, 나머지는 최근 순
  { name: '만두 클래스 교수님: 끝나지 않은 내 수업이 여러 개 → [이어서 하기] 버튼 여러 개(이 브라우저의 마지막 수업이 맨 위)', path: '/class/teacher.html',
    init: () => localStorage.setItem('mandu_class_last', '123456'),
    async run(page) {
      await page.evaluate(now => {
        window.__FAKE_FB_SERVER_WRITE('classes/777777', { owner: 'teacher-prof', title: '<b>다른</b> 수업', status: 'ready', createdAt: { __ts: now - 7200e3 }, updatedAt: { __ts: now - 10e3 } });
        window.__FAKE_FB_SERVER_WRITE('classes/888888', { owner: 'teacher-prof', title: '', status: 'paused', createdAt: { __ts: now - 9000e3 }, updatedAt: { __ts: now - 900e3 } });
      }, Date.now());
      await waitView(page, 'vLogin');
      await page.fill('#email', 'prof@example.ac.kr'); await page.fill('#pw', 'test-password'); await page.click('#btnEmail');
      await waitView(page, 'resumeBox');
      const btns = await page.locator('#resumeBox button').allTextContents();
      const codes = btns.map(t => (t.match(/\d{6}/) || [''])[0]);
      expect(codes.join(',') === '123456,777777,888888', `[이어서 하기] 순서 ${JSON.stringify(btns)} (기대: 123456(이 브라우저) → 777777 → 888888)`);
      expect(btns[1].includes('<b>다른</b> 수업') && await page.locator('#resumeBox b').count() === 0, '수업 이름을 글자 그대로 넣지 않음(HTML 로 들어감)');
      // 버튼마다 지금 상태(감사 UX-05 ① '제목·코드·상태') — 송출 중이면 다른 창이 지금 송출하고 있을 수 있다
      expect(/송출 중/.test(btns[0]) && /시작 안 함/.test(btns[1]) && /일시정지/.test(btns[2]), `[이어서 하기] 상태 ${JSON.stringify(btns)} (기대: 송출 중 · 시작 안 함 · 일시정지)`);
      await page.locator('#resumeMore button').nth(1).click();
      await waitView(page, 'vRoom');
      expect(await page.textContent('#codeText') === '888888' && await page.evaluate(() => localStorage.getItem('mandu_class_last')) === '888888', '고른 수업이 열리지 않음');
    } },
  // 끝난 수업 다시 보기 (감사 UX-01, B-17) — 적용일(2027-01-04) 뒤로 시계를 맞춘다. 지난 수업 목록에서 끄고 켜기, [종료] 때 끝난 시각, 스위치
  { name: '만두 클래스 교수님: 지난 수업 목록에서 학생 다시 보기 끄기·켜기 → [종료]하면 끝난 시각과 \'○일까지 다시 볼 수 있어요\' → 스위치를 끄면 안내가 바뀜', path: '/class/teacher.html',
    clock: true, clockAt: AFTER_REVIEW, init: () => localStorage.setItem('mandu_class_last', '123456'),
    async run(page) {
      page.on('dialog', d => d.accept());   // '수업을 종료할까요?'
      const now = await page.evaluate(() => Date.now());
      await page.evaluate(t => window.__FAKE_FB_SERVER_WRITE('classes/444445', { owner: 'teacher-prof', title: '어제 끝난 수업', status: 'ended',
        createdAt: { __ts: t - 864e5 - 3600e3 }, updatedAt: { __ts: t - 864e5 }, endedAt: { __ts: t - 864e5 } }), now);
      const cls = c => page.evaluate(async x => (await db.collection('classes').doc(x).get()).data(), c);
      await waitView(page, 'vLogin');
      await page.fill('#email', 'prof@example.ac.kr'); await page.fill('#pw', 'test-password'); await page.click('#btnEmail');
      await waitView(page, 'pastBox');
      const row = () => page.locator('#pastList .past', { hasText: '444445' });
      const rowText = async () => (await row().textContent()) || '';
      expect(/학생 다시 보기 \d+월 \d+일 오[전후] \d+:\d\d까지/.test(await rowText()), `다시 보기 기간 안의 끝난 수업 줄 "${await rowText()}" (기대: '학생 다시 보기 ○월 ○일 … 까지')`);
      expect(!/다시 보기/.test((await page.locator('#pastList .past', { hasText: '111111' }).textContent()) || ''), '끝난 시각이 없는 수업(예전 수업)에 다시 보기가 보임');
      await row().locator('button', { hasText: '다시 보기 끄기' }).click();
      await page.waitForFunction(() => /학생 다시 보기 꺼짐/.test([...document.querySelectorAll('#pastList .past')].map(e => e.textContent).join('|')), null, { timeout: 8000 })
        .catch(async () => { throw new Error(`[다시 보기 끄기]를 눌렀는데 목록이 그대로 "${await rowText()}"`); });
      expect((await cls('444445')).allowReview === false, '[다시 보기 끄기]를 눌렀는데 수업 문서가 그대로');
      await row().locator('button', { hasText: '다시 보기 켜기' }).click();
      await page.waitForFunction(() => /다시 보기 끄기/.test([...document.querySelectorAll('#pastList .past')].map(e => e.textContent).join('|')), null, { timeout: 8000 })
        .catch(async () => { throw new Error(`[다시 보기 켜기]를 눌렀는데 목록이 그대로 "${await rowText()}"`); });
      expect((await cls('444445')).allowReview === true, '[다시 보기 켜기]를 눌렀는데 수업 문서가 그대로');
      // [이어서 하기] → [종료] → 끝난 시각(서버 시각)을 적고, 종료 안내에 '학생은 ○월 ○일 …까지 QR로 자막을 다시 볼 수 있어요'
      await page.click('#btnResume');
      await waitView(page, 'vRoom');
      expect(await page.isChecked('#allowReview') && await page.textContent('#reviewFrom') === '', '적용일 뒤인데 스위치가 꺼져 있거나 "1월 4일부터" 안내가 남음');
      await page.click('#btnEnd');
      await page.waitForFunction(() => /학생은 \d+월 \d+일 오[전후] \d+:\d\d까지 QR로 자막을 다시 볼 수 있어요/.test(document.getElementById('reviewNote').textContent), null, { timeout: 8000 })
        .catch(async () => { throw new Error(`[종료] 뒤 안내 "${await page.textContent('#reviewNote')}" (기대: 학생이 언제까지 다시 볼 수 있는지)`); });
      // 시각 값(Timestamp)은 화면 밖으로 꺼내면 모양이 바뀌므로 화면 안에서 밀리초로 바꿔 온다
      const ended = await page.evaluate(async () => { const d = (await db.collection('classes').doc('123456').get()).data();
        return { status: d.status, endedAt: d.endedAt && d.endedAt.toMillis ? d.endedAt.toMillis() : 0 }; });
      expect(ended.status === 'ended' && Math.abs(ended.endedAt - now) < 60e3, `[종료] 뒤 수업 문서 ${JSON.stringify(ended)} (기대: ended · 끝난 시각 ≈ 지금 ${now})`);
      expect(await page.isVisible('#endNote') && await page.isEnabled('#allowReview'), '수업이 끝난 뒤 다시 보기 스위치를 바꿀 수 없음');
      // 끝난 뒤에 스위치를 끈다 → 수업 문서 allowReview:false · 이 브라우저에 기억(다음 수업도 끈 채로) · 안내가 바뀐다
      await page.click('#allowReview');
      await page.waitForFunction(() => /꺼 두어서/.test(document.getElementById('reviewNote').textContent) && localStorage.getItem('mandu_class_allow_review') === '0', null, { timeout: 8000 })
        .catch(async () => { throw new Error(`스위치를 껐는데 안내 "${await page.textContent('#reviewNote')}" · 기억 ${await page.evaluate(() => localStorage.getItem('mandu_class_allow_review'))}`); });
      expect((await cls('123456')).allowReview === false, '스위치를 껐는데 수업 문서가 그대로');
      // 다른 창(또는 다른 컴퓨터의 지난 수업 목록)에서 다시 켜고 저장 허용을 끄면 → 이 창 스위치·안내도 따라간다
      await page.evaluate(() => db.collection('classes').doc('123456').get().then(s => {
        const d = s.data();
        for (const k of Object.keys(d)) if (d[k] && typeof d[k].toMillis === 'function') d[k] = { __ts: d[k].toMillis() };   // 시각 값 모양 그대로
        window.__FAKE_FB_SERVER_WRITE('classes/123456', { ...d, allowReview: true, allowSave: false });
      }));
      await page.waitForFunction(() => document.getElementById('allowReview').checked && !document.getElementById('allowSave').checked
        && /학생은 .*까지 QR로/.test(document.getElementById('reviewNote').textContent), null, { timeout: 8000 })
        .catch(async () => { throw new Error(`다른 창에서 바꿨는데 이 창 스위치(다시 보기 ${await page.isChecked('#allowReview')} · 저장 ${await page.isChecked('#allowSave')})·안내 "${await page.textContent('#reviewNote')}"가 그대로`); });
    } },
  { name: '만두 클래스 학생: 어제 끝난 수업을 QR로 다시 열기 → 자막·\'○일까지 다시 볼 수 있어요\'·[자막 저장] → 교수님이 끄거나 3일이 지나면 안내가 사라짐', path: '/class/student.html?room=444444', locale: 'en-US',
    async run(page) {
      await waitView(page, 'vLang');
      await page.locator('#langs button', { hasText: 'English' }).click();
      await waitView(page, 'vSubs');
      await page.waitForFunction(() => document.querySelectorAll('#list .seg').length === 2, null, { timeout: 8000 })
        .catch(() => { throw new Error('끝난 수업의 자막 2문장이 다시 그려지지 않음'); });
      expect(await page.textContent('#list .seg .tr') === 'Let us review what we learned today.', '다시 본 첫 문장 영어 번역이 안 보임');
      expect(await page.isVisible('#endBanner') && await page.textContent('#endText') === 'The class has ended', '"수업이 끝났어요" 띠가 안 보임');
      const rv = async () => (await page.isVisible('#replayText')) ? await page.textContent('#replayText') : '';
      expect(/^You can view the captions again until [A-Z][a-z]+ \d+.*\d:\d\d.*\.$/.test(await rv()), `다시 보기 안내 "${await rv()}" (기대: 'You can view the captions again until (날짜·시각).')`);
      expect(await page.isVisible('#btnSaveEnd'), '다시 본 자막인데 [자막 저장]이 안 보임');
      // 끝난 수업에는 접속 표시를 보내지 않고 '말하는 중'도 받지 않는다(규칙도 막는다)
      expect(!(await wrote(page, 'set', /^classes\/444444\/languages\//)), '끝난 수업에 접속 언어를 등록함');
      expect(await page.evaluate(() => window.__FAKE_FB_LISTENING('classes/444444/live/now')) === 0, '끝난 수업의 말하는 중 자막을 받으려 함');
      // 교수님이 '끝난 뒤 학생 다시 보기'를 끔 → 안내가 사라진다 / 다시 켬 → 다시 보인다 / 끝난 지 3일이 넘음 → 사라진다
      const base = CLASS_DOCS['classes/444444'];
      const setDoc = d => page.evaluate(x => window.__FAKE_FB_SERVER_WRITE('classes/444444', x), d);
      await setDoc({ ...base, allowReview: false });
      await page.waitForSelector('#replayText.hidden', { state: 'attached', timeout: 8000 }).catch(() => { throw new Error('교수님이 다시 보기를 껐는데 안내가 그대로'); });
      await setDoc({ ...base, allowReview: true });
      await page.waitForSelector('#replayText:not(.hidden)', { timeout: 8000 }).catch(() => { throw new Error('교수님이 다시 보기를 다시 켰는데 안내가 안 보임'); });
      await setDoc({ ...base, endedAt: { __ts: Date.now() - 3 * 864e5 - 60e3 } });
      await page.waitForSelector('#replayText.hidden', { state: 'attached', timeout: 8000 }).catch(() => { throw new Error('끝난 지 3일이 넘었는데 다시 보기 안내가 그대로'); });
    } },
  { name: '만두 클래스 학생: 코드 입력 → 언어 고르기', path: '/class/student.html', locale: 'en-US',
    async run(page) {
      await waitView(page, 'vCode');
      await page.fill('#codeIn', '123456'); await page.click('#btnJoin');
      await waitView(page, 'vLang');
      const n = await page.locator('#langs button').count();
      expect(n === LANG_COUNT, `언어 버튼 ${n}개 (기대: ${LANG_COUNT}개)`);
    } },
  { name: '만두 클래스 학생: QR 주소(?room=) → 영어 고르기 → 자막 화면', path: '/class/student.html?room=123456', locale: 'vi-VN',
    async run(page) {
      await waitView(page, 'vLang');
      await page.locator('#langs button', { hasText: 'English' }).click();
      await waitView(page, 'vSubs');
      await page.waitForFunction(() => document.querySelectorAll('#list .seg').length === 2, null, { timeout: 8000 })
        .catch(() => { throw new Error('자막 2문장이 화면에 안 그려짐'); });
      expect(/LIVE/.test(await page.textContent('#status')), '수업 상태가 LIVE 로 안 보임');
      expect(await page.textContent('#list .seg .tr') === 'Today we will learn about supply and demand.', '첫 문장 영어 번역이 안 보임');
      expect(await page.locator('#list .seg .note.warn').count() === 1, '번역 실패 문장에 ⚠ 안내가 없음');
      expect(await wrote(page, 'set', /^classes\/123456\/languages\/en$/), '접속 언어(en)를 등록하지 않음');
      expect(await page.getAttribute('#list', 'aria-live') === 'polite', '자막 목록에 aria-live="polite" 가 없음(화면 읽어 주기)');
      // 한국어 원문을 끄면 '말하는 중'(live/now) 받기를 끊고, 다시 켜면 다시 받는다 (감사 PF-02 — 학생마다 1초에 한 번 읽기)
      const live = () => page.evaluate(() => window.__FAKE_FB_LISTENING('classes/123456/live/now'));
      expect(await live() === 1, '원문이 켜져 있는데 말하는 중 자막을 받지 않음');
      await page.click('#btnKo');
      expect(await live() === 0, '원문을 껐는데 말하는 중 자막을 계속 받음');
      await page.click('#btnKo');
      expect(await live() === 1, '원문을 다시 켰는데 말하는 중 자막을 다시 받지 않음');
      // 번역 안 된 문장이 1개뿐이면 [앞부분 번역하기] 띠는 숨어 있다 (3개 이상일 때만, 감사 UX-02)
      expect(await page.isHidden('#cuBar'), '번역 안 된 문장이 1개인데 보충 번역 띠가 보임');
    } },
  { name: '만두 클래스 학생: 일시정지 중인 수업(자막 없음) → \'기다리는 중\' 대신 일시정지 안내', path: '/class/student.html?room=654321', locale: 'en-US',
    async run(page) {
      await waitView(page, 'vLang');
      await page.locator('#langs button', { hasText: 'English' }).click();
      await waitView(page, 'vSubs');
      // 감사 UX-06: 예전에는 일시정지 중에도 '수업 시작을 기다리고 있어요'
      await page.waitForFunction(() => document.getElementById('empty').textContent === '⏸ Paused', null, { timeout: 8000 })
        .catch(async () => { throw new Error(`빈 자막 안내 "${await page.textContent('#empty')}" (기대: "⏸ Paused")`); });
    } },
  // 늦게 온 학생 보충 번역 (감사 UX-02, B-15): 번역 안 된 문장이 3개 이상이면 [앞부분 번역하기] → 서버가 번역을 자막 문서에 더한다
  { name: '만두 클래스 학생: 늦게 들어옴(번역 안 된 3문장) → [앞부분 번역하기] → 번역하는 중 → 번역이 채워지고 띠가 사라짐', path: '/class/student.html?room=333333', locale: 'en-US',
    gate: true,
    async run(page, srv) {
      await waitView(page, 'vLang');
      await page.locator('#langs button', { hasText: 'English' }).click();
      await waitView(page, 'vSubs');
      await page.waitForSelector('#cuBar:not(.hidden)', { timeout: 8000 }).catch(() => { throw new Error('번역 안 된 문장이 3개인데 보충 번역 띠가 안 보임'); });
      const label = await page.textContent('#btnCu');
      expect(label === '⬆ Translate earlier lines (3)', `버튼 글자 "${label}" (기대: "⬆ Translate earlier lines (3)")`);
      expect(await page.getAttribute('#btnCu', 'dir') === 'auto' && await page.getAttribute('#cuMsg', 'role') === 'status', '버튼 방향(dir=auto)·안내 읽어 주기(role=status)가 없음');
      await page.click('#btnCu');
      await page.waitForFunction(() => /Translating/.test(document.getElementById('btnCu').textContent), null, { timeout: 8000 })
        .catch(() => { throw new Error('누른 뒤 "번역하는 중" 표시가 없음'); });
      expect(await page.isDisabled('#btnCu'), '번역하는 동안 버튼을 또 누를 수 있음');
      expect(srv.catchups.length === 1, `서버에 보충 번역 요청 ${srv.catchups.length}번 (기대: 1번)`);
      const [rq] = srv.catchups;
      expect(rq.body.room === '333333' && rq.body.lang === 'en' && /^Bearer \S/.test(rq.auth), `보낸 요청 ${JSON.stringify(rq)}`);
      srv.release();
      await page.waitForSelector('#cuBar.hidden', { state: 'attached', timeout: 8000 }).catch(() => { throw new Error('번역이 채워졌는데 보충 번역 띠가 그대로 보임'); });
      const trs = await page.$$eval('#list .seg .tr', els => els.map(e => e.textContent));
      expect(trs.length === 4 && trs.slice(0, 3).every(t => t.startsWith('[en] ')) && !trs.some(t => /not translated|limit/.test(t)),
        `번역이 채워지지 않음: ${JSON.stringify(trs)}`);
      expect(!(await wrote(page, 'set', /segments/)) && !(await wrote(page, 'update', /segments/)), '학생 화면이 자막 문서를 직접 고쳤음(서버가 해야 함)');
    } },
  { name: '만두 클래스 학생: 보충 번역 때 교수님 하루 한도 → 버튼 대신 "오늘 번역 한도" 안내', path: '/class/student.html?room=333333', locale: 'en-US',
    catchupReply: () => ({ status: 200, body: { translated: 0, missing: 0, more: true, capped: true, busy: false } }),
    async run(page, srv) {
      await waitView(page, 'vLang');
      await page.locator('#langs button', { hasText: 'English' }).click();
      await waitView(page, 'vSubs');
      await page.waitForSelector('#cuBar:not(.hidden)', { timeout: 8000 });
      await page.click('#btnCu');
      await page.waitForFunction(() => /translation limit/.test(document.getElementById('cuMsg').textContent), null, { timeout: 8000 })
        .catch(async () => { throw new Error(`한도 안내 "${await page.textContent('#cuMsg')}" (기대: 오늘 번역 한도)`); });
      expect(await page.isHidden('#btnCu') && await page.isVisible('#cuBar'), '한도에 닿았는데 버튼이 그대로 보이거나 안내 띠가 사라짐');
      expect(srv.catchups.length === 1, `요청 ${srv.catchups.length}번`);
    } },
  { name: '만두 클래스 학생: 보충 번역 서버 오류(503) → 실패 안내 · 1분 뒤 다시 누를 수 있음 · 오류 알림', path: '/class/student.html?room=333333', locale: 'ja-JP',
    clock: true, allowReports: /보충 번역/, allowConsole: /Failed to load resource: the server responded with a status of 503/,
    catchupReply: () => ({ status: 503, body: { detail: 'Server not fully configured' } }),
    async run(page, srv) {
      await waitView(page, 'vLang');
      await page.locator('#langs button', { hasText: '日本語' }).click();
      await waitView(page, 'vSubs');
      await page.waitForSelector('#cuBar:not(.hidden)', { timeout: 8000 });
      expect(await page.textContent('#btnCu') === '⬆ 前の部分を翻訳 (4)', `버튼 글자 "${await page.textContent('#btnCu')}" (기대: 일본어, 4문장)`);
      await page.click('#btnCu');
      await page.waitForFunction(() => /翻訳できませんでした/.test(document.getElementById('cuMsg').textContent), null, { timeout: 8000 })
        .catch(async () => { throw new Error(`실패 안내 "${await page.textContent('#cuMsg')}" (기대: 일본어 실패 안내)`); });
      expect(await page.isDisabled('#btnCu') && /⏱ \d+/.test(await page.textContent('#btnCu')), `실패 뒤 1분 쉬는 표시가 없음: "${await page.textContent('#btnCu')}"`);
      expect(srv.reports.some(r => /보충 번역/.test(r) && /503/.test(r)), '오류 알림(classReport)에 이유(HTTP 503)가 없음');
      await page.clock.fastForward(61000);
      await page.waitForFunction(() => !document.getElementById('btnCu').disabled, null, { timeout: 8000 })
        .catch(() => { throw new Error('1분이 지나도 버튼이 다시 켜지지 않음'); });
      expect(await page.textContent('#btnCu') === '⬆ 前の部分を翻訳 (4)', `1분 뒤 버튼 글자 "${await page.textContent('#btnCu')}"`);
    } },
  { name: '만두 클래스 학생: 새로고침해서 1분 안에 다시 누름(429) → 남은 초만 보이고 오류로 알리지 않음 · 수업이 끝나면 띠가 사라짐', path: '/class/student.html?room=333333', locale: 'en-US',
    allowConsole: /Failed to load resource: the server responded with a status of 429/,
    catchupReply: () => ({ status: 429, body: { detail: { code: 'TOO_SOON', message: 'Please wait a minute', retryAfter: 42 } } }),
    async run(page, srv) {
      await waitView(page, 'vLang');
      await page.locator('#langs button', { hasText: 'English' }).click();
      await waitView(page, 'vSubs');
      await page.waitForSelector('#cuBar:not(.hidden)', { timeout: 8000 });
      await page.click('#btnCu');
      await page.waitForFunction(() => /⏱ \d+/.test(document.getElementById('btnCu').textContent), null, { timeout: 8000 })
        .catch(async () => { throw new Error(`남은 초 표시가 없음: "${await page.textContent('#btnCu')}"`); });
      const t = await page.textContent('#btnCu'), secs = Number(t.match(/⏱ (\d+)/)[1]);
      expect(secs >= 38 && secs <= 42 && await page.isDisabled('#btnCu'), `서버가 42초 남았다고 했는데 "${t}"`);
      expect(await page.textContent('#cuMsg') === '', `1분 안에 다시 누른 것뿐인데 실패 안내 "${await page.textContent('#cuMsg')}"`);
      // 수업이 끝나면(교수님 [종료]) 띠가 사라진다 — 끝난 수업은 서버도 보충 번역을 받지 않는다(409)
      await page.evaluate(d => window.__FAKE_FB_SERVER_WRITE('classes/333333', d), { ...CLASS_DOCS['classes/333333'], status: 'ended' });
      await page.waitForSelector('#cuBar.hidden', { state: 'attached', timeout: 8000 }).catch(() => { throw new Error('수업이 끝났는데 보충 번역 띠가 그대로 보임'); });
      expect(srv.catchups.length === 1, `요청 ${srv.catchups.length}번`);
    } },
  { name: '만두 클래스 학생: 보충 번역 때 접속 표시가 빠짐(403) → 접속 표시를 다시 보내고 실패 안내 · 오류로 알리지 않음', path: '/class/student.html?room=333333', locale: 'en-US',
    allowConsole: /Failed to load resource: the server responded with a status of 403/,
    catchupReply: () => ({ status: 403, body: { detail: { code: 'NOT_JOINED', message: 'Choose your language again' } } }),
    async run(page) {
      await waitView(page, 'vLang');
      await page.locator('#langs button', { hasText: 'English' }).click();
      await waitView(page, 'vSubs');
      await page.waitForSelector('#cuBar:not(.hidden)', { timeout: 8000 });
      const beats = () => page.evaluate(() => window.__FAKE_FB_WRITES.filter(([k, p]) => k === 'set' && p === 'classes/333333/languages/en').length);
      const before = await beats();
      await page.click('#btnCu');
      await page.waitForFunction(() => /Couldn’t translate/.test(document.getElementById('cuMsg').textContent), null, { timeout: 8000 })
        .catch(async () => { throw new Error(`실패 안내 "${await page.textContent('#cuMsg')}" (기대: Couldn’t translate…)`); });
      expect(await beats() === before + 1, `접속 표시를 다시 보내지 않음 (보내기 ${before} → ${await beats()}번)`);
    } },
];
for (const c of ONLY === 'app' ? [] : CLASS_CASES) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, locale: c.locale || 'ko-KR', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errs = [], missing = [], strange = [], reports = [];
  // 가짜 서버가 받은 수업 만들기 요청 · 늦게 답하기(gate: 검사가 release() 할 때까지 답을 미룬다)
  const srv = { creates: [], catchups: [], reports, release: () => {} };
  const gate = c.gate ? new Promise(r => { srv.release = r; }) : null;
  page.on('pageerror', e => errs.push('스크립트 오류: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !(c.allowConsole && c.allowConsole.test(m.text()))) errs.push('콘솔 오류: ' + m.text().slice(0, 200)); });
  page.on('response', r => { if (r.url().startsWith(BASE) && r.status() >= 400) missing.push(r.url().slice(BASE.length) + ' ' + r.status()); });
  await ctx.addInitScript(docs => { window.__FAKE_FB = { docs }; }, CLASS_DOCS);
  if (c.init) await ctx.addInitScript(c.init);
  if (c.clock) await page.clock.install(c.clockAt ? { time: c.clockAt } : undefined);   // 시간을 앞으로 감아 볼 수 있게(page.clock.fastForward) · clockAt: 그 시각에서 시작
  // 바깥 주소는 모두 여기서 답한다 — 화면이 새 바깥 주소를 부르기 시작하면 '모르는 바깥 주소'로 알려 준다
  await ctx.route(u => !u.href.startsWith(BASE), async route => {
    const u = new URL(route.request().url());
    const js = body => route.fulfill({ status: 200, contentType: 'text/javascript', body });
    if (u.host === 'www.gstatic.com' && u.pathname.endsWith('/firebase-app-compat.js')) return js(FAKE_FB);
    if (u.host === 'www.gstatic.com' && /\/firebase-(auth|firestore)-compat\.js$/.test(u.pathname)) return js('');
    if (u.host === 'js.sentry-cdn.com') return js('');
    if (u.host === 'cdnjs.cloudflare.com' && u.pathname.includes('/qrcodejs/')) return js(FAKE_QR);
    if (u.host === 'mandu-server.onrender.com') {
      const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
      if (u.pathname === '/api/errors/report') reports.push((route.request().postData() || '').slice(0, 300));
      // 수업 만들기(감사 SC-02): 진짜 서버처럼 수업 문서를 넣고 코드를 답한다 — 케이스의 createReply 가 있으면 그 답(거절·오류)
      if (u.pathname === '/api/class/create' && route.request().method() === 'POST') {
        const rq = route.request(), body = JSON.parse(rq.postData() || '{}');
        srv.creates.push({ body, auth: rq.headers()['authorization'] || '' });
        if (gate) await gate;
        const reply = c.createReply && c.createReply(body);
        if (reply) return route.fulfill({ status: reply.status, contentType: 'application/json', body: JSON.stringify(reply.body), headers: CORS });
        const now = { __ts: Date.now() };
        await page.evaluate(([p, d]) => window.__FAKE_FB_SERVER_WRITE(p, d), ['classes/' + NEW_CODE,
          { owner: 'teacher-prof', title: body.title || '', status: 'ready', createdAt: now, updatedAt: now, ...(body.allowSave === false ? { allowSave: false } : {}),
            ...(body.allowReview === false ? { allowReview: false } : {}) }]);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: NEW_CODE }), headers: CORS });
      }
      // 보충 번역(감사 UX-02, B-15): 진짜 서버처럼 그 언어 번역이 없는 문장에 번역을 더한다 — 케이스의 catchupReply 가 있으면 그 답
      if (u.pathname === '/api/class/catchup' && route.request().method() === 'POST') {
        const rq = route.request(), body = JSON.parse(rq.postData() || '{}');
        srv.catchups.push({ body, auth: rq.headers()['authorization'] || '' });
        if (gate) await gate;
        const reply = c.catchupReply && c.catchupReply(body);
        if (reply) return route.fulfill({ status: reply.status, contentType: 'application/json', body: JSON.stringify(reply.body), headers: CORS });
        const pre = `classes/${body.room}/segments/`;
        const todo = Object.entries(CLASS_DOCS).filter(([p, d]) => p.startsWith(pre) && d.ko && !(d.tr || {})[body.lang]);
        for (const [p, d] of todo) {
          await page.evaluate(([x, y]) => window.__FAKE_FB_SERVER_WRITE(x, y), [p, { ...d, tr: { ...(d.tr || {}), [body.lang]: `[${body.lang}] ${d.ko}` } }]);
        }
        return route.fulfill({ status: 200, contentType: 'application/json', headers: CORS,
          body: JSON.stringify({ translated: todo.length, missing: 0, more: false, capped: false, busy: false }) });
      }
      const ok = ['/api/ping', '/api/class/can-teach', '/api/errors/report', '/api/class/create', '/api/class/catchup'].includes(u.pathname);
      if (!ok) strange.push(u.pathname);
      return route.fulfill({ status: ok ? 200 : 404, contentType: 'application/json', body: JSON.stringify({ ok }),
        headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } });
    }
    strange.push(u.href.slice(0, 120));
    return route.abort();
  });
  const why = [];
  try {
    await page.goto(BASE + c.path, { waitUntil: 'load' });
    await c.run(page, srv);
    await page.waitForTimeout(500);   // 늦게 나는 오류까지
  } catch (e) { why.push(e.message.split('\n')[0]); }
  if (missing.length) why.push('못 불러온 파일: ' + missing.join(', '));
  if (strange.length) why.push('모르는 바깥 주소 요청: ' + [...new Set(strange)].join(', '));
  const unexpected = reports.filter(r => !(c.allowReports && c.allowReports.test(r)));   // 그 케이스가 일부러 낸 오류 알림은 빼고
  if (unexpected.length) why.push('화면이 오류를 알림(classReport): ' + unexpected.join(' | '));
  why.push(...errs);
  console.log(`${why.length ? '❌' : '✅'} ${c.name}${why.length ? '\n   - ' + why.join('\n   - ') : ''}`);
  if (why.length) failed++;
  await ctx.close();
}

await browser.close();
server.close();
console.log(failed ? `❌ 브라우저 검사 ${failed}건 실패` : '✅ 브라우저 검사 통과');
process.exit(failed ? 1 : 0);
