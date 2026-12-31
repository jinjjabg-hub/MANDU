// 앱 화면 브라우저 검사 — 실제 브라우저(Chromium)로 첫 화면들을 열어 오류 없이 뜨는지 본다.
// 사용: (tests/frontend 에서) npm install && npx playwright install chromium && node smoke.mjs
//       node smoke.mjs app / talk / class — 메신저 앱만 / 마주보기 통역만 / 만두 클래스만 (통역과 클래스는 인터넷 없이도 돈다)
// 메신저 앱: 첫 화면들은 진짜 Firebase 로(서버 연결 오류(네트워크·CORS)는 환경 탓이라 무시한다),
//           앱이 못 뜰 때의 복구 화면은 파일을 일부러 끊어 보고(BOOT_CASES, 감사 ST-02),
//           로그인한 뒤 메시지 보내기(MSG_CASES, 감사 ST-01·PF-01)와 손님 링크로 못 들어갈 때(GUEST_CASES, 감사 ST-03),
//           작은 휴대폰에서 첫 화면들의 단추를 손가락·키보드로 다 누를 수 있는지(PHONE_CASES, 감사 UX-01),
//           서버가 잠들어 있을 때 다시 깨우고 이유를 알리는지(NAP_CASES), 운영자 번역 평가표 만들기·점수 계산(ADMIN_CASES, 감사 B-18)은 가짜 Firebase(fake-firebase.js)로 본다.
// 마주보기 통역(talk/): 가짜 Firebase·가짜 마이크로 말하기 → 번역 → 읽어 주기, 서버가 잠들어 있을 때, 인터넷이 끊겼을 때(TALK_CASES).
// 만두 클래스(class/): 진짜 Firebase·서버 대신 가짜(fake-firebase.js)를 넣어 로그인 뒤 화면까지 본다(CLASS_CASES).
//           서버가 잠들어 있을 때 수업이 저절로 만들어지는지, 한국어가 먼저 나가고 번역이 나중에 더해지는지는 CLASS_NAP_CASES.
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
const only = k => !process.argv[2] || process.argv[2] === k;   // 'app' · 'talk' · 'class'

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
for (const c of only('app') ? CASES : []) {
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
    const one = await page.evaluate(async () => {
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
      await new Promise(r => setTimeout(r, 0));                            // 번역 요청은 저장됐다는 답을 받은 뒤에 (js/outbox.js)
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

// ── 앱이 못 뜰 때 (감사 ST-02) ─────────────────────────────────────────
// 필요한 파일이나 바깥 서비스를 일부러 끊거나(abort) 답이 없게(hang) 해서, 빈 화면 대신 앱이 뜨거나 복구 화면(#boot-fail)이 나오는지 본다.
//   net(주소, 몇 번째 요청) 이 'abort'·'hang' 이면 그렇게, 아니면 그대로 보낸다. 서로 상관없어 한꺼번에 돌린다.
const bootSees = (page, id, ms = 15000) => page.waitForFunction(x => { const e = document.getElementById(x); return !!e && getComputedStyle(e).display !== 'none' && getComputedStyle(document.body).display === 'flex'; }, id, { timeout: ms, polling: 100 })
  .then(() => true, () => false);
const BOOT_CASES = [
  { name: '바깥 서비스(글꼴·오류 수집·서버)가 모두 답이 없어도 → 로그인 화면이 뜬다', path: '/',
    net: u => u.startsWith(BASE) ? '' : 'hang',
    async run(page) { if (!await bootSees(page, 'login-screen')) throw new Error('로그인 화면이 안 뜸'); } },
  { name: '필수 파일이 한 번씩 끊겨도 → 저절로 다시 받아 앱이 뜬다', path: '/?u=testshop',
    net: (u, n) => /firebase-app-compat|js\/core\.js|js\/chat\.js/.test(u) && n === 1 ? 'abort' : '',
    async run(page, st) {
      if (!await bootSees(page, 'guest-screen')) throw new Error('손님 화면이 안 뜸');
      if (await page.$('#boot-fail')) throw new Error('다시 받았는데도 복구 화면이 뜸');
      if (st.again.length !== 3) throw new Error(`다시 받은 파일 [${st.again}] (기대: 3개)`);
    } },
  { name: '필수 파일을 못 받으면 → 그 나라 말 안내와 [다시 시도하기] → 연결되면 열리고, 운영자에게 한 번 알림', path: '/?u=testshop', locale: 'ja-JP',
    net: (u, n, st) => /firebase-app-compat/.test(u) && !st.fixed ? 'abort' : st.off && u.includes('?ping=') ? 'abort' : '',
    async run(page, st) {
      if (!await bootSees(page, 'boot-fail')) throw new Error('복구 화면이 안 뜸');
      const seen = await page.evaluate(() => [...document.querySelectorAll('#boot-fail p,#boot-fail button')].map(e => e.textContent).join(' / '));
      if (seen !== 'インターネット接続を確認して、もう一度お試しください / もう一度試す') throw new Error(`안내 글 "${seen}"`);
      st.off = true;                                                       // 아직 인터넷이 안 될 때 누르면 그 자리에 남는다
      await page.click('#boot-fail button');
      await page.waitForFunction(() => /もう一度押して/.test(document.querySelector('#boot-fail p').textContent), null, { timeout: 5000 });
      st.off = false; st.fixed = true;                                     // 연결됨
      await page.click('#boot-fail button');
      if (!await bootSees(page, 'guest-screen')) throw new Error('[다시 시도하기]를 눌렀는데 손님 화면이 안 뜸');
      if (await page.$('#boot-fail')) throw new Error('앱이 떴는데 복구 화면이 남아 있음');
      const told = st.reports.filter(r => r.includes('[시작 실패]'));
      if (told.length !== 1 || !told[0].includes('/lib/firebase-12.6.0/firebase-app-compat.js')) throw new Error(`시작 실패 알림 ${JSON.stringify(told)}`);
    } },
  { name: '첫 화면이 12초 넘게 안 뜨면 → 복구 화면, 늦게라도 뜨면 저절로 사라진다', path: '/', clock: true,
    net: u => /js\/ready\.js/.test(u) ? 'gate' : '',
    async run(page, st) {
      await page.waitForFunction(() => typeof _allLoaded !== 'undefined');
      await page.clock.runFor(10000);
      if (await page.$('#boot-fail')) throw new Error('10초 만에 복구 화면이 뜸(12초부터)');
      await page.clock.runFor(4000);
      if (!await bootSees(page, 'boot-fail', 3000)) throw new Error('14초가 지나도 복구 화면이 안 뜸');
      st.open();
      if (!await bootSees(page, 'login-screen')) throw new Error('로그인 화면이 안 뜸');
      if (await page.$('#boot-fail')) throw new Error('앱이 떴는데 복구 화면이 남아 있음');
    } },
];
await Promise.all((only('app') ? BOOT_CASES : []).map(async c => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, locale: c.locale || 'ko-KR', serviceWorkers: 'block' });
  const page = await ctx.newPage(), st = { again: [], reports: [], open: () => {} }, count = {}, gate = new Promise(r => { st.open = r; });
  if (c.clock) await page.clock.install();
  await ctx.route('**/*', async route => {
    const u = route.request().url(), key = u.split('?')[0], how = c.net(u, count[key] = (count[key] || 0) + 1, st);
    if (/[?&]again$/.test(u)) st.again.push(key.slice(BASE.length));
    if (/\/api\/errors\/report$/.test(u) && route.request().method() === 'POST') st.reports.push(route.request().postData() || '');
    if (how === 'hang') return;
    if (how === 'gate') await gate;
    return how === 'abort' || !u.startsWith(BASE) ? route.abort() : route.continue();
  });
  let why = '';
  try { await page.goto(BASE + c.path, { waitUntil: 'commit' }); await c.run(page, st); } catch (e) { why = e.message.split('\n')[0]; }
  console.log(`${why ? '❌' : '✅'} ${c.name}${why ? '\n   - ' + why : ''}`);
  if (why) failed++;
  await ctx.close();
}));

// ── 새 버전이 나온 직후 (감사 ST-02) ─────────────────────────────────
// 브라우저는 받은 파일을 10분쯤 그대로 다시 쓴다(GitHub Pages 의 max-age=600). 그 사이에 새 버전이 나와도
// 서비스 워커(sw.js)가 오프라인용으로 저장하는 파일은 모두 새 것이어야 한다 — 파일 내용 대신 '예전'·'새' 글자만 주는 작은 서버로 본다
if (only('app')) {
  let ver = '예전', why = '';
  const site = http.createServer((req, res) => {
    const isSw = req.url.split('?')[0] === '/sw.js';
    res.writeHead(200, { 'Content-Type': isSw ? 'text/javascript' : 'text/html; charset=utf-8', 'Cache-Control': 'max-age=600' });
    res.end(isSw ? fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').replace(/mandu-v\d+/, ver === '새' ? 'new-ver' : 'old-ver') : ver);
  });
  await new Promise(r => site.listen(0, '127.0.0.1', r));
  const ctx = await browser.newContext({ serviceWorkers: 'allow' }), page = await ctx.newPage();
  try {
    await page.goto(`http://127.0.0.1:${site.address().port}/`);
    await page.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; });
    ver = '새';
    const saved = await page.evaluate(async () => {
      await (await navigator.serviceWorker.getRegistration()).update();
      for (let i = 0; i < 80 && (await caches.keys()).join() !== 'new-ver'; i++) await new Promise(r => setTimeout(r, 100));   // 예전 저장본이 지워질 때까지(최대 8초)
      const c = await caches.open('new-ver'); return Promise.all((await c.keys()).map(async r => [new URL(r.url).pathname, await (await c.match(r)).text()]));
    });
    const old = saved.filter(([p, t]) => !p.startsWith('/lib/') && t !== '새').map(([p]) => p);
    if (saved.length < 40) why = `저장한 파일이 ${saved.length}개뿐`;
    else if (old.length) why = `예전 파일이 섞임 ${old.length}개: ${old.slice(0, 4).join(', ')} …`;
  } catch (e) { why = e.message.split('\n')[0]; }
  console.log(`${why ? '❌' : '✅'} 새 버전이 나온 직후 → 오프라인용으로 저장한 파일에 예전 것이 섞이지 않는다${why ? '\n   - ' + why : ''}`);
  if (why) failed++;
  await ctx.close(); site.close();
}

