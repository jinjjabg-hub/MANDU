// 앱 화면 브라우저 검사 — 실제 브라우저(Chromium)로 첫 화면들을 열어 오류 없이 뜨는지 본다.
// 사용: (tests/frontend 에서) npm install && npx playwright install chromium && node smoke.mjs
// 로그인이 필요한 화면은 검사하지 않는다(테스트 계정 없음). 서버 연결 오류(네트워크·CORS)는 환경 탓이라 무시한다.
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

const CASES = [
  { name: '첫 방문 → 온보딩', path: '/', expect: 'onboarding-screen' },
  { name: '온보딩 본 뒤 → 로그인 화면', path: '/', onboarded: true, expect: 'login-screen' },
  { name: '손님 링크 → 손님 화면', path: '/?u=testshop', onboarded: true, expect: 'guest-screen' },
  { name: '영어 휴대폰 → 로그인 화면', path: '/', onboarded: true, locale: 'en-US', expect: 'login-screen', lang: 'en', packs: [] },
  // 언어 파일 나눠 받기(i18n/core.js + 그 언어 하나): 다른 언어 파일은 받지 않고, 처음부터 그 언어로 그려져야 한다
  { name: '일본어 휴대폰 → 온보딩(일본어 파일만)', path: '/', locale: 'ja-JP', expect: 'onboarding-screen', lang: 'ja', packs: ['ja'] },
  { name: '태국어 손님 링크 → 손님 화면(태국어)', path: '/?u=testshop', onboarded: true, locale: 'th-TH', expect: 'guest-screen', lang: 'th', packs: ['th'],
    text: ['guest-start-btn', 'GUEST_T.th.start'] },
  { name: '한국어 휴대폰 → 언어 파일 안 받음', path: '/', onboarded: true, expect: 'login-screen', lang: 'ko', packs: [] },
  { name: '로그인 화면에서 화면 언어를 베트남어로 → 받은 뒤 적용', path: '/', onboarded: true, locale: 'en-US', expect: 'login-screen', switchTo: 'vi' },
];
const IGNORE = /net::ERR|Failed to load resource|CORS policy|ERR_NAME_NOT_RESOLVED|identitytoolkit|firestore\.googleapis|onrender\.com/i;

const browser = await chromium.launch();
let failed = 0;
for (const c of CASES) {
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
    vis: ['onboarding-screen', 'login-screen', 'guest-screen', 'main-screen', 'verify-screen'].filter(id => { const e = document.getElementById(id); return e && getComputedStyle(e).display !== 'none'; }),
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
  if (!r.vis.includes(c.expect)) why.push(`보여야 할 화면 ${c.expect} 대신 [${r.vis}]`);
  if (c.lang && r.lang !== c.lang) why.push(`화면 언어 ${r.lang} (기대: ${c.lang})`);
  if (!r.styled) why.push('디자인(style.css)이 적용되지 않음');
  if (missing.length) why.push('못 불러온 파일: ' + missing.join(', '));
  why.push(...errs);
  console.log(`${why.length ? '❌' : '✅'} ${c.name}${why.length ? '\n   - ' + why.join('\n   - ') : ''}`);
  if (why.length) failed++;
  await ctx.close();
}
await browser.close();
server.close();
console.log(failed ? `❌ 브라우저 검사 ${failed}건 실패` : '✅ 브라우저 검사 통과');
process.exit(failed ? 1 : 0);