// ── 만두 클래스 (감사 CQ-02, B-12) ─────────────────────────────────────
// 교수님 화면(class/teacher.html)·학생 화면(class/student.html)을 가짜 Firebase(fake-firebase.js)와 가짜 서버 답으로 띄워
// 흐름마다 보여야 할 화면이 뜨는지, 그리고 스크립트 오류·콘솔 오류·화면 코드의 오류 알림(classReport → /api/errors/report)·
// 모르는 바깥 주소 요청·못 불러온 파일이 하나도 없는지 본다. 인터넷이 필요 없어 늘 같은 결과가 나온다.
// 두 창 동시 송출 막기(B-16)는 가짜 마이크(켜짐·꺼짐 기록)로 [시작]만 누르고, 말하고 번역하는 것은 CLASS_NAP_CASES 가 본다
// (번역 내용은 서버 시험 mandu-server tests/test_class.py 가 본다).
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
  // 학기 과목 — 매주 같은 QR (감사 UX-05 ③, B-20). 과목 문서는 서버만 만들고 고친다(current = 이번 회차의 수업 코드, recent = 최근 회차)
  // ① 2회차가 진행 중인 과목 — 과목 QR로 들어온 학생은 2회차 자막으로 저절로 들어간다
  'courses/24681357': { owner: 'someone-else', title: '미시경제', round: 2, current: '571102', createdAt: { __ts: T0 - 8 * 864e5 }, updatedAt: { __ts: T0 - 3600e3 },
    recent: [{ code: '571101', round: 1, at: { __ts: T0 - 7 * 864e5 } }, { code: '571102', round: 2, at: { __ts: T0 - 3600e3 } }] },
  'classes/571101': { owner: 'someone-else', title: '미시경제', course: '24681357', round: 1, status: 'ended', createdAt: { __ts: T0 - 7 * 864e5 }, updatedAt: { __ts: T0 - 7 * 864e5 }, endedAt: { __ts: T0 - 7 * 864e5 } },
  'classes/571101/segments/a1': { t: T0 - 7 * 864e5, ko: '지난주 내용입니다.', tr: { en: 'This is last week.' } },
  'classes/571102': { owner: 'someone-else', title: '미시경제', course: '24681357', round: 2, status: 'live', createdAt: { __ts: T0 - 3600e3 }, updatedAt: { __ts: T0 - 60e3 } },
  'classes/571102/segments/b1': { t: T0 - 120e3, ko: '오늘은 2주차입니다.', tr: { en: 'Today is week two.' } },
  'classes/571102/segments/b2': { t: T0 - 60e3, ko: '한계 비용을 배웁니다.', tr: { en: 'We will learn marginal cost.' } },
  // ② 진행 중인 회차가 없는 과목 — 다시 볼 수 있는 것은 3회차(이틀 전에 끝남)뿐: 4회차(지금 회차)는 한 시간 전에 끝났고 다시 보기를 껐고,
  //    2회차는 끝난 지 4일(3일 넘음), 1회차는 9일 전(읽어 보지도 않는다)
  'courses/13572468': { owner: 'someone-else', title: '통계학', round: 4, current: '581104', createdAt: { __ts: T0 - 10 * 864e5 }, updatedAt: { __ts: T0 - 3 * 3600e3 },
    recent: [{ code: '581101', round: 1, at: { __ts: T0 - 9 * 864e5 } }, { code: '581102', round: 2, at: { __ts: T0 - 4 * 864e5 - 3600e3 } },
      { code: '581103', round: 3, at: { __ts: T0 - 2 * 864e5 - 3600e3 } }, { code: '581104', round: 4, at: { __ts: T0 - 3 * 3600e3 } }] },
  'classes/581101': { owner: 'someone-else', title: '통계학', course: '13572468', round: 1, status: 'ended', createdAt: { __ts: T0 - 9 * 864e5 }, updatedAt: { __ts: T0 - 9 * 864e5 }, endedAt: { __ts: T0 - 9 * 864e5 } },
  'classes/581102': { owner: 'someone-else', title: '통계학', course: '13572468', round: 2, status: 'ended', createdAt: { __ts: T0 - 4 * 864e5 - 3600e3 }, updatedAt: { __ts: T0 - 4 * 864e5 }, endedAt: { __ts: T0 - 4 * 864e5 } },
  'classes/581103': { owner: 'someone-else', title: '통계학', course: '13572468', round: 3, status: 'ended', createdAt: { __ts: T0 - 2 * 864e5 - 3600e3 }, updatedAt: { __ts: T0 - 2 * 864e5 }, endedAt: { __ts: T0 - 2 * 864e5 } },
  'classes/581103/segments/p1': { t: T0 - 2 * 864e5 - 60e3, ko: '표본은 모집단의 일부입니다.', tr: { en: 'A sample is part of the population.' } },
  'classes/581104': { owner: 'someone-else', title: '통계학', course: '13572468', round: 4, status: 'ended', allowReview: false, createdAt: { __ts: T0 - 3 * 3600e3 }, updatedAt: { __ts: T0 - 3600e3 }, endedAt: { __ts: T0 - 3600e3 } },
  // ③ 교수님이 [종료]를 안 누르고 13시간 둔 회차만 있는 과목 — '진행 중'이 아니다(보안 규칙 classOpen 12시간과 같은 기준)
  'courses/97531246': { owner: 'someone-else', title: '선형대수', round: 1, current: '591101', createdAt: { __ts: T0 - 2 * 864e5 }, updatedAt: { __ts: T0 - 14 * 3600e3 },
    recent: [{ code: '591101', round: 1, at: { __ts: T0 - 14 * 3600e3 } }] },
  'classes/591101': { owner: 'someone-else', title: '선형대수', course: '97531246', round: 1, status: 'live', createdAt: { __ts: T0 - 14 * 3600e3 }, updatedAt: { __ts: T0 - 13 * 3600e3 } },
};
// 학기 과목(감사 B-20)은 2027-01-06 0시(한국 시각)부터 만든다(class/teacher.js COURSE_FROM · 서버 CLASS_COURSE_FROM) — 앞뒤로 시계를 맞춘다
const COURSE_FROM = Date.UTC(2027, 0, 5, 15);
const NEW_COURSE = '87654321';   // 가짜 서버가 [과목 만들기]에 답하는 과목 코드
// 끝난 수업 다시 보기 적용일(class/teacher.js REVIEW_FROM, 2027-01-04 0시 한국 시각) 앞뒤로 시계를 맞춘다 — 실제 날짜와 상관없이 늘 같은 결과
const REVIEW_FROM = Date.UTC(2027, 0, 3, 15);
const BEFORE_REVIEW = REVIEW_FROM - 864e5, AFTER_REVIEW = REVIEW_FROM + 864e5 + 3600e3;   // 1월 3일 0시 · 1월 5일 1시(한국 시각)
const NEW_CODE = '345678';   // 가짜 서버가 [수업 만들기]에 답하는 코드 (수업은 서버가 만든다, 감사 SC-02)
const LANG_COUNT = 23;   // 학생 언어 버튼: 한국어(자막만) + 번역 언어 22개 (class/student.js LANGS)
// 보여야 할 화면(#id)이 뜰 때까지 기다린다 — 안 뜨면 그때 보이는 화면을 알려 준다
const VIEWS = ['vLogin', 'vHome', 'vRoom', 'teachWarn', 'vCode', 'vLang', 'vSubs', 'vWait', 'qrFull'];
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
      for (let i = 0; i < 60 && !srv.catchups.length; i++) await page.waitForTimeout(50);   // 서버가 깨어 있는지 먼저 물어본 뒤 부탁한다(common.js serverReady)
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
    } },  // ── 학기 과목 — 매주 같은 QR (감사 UX-05 ③, B-20) ──
  { name: '만두 클래스 교수님: 학기 과목은 1월 6일부터 — 그 전에는 [과목 만들기]가 막히고 날짜 안내', path: '/class/teacher.html',
    clock: true, clockAt: COURSE_FROM - 864e5,
    async run(page, srv) {
      const t = await page.evaluate(() => Date.now());
      await page.evaluate(t => window.__FAKE_FB_SERVER_WRITE('courses/12121212', { owner: 'teacher-prof', title: '읽으면 안 되는 과목', round: 0, createdAt: { __ts: t }, updatedAt: { __ts: t } }), t);
      await waitView(page, 'vLogin');
      await page.fill('#email', 'prof@example.ac.kr'); await page.fill('#pw', 'test-password'); await page.click('#btnEmail');
      await waitView(page, 'vHome');
      await page.waitForFunction(() => /2027년 1월 6일부터/.test(document.getElementById('courseFrom').textContent), null, { timeout: 8000 })
        .catch(async () => { throw new Error(`적용일 전인데 날짜 안내 "${await page.textContent('#courseFrom')}"`); });
      expect(await page.isDisabled('#btnCourse'), '적용일 전인데 [과목 만들기]를 누를 수 있음');
      await page.waitForTimeout(500);
      expect(await page.isHidden('#courseList'), '적용일 전인데 과목 목록을 읽어 보여 줌(그 전에는 과목이 있을 수 없어 읽지 않아야 함)');
      expect(srv.courses.length === 0, '적용일 전인데 서버에 과목 만들기를 보냄');
    } },
  { name: '만두 클래스 교수님: [과목 만들기] → 내 과목 목록 → [QR·링크]에 과목 QR(8자리·?course=) → 다른 과목 [지우기] → [▶ 1회차 시작] → 수업 화면에 과목 QR·\'1회차\'', path: '/class/teacher.html',
    clock: true, clockAt: COURSE_FROM + 864e5,
    async run(page, srv) {
      page.on('dialog', d => d.accept());   // '과목을 지울까요?'
      const now = await page.evaluate(() => Date.now());
      await page.evaluate(t => {
        window.__FAKE_FB_SERVER_WRITE('courses/11112222', { owner: 'teacher-prof', title: '지울 과목', round: 0, createdAt: { __ts: t - 864e5 }, updatedAt: { __ts: t - 864e5 } });
        window.__FAKE_FB_SERVER_WRITE('courses/33334444', { owner: 'someone-else', title: '남의 과목', round: 0, createdAt: { __ts: t - 864e5 }, updatedAt: { __ts: t - 864e5 } });
      }, now);
      await waitView(page, 'vLogin');
      await page.fill('#email', 'prof@example.ac.kr'); await page.fill('#pw', 'test-password'); await page.click('#btnEmail');
      await waitView(page, 'courseList');
      const rows = await page.locator('#courseList .past').allTextContents();
      expect(rows.length === 1 && /지울 과목/.test(rows[0]), `과목 목록 ${JSON.stringify(rows)} (기대: 내 과목 1줄 — 남의 과목은 안 보여야 함)`);
      expect(!(await page.isDisabled('#btnCourse')) && await page.textContent('#courseFrom') === '', '적용일 뒤인데 [과목 만들기]가 막혀 있음');
      await page.fill('#courseTitle', '운영체제'); await page.click('#btnCourse');
      await page.waitForFunction(k => [...document.querySelectorAll('#courseList .past')].some(e => e.textContent.includes(k)), NEW_COURSE, { timeout: 8000 })
        .catch(() => { throw new Error('[과목 만들기] 뒤 과목 목록에 새 과목이 안 보임'); });
      const row = page.locator('#courseList .past', { hasText: NEW_COURSE });
      const rowText = (await row.textContent()) || '';
      expect(/운영체제/.test(rowText) && /과목 코드 87654321 · 아직 수업 없음/.test(rowText) && /1회차 시작/.test(rowText), `새 과목 줄 "${rowText}"`);
      expect(srv.courses.length === 1 && srv.courses[0].body.title === '운영체제' && /^Bearer \S/.test(srv.courses[0].auth), `보낸 요청 ${JSON.stringify(srv.courses)}`);
      expect(!(await wrote(page, 'set', /^courses\//)), '화면이 과목 문서를 직접 만들었음(서버가 만들어야 함)');
      expect(/QR·링크/.test(await page.textContent('#courseMsg')) && await page.inputValue('#courseTitle') === '', `만든 뒤 안내 "${await page.textContent('#courseMsg')}"·입력칸 "${await page.inputValue('#courseTitle')}"`);
      // [QR·링크] — 학기 내내 같은 QR: 과목 코드 8자리·?course= 주소·링크 복사
      await row.locator('button', { hasText: 'QR·링크' }).click();
      await waitView(page, 'qrFull');
      const link = await page.textContent('#qrFullLink');
      expect(await page.textContent('#qrFullCode') === NEW_COURSE && /\/class\/student\.html\?course=87654321$/.test(link), `과목 QR 코드 "${await page.textContent('#qrFullCode')}"·주소 "${link}"`);
      expect(/운영체제/.test(await page.textContent('#qrFullName')) && await page.locator('#qrFullBox canvas').count() === 1, '과목 QR 화면에 과목 이름이나 QR 이 없음');
      await page.click('#btnQrClose');
      // 다른 과목 [지우기] — 묻고 지운다(과목 문서는 교수님이 지울 수 있다)
      await page.locator('#courseList .past', { hasText: '11112222' }).locator('button', { hasText: '지우기' }).click();
      await page.waitForFunction(() => ![...document.querySelectorAll('#courseList .past')].some(e => e.textContent.includes('11112222')), null, { timeout: 8000 })
        .catch(() => { throw new Error('[지우기] 뒤에도 과목이 목록에 남음'); });
      expect(await wrote(page, 'delete', /^courses\/11112222$/), '과목 문서를 지우지 않음');
      // [▶ 1회차 시작] → 서버가 회차(6자리 수업)를 만들고 → 수업 화면: 코드·QR 은 과목 것, 이름은 '운영체제 · 1회차'
      await row.locator('button', { hasText: '1회차 시작' }).click();
      await waitView(page, 'vRoom');
      expect(srv.creates.length === 1 && srv.creates[0].body.course === NEW_COURSE && srv.creates[0].body.allowSave === true, `회차 만들기 요청 ${JSON.stringify(srv.creates.map(x => x.body))}`);
      expect(await page.textContent('#codeText') === NEW_COURSE && (await page.getAttribute('#codeText', 'class')).includes('long'), `수업 화면 코드 "${await page.textContent('#codeText')}" (기대: 과목 코드 ${NEW_COURSE})`);
      expect(await page.textContent('#classTitle') === '운영체제 · 1회차', `수업 이름 "${await page.textContent('#classTitle')}" (기대: 운영체제 · 1회차)`);
      expect(/\/class\/student\.html\?course=87654321$/.test(await page.textContent('#joinLink')) && await page.isVisible('#courseNote'), '수업 화면에 과목 QR 주소·안내가 없음');
      expect(await page.evaluate(() => localStorage.getItem('mandu_class_last')) === '561201', '[이어서 하기]용 마지막 수업이 이번 회차가 아님');
      await page.click('#btnQrFull');
      expect(await page.textContent('#qrFullCode') === NEW_COURSE && /\?course=87654321$/.test(await page.textContent('#qrFullLink')), '수업 화면의 [QR 크게 보기]가 과목 QR 이 아님');
    } },
  { name: '만두 클래스 교수님: 로그인 직후 과목 목록을 읽는 동안 [과목 만들기] → 같은 목록 읽기의 옛 답을 받아도 다시 읽어 새 과목이 보임', path: '/class/teacher.html',
    clock: true, clockAt: COURSE_FROM + 864e5,
    init: () => { window.__FAKE_FB_SLOW = { re: '^courses$', ms: 1500, n: 1 }; },   // 첫 목록 읽기만 1.5초 늦게(그때의 답 = 과목 없음 — 그 사이 같은 읽기도 이 답)
    async run(page, srv) {
      await waitView(page, 'vLogin');
      await page.fill('#email', 'prof@example.ac.kr'); await page.fill('#pw', 'test-password'); await page.click('#btnEmail');
      await waitView(page, 'vHome');
      await page.fill('#courseTitle', '자료구조'); await page.click('#btnCourse');
      await page.waitForFunction(k => [...document.querySelectorAll('#courseList .past')].some(e => e.textContent.includes(k)), NEW_COURSE, { timeout: 8000 })
        .catch(() => { throw new Error('[과목 만들기] 뒤 목록에 새 과목이 안 보임'); });
      await page.waitForTimeout(2000);   // 늦은 첫 목록이 도착한 뒤
      expect(await page.isVisible('#courseList') && await page.locator('#courseList .past', { hasText: NEW_COURSE }).count() === 1, '늦게 온 첫 목록(과목 없음)이 새 과목을 덮어 목록이 사라짐');
      expect(srv.courses.length === 1, `과목 만들기 요청 ${srv.courses.length}번`);
    } },
  { name: '만두 클래스 교수님: 로그인 직후 과목 목록을 읽는 동안 [과목 만들기] → 먼저 읽기 시작한 목록이 늦게 끝나도(옛 답) 새 목록을 덮지 않음', path: '/class/teacher.html',
    clock: true, clockAt: COURSE_FROM + 864e5,
    init: () => { window.__FAKE_FB_SLOW = { re: '^courses$', ms: 1500, n: 1, alone: true }; },   // 첫 목록 읽기만 1.5초 늦게 따로(뒤에 읽은 것이 먼저 끝난다)
    async run(page, srv) {
      await waitView(page, 'vLogin');
      await page.fill('#email', 'prof@example.ac.kr'); await page.fill('#pw', 'test-password'); await page.click('#btnEmail');
      await waitView(page, 'vHome');
      await page.fill('#courseTitle', '자료구조'); await page.click('#btnCourse');
      await page.waitForFunction(k => [...document.querySelectorAll('#courseList .past')].some(e => e.textContent.includes(k)), NEW_COURSE, { timeout: 8000 })
        .catch(() => { throw new Error('[과목 만들기] 뒤 목록에 새 과목이 안 보임'); });
      await page.waitForTimeout(2000);   // 늦은 첫 목록이 도착한 뒤
      expect(await page.isVisible('#courseList') && await page.locator('#courseList .past', { hasText: NEW_COURSE }).count() === 1, '늦게 온 첫 목록(과목 없음)이 새 과목을 덮어 목록이 사라짐');
      expect(srv.courses.length === 1, `과목 만들기 요청 ${srv.courses.length}번`);
    } },
  { name: '만두 클래스 교수님: 1회차가 아직 끝나지 않았는데 [▶ 2회차 시작] → 끝낼지 묻기(취소하면 그대로) → 1회차 종료(끝난 시각) → 2회차 수업 화면', path: '/class/teacher.html',
    clock: true, clockAt: COURSE_FROM + 7 * 864e5,
    async run(page, srv) {
      const asked = []; let yes = false;
      page.on('dialog', d => { asked.push(d.message()); return yes ? d.accept() : d.dismiss(); });
      const now = await page.evaluate(() => Date.now());
      await page.evaluate(t => {
        window.__FAKE_FB_SERVER_WRITE('courses/24242424', { owner: 'teacher-prof', title: '자료구조', round: 1, current: '561101', createdAt: { __ts: t - 8 * 864e5 }, updatedAt: { __ts: t - 3600e3 },
          recent: [{ code: '561101', round: 1, at: { __ts: t - 3600e3 } }] });
        window.__FAKE_FB_SERVER_WRITE('classes/561101', { owner: 'teacher-prof', title: '자료구조', course: '24242424', round: 1, status: 'paused', createdAt: { __ts: t - 3600e3 }, updatedAt: { __ts: t - 1800e3 } });
      }, now);
      const cls = c => page.evaluate(async x => { const d = (await db.collection('classes').doc(x).get()).data(); return d && { status: d.status, ended: !!d.endedAt }; }, c);
      const waitAsked = async n => { for (let i = 0; i < 80 && asked.length < n; i++) await page.waitForTimeout(100); };
      await waitView(page, 'vLogin');
      await page.fill('#email', 'prof@example.ac.kr'); await page.fill('#pw', 'test-password'); await page.click('#btnEmail');
      // 끝나지 않은 회차는 [이어서 하기]에 '과목 이름 · 1회차'로
      await waitView(page, 'resumeBox');
      expect(/^이어서 하기 · 561101 · 자료구조 · 1회차/.test(await page.textContent('#btnResume')), `[이어서 하기] "${await page.textContent('#btnResume')}"`);
      await waitView(page, 'courseList');
      const go = page.locator('#courseList .past', { hasText: '24242424' }).locator('button', { hasText: '2회차 시작' });
      await go.click();
      await waitAsked(1);
      expect(asked.length === 1 && /1회차가 아직 끝나지 않았어요/.test(asked[0]) && /2회차를 시작할까요/.test(asked[0]), `물어본 말 ${JSON.stringify(asked)}`);
      await page.waitForTimeout(300);
      expect(srv.creates.length === 0 && (await cls('561101')).status === 'paused' && await page.isVisible('#vHome') && !(await go.isDisabled()), '취소했는데 1회차를 끝냈거나 2회차를 만들었거나 버튼이 막힘');
      yes = true;
      await go.click();
      await waitView(page, 'vRoom');
      expect(asked.length === 2, `두 번째에 물어본 횟수 ${asked.length}`);
      const c1 = await cls('561101');
      expect(c1.status === 'ended' && c1.ended, `1회차 ${JSON.stringify(c1)} (기대: 끝남 · 끝난 시각 있음 — 학생은 3일 동안 다시 본다)`);
      expect(srv.creates.length === 1 && srv.creates[0].body.course === '24242424', `회차 만들기 요청 ${JSON.stringify(srv.creates.map(x => x.body))}`);
      expect(await page.textContent('#classTitle') === '자료구조 · 2회차' && await page.textContent('#codeText') === '24242424', `수업 화면 "${await page.textContent('#classTitle')}" · "${await page.textContent('#codeText')}"`);
    } },
  { name: '만두 클래스 교수님: 지난 회차가 이미 끝났으면(두 시간 전) 묻지 않고 [▶ 2회차 시작] → 지난 회차는 그대로(끝난 시각을 다시 적지 않음)', path: '/class/teacher.html',
    clock: true, clockAt: COURSE_FROM + 7 * 864e5,
    async run(page, srv) {
      const asked = [];
      page.on('dialog', d => { asked.push(d.message()); return d.dismiss(); });
      const now = await page.evaluate(() => Date.now());
      await page.evaluate(t => {
        window.__FAKE_FB_SERVER_WRITE('courses/25252525', { owner: 'teacher-prof', title: '알고리즘', round: 1, current: '561102', createdAt: { __ts: t - 8 * 864e5 }, updatedAt: { __ts: t - 4 * 3600e3 },
          recent: [{ code: '561102', round: 1, at: { __ts: t - 4 * 3600e3 } }] });
        window.__FAKE_FB_SERVER_WRITE('classes/561102', { owner: 'teacher-prof', title: '알고리즘', course: '25252525', round: 1, status: 'ended', createdAt: { __ts: t - 4 * 3600e3 }, updatedAt: { __ts: t - 2 * 3600e3 }, endedAt: { __ts: t - 2 * 3600e3 } });
      }, now);
      await waitView(page, 'vLogin');
      await page.fill('#email', 'prof@example.ac.kr'); await page.fill('#pw', 'test-password'); await page.click('#btnEmail');
      await waitView(page, 'courseList');
      const row = page.locator('#courseList .past', { hasText: '25252525' });
      expect(/1회차까지 · 마지막 수업 /.test(await row.textContent()), `과목 줄 "${await row.textContent()}"`);
      await row.locator('button', { hasText: '2회차 시작' }).click();
      await waitView(page, 'vRoom');
      expect(asked.length === 0, `이미 끝난 회차인데 물어봄 ${JSON.stringify(asked)}`);
      expect(!(await wrote(page, 'update', /^classes\/561102$/)), '이미 끝난 지난 회차를 다시 고침(끝난 시각이 바뀌면 다시 보기 기간이 늘어난다)');
      expect(srv.creates.length === 1 && await page.textContent('#classTitle') === '알고리즘 · 2회차', `수업 화면 "${await page.textContent('#classTitle')}"`);
    } },
  { name: '만두 클래스 학생: 과목 QR(?course=) → 영어 → 진행 중인 2회차 자막만(상태 줄 \'Session 2\') → 교수님이 3회차를 시작하면 저절로 3회차로(2회차 받기를 끊고 접속 표시도 옮김)', path: '/class/student.html?course=24681357', locale: 'en-US',
    async run(page) {
      await waitView(page, 'vLang');
      await page.locator('#langs button', { hasText: 'English' }).click();
      await waitView(page, 'vSubs');
      await page.waitForFunction(() => document.querySelectorAll('#list .seg').length === 2, null, { timeout: 8000 })
        .catch(() => { throw new Error('진행 중인 2회차 자막 2문장이 안 그려짐'); });
      expect(await page.textContent('#list .seg .tr') === 'Today is week two.', '2회차 첫 문장이 아님(1회차 자막이 섞였거나 안 보임)');
      expect(/LIVE · Session 2$/.test(await page.textContent('#status')), `상태 줄 "${await page.textContent('#status')}" (기대: …LIVE · Session 2)`);
      expect(await wrote(page, 'set', /^classes\/571102\/languages\/en$/), '2회차에 접속 표시를 보내지 않음');
      expect(!(await wrote(page, 'set', /^courses\//)) && !(await wrote(page, 'update', /^courses\//)), '학생이 과목 문서에 썼음');
      expect(new URL(page.url()).search === '?course=24681357', `주소 "${page.url()}" (새로 고쳐도 과목으로 들어오게 ?course= 그대로)`);
      // 교수님이 [▶ 3회차 시작] — 2회차를 끝내고 서버가 3회차를 만들어 과목의 current 를 바꾼다
      const t = await page.evaluate(() => Date.now());
      await page.evaluate(t => {
        window.__FAKE_FB_SERVER_WRITE('classes/571102', { owner: 'someone-else', title: '미시경제', course: '24681357', round: 2, status: 'ended', createdAt: { __ts: t - 3600e3 }, updatedAt: { __ts: t }, endedAt: { __ts: t } });
        window.__FAKE_FB_SERVER_WRITE('classes/571103', { owner: 'someone-else', title: '미시경제', course: '24681357', round: 3, status: 'ready', createdAt: { __ts: t }, updatedAt: { __ts: t } });
        window.__FAKE_FB_SERVER_WRITE('courses/24681357', { owner: 'someone-else', title: '미시경제', round: 3, current: '571103', createdAt: { __ts: t - 8 * 864e5 }, updatedAt: { __ts: t },
          recent: [{ code: '571101', round: 1, at: { __ts: t - 7 * 864e5 } }, { code: '571102', round: 2, at: { __ts: t - 3600e3 } }, { code: '571103', round: 3, at: { __ts: t } }] });
      }, t);
      await page.waitForFunction(() => /Session 3$/.test(document.getElementById('status').textContent), null, { timeout: 8000 })
        .catch(async () => { throw new Error(`교수님이 3회차를 시작했는데 학생 화면이 그대로 "${await page.textContent('#status')}"`); });
      expect(await page.locator('#list .seg').count() === 0 && await page.textContent('#empty') === 'Waiting for the class to start', '3회차로 옮겼는데 2회차 자막이 남았거나 기다리는 안내가 없음');
      expect(await page.isHidden('#endBanner'), '3회차인데 "수업이 끝났어요" 띠가 보임');
      expect(await page.evaluate(() => ['classes/571102/segments', 'classes/571102/live/now', 'classes/571102'].reduce((n, p) => n + window.__FAKE_FB_LISTENING(p), 0)) === 0, '3회차로 옮겼는데 2회차를 계속 받음');
      expect(await wrote(page, 'set', /^classes\/571103\/languages\/en$/), '3회차에 접속 표시를 보내지 않음');
      await page.evaluate(t => window.__FAKE_FB_SERVER_WRITE('classes/571103/segments/c1', { t, ko: '3주차를 시작합니다.', tr: { en: 'Let us start week three.' } }), t + 1000);
      await page.waitForFunction(() => { const e = document.querySelector('#list .seg .tr'); return e && e.textContent === 'Let us start week three.'; }, null, { timeout: 8000 })
        .catch(() => { throw new Error('3회차 자막이 안 그려짐'); });
    } },
  { name: '만두 클래스 학생: 과목 QR → 진행 중인 회차 없음 → \'No class is in session\'·지난 회차(다시 볼 수 있는 것만) → 누르면 그 회차 자막 → [지난 수업] → 교수님이 5회차를 시작하면 저절로', path: '/class/student.html?course=13572468', locale: 'en-US',
    init: () => localStorage.setItem('mandu_class_lang', 'en'),
    async run(page) {
      await waitView(page, 'vWait');
      await page.waitForFunction(() => /No class is in session right now/.test(document.getElementById('wNo').textContent), null, { timeout: 8000 })
        .catch(async () => { throw new Error(`진행 중인 회차가 없는데 안내 "${await page.textContent('#wNo')}"`); });
      expect(await page.textContent('#wTitle') === '통계학' && /automatically/.test(await page.textContent('#wAuto')), '과목 이름이나 저절로 바뀐다는 안내가 없음');
      await page.waitForSelector('#wPastBox:not(.hidden)', { timeout: 8000 }).catch(() => { throw new Error('다시 볼 수 있는 지난 회차가 있는데 목록이 안 보임'); });
      const btns = await page.locator('#wPast button').allTextContents();
      expect(btns.length === 1 && /^Session 3 · /.test(btns[0]), `지난 회차 목록 ${JSON.stringify(btns)} (기대: 3회차 하나 — 4회차는 한 시간 전에 끝났지만 다시 보기 꺼짐, 2회차는 끝난 지 4일, 1회차는 9일 전)`);
      expect(await page.textContent('#wPastH') === 'Review past classes', `목록 제목 "${await page.textContent('#wPastH')}"`);
      expect(!(await wrote(page, 'set', /languages\//)), '진행 중인 회차가 없는데 접속 표시를 보냄');
      await page.locator('#wPast button').first().click();
      await waitView(page, 'vSubs');
      await page.waitForFunction(() => document.querySelectorAll('#list .seg').length === 1, null, { timeout: 8000 }).catch(() => { throw new Error('고른 3회차 자막이 안 그려짐'); });
      expect(await page.textContent('#list .seg .tr') === 'A sample is part of the population.', '고른 3회차 자막이 아님');
      expect(/Session 3$/.test(await page.textContent('#status')) && await page.isVisible('#endBanner') && await page.isVisible('#replayText'), '다시 보는 회차의 상태 줄·끝난 띠·다시 보기 안내가 없음');
      expect(await page.textContent('#btnRounds') === '📚 Review past classes', `[지난 수업] 버튼 "${await page.textContent('#btnRounds')}"`);
      await page.click('#btnRounds');
      await waitView(page, 'vWait');
      expect(await page.evaluate(() => window.__FAKE_FB_LISTENING('classes/581103/segments')) === 0, '목록으로 돌아왔는데 3회차 자막을 계속 받음');
      expect(!(await wrote(page, 'set', /languages\//)), '끝난 회차를 다시 보는데 접속 표시를 보냄');
      // 교수님이 5회차를 시작 → 기다리던 화면이 저절로 5회차 자막 화면으로
      const t = await page.evaluate(() => Date.now());
      await page.evaluate(t => {
        window.__FAKE_FB_SERVER_WRITE('classes/581105', { owner: 'someone-else', title: '통계학', course: '13572468', round: 5, status: 'live', createdAt: { __ts: t }, updatedAt: { __ts: t } });
        window.__FAKE_FB_SERVER_WRITE('courses/13572468', { owner: 'someone-else', title: '통계학', round: 5, current: '581105', createdAt: { __ts: t - 10 * 864e5 }, updatedAt: { __ts: t },
          recent: [{ code: '581103', round: 3, at: { __ts: t - 2 * 864e5 - 3600e3 } }, { code: '581104', round: 4, at: { __ts: t - 3 * 3600e3 } }, { code: '581105', round: 5, at: { __ts: t } }] });
      }, t);
      await waitView(page, 'vSubs');
      await page.waitForFunction(() => /LIVE · Session 5$/.test(document.getElementById('status').textContent), null, { timeout: 8000 })
        .catch(async () => { throw new Error(`5회차가 시작됐는데 상태 줄 "${await page.textContent('#status')}"`); });
      expect(await wrote(page, 'set', /^classes\/581105\/languages\/en$/), '5회차에 접속 표시를 보내지 않음');
    } },
  { name: '만두 클래스 학생: 코드 입력 — 7자리는 \'6 or 8\' 안내 · 없는 8자리는 \'찾을 수 없어요\' · 과목 코드 8자리 → 언어 → 13시간 그대로 둔 회차는 \'진행 중 아님\'(회차 문서가 늦게 와도) → 과목이 지워지면 \'찾을 수 없어요\'', path: '/class/student.html', locale: 'en-US',
    init: () => { window.__FAKE_FB_SLOW = { re: '^classes/591101$', ms: 700 }; },   // 진짜처럼 처음 보는 회차 문서는 과목 문서보다 늦게
    async run(page) {
      await waitView(page, 'vCode');
      await page.fill('#codeIn', '1234567'); await page.click('#btnJoin');
      expect(await page.textContent('#codeErr') === 'Please enter the 6- or 8-digit code.', `7자리 안내 "${await page.textContent('#codeErr')}"`);
      await page.fill('#codeIn', '99999999'); await page.click('#btnJoin');
      await page.waitForFunction(() => /Class not found/.test(document.getElementById('codeErr').textContent), null, { timeout: 8000 })
        .catch(async () => { throw new Error(`없는 과목 코드인데 안내 "${await page.textContent('#codeErr')}"`); });
      await page.fill('#codeIn', '97531246'); await page.click('#btnJoin');
      await waitView(page, 'vLang');
      expect(new URL(page.url()).search === '?course=97531246', `주소 "${page.url()}" (기대: ?course=97531246)`);
      await page.locator('#langs button', { hasText: 'English' }).click();
      await waitView(page, 'vWait');
      await page.waitForFunction(() => /No class is in session right now/.test(document.getElementById('wNo').textContent), null, { timeout: 8000 })
        .catch(async () => { throw new Error(`13시간 그대로 둔 회차인데 안내 "${await page.textContent('#wNo')}"`); });
      await page.waitForTimeout(300);
      expect(await page.isVisible('#vWait') && await page.isHidden('#wPastBox') && !(await wrote(page, 'set', /languages\//)), '13시간 그대로 둔 회차를 진행 중으로 보고 들어갔거나 지난 회차 목록이 보임');
      // 기다리는 동안 교수님이 과목을 지우면 → '찾을 수 없어요'(코드 입력 화면)
      await page.evaluate(() => db.collection('courses').doc('97531246').delete());
      await waitView(page, 'vCode');
      expect(/Class not found/.test(await page.textContent('#codeErr')) && await page.inputValue('#codeIn') === '97531246', `과목이 지워졌는데 안내 "${await page.textContent('#codeErr')}"`);
    } },
];


// ── 메신저 앱: 메시지 보내기 (감사 ST-01) ────────────────────────────
// 저장이 안 되면 쓴 글이 남고 다시 보낼 수 있는지, 보내는 동안 방을 옮겨도 다른 방에 섞이지 않는지 (js/outbox.js)
const ME = 'teacher-me';   // 가짜 Firebase 의 이메일 로그인 회원 번호 (me@…)
const dm = (other, name) => ({ type: 'dm', members: [ME, other], memberNames: { [ME]: '나', [other]: name }, memberPhotos: {}, memberLangs: { [ME]: 'ko', [other]: 'en' },
  lastMessage: '처음', lastMessageUid: other, lastMessageTime: { __ts: T0 - 60e3 } });
const MSG_DOCS = {
  ['users/' + ME]: { uid: ME, manduid: 'me-test', displayName: '나', trLang: 'ko' },
  'rooms/room-a': dm('a', '에이'), 'rooms/room-b': dm('b', '비'),
  'public_profiles/a': { displayName: '에이', photoURL: '', manduid: 'aaa' }, 'public_profiles/b': { displayName: '비', photoURL: '', manduid: 'bbb' },
  'manduid_index/goodshop': { uid: 'shop-owner' }, 'public_profiles/shop-owner': { displayName: '만두네 <b>가게</b>', photoURL: '', manduid: 'goodshop', isGuest: false },
};
const LONG = '내일 오후 5시에 예약했는데 3명으로 바꿀 수 있을까요? <b>땅콩</b> 알레르기가 있어요.';
const fbDoc = (page, p) => page.evaluate(async x => (await db.doc(x).get()).data(), p);
const block = (page, how) => page.evaluate(h => { window.__FAKE_FB_BLOCK = h && { re: '^rooms/[^/]+/messages/', how: h }; }, how);
const sent = srv => srv.calls.filter(x => /^\/api\/(messages\/translate|notify) /.test(x)).map(x => x.replace(/ .*"room(?:Id)?":"([^"]+)".*/, ' $1')).sort().join();
async function openChat(page, room, name) {
  await page.evaluate(([r, n]) => openRoom(r, n, '', false), [room, name]);
  await page.waitForFunction(r => currentRoomId === r && document.getElementById('chat-screen').style.display === 'flex' && _currentRoomData, room, { timeout: 8000 });
}
async function loginApp(page) {
  await page.waitForFunction(() => document.getElementById('login-screen').style.display === 'flex', null, { timeout: 8000 });
  await page.evaluate(() => auth.signInWithEmailAndPassword('me@example.com', 'test-password'));
  await page.waitForFunction(() => document.getElementById('main-screen').style.display === 'flex', null, { timeout: 8000 })
    .catch(() => { throw new Error('로그인했는데 대화 목록 화면이 안 뜸'); });
}
const failedTexts = page => page.evaluate(() => [...document.querySelectorAll('.msg-failed .msg-bubble')].map(e => e.textContent));
const MSG_CASES = [
  { name: '메시지 저장이 거절되면 → 글이 남고(앱을 다시 켜도) [다시 보내기]로 한 번만 보내짐', path: '/', app: true, allowReports: /메시지\] 저장 실패/,
    async run(page, srv) {
      await loginApp(page); await openChat(page, 'room-a', '에이');
      await block(page, 'deny');
      await page.fill('#msg-input', LONG); await page.click('.send-btn');
      const failed = () => page.waitForSelector('.msg-failed', { timeout: 8000 }).catch(() => { throw new Error('저장이 거절됐는데 "보내지 못했어요"가 안 보임(글이 사라짐)'); });
      await failed();
      expect((await failedTexts(page)).join() === LONG, `남은 글 "${await failedTexts(page)}" (기대: 쓴 그대로)`);
      expect(await page.locator('#messages .msg-wrap').count() === 1, '보낸 것처럼 보이는 말풍선이 같이 남아 있음');
      expect(!sent(srv), `저장되지 않았는데 번역·알림을 요청함: ${sent(srv)}`);
      // 앱을 껐다 켜도 남아 있고, 대화 목록에서도 보인다
      await page.reload({ waitUntil: 'load' }); await loginApp(page);
      await page.waitForSelector('.room-last.unsent', { timeout: 8000 }).catch(() => { throw new Error('대화 목록에 "보내지 못한 메시지가 있어요"가 없음'); });
      await openChat(page, 'room-a', '에이'); await failed();
      expect(Object.keys(await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-mid]')].map(e => [e.dataset.mid, 1])))).length === 0, '앱을 다시 켰을 때 저절로 보내짐(사용자가 눌러야 함)');
      await page.locator('.msg-out-fail button').first().click();
      await page.waitForFunction(() => !document.querySelector('.msg-failed') && !localStorage.getItem('mandu_outbox_teacher-me'), null, { timeout: 8000 })
        .catch(() => { throw new Error('[다시 보내기]를 눌러도 보내지지 않음'); });
      const msgs = await page.evaluate(async () => (await db.collection('rooms/room-a/messages').get()).docs.map(d => d.data().text));
      expect(msgs.join('|') === LONG, `저장된 메시지 ${JSON.stringify(msgs)} (기대: 1개)`);
      expect(sent(srv) === '/api/messages/translate room-a,/api/notify room-a', `번역·알림 요청 "${sent(srv)}" (기대: 그 방으로 1번씩)`);
      expect((await fbDoc(page, 'rooms/room-a')).lastMessage === LONG, '방 미리보기가 바뀌지 않음');
    } },
  { name: '느린 인터넷에서 보내는 동안 다른 방으로 옮겨도 → 글·미리보기·알림이 처음 방으로만', path: '/', app: true,
    async run(page, srv) {
      await loginApp(page); await openChat(page, 'room-a', '에이');
      await block(page, 'hold');
      await page.fill('#msg-input', '에이에게만 하는 말'); await page.click('.send-btn');
      await page.waitForSelector('.read-receipt.sending .ms', { state: 'attached', timeout: 8000 }).catch(() => { throw new Error('1초가 지나도 보내는 중 표시(시계)가 없음'); });
      await openChat(page, 'room-b', '비');
      await block(page, ''); await page.evaluate(() => window.__FAKE_FB_RELEASE());
      await page.waitForFunction(() => !localStorage.getItem('mandu_outbox_teacher-me'), null, { timeout: 8000 });
      await page.waitForTimeout(300);
      const [a, b] = [await fbDoc(page, 'rooms/room-a'), await fbDoc(page, 'rooms/room-b')];
      expect(a.lastMessage === '에이에게만 하는 말' && b.lastMessage === '처음', `미리보기: 에이 "${a.lastMessage}" · 비 "${b.lastMessage}" (기대: 비 방은 그대로)`);
      expect(sent(srv) === '/api/messages/translate room-a,/api/notify room-a', `번역·알림 요청 "${sent(srv)}" (기대: 에이 방으로만)`);
      expect(!(await page.textContent('#messages')).includes('에이에게만'), '비 방 화면에 에이에게 쓴 글이 보임');
    } },
  // 감사 PF-01: 방 문서가 바뀔 때마다 그 방을 보고 있는 모두가 다시 읽고(요금), 받는 곳이 둘이면 두 번 읽는다
  { name: '데이터베이스 요금: 메시지 하나에 방 문서는 한 번만 쓰고, 같은 방을 두 번 받지 않고, 친구는 볼 때만 받음', path: '/', app: true,
    async run(page) {
      const on = p => page.evaluate(x => window.__FAKE_FB_LISTENING(x), p), wrote = p => page.evaluate(x => window.__FAKE_FB_WRITES.filter(w => w[1] === x).length, p);
      await loginApp(page); await page.waitForSelector('.room-item'); await page.waitForTimeout(300);
      expect(await on('public_profiles/a') === 0 && await on('public_profiles/b') === 0, '앱을 켜자마자 친구 프로필을 모두 받음(친구 수만큼 읽기)');
      await openChat(page, 'room-a', '에이'); await page.waitForTimeout(300);
      expect(await on('rooms') === 1 && await on('rooms/room-a') === 0, `대화 목록을 ${await on('rooms')}번, 열어 둔 방을 따로 ${await on('rooms/room-a')}번 받음 (기대: 목록에서만)`);
      const before = await wrote('rooms/room-a');
      await page.fill('#msg-input', '안녕하세요'); await page.click('.send-btn');
      await page.waitForFunction(() => !localStorage.getItem('mandu_outbox_teacher-me'), null, { timeout: 8000 }); await page.waitForTimeout(300);
      expect(await wrote('rooms/room-a') - before === 1, `메시지 하나에 방 문서를 ${await wrote('rooms/room-a') - before}번 씀 (기대: 메시지와 함께 1번)`);
      const room = await fbDoc(page, 'rooms/room-a'); expect(room.lastMessage === '안녕하세요' && room.readBy[ME], '방 미리보기나 내 읽음 표시가 저장되지 않음');
      await page.evaluate(() => { showMain(); switchTab('friends'); });
      await page.waitForFunction(() => [...document.querySelectorAll('#user-list .user-name')].map(e => e.textContent).join() === '비,에이', null, { timeout: 8000 })
        .catch(async () => { throw new Error(`친구 탭에 "${await page.textContent('#user-list')}" (기대: 비, 에이)`); });
      expect(await on('public_profiles/a') === 1, '친구 프로필을 실시간으로 받지 않음(이름을 바꿔도 그대로)');
    } },
  { name: '방을 보면서 읽은 메시지는 서버가 늦게 +1 해도 안 읽음으로 남지 않고, 안 본 메시지는 숫자가 뜸', path: '/', app: true,
    init: () => { window.__icon = 0; navigator.setAppBadge = async n => { window.__icon = n; }; navigator.clearAppBadge = async () => { window.__icon = 0; }; },   // 앱 아이콘 숫자
    async run(page) {
      await loginApp(page); await openChat(page, 'room-a', '에이');
      const server = (p, d) => page.evaluate(([x, y]) => window.__FAKE_FB_SERVER_WRITE(x, y), [p, d]), now = () => ({ __ts: Date.now() });
      const at = now(), room = { ...dm('a', '에이'), lastMessage: '새 글', lastMessageTime: at };
      await server('rooms/room-a/messages/m1', { text: '새 글', uid: 'a', displayName: '에이', createdAt: at }); await server('rooms/room-a', room);
      await page.waitForFunction(async me => { const r = (await db.doc('rooms/room-a').get()).data(); return r.readBy && r.readBy[me]; }, ME, { timeout: 8000 }).catch(() => { throw new Error('방을 보고 있는데 읽음 표시를 적지 않음'); });
      await server('rooms/room-a', { ...room, readBy: { [ME]: now() }, unreadCount: { [ME]: 1 } });   // 읽은 뒤에 도착한 서버의 +1
      await page.evaluate(() => showMain()); await page.waitForTimeout(300);
      const badge = name => page.evaluate(n => { const i = [...document.querySelectorAll('.room-item')].find(e => e.querySelector('.room-name').textContent === n), b = i.querySelector('.unread-badge'); return b ? b.textContent : ''; }, name);
      const icon = () => page.evaluate(() => window.__icon);
      expect(await badge('에이') === '' && await badge('비') === '1' && await icon() === 1, `에이 방은 다 읽었는데 목록 숫자 "${await badge('에이')}", 앱 아이콘 ${await icon()} (기대: 없음, 비 방의 1만)`);
      await server('rooms/room-b', { ...dm('b', '비'), lastMessage: '못 본 글', lastMessageTime: now(), unreadCount: { [ME]: 2 } });
      await page.waitForTimeout(300); expect(await badge('비') === '2' && await icon() === 2, `안 읽은 메시지가 2개인데 목록 숫자 "${await badge('비')}", 앱 아이콘 ${await icon()}`);
    } },
];

// ── 메신저 앱: 손님 링크·QR로 못 들어갈 때 (감사 ST-03) ──────────────
// 없는 링크와 인터넷 연결 실패를 다르게 말해 주는지, 다시 연결되면 그 자리에서 이어서 대화방까지 들어가는지 (js/guest-link.js)
const guestSees = async (page, name) => {   // 손님 첫 화면의 이름 자리에 그 글이 뜰 때까지 → 그때 보이는 것
  await page.waitForFunction(n => document.getElementById('guest-screen').style.display === 'flex' && document.getElementById('guest-host-name').textContent === n, name, { timeout: 8000 })
    .catch(async () => { throw new Error(`손님 화면 이름 자리 "${await page.textContent('#guest-host-name')}" (기대: "${name}")`); });
  return page.evaluate(() => { const v = id => document.getElementById(id).getClientRects().length > 0; return { notice: document.getElementById('guest-notice').textContent, name: v('guest-name-input'), start: v('guest-start-btn') && document.getElementById('guest-start-btn').textContent }; });
};
const same = (got, want) => expect(JSON.stringify(got) === JSON.stringify(want), `손님 화면 ${JSON.stringify(got)} (기대: ${JSON.stringify(want)})`);
const NET_FAIL = { notice: '인터넷 연결을 확인하고 다시 시도해 주세요', name: false, start: '다시 시도하기' };
// 운영자 번역 평가(감사 PF-01, B-18): 가짜 서버가 수업 방식 번역을 흉내 낸다 — 구글 'G(언어) 문장', AI 'A(언어) 문장'.
// 4번째 문장의 태국어 AI는 처음에만 비고(다시 받으면 채워짐), 8번째 문장의 몽골어 구글은 늘 비어 몽골어 평가표에서 빠져야 한다
// 5번 문장은 엑셀 XML 특수 문자(& < > "), 6번 문장의 AI 번역은 두 줄 — 학생 엑셀·CSV에서 그대로 읽혀야 한다
const LC_TEXTS = Array.from({ length: 32 }, (_, i) => i === 4 ? 'R&D 비율이 <30%>로 "두 배" 늘었어요' : `강의 문장 ${i + 1}번이에요`);
const LC_CLASS_LANGS = ['ar', 'da', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'km', 'mn', 'my', 'ne', 'pt', 'ru', 'si', 'ta', 'th', 'uz', 'vi', 'zh'];
const lcState = { aiMiss: 0 };
function lcReply(p, body) {
  if (p === '/api/referral/me') return { status: 200, body: { isAdmin: true } };
  if (p === '/api/admin/compare-langs') return { status: 200, body: { ok: true, model: 'm', googleOnlyNow: ['mn'], rows: [{ text: '안녕하세요', lang: 'mn', google: 'G-mn', ai: 'A-mn', googleBack: '안녕', aiBack: '안녕하세요' }] } };
  if (p !== '/api/admin/class-compare') return null;
  const q = JSON.parse(body || '{}'), rows = [];
  for (const t of q.texts || []) for (const l of q.langs || []) {
    const n = LC_TEXTS.indexOf(t) + 1;
    rows.push({ text: t, lang: l, google: n === 8 && l === 'mn' ? '' : `G(${l}) ${t}`, ai: n === 4 && l === 'th' && !lcState.aiMiss++ ? '' : `A(${l}) ${t}` + (n === 6 ? '\n(둘째 줄)' : '') });
  }
  return { status: 200, body: { ok: true, model: 'claude-haiku-5-5', googleOnlyNow: ['hi', 'mn', 'th'], classLangs: LC_CLASS_LANGS, rows } };
}
// 운영자 번역 신고(js/tr-reports.js): 가짜 서버가 /api/admin/translation-reports 를 흉내 낸다. 14일은 언어 3개(+신고 없는 2개), 7일은 기록 없음
const trrState = { old: false };
const trrP = (n, eng, why, fix, vol, rn) => ({ n, eng, why, fix, vol, rn });
const TRR_NONE = trrP(0, { google: 0, ai: 0, dict: 0 }, {}, 0, { google: 0, ai: 0 }, { google: 0, ai: 0 });
function trrReply(p, body) {
  if (p !== '/api/admin/translation-reports') return null;
  if (trrState.old) return { status: 404, body: { detail: 'Not Found' } };
  const days = JSON.parse(body || '{}').days;
  const base = { ok: true, days, recent: { from: '20261216', to: '20261229' }, previous: { from: '20261202', to: '20261215' }, googleOnlyNow: ['th'], truncated: false };
  if (days === 7) return { status: 200, body: { ...base, recent: { from: '20261223', to: '20261229' }, previous: { from: '20261216', to: '20261222' }, countFrom: null, total: { recent: 0, previous: 0 }, langs: [] } };
  return { status: 200, body: { ...base, countFrom: '20261205', total: { recent: 9, previous: 4 }, langs: [
    { lang: 'mn', googleOnly: false, recent: trrP(6, { google: 0, ai: 6, dict: 0 }, { awkward: 2, wrong_meaning: 4 }, 1, { google: 0, ai: 2000 }, { google: 0, ai: 6 }),
      previous: trrP(3, { google: 3, ai: 0, dict: 0 }, { awkward: 3 }, 0, { google: 2000, ai: 0 }, { google: 2, ai: 0 }) },
    { lang: 'th', googleOnly: true, recent: trrP(2, { google: 1, ai: 0, dict: 1 }, { local: 1, other: 1 }, 0, { google: 500, ai: 0 }, { google: 1, ai: 0 }),
      previous: trrP(1, { google: 1, ai: 0, dict: 0 }, { tone: 1 }, 0, { google: 450, ai: 0 }, { google: 1, ai: 0 }) },
    { lang: '<img src=x onerror="window.__trrXss=1">', googleOnly: false, recent: trrP(1, { google: 1, ai: 0, dict: 0 }, { other: 1 }, 0, { google: 0, ai: 0 }, { google: 0, ai: 0 }), previous: TRR_NONE },
    { lang: 'en', googleOnly: false, recent: { ...TRR_NONE, vol: { google: 10, ai: 1234 } }, previous: TRR_NONE },
    { lang: 'zh-TW', googleOnly: false, recent: { ...TRR_NONE, vol: { google: 0, ai: 56 } }, previous: TRR_NONE },
  ] } };
}
const ADMIN_CASES = [
  { name: '운영자 번역 평가: 평가표 만들기(10문장씩·앞 2문장 문맥·빈 번역 다시 받기) → 학생 엑셀에 엔진 이름 없음·A/B 반반 → 점수 파일(엑셀·CSV) + 정답표 → 언어별 판단·GOOGLE_ONLY_LANGS 값',
    path: '/', app: true, reply: lcReply,
    async run(page, srv) {
      lcState.aiMiss = 0;
      await loginApp(page);
      await page.evaluate(() => switchTab('settings'));
      await page.waitForSelector('#langcmp-admin-row', { state: 'visible', timeout: 8000 }).catch(() => { throw new Error('관리자인데 설정에 번역 평가 줄이 안 보임'); });
      await page.click('#langcmp-admin-row');
      await page.waitForSelector('#lc-langs input', { timeout: 8000 });
      const checked = await page.$$eval('#lc-langs input:checked', xs => xs.map(x => x.value).join());
      expect(checked === 'hi,mn,th', `처음 고른 언어 "${checked}" (기대: 지금 구글로만 번역하는 hi,mn,th)`);
      expect((await page.$$('#lc-langs input')).length === 22, '수업 언어 22개가 모두 나오지 않음');
      expect((await page.inputValue('#lc-lines')).split('\n').length === 50, '기본 강의 문장이 50개가 아님');
      await page.uncheck('#lc-langs input[value="hi"]');
      await page.fill('#lc-lines', LC_TEXTS.join('\n') + '\n\n  ' + LC_TEXTS[0]);   // 빈 줄·같은 문장은 한 번만
      expect(/문장 32개 × 언어 2개/.test(await page.textContent('#lc-cost')), `예상 비용 줄: ${await page.textContent('#lc-cost')}`);
      await page.click('#lc-make');
      await page.waitForFunction(() => /평가표를 만들었어요/.test(document.getElementById('lc-made').textContent), null, { timeout: 15000 })
        .catch(async () => { throw new Error('평가표가 만들어지지 않음: ' + await page.textContent('#lc-made')); });
      // 처음(지금 값) + 10·10·10·2 문장(앞 묶음의 끝 2문장을 문맥으로) + 빈 번역만 그 문장·그 언어로 다시
      const reqs = srv.calls.filter(x => x.startsWith('/api/admin/class-compare ')).map(x => x.slice(x.indexOf(' ') + 1));
      const L = LC_TEXTS, two = ['mn', 'th'];
      const want = [{}, { texts: L.slice(0, 10), langs: two, context: [] }, { texts: L.slice(10, 20), langs: two, context: L.slice(8, 10) },
        { texts: L.slice(20, 30), langs: two, context: L.slice(18, 20) }, { texts: L.slice(30, 32), langs: two, context: L.slice(28, 30) },
        { texts: [L[3]], langs: ['th'], context: L.slice(1, 3) }, { texts: [L[7]], langs: ['mn'], context: L.slice(5, 7) }].map(x => JSON.stringify(x));
      expect(reqs.join('\n') === want.join('\n'), `서버에 보낸 요청이 다름:\n${reqs.join('\n')}\n(기대:\n${want.join('\n')})`);
      const grab = async label => {
        const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }),
          page.locator('#lc-files-out > div', { hasText: label }).getByRole('button', { name: '받기' }).click()]);
        return { name: dl.suggestedFilename(), bytes: [...fs.readFileSync(await dl.path())] };
      };
      const table = f => page.evaluate(async b => await _tableRows(new Blob([new Uint8Array(b)]), r => !!_lcHead(r)), f.bytes);
      const mn = await grab('몽골어'), th = await grab('태국어'), key = await grab('정답표');
      const set = (/^MANDU-rating-([A-Z2-9]{4})-mn-Mongolian\.xlsx$/.exec(mn.name) || [])[1];
      expect(set && th.name === `MANDU-rating-${set}-th-Thai.xlsx` && key.name === `MANDU-answer-key-${set}-DO-NOT-SHARE.xlsx`, `파일 이름: ${mn.name} · ${th.name} · ${key.name}`);
      const [mr, tr, kr] = [await table(mn), await table(th), await table(key)];
      const data = rows => rows.slice(2).filter(r => r[0]);
      expect(data(mr).map(r => r[0].slice(8)).join() === Array.from({ length: 32 }, (_, i) => String(i + 1).padStart(2, '0')).filter(n => n !== '08').join() && data(tr).length === 32,
        `몽골어 ${data(mr).length}줄·태국어 ${data(tr).length}줄 (기대: 몽골어는 구글이 빈 8번을 뺀 31줄, 태국어는 다시 받은 4번 포함 32줄)`);
      // 학생 파일에는 어느 쪽이 AI인지 드러나는 글이 없다(번역 칸 말고)
      const words = [...mr.slice(0, 2).flat(), ...tr.slice(0, 2).flat(), ...data(mr).map(r => r[0] + r[1]), mn.name, th.name].join(' ');
      expect(!/google|구글|claude|haiku|\bAI\b/i.test(words), '학생 파일에 번역 엔진 이름이 보임: ' + (/google|구글|claude|haiku|\bAI\b/i.exec(words) || [])[0]);
      const aiA = data(mr).filter(r => r[2].startsWith('A(')).length;
      expect(aiA === 15 || aiA === 16, `몽골어 31줄 중 AI가 A인 줄 ${aiA}개 (기대: 반반 15~16)`);
      const kd = data(kr);
      expect(kr[1].join() === 'ID,Lang,A,B,Korean,Google,AI' && kd.length === 63, `정답표 머리줄 "${kr[1]}"·${kd.length}줄 (기대: 31+32)`);
      const keyOf = Object.fromEntries(kd.map(r => [r[0], r]));
      const wrong = [...data(mr), ...data(tr)].filter(r => !keyOf[r[0]] || (keyOf[r[0]][2] === 'AI') !== r[2].startsWith('A(') || keyOf[r[0]][5] !== (r[2].startsWith('G(') ? r[2] : r[3]));
      expect(!wrong.length, `정답표와 학생 파일이 맞지 않는 줄: ${wrong.map(r => r[0]).join()}`);
      // 학생이 점수를 적어 돌려줌: 몽골어(엑셀) AI 5·구글 3 / 태국어(세미콜론 CSV, BOM 없음) AI 2·구글 4, 첫 줄은 비워 둠
      const score = (rows, ai, g) => data(rows).map(r => [r[0], r[1], r[2], r[3], r[2].startsWith('A(') ? ai : g, r[3].startsWith('A(') ? ai : g, '']);
      const mnFilled = await page.evaluate(async rows => Array.from(new Uint8Array(await _xlsxBlob({ name: 'Rate', widths: [14, 38, 42, 42, 11, 11, 24],
        head: ['ID', 'Korean', 'Translation A', 'Translation B', 'Score A (1-5)', 'Score B (1-5)', 'Comment'], rows, note: '안내' }).arrayBuffer())), score(mr, 5, 3));
      const thRows = score(tr, 2, 4); thRows[0][4] = thRows[0][5] = '';
      const q = v => '"' + String(v).replace(/"/g, '""') + '"';
      const thCsv = ['안내;;;;;;', 'ID;한국어 원문 (Korean);번역 A (Translation A);번역 B (Translation B);A 점수 (Score A, 1-5);B 점수 (Score B, 1-5);메모', ...thRows.map(r => r.map(q).join(';'))].join('\r\n');
      const upload = files => page.setInputFiles('#lc-files', files.map(f => ({ name: f[0], mimeType: f[0].endsWith('.csv') ? 'text/csv' : 'application/octet-stream', buffer: Buffer.from(f[1]) })));
      const result = async () => { await page.waitForFunction(() => /언어|읽은 점수/.test(document.getElementById('lc-result').textContent), null, { timeout: 8000 }); return page.textContent('#lc-result'); };
      const check = async (txt, how) => {
        // 언어마다 한 덩어리: 언어 → 판단 → 평균·차이 → 평가 수(파일 수)
        expect(/몽골어\(mn\)AI로 바꿔도 돼요구글 평균 3\.00 · AI 평균 5\.00 \(차이 \+2\.00\)평가 31개\(파일 1\)/.test(txt)
          && /태국어\(th\)구글 유지구글 평균 4\.00 · AI 평균 2\.00 \(차이 -2\.00\)평가 31개\(파일 1\)/.test(txt), `${how}: 판단·평균이 다름 — ${txt.slice(0, 300)}`);
        expect(txt.includes('hi,th') && /점수가 비었거나 1~5가 아닌 줄 1개/.test(txt), `${how}: GOOGLE_ONLY_LANGS 값(hi,th)이나 빈 점수 안내가 없음 — ${txt}`);
      };
      await upload([['mn-filled.xlsx', mnFilled], ['th-filled.csv', thCsv]]);
      await check(await result(), '이 기기의 정답표');
      // 다른 기기: 정답표 기억이 없으면 안내 → 정답표 파일을 함께 올리면 같은 결과
      await page.evaluate(() => { localStorage.removeItem('mandu_langcmp_sets'); document.getElementById('lc-result').textContent = ''; });
      await upload([['mn-filled.xlsx', mnFilled], ['th-filled.csv', thCsv]]);
      const none = await result();
      expect(/정답표가 없는 줄 63개/.test(none) && !/AI로 바꿔도 돼요/.test(none), `정답표가 없을 때: ${none.slice(0, 200)}`);
      await page.evaluate(() => { document.getElementById('lc-result').textContent = ''; });
      await upload([['mn-filled.xlsx', mnFilled], ['th-filled.csv', thCsv], [key.name, key.bytes]]);
      await check(await result(), '정답표 파일과 함께');
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), page.locator('#lc-next > div', { hasText: '결과표' }).getByRole('button', { name: '받기' }).click()]);
      const rr = await page.evaluate(async b => await _tableRows(new Blob([new Uint8Array(b)]), r => r.includes('판단')), [...fs.readFileSync(await dl.path())]);
      expect(rr.some(r => r[0] === '몽골어(mn)' && r[9] === 'AI로 바꿔도 돼요'), '결과표 파일에 판단이 없음');
      // 학생이 엑셀(LibreOffice — 엑셀처럼 압축·공유 글자)로 저장해 돌려준 견본 5문장 + 정답표 CSV → 30개가 안 돼 판단하지 않음
      // (2번 줄은 학생이 원문 칸을 잘라내 그 칸이 파일에 없다 — 칸 위치(r)로 읽어야 점수가 밀리지 않는다)
      const fx = fs.readFileSync(path.join(ROOT, 'tests/frontend/fixtures/rating-filled.xlsx'));
      const fxKey = 'ID,Lang,A,B,Korean,Google,AI\n' + [1, 2, 3, 4, 5].map(i => `TST2-mn-0${i},mn,${i % 2 ? 'AI,Google' : 'Google,AI'},문장,g,a`).join('\n');
      await page.evaluate(() => { document.getElementById('lc-result').textContent = ''; });
      await upload([['rating-filled.xlsx', fx], ['key.csv', fxKey]]);
      const few = await result();
      expect(/몽골어\(mn\)평가가 더 필요해요 \(30개 이상\)구글 평균 3\.80 · AI 평균 4\.20 \(차이 \+0\.40\)평가 5개\(파일 1\)/.test(few) && /바꿀 언어가 없어요/.test(few), `견본 엑셀 5문장: ${few.slice(0, 300)}`);
      // 예전 비교(메신저 문장)도 그대로
      await page.click('#lc-quick');
      await page.waitForFunction(() => /G-mn/.test(document.getElementById('lc-quick-out').textContent) && /안녕하세요/.test(document.getElementById('lc-quick-out').textContent), null, { timeout: 8000 })
        .catch(() => { throw new Error('빠르게 보기(메신저 문장)가 안 나옴'); });
      await page.click('#langcmp-admin .back-btn');
      expect(!(await page.$('#langcmp-admin')), '뒤로 가기로 닫히지 않음');
    } },
  { name: '운영자 번역 신고: 언어·엔진별 신고와 번역 1,000번당 · 판단(늘었어요·아직 일러요·비교 불가) · 기간 바꾸기 · 작은 휴대폰에서 안 잘림 · 예전 서버 안내 · 번역 평가 화면에서 열기',
    path: '/', app: true, device: { viewport: { width: 360, height: 640 } }, allowConsole: /Failed to load resource/,
    reply: (p, b) => trrReply(p, b) || lcReply(p, b),
    async run(page, srv) {
      trrState.old = false;
      await loginApp(page);
      await page.evaluate(() => switchTab('settings'));
      await page.waitForSelector('#trrep-admin-row', { state: 'visible', timeout: 8000 }).catch(() => { throw new Error('관리자인데 설정에 번역 신고 줄이 안 보임'); });
      expect(await page.$eval('#trrep-admin-row', e => e.tagName === 'BUTTON' && e.getBoundingClientRect().height >= 44), '번역 신고 줄이 진짜 단추(44px 이상)가 아님');
      await page.click('#trrep-admin-row');
      const body = () => page.textContent('#trrep-body');
      await page.waitForFunction(() => document.querySelectorAll('#trrep-body .trr-lang').length === 3, null, { timeout: 8000 })
        .catch(async () => { throw new Error('언어별 신고가 안 나옴: ' + await body()); });
      const reqs = () => srv.calls.filter(x => x.startsWith('/api/admin/translation-reports ')).map(x => x.slice(x.indexOf(' ') + 1));
      expect(reqs().join() === '{"days":14}', `서버에 보낸 요청: ${reqs()} (기대: 14일)`);
      const t = await body();
      const want = [
        ['요약', /최근 14일\(12\/16~12\/29\) 신고 9건그 전 14일\(12\/2~12\/15\) 신고 4건/],
        ['번역 수를 센 날', /번역 수는 12\/5부터 셌어요/],
        ['몽골어 판단', /몽골어\(mn\)판단: 늘었어요 — 1,000번당 신고가 3\.0배/],
        ['몽골어 AI', /AI: 신고 6건 · 번역 2,000번 → 1,000번당 3\.0건/],
        ['몽골어 구글(세기 전 신고 빼고)', /구글: 신고 3건 · 번역 2,000번 → 1,000번당 1\.0건 \(번역 수를 세기 전 신고 1건 빼고\)/],
        ['몽골어 이유', /최근 신고 이유: 뜻이 틀려요 4 · 문장이 어색해요 2 · 더 나은 번역을 함께 보낸 신고 1건/],
        ['태국어', /태국어\(th\)지금 구글로만 번역판단: 신고가 5건보다 적어 아직 판단하기 일러요/],
        ['사전', /사전: 신고 1건 \(사전 번역 수는 세지 않아요\)/],
        ['번역 수가 없는 언어', /판단: 두 기간 모두 번역 수가 있어야 비교할 수 있어요/],
        ['신고 없는 언어', /신고가 없는 언어\(최근 14일 번역 수\): 영어\(en\) 1,244번 · 중국어 번체\(zh-TW\) 56번/],
        ['지금 구글로만', /지금 구글로만 번역하는 언어: 태국어\(th\)/],
      ];
      for (const [what, re] of want) expect(re.test(t), `${what}이(가) 안 맞음:\n${t.slice(0, 900)}`);
      expect(await page.evaluate(() => !window.__trrXss && !document.querySelector('#trrep-body img')), '언어 코드가 화면에 코드로 들어감(XSS)');
      expect(/<img src=x onerror/.test(t), '이상한 언어 코드를 글자 그대로 보여 주지 않음');
      const fit = await page.evaluate(() => {
        const b = document.getElementById('trrep-body'), out = [...b.querySelectorAll('.trr-lang div, button')].filter(e => e.getBoundingClientRect().right > innerWidth + 0.5);
        return { over: b.scrollWidth - b.clientWidth, out: out.map(e => e.textContent.slice(0, 30)) };
      });
      expect(fit.over <= 0 && !fit.out.length, `작은 휴대폰에서 옆으로 잘림: ${JSON.stringify(fit)}`);
      const chips = await page.$$eval('#trrep-body [role=group] button', xs => xs.map(x => [x.textContent, x.classList.contains('on'), x.getBoundingClientRect().height >= 44]));
      expect(JSON.stringify(chips) === JSON.stringify([['7일', false, true], ['14일', true, true], ['30일', false, true]]), `기간 단추: ${JSON.stringify(chips)}`);
      // 7일: 신고·번역 기록이 없을 때
      await page.click('#trrep-body [role=group] button:has-text("7일")');
      await page.waitForFunction(() => /이 기간에 들어온 신고가 없어요/.test(document.getElementById('trrep-body').textContent), null, { timeout: 8000 })
        .catch(async () => { throw new Error('7일로 바꿨는데 안 바뀜: ' + (await body()).slice(0, 300)); });
      expect(reqs().join('|') === '{"days":14}|{"days":7}', `기간을 바꾼 요청: ${reqs().join('|')}`);
      expect(/번역 수는 이번 서버 업데이트부터 세요/.test(await body()), '번역 수 기록이 없을 때 안내가 없음');
      await page.click('#trrep-admin .back-btn');
      expect(!(await page.$('#trrep-admin')), '뒤로 가기로 닫히지 않음');
      // 서버가 아직 예전 버전이면(404)
      trrState.old = true;
      await page.click('#trrep-admin-row');
      await page.waitForFunction(() => /서버가 아직 이 기능이 없는 버전이에요/.test(document.getElementById('trrep-body').textContent), null, { timeout: 8000 })
        .catch(async () => { throw new Error('예전 서버 안내가 없음: ' + await body()); });
      await page.click('#trrep-admin .back-btn');
      trrState.old = false;
      // 번역 평가 화면 ⑤에서 열고, 닫으면 번역 평가 화면으로 돌아간다
      await page.click('#langcmp-admin-row');
      await page.waitForSelector('#lc-reports', { timeout: 8000 });
      await page.click('#lc-reports');
      await page.waitForFunction(() => document.querySelectorAll('#trrep-body .trr-lang').length === 3, null, { timeout: 8000 })
        .catch(() => { throw new Error('번역 평가 화면에서 신고 화면이 안 열림'); });
      await page.click('#trrep-admin .back-btn');
      expect(!(await page.$('#trrep-admin')) && await page.isVisible('#langcmp-admin'), '신고 화면을 닫으니 번역 평가 화면도 사라짐');
    } },
];
const GUEST_CASES = [
  { name: '손님 링크: 없는 가게 → 새 링크를 받으라는 안내(이름 칸·시작 단추 없음) · 회원이 열면 목록과 알림', path: '/?u=nosuchshop', app: true, allowReports: /손님 링크\] 없는 가게/,
    async run(page, srv) {
      same(await guestSees(page, '대화 상대를 찾을 수 없어요'), { notice: '링크나 QR이 바뀌었을 수 있어요. 가게나 보내 준 분께 새 링크를 받아 주세요', name: false, start: false });
      await page.waitForTimeout(200);
      expect(srv.reports.length === 1 && !/nosuchshop/.test(srv.reports[0]), `운영자 알림 ${JSON.stringify(srv.reports)} (기대: ID 없이 1번)`);
      await page.evaluate(() => auth.signInWithEmailAndPassword('me@example.com', 'test-password'));
      await page.waitForFunction(() => document.getElementById('main-screen').style.display === 'flex' && /찾을 수 없어요/.test(document.getElementById('toast').textContent), null, { timeout: 8000 })
        .catch(() => { throw new Error('회원이 없는 링크를 열었는데 이유를 알려 주지 않음'); });
    } },
  { name: '손님 링크: 인터넷이 끊기면 → 인터넷 확인 안내 + [다시 시도하기] → 이어지면 저절로 가게가 뜨고 대화방까지', path: '/?u=goodshop', app: true,
    init: () => { window.__FAKE_FB_OFFLINE = true; },
    async run(page) {
      same(await guestSees(page, '연결하지 못했어요'), NET_FAIL);
      await page.click('#guest-start-btn'); await page.waitForTimeout(200);
      same(await guestSees(page, '연결하지 못했어요'), NET_FAIL);
      await page.evaluate(() => { window.__FAKE_FB_OFFLINE = false; window.dispatchEvent(new Event('online')); });
      same(await guestSees(page, '만두네 <b>가게</b>'), { notice: '', name: true, start: '바로 대화 시작하기' });
      await page.fill('#guest-name-input', 'Emma'); await page.click('#guest-start-btn');
      await page.waitForFunction(() => document.getElementById('chat-screen').style.display === 'flex' && /^guest_.+_shop-owner$/.test(currentRoomId), null, { timeout: 8000 })
        .catch(() => { throw new Error('이름을 적고 시작을 눌렀는데 대화방이 안 열림'); });
    } },
  { name: '그룹 초대 링크: 만료 → 새 링크 안내(영어) · 서버에 연결 안 됨 → [다시 시도하기]', path: '/?join=abc123', app: true, locale: 'en-US', allowConsole: /Failed to load resource/,
    reply: p => p === '/api/rooms/invite-info' ? { status: 404, body: { detail: 'not found' } } : null,
    async run(page, srv) {
      same(await guestSees(page, 'This invite link has expired'), { notice: 'Please ask the person who invited you for a new link.', name: false, start: false });
      await page.clock.install(); srv.down = true;
      await page.evaluate(() => { loadGuestLink(); });
      for (let i = 0; i < 4; i++) { await page.waitForTimeout(150); await page.clock.fastForward(6000); }   // 서버가 잠든 경우를 위해 세 번 다시 해 본다(js/core.js _serverPost)
      same(await guestSees(page, "Couldn't connect"), { notice: 'Check your internet connection and try again.', name: false, start: 'Try again' });
    } },
];

// ── 메신저 앱: 잠든 서버 (js/server-wake.js) ──────────────────────────
// 무료 서버는 15분 쉬면 잠든다 → 깨우는 요청을 거절하거나(nap: 'refuse') 깨어날 때까지 1분쯤 답을 미룬다('hold'). srv.wake() 를 부르면 깨어난다.
const NAP_TEXT = '번역을 준비하고 있어요. 처음 한 번은 1분쯤 걸려요', NAP_LOG = /blocked by CORS policy|Failed to load resource/;
const pass = async (page, sec) => { for (let i = 0; i < sec; i++) { await page.clock.runFor(1000); await page.waitForTimeout(12); } };   // 1초씩 — 그 사이에 요청이 오가게
// 진짜 서버로 잰 대로 깨어난다(2026-12-30): 1분 동안 다섯 번 거절하고, 88초째에 온 요청을 받아 142초째에 답했다. from: 거절당하며 이미 지난 초 · late: 깨어나기 바로 전에 볼 것
const wakeAsMeasured = async (page, srv, from, late) => { await pass(page, 62 - from); srv.nap = 'hold'; await pass(page, 80); await late(); srv.wake(); await pass(page, 5); };
const trLines = page => page.evaluate(() => [...document.querySelectorAll('#messages .msg-translated')].map(e => [...e.childNodes].filter(x => !(x.classList && x.classList.contains('ms'))).map(x => x.textContent).join(' ')).join('|'));
const napCalls = (srv, p) => srv.refused.filter(x => x === p).length;
const counted = srv => srv.calls.filter(x => /^\/api\/funnel\/event /.test(x)).map(x => JSON.parse(x.slice(18))).map(e => e.ev + ':' + e.n).sort().join();
const say = (page, room, id, d) => page.evaluate(([p, x]) => window.__FAKE_FB_SERVER_WRITE(p, x), [`rooms/${room}/messages/${id}`, { displayName: '', trMode: 'send', ...d }]);
const NAP_CASES = [
  { name: '서버가 깨우기를 거절하면 → 몰리지 않게 다시 깨우고, 보낸 사람에게 이유를 알리고, 깨어나면 번역·알림을 보냄', path: '/', app: true, clock: true, nap: 'refuse', allowConsole: NAP_LOG,
    async run(page, srv) {
      await loginApp(page);
      await page.evaluate(([me, t]) => { for (let i = 10; i < 35; i++) window.__FAKE_FB_SERVER_WRITE('rooms/room-a/messages/old' + i, { text: '지난 이야기 ' + i, uid: me, trMode: 'send', trDone: true, createdAt: { __ts: t + i * 1000 } }); }, [ME, T0 - 3600e3]);
      await openChat(page, 'room-a', '에이');
      await page.fill('#msg-input', '안녕하세요, 자리 있나요?'); await page.click('.send-btn');
      await page.waitForFunction(() => !localStorage.getItem('mandu_outbox_teacher-me'), null, { timeout: 8000 });
      await pass(page, 4); expect(await trLines(page) === '', `4초 만에 "${await trLines(page)}" (기대: 아직 아무 말 없음)`);
      await pass(page, 5); expect(await trLines(page) === NAP_TEXT, `9초 뒤 내 말풍선 아래 "${await trLines(page)}" (기대: 1분쯤 걸린다는 안내)`);
      const hidden = await page.evaluate(() => Math.round(document.querySelector('.msg-translated.nap').getBoundingClientRect().bottom - document.getElementById('messages').getBoundingClientRect().bottom));
      expect(hidden <= 0, `긴 대화에서 안내가 화면 아래로 ${hidden}px 밀려 안 보임`);
      await pass(page, 53); expect(await trLines(page) === NAP_TEXT, `서버를 깨우는 중인데 1분 뒤 "${await trLines(page)}" (기대: 안내 그대로 — 번역은 아직 실패가 아니다)`);
      const calls = ['/api/ping', '/api/messages/translate', '/api/notify'].map(p => napCalls(srv, p));
      expect(calls[0] >= 5 && calls[0] <= 8 && calls[1] === 1 && calls[2] === 1, `1분 동안 자는 서버를 부른 횟수: 깨우기 ${calls[0]}·번역 ${calls[1]}·알림 ${calls[2]} (기대: 깨우기만 5~8번, 나머지는 1번씩)`);
      await wakeAsMeasured(page, srv, 62, async () => expect(await trLines(page) === NAP_TEXT, `서버가 막 깨어나는데 "${await trLines(page)}" (기대: 안내 그대로)`));
      expect(sent(srv) === '/api/messages/translate room-a,/api/notify room-a', `깨어난 뒤 보낸 번역·알림 "${sent(srv)}" (기대: 1번씩)`);
      const id = await page.evaluate(async () => (await db.collection('rooms/room-a/messages').get()).docs.find(d => /자리/.test(d.data().text)).id);
      await say(page, 'room-a', id, { text: '안녕하세요, 자리 있나요?', uid: ME, createdAt: { __ts: Date.now() }, trDone: true, translations: { en: 'Hello, do you have a table?' } });
      await page.waitForFunction(() => !document.querySelector('#messages .msg-translated'), null, { timeout: 3000 }).catch(async () => { throw new Error(`번역이 끝났는데 내 말풍선 아래에 "${await trLines(page)}"이 남음`); });
      const pings = () => srv.calls.filter(x => /^\/api\/ping/.test(x)).length, before = pings(); await pass(page, 40);
      expect(before === 1 && pings() === 1, `깨어난 뒤에도 깨우기를 ${pings()}번 부름 (기대: 1번에서 멈춤)`);
      expect(counted(srv) === 'wait_m_all:1,wait_m_long:1,wait_m_slow:1,wake_refused:1', `운영자 화면으로 보낸 횟수 "${counted(srv)}"`);
    } },
  { name: '서버가 끝내 안 깨어나면 → 2분 뒤 [다시 번역], 깨어난 뒤 누르면 번역을 부탁함', path: '/', app: true, clock: true, nap: 'refuse', allowConsole: NAP_LOG,
    async run(page, srv) {
      await loginApp(page); await openChat(page, 'room-a', '에이');
      await say(page, 'room-a', 'm1', { text: 'Do you have a table?', uid: 'a', createdAt: { __ts: await page.evaluate(() => Date.now()) } });
      await page.waitForSelector('#messages .msg-translated', { timeout: 3000 });
      await pass(page, 128); expect(await trLines(page) === '번역하지 못했어요 다시 번역', `2분 뒤 "${await trLines(page)}" (기대: 번역하지 못했어요 [다시 번역])`);
      srv.wake(); await page.locator('.msg-tr-retry').click(); await pass(page, 6);
      expect(sent(srv) === '/api/messages/translate room-a', `[다시 번역]으로 보낸 요청 "${sent(srv)}"`);
      expect(/wait_m_fail:1/.test(counted(srv)) && /wake_fail:1/.test(counted(srv)), `운영자 화면으로 보낸 횟수 "${counted(srv)}" (기대: 끝내 못 받음·못 깨움이 1번씩)`);
    } },
  { name: '서버가 천천히 깨어나면 → 손님에게 손님 언어로 이유를 알리고(6초), 번역이 오면 바뀜 · 운영자 표', path: '/?u=goodshop', app: true, clock: true, nap: 'hold', locale: 'en-US',
    async run(page, srv) {
      await guestSees(page, '만두네 <b>가게</b>'); await page.fill('#guest-name-input', 'Emma'); await page.click('#guest-start-btn');
      await page.waitForFunction(() => document.getElementById('chat-screen').style.display === 'flex' && /^guest_/.test(currentRoomId), null, { timeout: 8000 });
      const room = await page.evaluate(() => currentRoomId), at = { __ts: await page.evaluate(() => Date.now()) }, m = { text: '안녕하세요! 몇 분이세요?', uid: 'shop-owner', createdAt: at };
      await say(page, room, 'm1', m); await say(page, room, 'm2', { ...m, text: '창가 자리도 있어요' });
      await page.waitForFunction(() => document.querySelectorAll('#messages .msg-translated').length === 2, null, { timeout: 3000 });
      const loading = await trLines(page), nap = 'Getting the translation ready. The first time takes about a minute';
      expect(!loading.includes('minute'), `기다리자마자 "${loading}"`);
      await pass(page, 9); expect(await trLines(page) === nap + '|' + loading.split('|')[1], `9초 뒤 "${await trLines(page)}" (기대: 한 곳에만 이유, 나머지는 그대로)`);
      await pass(page, 56); expect((await trLines(page)).startsWith(nap), `깨어나는 중인데 1분 뒤 "${await trLines(page)}"`);
      srv.wake(); await pass(page, 2);
      await say(page, room, 'm1', { ...m, trDone: true, translations: { en: 'Hello! How many people?' } });
      await page.waitForFunction(() => document.querySelector('[data-mid="m1"] .msg-bubble').textContent === 'Hello! How many people?', null, { timeout: 3000 });
      expect(!(await page.evaluate(() => document.querySelector('.msg-translated.nap'))), '번역이 왔는데 기다리는 모양이 남음');
      await pass(page, 5); expect(/wait_g_all:1/.test(counted(srv)) && /wait_g_slow:2/.test(counted(srv)) && !/wait_m|wake_/.test(counted(srv)), `운영자 화면으로 보낸 횟수 "${counted(srv)}" (기대: 손님으로만)`);
      const table = await page.evaluate(() => { const el = document.createElement('div'); _appendWaitStats(el, { days: 30, total: { wait_g_all: { n: 12, u: 12 }, wait_g_long: { n: 9, u: 3 }, wake_refused: { n: 2, u: 2 } } }); return el.textContent; });
      expect(table.includes('번역을 쓴 손님 12명 중 30초 넘게 기다린 손님 3명 (25%)') && table.includes('거절함 2명'), `운영자 표 "${table.slice(0, 160)}"`);
    } },
  { name: '서버는 깨어 있고 번역만 늦으면 → 이유를 지어내지 않고, 1분 뒤 [다시 번역]', path: '/', app: true, clock: true,
    async run(page, srv) {
      await loginApp(page); await openChat(page, 'room-a', '에이');
      await say(page, 'room-a', 'm1', { text: 'Do you have a table?', uid: 'a', createdAt: { __ts: await page.evaluate(() => Date.now()) } });
      await page.waitForSelector('#messages .msg-translated', { timeout: 3000 });
      await pass(page, 30); expect(await trLines(page) === '번역 중...', `30초 뒤 "${await trLines(page)}" (기대: 번역 중...)`);
      await pass(page, 34); expect(await trLines(page) === '번역하지 못했어요 다시 번역', `1분 뒤 "${await trLines(page)}" (기대: 번역하지 못했어요 [다시 번역])`);
      expect(counted(srv) === 'wait_m_all:1', `운영자 화면으로 보낸 횟수 "${counted(srv)}" (기대: 깨어 있는 서버는 오래 기다린 것으로 세지 않음)`);
    } },
];

// ── 메신저 앱: 작은 휴대폰(360×640)에서 첫 화면들 (감사 UX-01) ──────────────
// 예전에는 [이메일로 시작하기]·[회원가입]이 화면 아래로 잘려 손가락이 닿지 않았고, 글자뿐인 단추는 높이 15px·키보드로 못 갔다.
const SMALL_PHONE = { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-A155N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' };   // 휴대폰이라 [앱 설치] 띠도 아래를 덮는다
// 손가락으로 끝까지 밀어 올리는 동안 누를 수 있었던 것 · 높이 · 키보드(Tab)로 간 것을 모아, 빠진 것이 있으면 알려 준다
async function canUseAll(page, id, min) {
  await page.evaluate(id => { let n = 0; document.getElementById(id).scrollTop = 0; window.__ctl = [...document.querySelectorAll(`#${id} :is(button,a,input,select,[onclick])`)].filter(e => e.getClientRects().length);
    __ctl.forEach(e => { e.__n = ++n + '.' + (e.getAttribute('aria-label') || e.placeholder || e.textContent || e.id).trim().slice(0, 18); }); }, id);
  const now = () => page.evaluate(() => __ctl.filter(e => { const r = (e.type === 'checkbox' ? e.closest('label') : e).getClientRects()[0], y = r.top + r.height / 2, t = y > 0 && y < innerHeight && document.elementFromPoint(r.left + r.width / 2, y);
    return t && (e.contains(t) || (e.type === 'checkbox' && e.closest('label').contains(t))); }).map(e => e.__n));
  const all = await page.evaluate(() => __ctl.map(e => ({ n: e.__n, h: Math.round((e.type === 'checkbox' ? e.closest('label') : e).getBoundingClientRect().height), need: e.classList.contains('legal-link') ? 24 : 44 })));
  expect(all.length >= min, `${id}: 누를 수 있는 것이 ${all.length}개뿐 (기대: ${min}개 이상)`);
  const cdp = await page.context().newCDPSession(page), touched = new Set(await now());
  const finger = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 12, y }] : [] });
  for (let i = 0; i < 8; i++) {   // 손가락 한 번: 대고 → 조금씩 위로 → 뗀다
    await finger('touchStart', 420); for (let k = 1; k <= 8; k++) { await finger('touchMove', 420 - k * 28); await page.waitForTimeout(16); }
    await finger('touchEnd'); await page.waitForTimeout(150); (await now()).forEach(n => touched.add(n));
  }
  const small = all.filter(c => c.h < c.need), hidden = all.filter(c => !touched.has(c.n));
  expect(!hidden.length, `${id}: 손가락으로 밀어 올려도 누를 수 없음 — ${hidden.map(c => c.n).join(' · ')}`);
  expect(!small.length, `${id}: 너무 작은 단추 — ${small.map(c => `${c.n} ${c.h}px`).join(' · ')}`);
  // Tab 은 마지막으로 만진 자리 다음부터 시작하므로, 맨 앞에 잠깐 넣은 단추에서 출발한다
  const keys = new Set(); await page.evaluate(() => { const b = document.createElement('button'); document.body.prepend(b); b.focus(); b.onblur = () => setTimeout(() => b.remove()); });
  for (let i = 0; i < all.length + 12; i++) { await page.keyboard.press('Tab'); keys.add(await page.evaluate(() => document.activeElement.__n)); }
  const noKey = all.filter(c => !keys.has(c.n));
  expect(!noKey.length, `${id}: 키보드(Tab)로 갈 수 없음 — ${noKey.map(c => c.n).join(' · ')}`);
}
const PHONE_CASES = [
  { name: '작은 휴대폰 로그인 화면: 모든 단추를 손가락·키보드로 누를 수 있음(이메일 로그인·가입 포함) · 엔터로 보내기', path: '/', app: true, device: SMALL_PHONE,
    reply: p => p === '/api/ping' ? { status: 200, body: { ok: true, logins: ['phone', 'kakao', 'apple'], kakaoClientId: 'x', appleClientId: 'x' } } : null,
    async run(page) {
      await page.waitForFunction(() => document.getElementById('login-screen').style.display === 'flex' && document.getElementById('pwa-install-banner').style.display === 'flex', null, { timeout: 8000 })
        .catch(() => { throw new Error('로그인 화면(또는 앱 설치 띠)이 안 뜸'); });
      const before = await page.evaluate(() => { const c = document.getElementById('loginBtn'), r = c.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('button') === c; });
      expect(before, '[Google로 시작하기]가 처음 화면에서 앱 설치 띠에 덮임');
      await canUseAll(page, 'login-screen', 8);
      await page.tap('#more-logins-btn'); await page.waitForTimeout(500);
      await canUseAll(page, 'login-screen', 13);
      await page.evaluate(() => { window.__sent = []; window.emailLogin = () => __sent.push('login'); window.emailSignup = () => __sent.push('signup'); });
      await page.press('#email-input', 'Enter'); await page.press('#pw-input', 'Enter');
      await page.tap('text=회원가입'); await canUseAll(page, 'login-screen', 12); await page.press('#signup-pw-input', 'Enter');
      same2(await page.evaluate(() => __sent.join()), 'login,login,signup', '엔터로 보낸 횟수');
    } },
  { name: '작은 휴대폰 손님 화면: 모든 단추를 손가락·키보드로 누를 수 있음 · 로그인 화면에 갔다가 돌아오기', path: '/?u=goodshop', app: true, device: SMALL_PHONE,
    async run(page) {
      await guestSees(page, '만두네 <b>가게</b>'); await canUseAll(page, 'guest-screen', 4);
      await page.locator('#guest-login-lnk').tap(); await page.locator('#login-back-guest').tap();
      same2(await page.evaluate(() => ['login-screen', 'guest-screen'].filter(x => document.getElementById(x).style.display === 'flex').join()), 'guest-screen', '돌아온 화면');
    } },
  { name: '작은 휴대폰 언어 고르기·만두 ID 화면: 끝까지 밀어 올릴 수 있음', path: '/', app: true, device: SMALL_PHONE,
    async run(page) {
      await page.waitForFunction(() => document.getElementById('login-screen').style.display === 'flex', null, { timeout: 8000 });
      await page.evaluate(() => { show('lang-screen'); }); await canUseAll(page, 'lang-screen', 25);
      await page.evaluate(() => { show('id-screen'); document.getElementById('id-confirm-btn').disabled = false; }); await canUseAll(page, 'id-screen', 3);
    } },
  // 사용 안내 책자(tests/guide)를 만들다 찾은 것들 — 잘린 QR 은 카메라가 읽지 못한다
  { name: '작은 휴대폰: 내 QR 이 잘리지 않고(저장한 그림도) 흰 여백이 있음 · + 단추가 아래 메뉴를 덮지 않음 · 내 사전·매장 단추가 넘치지 않음 · 수정 중 띠가 읽힘', path: '/', app: true, device: SMALL_PHONE, realQr: true, allowReports: /\[입력창\]/,
    reply: p => p === '/api/store/dashboard' ? { status: 200, body: { ok: true, periodStart: '2027-01-01T00:00:00+09:00', periodEnd: '2027-02-01T00:00:00+09:00', customers: 0, guestChars: 0, used: 0, limit: 5000, extra: 0, remaining: 5000, langs: [] } } : null,
    async run(page) {
      await loginApp(page);
      const box = s => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }, s);
      for (const how of ['', 'e2e-fix', '--extra-b']) {   // 보통 · 가려지는 높이를 모르는 안드로이드 · 실제로 가려진 높이를 잰 휴대폰 (js/chat.js _checkEdgeToEdge)
        await page.evaluate(h => { document.body.classList.toggle('e2e-fix', h === 'e2e-fix'); document.body.style.setProperty('--extra-b', h === '--extra-b' ? '60px' : '0px'); }, how);
        const fab = await box('#main-screen .fab'), nav = await box('.bottom-nav');
        expect(fab.b <= nav.t, `+ 단추가 아래 메뉴를 ${Math.round(fab.b - nav.t)}px 덮음 (${how || '보통'})`);
      }
      await page.evaluate(() => { document.body.classList.remove('e2e-fix'); document.body.style.removeProperty('--extra-b'); showQR(); });
      await page.waitForSelector('#qr-image canvas', { state: 'attached', timeout: 8000 }); await page.waitForTimeout(500);
      const qr = await box('#qr-image'), wrap = await box('.qr-img-wrap'), room = Math.min(qr.l - wrap.l, qr.t - wrap.t, wrap.r - qr.r, wrap.b - qr.b);
      expect(qr.r - qr.l >= 190 && room >= 18, `내 QR ${Math.round(qr.r - qr.l)}px · 둘레 여백 ${Math.round(room)}px (기대: 200px · 18px 이상 — 모자라면 테두리가 QR 을 자른다)`);
      expect((await box('.qr-actions')).b <= await page.evaluate(() => innerHeight), 'QR 창의 단추가 화면 아래로 나감');
      const saved = await page.evaluate(async () => {
        let url = ''; const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { url = this.href; }; downloadQR(); HTMLAnchorElement.prototype.click = click;
        const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
        const px = x.getImageData(0, 0, c.width, c.height).data, dark = (a, b) => px[(b * c.width + a) * 4] < 200; let edge = c.width;
        for (let b = 0; b < c.height; b++) for (let a = 0; a < c.width; a++) if (dark(a, b)) edge = Math.min(edge, a, b, c.width - 1 - a, c.height - 1 - b);
        return { w: c.width, edge };
      });
      expect(saved.w >= 600 && saved.edge >= saved.w * 0.08, `저장한 QR 그림 ${JSON.stringify(saved)} (기대: 600px 이상, 둘레가 흰 여백)`);
      await page.evaluate(() => { closeQR(); showDictSheet(); document.getElementById('dict-from').value = document.getElementById('dict-to').value = 'my'; }); await page.waitForTimeout(400);
      const dict = await box('#dict-to'); expect(dict.r <= 360 - 8, `내 사전의 오른쪽 언어 칸이 ${Math.round(dict.r)}px 까지 나감 (화면 폭 360)`);
      await page.evaluate(() => showStoreSettings()); await page.waitForSelector('.store-qr-btns button', { timeout: 8000 });
      const over = await page.evaluate(() => [...document.querySelectorAll('.store-qr-btns button')].filter(e => { const g = document.createRange(); g.selectNodeContents(e); const a = g.getBoundingClientRect(), b = e.getBoundingClientRect(); return a.left < b.left || a.right > b.right; }).map(e => e.textContent));
      expect(!over.length, `매장 설정 단추의 글자가 넘침: ${over.join(' · ')}`);
      for (const theme of ['light', 'dark']) {   // 글자와 바탕의 밝기 차이(WCAG) 4.5배 이상
        const c = await page.evaluate(t => {
          document.documentElement.setAttribute('data-theme', t); const e = document.createElement('div'); e.className = 'msg-edit-bar'; document.body.appendChild(e); const s = getComputedStyle(e);
          const L = v => { const [r, g, b] = v.match(/[\d.]+/g).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
          const [a, b] = [L(s.color), L(s.backgroundColor)].sort((x, y) => y - x); e.remove(); return (a + 0.05) / (b + 0.05);
        }, theme);
        expect(c >= 4.5, `'메시지 수정 중' 띠의 글자가 바탕과 비슷함 (${theme} ${c.toFixed(1)}배, 기대 4.5배 이상)`);
      }
    } },
];

// ── 마주보기 통역(talk/): 폰 하나를 사이에 두고 말하는 화면 ──────────────────
// 가짜 마이크: 마이크 단추를 누르고 → 말하고 → 말이 끝나면 화면이 번역을 부탁한다. 읽어 준 소리는 __spoken 에 남는다(끊음 = 읽던 것을 멈춤)
const TALK = { app: true, path: '/talk/index.html', allowConsole: NAP_LOG,
  init: () => {
    sessionStorage.setItem('talk_picked', '1');   // 처음 한 번 묻는 '상대방 언어 고르기'는 건너뛴다
    window.SpeechRecognition = class { start() { window.__mic = this; } stop() { this.onend(); } };
    window.__spoken = []; Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() { if (__spoken.length) __spoken.push('끊음'); }, speak(u) { __spoken.push(u.text); } } });
  },
  reply: (p, body) => { if (p !== '/api/translate') return null; const q = JSON.parse(body); return { status: 200, body: { translated: `[${q.target}] ${q.text}` } }; } };
async function openTalk(page) {
  await page.waitForSelector('#gate:not(.hidden)', { timeout: 8000 }).catch(() => { throw new Error('로그인 전인데 로그인 안내가 안 뜸'); });
  await page.evaluate(() => auth.signInWithEmailAndPassword('me@example.com', 'test-password'));
  await page.waitForFunction(() => document.getElementById('gate').classList.contains('hidden'), null, { timeout: 8000 });
}
const speakTo = async (page, side, text) => { await page.click('#mic' + side); await page.evaluate(t => { const r = [{ transcript: t }]; r.isFinal = true; __mic.onresult({ results: [r] }); __mic.onend(); }, text); };
// 두 쪽에 보이는 것 — 아래(나) ‖ 위(상대)
const talkSees = page => page.evaluate(() => ['A', 'B'].map(s => [...document.querySelectorAll(`#log${s} .msg`)].map(e => [...e.children].map(x => x.textContent).filter(Boolean).join(' / ')).join(' | ')).join(' ‖ '));
const talkToast = page => page.evaluate(() => { const t = document.getElementById('toast'); return t.classList.contains('hidden') ? '' : t.textContent; });
const trCalls = srv => srv.calls.filter(x => x.startsWith('/api/translate ')).length;
const screenTo = (page, v) => page.evaluate(v => { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);   // 휴대폰 화면 끄기('hidden')·켜기('visible')
// 아무도 말하지 않고 min 분이 지나감 → 그동안 서버를 부른 때(몇 분째인지 — 인터넷이 끊겨 닿지 못한 것은 뺀다). 진짜 무료 서버처럼 15분 동안 부르지 않으면 잠든다. each(분): 그 1분 전에 할 일
// behind: 다른 창에 가려진 탭 — 크롬이 타이머를 1분에 한 번만 돌린다(1분씩 건너뛰어 검사도 빠르다)
async function quietFor(page, srv, min, each = () => {}, behind = false) {
  const at = [], all = () => srv.calls.length + srv.refused.length;
  for (let m = 1, last = 0; m <= min; m++) {
    each(m); const n = all();
    await (behind ? page.clock.fastForward(60000) : page.clock.runFor(60000)); await page.waitForTimeout(20);
    if (all() > n && !srv.down) at.push(last = m); else if (m - last >= 15) srv.nap = 'refuse';
  }
  return at;
}
const NAP_EN = 'Getting the translation ready. The first time takes about a minute';
const TALK_CASES = [
  { ...TALK, name: '마주보기 통역: 말하면 상대 쪽에 번역이 보이고 읽어 줌 · 번갈아 말하기 · 연 사람 세기',
    async run(page, srv) {
      await openTalk(page);
      await speakTo(page, 'A', '몇 분이세요?');
      await page.waitForFunction(() => __spoken.length === 1, null, { timeout: 8000 }).catch(async () => { throw new Error(`말했는데 번역을 읽어 주지 않음 — 화면 "${await talkSees(page)}"`); });
      same2(await talkSees(page), '몇 분이세요? / [en] 몇 분이세요? ‖ [en] 몇 분이세요? / 몇 분이세요?', '두 쪽 화면');
      await speakTo(page, 'B', 'Two, please');
      await page.waitForFunction(() => __spoken.filter(x => x !== '끊음').length === 2, null, { timeout: 8000 });
      same2(await page.evaluate(() => __spoken.filter(x => x !== '끊음').join()), '[en] 몇 분이세요?,[ko] Two, please', '읽어 준 것');
      const q = JSON.parse(srv.calls.filter(x => x.startsWith('/api/translate '))[1].slice(15));
      same2([q.src, q.target, q.source, q.context.join()].join(), 'en,ko,talk,몇 분이세요?', '서버에 보낸 번역 요청');
      await page.waitForTimeout(4500);
      expect(counted(srv).includes('talk_open:1'), `보낸 횟수 "${counted(srv)}" (기대: 화면을 연 사람 talk_open)`);
    } },
  { ...TALK, name: '마주보기 통역: 켜 둔 채 한 시간을 쉬어도(그사이 인터넷이 6분 끊겨도) 서버가 잠들지 않음 → 다음 손님의 첫마디가 바로 번역됨', clock: true,
    async run(page, srv) {
      await openTalk(page); await pass(page, 2);
      const at = await quietFor(page, srv, 60, m => { srv.down = m >= 15 && m <= 20; });
      expect(!srv.nap, `쉬는 동안 서버가 잠듦 — 서버를 부른 때(분): ${at.join() || '없음'}`);
      expect(at.length <= 7, `한 시간 동안 서버를 ${at.length}번 부름 (기대: 7번 이하 — 8~9분에 한 번): ${at}`);
      srv.calls.length = 0; await speakTo(page, 'A', '몇 분이세요?'); await page.waitForTimeout(500);
      same2(await talkSees(page), '몇 분이세요? / [en] 몇 분이세요? ‖ [en] 몇 분이세요? / 몇 분이세요?', '한 시간 쉰 뒤 말하고 0.5초 뒤 화면');
      for (let i = 0; i < 5; i++) { await quietFor(page, srv, 4); await speakTo(page, 'B', 'Yes'); await page.waitForTimeout(200); }
      expect(trCalls(srv) === 6 && !srv.calls.some(x => x.startsWith('/api/ping')), `20분 동안 이야기하는데 번역 ${trCalls(srv)}번 말고도 서버를 따로 부름: ${srv.calls.map(x => x.split(' ')[0])}`);
      expect(!/wait_m_slow|wake_/.test(counted(srv)), `기다린 사람이 없는데 셈: "${counted(srv)}"`);
    } },
  { ...TALK, name: '마주보기 통역: 아무도 안 쓰는 화면(로그인 전·화면 꺼짐·6시간 동안 만지지 않음)은 서버를 깨워 두지 않음 · 다시 만지면 또 깨워 둠', clock: true,
    async run(page, srv) {
      const none = async why => { await page.waitForTimeout(500); const at = await quietFor(page, srv, 20); expect(!at.length, `${why} 서버를 부름(분): ${at}`); srv.wake(); };
      await page.waitForSelector('#gate:not(.hidden)', { timeout: 8000 }); await none('로그인 전인데');
      await openTalk(page); await screenTo(page, 'hidden'); await none('화면이 꺼져 있는데');
      await screenTo(page, 'visible'); await page.clock.fastForward((5 * 60 + 50) * 60000);
      const late = await quietFor(page, srv, 30); srv.wake();
      expect(late.length && Math.max(...late) <= 14, `만진 지 5시간 50분부터 30분 동안 서버를 부른 때(분): ${late.join() || '없음'} (기대: 6시간이 되는 10분째까지만)`);
      await page.click('#btnSound'); const again = await quietFor(page, srv, 20);
      expect(!srv.nap && again.length >= 2, `다시 만진 뒤 20분 동안 서버를 부른 때(분): ${again.join() || '없음'} (기대: 만진 때와 그 뒤 8~9분마다)`);
    } },
  { ...TALK, name: '마주보기 통역: 화면이 꺼진 동안 잠든 서버가 거절해도 → 두 사람 말로 이유를 알리고, 깨어나면 저절로 번역·차례로 읽어 줌', clock: true,
    async run(page, srv) {
      await openTalk(page); await pass(page, 6);
      await screenTo(page, 'hidden'); await page.clock.fastForward(30 * 60000); srv.nap = 'refuse'; srv.calls.length = 0; await screenTo(page, 'visible');   // 화면이 꺼진 채 30분 → 다시 켜고 다음 손님
      await speakTo(page, 'A', '몇 분이세요?');
      await pass(page, 4); same2(await talkSees(page), '몇 분이세요? / 번역 중… ‖ Translating…', '4초 뒤 화면');
      expect(!(await talkToast(page)), `기다리는 중인데 알림창 "${await talkToast(page)}"`);
      await pass(page, 5); same2(await talkSees(page), `몇 분이세요? / ${NAP_TEXT} ‖ ${NAP_EN}`, '9초 뒤 화면');
      await speakTo(page, 'B', 'Hello?');
      await pass(page, 40); same2(await talkSees(page), `몇 분이세요? / ${NAP_TEXT} | 번역 중… ‖ ${NAP_EN} | Hello? / Translating…`, '손님도 말한 뒤 화면(이유는 한 곳에만)');
      const calls = ['/api/ping', '/api/translate'].map(p => napCalls(srv, p));
      expect(calls[0] >= 4 && calls[0] <= 8 && calls[1] === 2, `49초 동안 자는 서버를 부른 횟수: 깨우기 ${calls[0]}·번역 ${calls[1]} (기대: 깨우기 4~8번, 번역은 말한 횟수 2번)`);
      await wakeAsMeasured(page, srv, 49, async () => expect(!(await page.$('.again')), '서버가 막 깨어나는데 번역하지 못했다고 함'));
      same2(await talkSees(page), '몇 분이세요? / [en] 몇 분이세요? | [ko] Hello? / Hello? ‖ [en] 몇 분이세요? / 몇 분이세요? | Hello? / [ko] Hello?', '서버가 깨어난 뒤 화면');
      expect(!(await page.$('.msg.nap, .msg.wait')), '번역이 왔는데 기다리는 모양이 남음');
      same2(await page.evaluate(() => [...__spoken].sort().join()), '[en] 몇 분이세요?,[ko] Hello?', '읽어 준 것(한꺼번에 와도 서로 끊지 않음)');
      expect(trCalls(srv) === 2, `깨어난 뒤 번역 요청 ${trCalls(srv)}번 (기대: 2번 — 더 보내면 글자가 두 번 차감됨)`);
      const got = counted(srv);
      expect(/wait_m_all:1/.test(got) && /wait_m_slow:2/.test(got) && /wait_m_long:2/.test(got) && /wake_refused:1/.test(got) && !/fail/.test(got), `운영자 화면으로 보낸 횟수 "${got}"`);
    } },
  { ...TALK, name: '마주보기 통역: 서버가 끝내 안 깨어나면 → 3분 뒤 바른 이유와 [↻], 누르면 다시 말하지 않아도 번역됨', clock: true, nap: 'refuse',
    async run(page, srv) {
      await openTalk(page); await speakTo(page, 'B', 'Two, please');
      let sec = 0; while (sec < 190 && !(await page.$('.again'))) { await pass(page, 1); sec++; }
      expect(sec > 142 && sec <= 181, `[↻]가 ${sec}초 뒤에 나옴 (기대: 진짜 서버가 깨어나는 데 걸린 142초보다 늦게, 3분 안에)`);
      same2(await talkSees(page), " ‖ Two, please / ↻ Couldn't translate. Please try again", '[↻]가 나온 화면');
      expect(/서버가 아직 준비되지/.test(await talkToast(page)), `알림창 "${await talkToast(page)}" (기대: 인터넷이 아니라 서버가 준비되지 않았다는 말)`);
      const b = await page.locator('.again').evaluate(e => ({ tag: e.tagName, h: e.offsetHeight }));
      expect(b.tag === 'BUTTON' && b.h >= 44, `다시 번역 단추 ${JSON.stringify(b)} (기대: 진짜 단추, 높이 44px 이상)`);
      srv.wake(); await page.click('.again'); await pass(page, 40);
      same2(await talkSees(page), '[ko] Two, please / Two, please ‖ Two, please / [ko] Two, please', '[↻]를 누른 뒤 화면');
      const got = counted(srv);
      expect(/wait_m_fail:1/.test(got) && /wake_fail:2/.test(got) && /talk_tr_fail:1/.test(got), `운영자 화면으로 보낸 횟수 "${got}" (기대: 끝내 못 받음 1번 · 3분 동안 두 차례 깨워 봐서 못 깨움 2번)`);
    } },
  { ...TALK, name: '마주보기 통역: 인터넷이 정말 끊기면 → 서버 탓을 하지 않고 바로 인터넷을 확인하라고 알림 · 이어지면 [↻]로 번역', clock: true,
    async run(page, srv) {
      await openTalk(page); await pass(page, 6); srv.down = true;
      await speakTo(page, 'A', '몇 분이세요?'); await pass(page, 5);
      same2(await talkSees(page), '몇 분이세요? / ↻ 번역하지 못했어요. 다시 해 주세요 ‖ ', '5초 뒤 화면');
      expect(/인터넷 연결/.test(await talkToast(page)), `알림창 "${await talkToast(page)}" (기대: 인터넷 연결을 확인하라는 말)`);
      srv.down = false; await page.click('.again'); await pass(page, 2);
      same2(await talkSees(page), '몇 분이세요? / [en] 몇 분이세요? ‖ [en] 몇 분이세요? / 몇 분이세요?', '이어진 뒤 [↻]를 누른 화면');
      await pass(page, 5); expect(!/wait_m_slow|wake_/.test(counted(srv)), `인터넷 문제인데 잠든 서버로 셈: "${counted(srv)}"`);
    } },
  { ...TALK, name: '마주보기 통역: 기다리는 동안 대화를 지우면(다음 손님) → 지난 손님의 말을 보여 주거나 읽어 주지 않음', clock: true, nap: 'hold',
    async run(page, srv) {
      page.on('dialog', d => d.accept());
      await openTalk(page); await speakTo(page, 'A', '몇 분이세요?'); await pass(page, 9);
      same2(await talkSees(page), `몇 분이세요? / ${NAP_TEXT} ‖ ${NAP_EN}`, '9초 뒤 화면');
      await page.click('#btnClear'); await page.click('#pickGrid button:has-text("日本語")');
      srv.wake(); await pass(page, 8);
      same2(await talkSees(page), ' ‖ ', '지운 뒤 화면'); same2(await page.evaluate(() => __spoken.join()), '', '읽어 준 것');
      await speakTo(page, 'A', '어서 오세요'); await pass(page, 2);
      same2(await talkSees(page), '어서 오세요 / [ja] 어서 오세요 ‖ [ja] 어서 오세요 / 어서 오세요', '다음 손님에게 말한 화면');
      const q = JSON.parse(srv.calls.filter(x => x.startsWith('/api/translate ')).pop().slice(15));
      expect(!q.context.length, `다음 손님의 번역에 지난 손님의 말을 함께 보냄: ${q.context}`);
    } },
  { ...TALK, name: '마주보기 통역: 작은 휴대폰에서 기다리는 이유와 [↻] 단추가 25개 언어 모두 잘리지 않음', device: { viewport: { width: 360, height: 640 } },
    async run(page) {
      await openTalk(page);
      const cut = await page.evaluate(() => Object.keys(LANGS).flatMap(L => ['nap', 'fail'].flatMap(k => {
        const log = document.getElementById('logB'); log.innerHTML = ''; side.B.lang = L; paintAll();
        const line = k === 'nap' ? addLine('B', 'them', tx(L, 'nap'), '') : addLine('B', 'me', 'Two, please', '');
        if (k === 'nap') line.el.classList.add('wait', 'nap');
        else { const b = document.createElement('button'); b.className = 'again'; b.textContent = '↻ ' + tx(L, 'fail'); line.small.append(b); }
        const a = log.getBoundingClientRect(), r = line.el.getBoundingClientRect(), over = Math.max(a.top - r.top, r.bottom - a.bottom, a.left - r.left, r.right - a.right, log.scrollHeight - log.clientHeight);
        return !tx(L, k) ? [`${L} ${k} 문구 없음`] : over > 1 ? [`${L} ${k} ${Math.round(over)}px`] : [];
      })));
      expect(!cut.length, `화면 밖으로 잘리거나 문구가 없음: ${cut.join(', ')}`);
    } },
];

// ── 만두 클래스: 잠든 서버 (class/common.js 깨우기 · class/teacher-send.js 문장 보내기) ──────────────
// 교수님은 가짜 마이크로 한 문장씩 말한다. 말한 문장은 1~2초 뒤 화면이 서버에 번역을 부탁한다.
const PROF = { path: '/class/teacher.html', clock: true, allowConsole: NAP_LOG,
  init: () => { window.SpeechRecognition = class { constructor() { window.__mic = this; } start() { setTimeout(() => this.onstart && this.onstart(), 10); } stop() { setTimeout(() => this.onend && this.onend(), 10); } abort() {} }; } };
async function profIn(page) {
  await waitView(page, 'vLogin');
  await page.fill('#email', 'prof@example.ac.kr'); await page.fill('#pw', 'test-password'); await page.click('#btnEmail');
  await waitView(page, 'vHome');
}
async function profRoom(page) { await profIn(page); await waitView(page, 'resumeBox'); await page.click('#btnResume'); await waitView(page, 'vRoom'); }   // 진행 중인 수업 123456
const profSays = (page, t) => page.evaluate(t => { const r = [{ transcript: t }]; r.isFinal = true; __mic.onresult({ resultIndex: 0, results: [r] }); }, t);
// 말한 문장이 학생에게 어떻게 가 있나 — '한국어 → 번역'. 번역이 아직이면 (곧) = 곧 더해진다고 적음(err 2), (실패) = 번역하지 못함(err 1)
const subsNow = page => page.evaluate(async () => (await db.collection('classes').doc('123456').collection('segments').get()).docs.filter(x => /^\d{13}$/.test(x.id)).map(x => x.data())
  .sort((a, b) => a.t - b.t).map(d => `${d.ko} → ${(d.tr || {}).en || (d.err === 2 ? '(곧)' : '(실패)')}`).join(' | '));
const lineMarks = page => page.$$eval('#lines .st', e => [...new Set(e.map(x => x.textContent))].join(' | '));
const napNote = async page => (await page.isVisible('#napNote')) ? page.textContent('#napNote') : '';
const onlyPings = srv => { const other = srv.refused.filter(x => x !== '/api/ping'); expect(!other.length && srv.refused.length <= 9, `자는 서버를 부른 것: 깨우기 ${srv.refused.length - other.length}번 · 다른 요청 ${other.join() || '없음'} (기대: 깨우기만 9번 이하 — 몰리면 더 거절한다)`); };
const CLASS_NAP_CASES = [
  { ...PROF, name: '만두 클래스 교수님: 잠든 서버가 거절할 때 [수업 만들기] → 인터넷 탓을 하지 않고 기다리는 까닭을 알림 → 깨어나면 저절로 수업 하나만 만듦', nap: 'refuse',
    async run(page, srv) {
      const msg = () => page.textContent('#createMsg');
      await profIn(page); await page.click('#btnCreate');
      await pass(page, 8); expect(/기다리는 중/.test(await msg()) && /저절로 만들어져요/.test(await msg()), `8초 뒤 안내 "${await msg()}" (기대: 기다리면 저절로 만들어진다는 말)`);
      await pass(page, 50); expect(/기다리는 중/.test(await msg()) && await page.isVisible('#vHome') && await page.isDisabled('#btnCreate'), `서버를 깨우는 중인데 1분 뒤 안내 "${await msg()}"`);
      onlyPings(srv);
      await wakeAsMeasured(page, srv, 58, async () => expect(/기다리는 중/.test(await msg()), `서버가 막 깨어나는데 안내 "${await msg()}"`)); await waitView(page, 'vRoom'); await pass(page, 60);
      expect(srv.creates.length === 1 && await page.textContent('#codeText') === NEW_CODE, `만든 수업 ${srv.creates.length}개 (기대: 1개)`);
      const got = counted(srv);
      expect(/wait_m_all:1/.test(got) && /wait_m_slow:1/.test(got) && /wait_m_long:1/.test(got) && /wake_refused:1/.test(got) && !/fail/.test(got), `운영자 화면으로 보낸 횟수 "${got}"`);
    } },
  { ...PROF, name: '만두 클래스 교수님: 서버가 끝내 안 깨어나면 → 2분 안에 서버 때문이라고 알림 → 깨어난 뒤 다시 누르면 만들어짐', nap: 'refuse', allowReports: /수업 만들기/,
    async run(page, srv) {
      await profIn(page); await page.click('#btnCreate'); await pass(page, 125);
      const msg = await page.textContent('#createMsg');
      expect(/서버가 아직 답하지 않아요/.test(msg) && !/인터넷/.test(msg) && !(await page.isDisabled('#btnCreate')), `2분 뒤 안내 "${msg}" (기대: 인터넷이 아니라 서버 이야기 · 다시 누를 수 있음)`);
      srv.wake(); await page.click('#btnCreate'); await pass(page, 34); await waitView(page, 'vRoom');
      expect(srv.creates.length === 1, `만든 수업 ${srv.creates.length}개 (기대: 1개)`);
    } },
  { ...PROF, name: '만두 클래스 교수님: 인터넷이 정말 끊겼을 때 [수업 만들기] → 서버 탓을 하지 않고 인터넷을 확인하라고 알림 → 이어진 뒤 다시 누르면 만들어짐', allowReports: /수업 만들기/,
    async run(page, srv) {
      await profIn(page); await pass(page, 3); srv.down = true;
      await page.click('#btnCreate'); await pass(page, 4);
      expect(/인터넷 연결을 확인/.test(await page.textContent('#createMsg')), `안내 "${await page.textContent('#createMsg')}"`);
      srv.down = false; await page.click('#btnCreate'); await pass(page, 4); await waitView(page, 'vRoom');
      expect(srv.creates.length === 1, `만든 수업 ${srv.creates.length}개 (기대: 1개)`);
    } },
  { ...PROF, name: '만두 클래스 교수님: 1회차가 진행 중인데 [▶ 2회차 시작], 서버가 자고 있으면 → 깨어날 때까지 1회차를 끝내지 않음(학생이 갈 곳 없이 남지 않게)', nap: 'refuse', clockAt: COURSE_FROM + 7 * 864e5,
    async run(page, srv) {
      page.on('dialog', d => d.accept());
      await page.evaluate(() => {
        const t = Date.now(), at = { __ts: t - 3600e3 }, own = { owner: 'teacher-prof', title: '자료구조', round: 1, createdAt: at };
        window.__FAKE_FB_SERVER_WRITE('courses/24242424', { ...own, current: '561101', updatedAt: at, recent: [{ code: '561101', round: 1, at }] });
        window.__FAKE_FB_SERVER_WRITE('classes/561101', { ...own, course: '24242424', status: 'live', updatedAt: { __ts: t - 60e3 } });
      });
      const first = () => page.evaluate(async () => (await db.collection('classes').doc('561101').get()).data().status);
      await profIn(page); await waitView(page, 'courseList');
      await page.locator('#courseList button', { hasText: '2회차 시작' }).click(); await pass(page, 30);
      expect(await first() === 'live' && await page.isVisible('#vHome'), `서버를 기다리는 동안 1회차 상태 "${await first()}" (기대: live 그대로)`);
      onlyPings(srv);
      srv.wake(); await pass(page, 34); await waitView(page, 'vRoom');
      expect(await first() === 'ended' && srv.creates.length === 1 && /2회차/.test(await page.textContent('#classTitle')), `깨어난 뒤 1회차 "${await first()}" · 만든 회차 ${srv.creates.length}개 · 화면 "${await page.textContent('#classTitle')}"`);
    } },
  { ...PROF, name: '만두 클래스 교수님: 서버가 자는 동안 말하면 → 한국어 자막은 바로 나가고 까닭을 알림 → 깨어나면 그 문장들에 번역을 더함(문장마다 한 번만)', nap: 'refuse',
    async run(page, srv) {
      const say = ['오늘은 수요와 공급을 배웁니다', '가격이 오르면 수요는 줄어듭니다', '교과서 삼십 쪽을 펴 주세요'], soon = n => say.slice(0, n).map(x => x + ' → (곧)').join(' | ');
      await profRoom(page); await page.click('#btnStart'); await pass(page, 1);
      await profSays(page, say[0]); await pass(page, 5); same2(await subsNow(page), soon(1), '말하고 5초 뒤 학생에게 간 자막');
      expect(/한국어 먼저 보냄/.test(await lineMarks(page)), `문장 줄 표시 "${await lineMarks(page)}"`);
      await pass(page, 3); expect(/깨우는 중/.test(await napNote(page)) && /그대로 수업하셔도/.test(await napNote(page)), `9초 뒤 안내 "${await napNote(page)}" (기대: 깨우는 중이고 그대로 수업해도 된다는 말)`);
      for (const x of say.slice(1)) { await profSays(page, x); await pass(page, 3); await pass(page, 12); }
      same2(await subsNow(page), soon(3), '자는 동안 말한 세 문장'); onlyPings(srv);
      srv.wake(); await pass(page, 34);
      same2(await subsNow(page), say.map(x => `${x} → [en] ${x}`).join(' | '), '서버가 깨어난 뒤 자막');
      same2(await lineMarks(page), '✓ English', '문장 줄 표시'); same2(await napNote(page), '', '깨어난 뒤 안내');
      await profSays(page, '그래프를 같이 보겠습니다'); await pass(page, 3);
      expect((await subsNow(page)).endsWith('그래프를 같이 보겠습니다 → [en] 그래프를 같이 보겠습니다'), `깨어난 뒤 말한 문장이 3초 안에 번역되지 않음: "${await subsNow(page)}"`);
      expect(srv.trs.length === 4 && new Set(srv.trs.map(x => x.id)).size === 4, `번역을 부탁한 횟수 ${srv.trs.length}번 (기대: 문장마다 한 번, 4번 — 더 보내면 교수님 하루 한도에서 두 번 빠짐)`);
      same2(srv.trs.slice(1, 3).map(x => x.context.join('·')).join(' / '), `${say[0]} / ${say[0]}·${say[1]}`, '함께 보낸 앞 문장(번역 문맥)');
    } },
  { ...PROF, name: '만두 클래스 교수님: 번역이 10초 넘게 걸리면 → 한국어 먼저 · 서버가 늦게라도 마친 번역은 다시 부탁하지 않음', gate: true, allowReports: /TIMEOUT 10초/,
    async run(page, srv) {
      await profRoom(page); await page.click('#btnStart'); await pass(page, 1);
      await profSays(page, '균형 가격을 구해 봅시다'); await pass(page, 13); same2(await subsNow(page), '균형 가격을 구해 봅시다 → (곧)', '13초 뒤 자막');
      srv.release(); await pass(page, 25);
      same2(await subsNow(page), '균형 가격을 구해 봅시다 → [en] 균형 가격을 구해 봅시다', '서버가 늦게 마친 뒤 자막'); same2(await lineMarks(page), '✓ English', '문장 줄 표시');
      expect(srv.trs.length === 1, `번역을 부탁한 횟수 ${srv.trs.length}번 (기대: 1번)`);
    } },
  { ...PROF, name: '만두 클래스 교수님: 수업 화면을 발표 자료 뒤에 켜 둔 채 한 시간을 쉬어도(그사이 인터넷이 6분 끊겨도) 서버가 잠들지 않음 → 다음 문장이 바로 번역됨 · 6시간 동안 만지지 않은 화면과 끝난 수업은 깨워 두지 않음',
    async run(page, srv) {
      page.on('dialog', d => d.accept());
      await profRoom(page); await pass(page, 2);
      const at = await quietFor(page, srv, 60, m => { srv.down = m >= 15 && m <= 20; }, true);
      expect(!srv.nap && at.length <= 8, `쉬는 동안 서버를 부른 때(분): ${at.join() || '없음'}${srv.nap ? ' → 서버가 잠듦' : ''} (기대: 8~9분에 한 번, 잠들지 않음)`);
      await page.click('#btnStart'); await pass(page, 1); await profSays(page, '쉬는 시간이 끝났습니다'); await pass(page, 3);
      same2(await subsNow(page), '쉬는 시간이 끝났습니다 → [en] 쉬는 시간이 끝났습니다', '한 시간 쉰 뒤 말하고 3초 뒤 자막');
      await page.click('#btnPause'); await page.clock.fastForward((5 * 60 + 50) * 60000);
      const late = await quietFor(page, srv, 30, undefined, true); srv.wake();
      expect(late.length && Math.max(...late) <= 14, `만진 지 5시간 50분부터 30분 동안 서버를 부른 때(분): ${late.join() || '없음'} (기대: 6시간이 되는 10분째까지만)`);
      await page.click('#btnEnd'); await pass(page, 40);
      const end = await quietFor(page, srv, 20, undefined, true); expect(!end.length, `수업이 끝났는데 서버를 부름(분): ${end}`);
    } },
  { name: '만두 클래스 학생: 번역이 늦는 문장 → 실패가 아니라 "번역하는 중"과 까닭을 보여 줌 → 번역이 오면 바뀜 · 3분이 지나도 안 오면 번역 실패', path: '/class/student.html?room=123456', locale: 'en-US', clock: true,
    async run(page) {
      const prof = (id, d) => page.evaluate(([x, y]) => window.__FAKE_FB_SERVER_WRITE('classes/123456/segments/' + x, { t: Date.now(), ...y }), [id, d]);
      const last = n => page.$$eval('#list .seg .tr', (e, n) => e.slice(-n).map(x => x.textContent).join(' | '), n);
      const banner = async () => (await page.isVisible('#napBanner')) ? page.textContent('#napBanner') : '';
      await waitView(page, 'vLang'); await page.locator('#langs button', { hasText: 'English' }).click(); await waitView(page, 'vSubs');
      await prof('k1', { ko: '첫째 문장', err: 2 }); await pass(page, 1); same2(await last(1), '첫째 문장⏳ Translating…', '한국어만 먼저 온 문장'); same2(await banner(), '', '한 문장만 늦을 때 띠');
      await prof('k2', { ko: '둘째 문장', err: 2 }); await prof('k3', { ko: '셋째 문장', err: 2 }); await pass(page, 1); same2(await banner(), '⏳ ' + NAP_EN, '세 문장이 늦을 때 띠');
      expect(await page.isHidden('#cuBar'), '곧 번역이 올 문장인데 [앞부분 번역하기]를 눌러 달라고 함');
      for (const [k, en] of [['k1', 'First'], ['k2', 'Second']]) await prof(k, { ko: '문장', err: 2, engine: 'ai', tr: { en } });
      await pass(page, 1); same2(await last(3), 'First | Second | 셋째 문장⏳ Translating…', '두 문장의 번역이 온 뒤'); same2(await banner(), '', '한 문장만 남았을 때 띠');
      await page.clock.runFor(215e3); expect(/^셋째 문장⚠ /.test(await last(1)), `3분 35초 뒤에도 번역이 안 온 문장 "${await last(1)}" (기대: ⚠ 번역 실패)`);
    } },
  { name: '만두 클래스 학생: 서버가 자고 있을 때 [앞부분 번역하기] → 까닭을 알리고, 깨어나면 다시 누르지 않아도 번역함', path: '/class/student.html?room=333333', locale: 'en-US', clock: true, nap: 'refuse', allowConsole: NAP_LOG,
    async run(page, srv) {
      await waitView(page, 'vLang'); await page.locator('#langs button', { hasText: 'English' }).click();
      await page.waitForSelector('#cuBar:not(.hidden)', { timeout: 8000 }); await page.click('#btnCu');
      await pass(page, 4); same2(await page.textContent('#cuMsg'), '', '4초 뒤 안내');
      await pass(page, 4); same2(`${await page.textContent('#btnCu')} · ${await page.textContent('#cuMsg')}`, `⏳ Translating… · ⏳ ${NAP_EN}`, '8초 뒤 단추와 안내');
      await pass(page, 30); onlyPings(srv);
      srv.wake(); await pass(page, 34);
      await page.waitForSelector('#cuBar.hidden', { state: 'attached', timeout: 8000 }).catch(async () => { throw new Error(`서버가 깨어났는데 번역이 채워지지 않음 — "${await page.textContent('#cuMsg')}"`); });
      expect(srv.catchups.length === 1, `보충 번역을 부탁한 횟수 ${srv.catchups.length}번 (기대: 1번 — 학생 1명당 1분에 1번)`);
    } },
];

function same2(got, want, what) { expect(got === want, `${what} "${got}" (기대: "${want}")`); }

for (const c of [...(only('app') ? [...MSG_CASES, ...GUEST_CASES, ...NAP_CASES, ...PHONE_CASES, ...ADMIN_CASES] : []), ...(only('talk') ? TALK_CASES : []), ...(only('class') ? [...CLASS_CASES, ...CLASS_NAP_CASES] : [])]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, locale: c.locale || 'ko-KR', serviceWorkers: 'block', ...c.device });
  const page = await ctx.newPage();
  const errs = [], missing = [], strange = [], reports = [];
  // 가짜 서버가 받은 수업 만들기 요청 · 늦게 답하기(gate: 검사가 release() 할 때까지 답을 미룬다)
  // nap: 잠든 서버(NAP_CASES) — 자는 동안 온 요청은 calls 가 아니라 refused 에 남는다
  const srv = { creates: [], courses: [], catchups: [], trs: [], reports, calls: [], release: () => {}, nap: c.nap || '', refused: [], wake: () => {} };
  const awake = new Promise(r => { srv.wake = () => { srv.nap = ''; r(); }; });
  const gate = c.gate ? new Promise(r => { srv.release = r; }) : null;
  page.on('pageerror', e => errs.push('스크립트 오류: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !(c.allowConsole && c.allowConsole.test(m.text()))) errs.push('콘솔 오류: ' + m.text().slice(0, 200)); });
  page.on('response', r => { if (r.url().startsWith(BASE) && r.status() >= 400) missing.push(r.url().slice(BASE.length) + ' ' + r.status()); });
  await ctx.addInitScript(docs => { window.__FAKE_FB = { docs }; }, c.app ? MSG_DOCS : CLASS_DOCS);
  if (c.init) await ctx.addInitScript(c.init);
  if (c.clock) await page.clock.install(c.clockAt ? { time: c.clockAt } : undefined);   // 시간을 앞으로 감아 볼 수 있게(page.clock.fastForward) · clockAt: 그 시각에서 시작
  // 필수 라이브러리(lib/)는 가짜로 바꾼다 — 푸시(messaging)는 빈 파일(없어도 앱은 돈다)
  await ctx.route(u => u.href.startsWith(BASE + '/lib/'), route => c.realQr && /qrcode/.test(route.request().url()) ? route.continue() : route.fulfill({ status: 200, contentType: 'text/javascript',
    body: /firebase-app-compat/.test(route.request().url()) ? FAKE_FB : /qrcode/.test(route.request().url()) ? FAKE_QR : '' }));
  // 바깥 주소는 모두 여기서 답한다 — 화면이 새 바깥 주소를 부르기 시작하면 '모르는 바깥 주소'로 알려 준다
  await ctx.route(u => !u.href.startsWith(BASE), async route => {
    const u = new URL(route.request().url());
    const js = body => route.fulfill({ status: 200, contentType: 'text/javascript', body });
    if (u.host === 'js.sentry-cdn.com') return js('');
    if (c.app && /^fonts\./.test(u.host)) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (u.host === 'mandu-server.onrender.com') {
      if (srv.nap) {
        srv.refused.push(u.pathname);
        // 진짜 거절에는 CORS 머리말이 없어 앱에는 '연결 실패'로 보인다. 머리말을 안 적으면 Playwright 가 저절로 붙여 주므로 남의 주소를 적는다
        if (srv.nap === 'refuse') return route.fulfill({ status: 429, body: '', headers: { 'Access-Control-Allow-Origin': 'https://render.invalid' } });
        await awake;
      }
      srv.calls.push(u.pathname + ' ' + (route.request().postData() || ''));
      const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
      if (u.pathname === '/api/errors/report') reports.push((route.request().postData() || '').slice(0, 300));
      if (srv.down) return route.abort();
      // 수업 만들기(감사 SC-02): 진짜 서버처럼 수업 문서를 넣고 코드를 답한다 — 케이스의 createReply 가 있으면 그 답(거절·오류)
      if (u.pathname === '/api/class/create' && route.request().method() === 'POST') {
        const rq = route.request(), body = JSON.parse(rq.postData() || '{}');
        srv.creates.push({ body, auth: rq.headers()['authorization'] || '' });
        if (gate) await gate;
        const reply = c.createReply && c.createReply(body);
        if (reply) return route.fulfill({ status: reply.status, contentType: 'application/json', body: JSON.stringify(reply.body), headers: CORS });
        // 학기 과목의 다음 회차(감사 B-20): 진짜 서버처럼 과목 주인을 확인하고, 회차 번호를 1 올린 수업을 만들고 과목의 current·recent 를 고친다.
        // 시각은 화면의 시계(page.clock)로 — 검사가 시계를 앞으로 돌려 둔 경우에도 '진행 중'이 맞게
        if (body.course) {
          const rc = String(561200 + srv.creates.length);
          const n = await page.evaluate(async ([k, rc, b]) => {
            const c = (await db.collection('courses').doc(k).get()).data();
            if (!c || c.owner !== 'teacher-prof') return 0;
            const n = (c.round || 0) + 1, now = { __ts: Date.now() }, ts = v => ({ __ts: v.toMillis() });
            window.__FAKE_FB_SERVER_WRITE('classes/' + rc, { owner: 'teacher-prof', title: c.title || '', status: 'ready', createdAt: now, updatedAt: now, course: k, round: n,
              ...(b.allowSave === false ? { allowSave: false } : {}), ...(b.allowReview === false ? { allowReview: false } : {}) });
            const recent = (c.recent || []).map(x => ({ code: x.code, round: x.round, at: ts(x.at) })).slice(-9);
            window.__FAKE_FB_SERVER_WRITE('courses/' + k, { owner: c.owner, title: c.title, createdAt: ts(c.createdAt), updatedAt: now, round: n, current: rc,
              recent: [...recent, { code: rc, round: n, at: now }] });
            return n;
          }, [body.course, rc, body]);
          if (!n) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: { code: 'NO_COURSE', message: 'no course' } }), headers: CORS });
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: rc, round: n }), headers: CORS });
        }
        const now = { __ts: Date.now() };
        await page.evaluate(([p, d]) => window.__FAKE_FB_SERVER_WRITE(p, d), ['classes/' + NEW_CODE,
          { owner: 'teacher-prof', title: body.title || '', status: 'ready', createdAt: now, updatedAt: now, ...(body.allowSave === false ? { allowSave: false } : {}),
            ...(body.allowReview === false ? { allowReview: false } : {}) }]);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: NEW_CODE }), headers: CORS });
      }
      // 학기 과목 만들기(감사 UX-05 ③, B-20): 진짜 서버처럼 과목 문서(회차 0)를 넣고 8자리 코드를 답한다 — 케이스의 courseReply 가 있으면 그 답
      if (u.pathname === '/api/class/course/create' && route.request().method() === 'POST') {
        const rq = route.request(), body = JSON.parse(rq.postData() || '{}');
        srv.courses.push({ body, auth: rq.headers()['authorization'] || '' });
        const reply = c.courseReply && c.courseReply(body);
        if (reply) return route.fulfill({ status: reply.status, contentType: 'application/json', body: JSON.stringify(reply.body), headers: CORS });
        await page.evaluate(([k, t]) => { const now = { __ts: Date.now() }; window.__FAKE_FB_SERVER_WRITE('courses/' + k, { owner: 'teacher-prof', title: t, round: 0, createdAt: now, updatedAt: now }); },
          [NEW_COURSE, (body.title || '').slice(0, 60)]);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: NEW_COURSE }), headers: CORS });
      }
      // 자막 번역: 진짜 서버처럼 번역을 자막 문서에 더한다(먼저 적힌 칸은 그대로 두고 덧쓴다 · engine 은 서버만 쓰는 칸)
      if (u.pathname === '/api/class/translate') {
        const body = JSON.parse(route.request().postData() || '{}'), tr = { en: `[en] ${body.text}` };
        srv.trs.push(body);
        if (gate) await gate;
        await page.evaluate(async ([b, tr]) => {
          const p = `classes/${b.room}/segments/${b.id}`, old = (await db.doc(p).get()).data() || {};
          window.__FAKE_FB_SERVER_WRITE(p, { ...old, ko: b.text, t: Number(b.id), tr, engine: 'ai' });
        }, [body, tr]);
        return route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ tr, targets: ['en'], engine: 'ai', capped: false, missing: [] }) })
          .catch(() => {});   // 화면이 10초를 넘겨 기다리다 그만둔 요청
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
      const r = c.reply && c.reply(u.pathname, route.request().postData());
      if (r) return route.fulfill({ status: r.status, contentType: 'application/json', body: JSON.stringify(r.body), headers: CORS });
      const ok = c.app || ['/api/ping', '/api/class/can-teach', '/api/errors/report', '/api/class/create', '/api/class/catchup', '/api/funnel/event'].includes(u.pathname);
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
