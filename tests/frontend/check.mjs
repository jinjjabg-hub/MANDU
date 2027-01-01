// 앱 화면 코드 정적 검사 — 코드를 실행하지 않고 읽기만 해서, 눌러 봐야 알 수 있던 실수를 미리 찾는다.
// 사용: (tests/frontend 에서) npm install && node check.mjs
//  1) index.html이 불러오는 파일이 실제로 있는지, js/ 파일이 빠짐없이 불러와지는지, ready.js가 맨 마지막인지
//  2) sw.js 오프라인 캐시 목록에 빠진 파일이 없는지
//  3) 모든 스크립트 문법
//  4) 어디에도 없는 함수·변수를 쓰는 곳(파일끼리 공유하는 전역 이름까지 고려)
//  5) 화면 버튼(onclick 등)이 부르는 함수가 실제로 있는지
//  6) 불러오는 순서 문제(CLAUDE.md "불러오는 순서"): 불러오는 순간 뒤 파일 함수를 쓰거나,
//     불러오는 도중 등록한 '나중에 실행될 코드'가 뒤 파일 함수를 쓰는 곳(whenAllLoaded로 감싸면 괜찮다)
//  7) 사람이 입력한 값(이름·메시지·파일 이름 등)을 _esc() 없이 innerHTML 로 넣는 곳 (XSS 방지)
//  8) 비밀 키(유료 API 키 등)가 저장소 파일에 들어간 곳, 브라우저가 구글 번역·사진 API를 직접 부르는 곳
//  9) i18n/ 폴더(앱이 받는 언어 파일)가 원본 i18n.js 와 같은지 — 다르면 i18n-build.mjs 를 안 돌린 것
// 11) 메시지 공감 이모지 목록이 앱(js/reactions.js)과 보안 규칙(firestore.rules)에서 같은지
// 10) 번역 언어 목록이 곳마다 같은지 — 언어 선택 상자 5곳, 휴대폰 언어 감지(i18n.js), 한 화면으로 대화 단추 글자(js/one-screen.js), 마주보기 통역(talk/)의 언어·문구, 링크 미리보기·소개 홈페이지의 "N개 언어"
// 11) 만두 클래스 번역 언어 목록이 학생 화면·교수님 화면·보안 규칙에서 같은지, 학생 화면 문구(T)가 언어마다 다 있는지 (감사 CQ-01),
//     끝난 수업 다시 보기 기간이 화면(class/common.js REVIEW_DAYS)과 보안 규칙(classReplay)에서 같은지 (감사 UX-01, B-17)
// 12) 앱과 따로 여는 화면 — 만두 클래스 두 화면(class/teacher.html·student.html)과 마주보기 통역(talk/index.html)이 불러오는 파일: 있는지·?v= 표시, 문법, 없는 함수·변수,
//     같은 이름을 두 파일에서 만든 곳(화면 코드 전체가 멈춘다), 사람이 쓴 값(수업 이름·자막 등)을 innerHTML 로 넣는 곳 (감사 CQ-02·AR-01)
// 13) 필수 라이브러리(lib/: Firebase·QR)가 받은 그대로인지, 화면마다 같은 Firebase 버전을 쓰는지, 앱이 뜨는 데 필요한 파일을 바깥 서버에서 받지 않는지 (감사 ST-02)
// 14) 첫 화면들(언어 고르기~손님)에 키보드로 갈 수 없는 가짜 단추(글자에 onclick 만 붙인 것)가 없는지 (감사 UX-01)
// 15) 잠든 서버를 깨우는 시간이 메신저(js/server-wake.js)·마주보기 통역(talk/)·만두 클래스(class/)에서 같은지 (감사 ST-02)
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import * as acorn from 'acorn';
import { Linter } from 'eslint';
import globals from 'globals';
import { buildI18n } from './i18n-build.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const rel = p => path.relative(ROOT, p);
const problems = [];
const bad = (kind, msg) => problems.push(`[${kind}] ${msg}`);

// ── index.html 의 <script> 를 문서 순서대로 (안쪽 코드 + 불러오는 파일) ──
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const scripts = [];   // {name, file?, code, lineOffset}
const libs = [];      // 불러오는 필수 라이브러리(lib/…) — 우리가 쓴 코드가 아니라 문법·이름 검사는 하지 않고 13) 이 본다
const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/g;
let m;
while ((m = re.exec(html))) {
  const src = (m[1].match(/\bsrc="([^"]+)"/) || [])[1];
  if (src) {
    if (/^https?:/.test(src)) continue;   // 바깥 스크립트(Sentry)
    const clean = src.split('?')[0];
    const full = path.join(ROOT, clean);
    if (!fs.existsSync(full)) { bad('파일', `index.html이 불러오는 ${clean} 파일이 없어요`); continue; }
    if (clean.startsWith('lib/')) { libs.push(clean); if (scripts.some(s => s.name.startsWith('js/'))) bad('순서', `${clean} 은 js/ 파일보다 먼저 불러와야 해요`); continue; }
    scripts.push({ name: clean, code: fs.readFileSync(full, 'utf8'), lineOffset: 0, src });
  } else if (m[2].trim()) {
    const lineOffset = html.slice(0, m.index).split('\n').length;   // <script> 줄 번호
    scripts.push({ name: `index.html(${lineOffset}줄 안쪽 스크립트)`, code: m[2], lineOffset: lineOffset - 1 });
  }
}

// 1) 파일 목록·순서
const loaded = scripts.filter(s => s.src).map(s => s.name);
for (const f of fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')))
  if (!loaded.includes('js/' + f)) bad('파일', `js/${f}이 index.html에서 불러와지지 않아요`);
const jsLoaded = loaded.filter(n => n.startsWith('js/'));
if (jsLoaded[jsLoaded.length - 1] !== 'js/ready.js') bad('순서', 'js/ready.js가 맨 마지막 파일이 아니에요');
if (loaded.indexOf('i18n/core.js') === -1 || loaded.indexOf('i18n/core.js') > loaded.indexOf(jsLoaded[0])) bad('순서', 'i18n/core.js(화면 문구)는 js/ 파일보다 먼저 불러와야 해요');
if (loaded.includes('i18n.js')) bad('파일', 'i18n.js(원본, 19개 언어 전부)를 index.html 에서 직접 불러오지 마세요 — i18n/core.js 가 필요한 언어만 받아요');
for (const s of scripts.filter(s => s.src)) if (!/\?v=\d+/.test(s.src)) bad('버전', `${s.name}에 ?v= 버전 표시가 없어요`);
if (!/href="style\.css\?v=\d+"/.test(html)) bad('버전', 'style.css에 ?v= 버전 표시가 없거나 불러오지 않아요');

// 2) 오프라인 캐시 목록
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
for (const f of [...loaded, ...libs, 'style.css']) if (!sw.includes(`'/${f}'`)) bad('캐시', `sw.js ASSETS에 /${f}이 없어요`);

// 3) 문법 + 파싱
const asts = [];
for (const s of scripts) {
  try { asts.push(acorn.parse(s.code, { ecmaVersion: 'latest', sourceType: 'script', locations: true })); }
  catch (e) { bad('문법', `${s.name} ${e.loc ? e.loc.line + s.lineOffset + '줄' : ''}: ${e.message}`); asts.push(null); }
}
if (asts.some(a => !a)) finish();

// 최상위 이름(파일끼리 공유하는 전역)
const topNames = new Map();   // 이름 → {file 순번, kind, line}
const declNames = p => { const out = []; (function c(n) { if (!n) return; if (n.type === 'Identifier') out.push(n.name); else if (n.type === 'ObjectPattern') n.properties.forEach(q => c(q.value || q.argument)); else if (n.type === 'ArrayPattern') n.elements.forEach(c); else if (n.type === 'AssignmentPattern') c(n.left); else if (n.type === 'RestElement') c(n.argument); })(p); return out; };
asts.forEach((ast, i) => {
  for (const st of ast.body) {
    if (st.type === 'FunctionDeclaration' || st.type === 'ClassDeclaration') topNames.set(st.id.name, { i, kind: st.type === 'FunctionDeclaration' ? 'function' : 'class', line: st.loc.start.line, node: st });
    if (st.type === 'VariableDeclaration') for (const d of st.declarations) for (const n of declNames(d.id)) topNames.set(n, { i, kind: st.kind, line: st.loc.start.line });
  }
});
const BROWSER = new Set([...Object.keys(globals.browser), ...Object.keys(globals.builtin), 'firebase', 'QRCode']);

// 4) 없는 이름 — 모든 스크립트를 문서 순서대로 이어 붙여 ESLint no-undef 로 검사
{
  let joined = '', map = [];   // map[이어붙인 줄] = [스크립트 순번, 원래 줄]
  scripts.forEach((s, i) => { const ls = s.code.split('\n'); ls.forEach((_, k) => map.push([i, k + 1])); joined += s.code + '\n'; });
  const linter = new Linter({ configType: 'flat' });
  const res = linter.verify(joined, [{ languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals: { ...globals.browser, firebase: 'readonly', QRCode: 'readonly' } }, rules: { 'no-undef': 'error' } }]);
  for (const r of res) {
    const [i, line] = map[r.line - 1] || [0, r.line];
    // typeof x 확인은 없어도 되는 이름이라 no-undef 가 기본으로 넘어간다
    bad('없는 이름', `${scripts[i].name} ${line + scripts[i].lineOffset}줄: ${r.message}`);
  }
}

// 5) 화면 버튼이 부르는 함수 (index.html 속성 + js 문자열 속 onclick="...")
{
  const KEY = new Set(['if', 'return', 'function', 'typeof', 'new', 'void', 'while', 'for', 'switch', 'catch', 'await']);
  const texts = [['index.html', html], ...scripts.filter(s => s.src).map(s => [s.name, s.code])];
  for (const [name, text] of texts) {
    const attr = /\bon[a-z]+\s*=\s*\\?(["'])([\s\S]*?)\\?\1/g;
    let a;
    while ((a = attr.exec(text))) {
      const handler = a[2].replace(/'[^']*'|"[^"]*"/g, "''");   // 따옴표 안 글자(CSS var() 등)는 빼고 본다
      if (handler.includes('<') || handler.length > 400) continue;
      const call = /(^|[^.\w$])([A-Za-z_$][\w$]*)\s*\(/g;
      let c;
      while ((c = call.exec(handler))) {
        const fn = c[2];
        if (KEY.has(fn) || BROWSER.has(fn) || topNames.has(fn)) continue;
        // 문자열을 이어 붙여 만든 핸들러('+x+')는 변수 이름이 섞이므로 건너뛴다
        if (/['"]\s*\+/.test(handler)) continue;
        bad('버튼', `${name}: 화면 버튼이 부르는 ${fn}() 함수가 어디에도 없어요 — ${handler.slice(0, 80)}`);
      }
    }
  }
}

// 6) 불러오는 순서
{
  const ASYNC = new Set(['setTimeout', 'setInterval', 'requestAnimationFrame', 'addEventListener', 'then', 'catch', 'finally', 'onAuthStateChanged', 'onSnapshot', 'onMessage']);
  const DEFERRED = new Set([...ASYNC, 'whenAllLoaded', 'register']);   // 콜백이 '나중에' 실행되는 것
  const SAFE_EVENTS = new Set(['load', 'DOMContentLoaded']);
  const isFn = n => n && (n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression' || n.type === 'FunctionDeclaration');
  const calleeName = c => c.type === 'Identifier' ? c.name : (c.type === 'MemberExpression' && !c.computed ? c.property.name : '');
  // 함수 안에서 선언한 이름(매개변수·var·let·const·안쪽 function) — 같은 이름의 전역과 헷갈리지 않게 뺀다
  function locals(fn) {
    const out = new Set();
    fn.params.forEach(p => declNames(p).forEach(n => out.add(n)));
    (function v(n) {
      if (!n || typeof n.type !== 'string') return;
      if (n !== fn.body && isFn(n)) { if (n.type === 'FunctionDeclaration') out.add(n.id.name); return; }
      if (n.type === 'VariableDeclaration') n.declarations.forEach(d => declNames(d.id).forEach(x => out.add(x)));
      if (n.type === 'CatchClause' && n.param) declNames(n.param).forEach(x => out.add(x));
      for (const k in n) { if (k === 'loc') continue; const x = n[k]; if (Array.isArray(x)) x.forEach(v); else if (x && typeof x.type === 'string') v(x); }
    })(fn.body);
    return out;
  }
  // 지금 바로 실행되는 부분이 쓰는 이름(보수적: 다른 함수에 넘긴 콜백도 바로 실행된다고 본다. 확실히 나중인 것만 제외)
  function syncRefs(node, fnOwner) {
    const out = new Set();
    (function v(n, parent) {
      if (!n || typeof n.type !== 'string') return;
      if (isFn(n) && n !== fnOwner) {
        if (n.type === 'FunctionDeclaration') return;
        const iife = parent && parent.type === 'CallExpression' && parent.callee === n;
        const passed = parent && parent.type === 'CallExpression' && parent.arguments.includes(n) && !DEFERRED.has(calleeName(parent.callee));
        if (iife || passed) syncRefs(n.body, n).forEach(x => out.add(x));
        return;
      }
      if (n.type === 'Identifier') { out.add(n.name); return; }
      if (n.type === 'MemberExpression') { v(n.object, n); if (n.computed) v(n.property, n); return; }
      if (n.type === 'Property' && !n.computed) { v(n.value, n); return; }
      for (const k in n) { if (k === 'loc') continue; const x = n[k]; if (Array.isArray(x)) x.forEach(c => v(c, n)); else if (x && typeof x.type === 'string') v(x, n); }
    })(node, null);
    if (fnOwner) for (const l of locals(fnOwner)) out.delete(l);
    return out;
  }
  const fnRefs = new Map();
  for (const [nm, d] of topNames) if (d.kind === 'function') fnRefs.set(nm, syncRefs(d.node.body, d.node));
  const reach = start => { const seen = new Set(), st = [...start]; while (st.length) { const x = st.pop(); if (seen.has(x)) continue; seen.add(x); if (fnRefs.has(x)) st.push(...fnRefs.get(x)); } return seen; };
  const later = (names, i) => [...names].filter(n => topNames.has(n) && topNames.get(n).i > i && ['function', 'var'].includes(topNames.get(n).kind));

  asts.forEach((ast, i) => {
    for (const st of ast.body) {
      if (st.type === 'FunctionDeclaration' || st.type === 'ClassDeclaration') continue;
      const where = `${scripts[i].name} ${st.loc.start.line + scripts[i].lineOffset}줄`;
      if (st.type === 'ExpressionStatement' && st.expression.type === 'CallExpression' && calleeName(st.expression.callee) === 'whenAllLoaded') continue;
      const nodes = st.type === 'VariableDeclaration' ? st.declarations.map(d => d.init).filter(Boolean) : [st];
      for (const node of nodes) {
        const r = reach(syncRefs(node));
        const l = later(r, i);
        if (l.length) bad('순서', `${where}: 불러오는 순간 실행되는 코드가 뒤 파일의 ${l.slice(0, 6).map(n => n + '(' + scripts[topNames.get(n).i].name + ')').join(', ')}${l.length > 6 ? ' 외 ' + (l.length - 6) + '개' : ''}을(를) 써요`);
        // 이 문장과, 이 문장이 바로 부르는 함수들 안에서 등록하는 '나중에 실행될 코드'
        const bodies = [node, ...[...r].filter(n => topNames.has(n) && topNames.get(n).kind === 'function').map(n => topNames.get(n).node)];
        for (const b of bodies) {
          (function v(n) {
            if (!n || typeof n.type !== 'string') return;
            if (n.type === 'CallExpression' && ASYNC.has(calleeName(n.callee)) && !(calleeName(n.callee) === 'addEventListener' && n.arguments[0] && SAFE_EVENTS.has(n.arguments[0].value))) {
              for (const a of n.arguments) {
                const refs = isFn(a) ? syncRefs(a.body, a) : a.type === 'Identifier' ? new Set([a.name]) : null;
                if (!refs) continue;
                const l2 = later(reach(refs), i);
                if (l2.length) bad('순서', `${where}: 불러오는 도중 등록한 ${calleeName(n.callee)} 콜백이 뒤 파일의 ${l2.slice(0, 5).map(x => x + '(' + scripts[topNames.get(x).i].name + ')').join(', ')}${l2.length > 5 ? ' 외 ' + (l2.length - 5) + '개' : ''}을(를) 써요 → whenAllLoaded(function(){ ... })로 감싸 주세요`);
              }
            }
            if (isFn(n) && n !== b && n.type === 'FunctionDeclaration') return;
            for (const k in n) { if (k === 'loc') continue; const x = n[k]; if (Array.isArray(x)) x.forEach(v); else if (x && typeof x.type === 'string') v(x); }
          })(b.type === 'FunctionDeclaration' ? b.body : b);
        }
      }
    }
  });
}

// 7) 사람이 입력한 값을 HTML 로 넣을 때는 _esc() 로 감싸야 한다 (아니면 textContent 를 쓴다)
//    이름·메시지 등에 <img onerror=...> 같은 글을 넣으면 다른 사람 화면에서 코드가 실행될 수 있다.
// esc(...)·_esc(...) 로 감싼 부분은 '' 로 바꿔 본다 (12 의 만두 클래스 검사도 같이 쓴다)
function stripEsc(line) {
  let out = '', i = 0;
  while (i < line.length) {
    const mm = /\b_?esc\(/.exec(line.slice(i));
    if (!mm) { out += line.slice(i); break; }
    out += line.slice(i, i + mm.index) + '\'\'';
    let j = i + mm.index + mm[0].length, depth = 1;
    while (j < line.length && depth) { if (line[j] === '(') depth++; else if (line[j] === ')') depth--; j++; }
    i = j;
  }
  return out;
}
{
  const USER_FIELDS = /\.(displayName|manduid|text|fileName|fileSize|welcome|welcomeUrl|lastMessage|storeName|bio|company|jobTitle|translated|email|photoURL|imageUrl|fileUrl|link)\b/;
  for (const sc of scripts) {
    const lines = sc.code.split('\n');
    lines.forEach((ln, k) => {
      if (!/(innerHTML|outerHTML)\s*\+?=|insertAdjacentHTML\(/.test(ln)) return;
      // 조건으로만 쓴 경우(u.manduid?…, a.text&&…, x.text===…, .length)는 화면에 들어가지 않으므로 뺀다
      const cond = new RegExp(USER_FIELDS.source + '(\\s*(\\?(?!\\.)|&&|===?|!==?)|\\.length)', 'g');
      const hit = stripEsc(ln).replace(cond, '').match(USER_FIELDS);
      if (hit) bad('XSS', `${sc.name}:${sc.lineOffset + k + 1} 사람이 입력한 값(${hit[1]})을 _esc() 없이 innerHTML 로 넣어요 — _esc()로 감싸거나 textContent 를 쓰세요`);
    });
  }
}

// 8) 비밀 키가 저장소에 올라가지 않게 — 2026-05~09 화면 코드에 구글 번역 키를 넣어 공개 저장소 기록에 남은 일(감사 SC-01) 재발 방지.
//    이 저장소는 공개라 누구나 코드를 본다. 번역·결제 같은 유료 API 키는 서버(Render 환경변수)에만 두고, 화면은 서버(/api/…)만 부른다.
//    허용: Firebase 웹 설정의 apiKey(js/core.js) 하나 — 원래 공개용이고 보안 규칙(firestore.rules)으로 지킨다.
//    검사 기록도 공개되므로 찾은 키는 앞 8자만 보여 준다.
{
  const fbKey = (fs.readFileSync(path.join(ROOT, 'js/core.js'), 'utf8').match(/apiKey\s*:\s*["'](AIza[0-9A-Za-z_-]{35})["']/) || [])[1];
  if (!fbKey) bad('비밀 키', 'js/core.js 에서 Firebase 설정의 apiKey 를 찾지 못했어요');
  const SECRETS = [
    [/AIza[0-9A-Za-z_-]{35}/g, '구글 API 키(Firebase 웹 설정 키가 아닌 것)', k => k !== fbKey],
    [/sk-ant-[A-Za-z0-9_-]{20,}/g, 'Anthropic(AI 번역) 키'],
    [/-----BEGIN [A-Z ]*PRIVATE KEY-----/g, '비공개 키(서비스 계정 등)'],
    [/\bgh[pousr]_[A-Za-z0-9]{36,}/g, 'GitHub 토큰'],
    [/cloudinary:\/\/\d+:[A-Za-z0-9_-]+@/g, 'Cloudinary 비밀값'],
  ];
  const TEXT = /\.(html|js|mjs|json|css|md|yml|yaml|txt|rules|xml)$/;
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.name === '.git' || e.name === 'node_modules' ? [] :
    e.isDirectory() ? walk(path.join(d, e.name)) : TEXT.test(e.name) ? [path.join(d, e.name)] : []);
  for (const f of walk(ROOT)) {
    const name = rel(f).split(path.sep).join('/');
    if (name === 'tests/frontend/check.mjs') continue;
    const txt = fs.readFileSync(f, 'utf8');
    const lineOf = i => txt.slice(0, i).split('\n').length;
    for (const [rx, what, keep = () => true] of SECRETS)
      for (const mm of txt.matchAll(rx))
        if (keep(mm[0])) bad('비밀 키', `${name}:${lineOf(mm.index)} ${what}가 있어요(${mm[0].slice(0, 8)}…) — 키는 서버 환경변수에만 두세요. 이미 GitHub에 올라갔다면 지우는 것만으로는 안 되고 그 키를 폐기해야 해요`);
    // 화면 코드가 유료 구글 API를 직접 부르면 키가 화면 코드에 있어야 한다 → 서버를 거치게 한다
    if (/\.(html|js)$/.test(name) && !name.startsWith('tests/')) {
      const api = txt.match(/(translation|vision)\.googleapis\.com/);
      if (api) bad('비밀 키', `${name}:${lineOf(api.index)} 화면 코드가 ${api[0]} 를 직접 불러요 — 서버(/api/translate·/api/photo…)를 거치게 하세요`);
    }
  }
}

// 9) 화면 문구: 원본 i18n.js 를 고치고 i18n-build.mjs 를 안 돌리면 앱에는 옛 문구가 나간다
{
  let built = null;
  try { built = buildI18n().files; } catch (e) { bad('문구', `i18n.js 를 읽다가 오류: ${e.message}`); }
  if (built) {
    const stale = Object.keys(built).filter(f => !fs.existsSync(path.join(ROOT, f)) || fs.readFileSync(path.join(ROOT, f), 'utf8') !== built[f]);
    const extra = fs.existsSync(path.join(ROOT, 'i18n')) ? fs.readdirSync(path.join(ROOT, 'i18n')).filter(f => f.endsWith('.js') && !built['i18n/' + f]).map(f => 'i18n/' + f) : [];
    if (stale.length || extra.length)
      bad('문구', `i18n/ 언어 파일이 원본 i18n.js 와 달라요(${[...stale, ...extra].slice(0, 4).join(', ')}${stale.length + extra.length > 4 ? ' 등' : ''}) — cd tests/frontend && node i18n-build.mjs 를 돌린 뒤 함께 커밋하세요`);
  }
}

// 11) 메시지 공감 이모지 — 앱 목록(js/reactions.js REACTIONS)·개수(REACTION_MAX)와 보안 규칙(firestore.rules)이 같은지.
//     규칙에 빠진 이모지를 누르면 저장이 막혀 '공감을 남기지 못했어요'만 뜬다. 만두 스티커는 그림 파일이 있어야 한다.
{
  const K = '공감';
  const rx = fs.readFileSync(path.join(ROOT, 'js/reactions.js'), 'utf8'), rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
  const items = t => [...(t || '').matchAll(/'([^']+)'/g)].map(m => m[1]);
  const app = items((rx.match(/const REACTIONS=\[([\s\S]*?)\n\];/) || [])[1]);
  const rule = items((rules.match(/function reactionList\(\) \{\s*return \[([\s\S]*?)\];/) || [])[1]);
  if (!app.length || !rule.length) bad(K, 'js/reactions.js REACTIONS 또는 firestore.rules reactionList() 목록을 찾지 못했어요');
  else {
    if (new Set(app).size !== app.length) bad(K, 'js/reactions.js REACTIONS 에 같은 이모지가 두 번 있어요');
    const miss = app.filter(x => !rule.includes(x)), extra = rule.filter(x => !app.includes(x));
    if (miss.length || extra.length) bad(K, `js/reactions.js 와 firestore.rules reactionList() 의 이모지가 달라요(${[miss.length ? '규칙에 없음 ' + miss.join(' ') : '', extra.length ? '앱에 없음 ' + extra.join(' ') : ''].filter(Boolean).join(' / ')})`);
    for (const x of app) if (/^mandu-/.test(x) && !fs.existsSync(path.join(ROOT, 'stickers', x + '.webp'))) bad(K, `stickers/${x}.webp 그림이 없어요`);
  }
  const max = (rx.match(/const REACTION_MAX=(\d+)/) || [])[1], ruleMax = (rules.match(/r is list && r\.size\(\) <= (\d+)/) || [])[1];
  if (!max || max !== ruleMax) bad(K, `공감 개수가 달라요 — js/reactions.js REACTION_MAX ${max}, firestore.rules ${ruleMax}`);
}

// 10) 번역 언어 목록이 곳마다 같은지 (감사 MK-04) — 목록이 index.html 선택 상자 5곳과 i18n.js 에 따로 있고, 개수는 소개 문구에도 적혀 있다.
//     언어를 더하거나 뺄 때 한 곳을 빠뜨리면 링크 미리보기에 "17개 언어"(실제 23개)가 나가던 것처럼 틀린 안내가 나가거나 고를 수 없는 언어가 생긴다.
//     서버 쪽 목록(mandu-server: server/rooms.py JOIN_LANGS 등)은 서버 저장소의 테스트가 본다.
{
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const SELECTS = ['my-lang', 'pe-lang', 'pe-ui-lang', 'dict-from', 'dict-to'];   // 내 번역 언어 · 프로필 번역 언어 · 화면 언어 · 내 사전(원문·번역)
  const lists = {};
  for (const id of SELECTS) {
    const m = html.match(new RegExp(`<select[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)</select>`));
    if (m) lists[id] = [...m[1].matchAll(/<option[^>]*\bvalue="([^"]+)"/g)].map(x => x[1]);
    else bad('언어 목록', `index.html 에서 언어 선택 상자 #${id} 를 찾지 못했어요`);
  }
  const base = lists['my-lang'] || [];
  const diff = (a, b) => {
    const miss = b.filter(x => !a.includes(x)), extra = a.filter(x => !b.includes(x));
    return [miss.length ? '빠진 언어 ' + miss.join(',') : '', extra.length ? '더 있는 언어 ' + extra.join(',') : ''].filter(Boolean).join(' / ');
  };
  for (const id of SELECTS.slice(1)) {
    const d = lists[id] && diff(lists[id], base);
    if (d) bad('언어 목록', `index.html #${id} 의 언어가 #my-lang 과 달라요(${d}) — 언어 선택 상자 5곳(${SELECTS.map(x => '#' + x).join(' ')})을 같이 고치세요`);
  }
  // 휴대폰 언어 감지 — 번체 중국어(zh-TW)는 지역 코드로 따로 고르므로 supported 목록에는 없다
  const i18n = fs.readFileSync(path.join(ROOT, 'i18n.js'), 'utf8');
  const sup = (i18n.match(/function detectBrowserLang[\s\S]*?const supported\s*=\s*\[([^\]]*)\]/) || [])[1];
  if (!sup) bad('언어 목록', 'i18n.js detectBrowserLang 의 supported 목록을 찾지 못했어요');
  else {
    const d = diff([...sup.matchAll(/'([^']+)'/g)].map(x => x[1]).concat('zh-TW'), base);
    if (d) bad('언어 목록', `i18n.js detectBrowserLang 의 supported 목록이 #my-lang 과 달라요(${d}) — 휴대폰 언어로 자동으로 고를 수 있게 같이 고치세요`);
  }
  // 한 화면으로 대화의 말하기 단추 글자 — 손님·가게가 각자 자기 언어로 읽는다. 빠지면 그 언어 손님에게 영어로 나온다
  const oneT = (fs.readFileSync(path.join(ROOT, 'js/one-screen.js'), 'utf8').match(/const ONE_T=(\{[\s\S]*?\n\});/) || [])[1];
  if (!oneT) bad('언어 목록', 'js/one-screen.js 의 ONE_T 를 찾지 못했어요');
  else {
    const T = new Function('return ' + oneT)();
    const d = diff(Object.keys(T), base);
    if (d) bad('언어 목록', `js/one-screen.js ONE_T 의 언어가 #my-lang 과 달라요(${d}) — 단추 글자 4개를 그 언어로 넣으세요`);
    for (const l in T) if (T[l].length !== 4 || T[l].some(x => !String(x || '').trim())) bad('언어 목록', `js/one-screen.js ONE_T.${l} 는 글자 4개가 모두 있어야 해요`);
  }
  // 마주보기 통역(talk/)은 앱 파일을 불러오지 않아 언어 목록(LANGS)과 문구(S)를 따로 갖고 있다. 빠지면 그 언어를 고를 수 없거나 손님에게 영어·빈칸으로 나온다
  const talk = fs.readFileSync(path.join(ROOT, 'talk/index.html'), 'utf8');
  const [TL, TS, TK] = ['LANGS', 'S', 'K'].map(name => {
    const head = `const ${name} = `, at = talk.indexOf(head);
    try { const n = acorn.parseExpressionAt(talk, at + head.length, { ecmaVersion: 'latest' }); if (at >= 0) return new Function('return ' + talk.slice(n.start, n.end))(); } catch (e) { /* 아래에서 알린다 */ }
    bad('언어 목록', `talk/index.html 의 ${name} 를 읽지 못했어요`); return null;
  });
  if (TL && TS && TK) {
    for (const [name, o] of [['LANGS', TL], ['S', TS]]) {
      const d = diff(Object.keys(o), base);
      if (d) bad('언어 목록', `talk/index.html ${name} 의 언어가 #my-lang 과 달라요(${d}) — 마주보기 통역에도 같이 넣으세요`);
    }
    for (const l in TS) {
      const miss = Object.keys(TK).filter(k => !String(TS[l][TK[k]] || '').trim());
      if (miss.length || TS[l].length !== Object.keys(TK).length) bad('언어 목록', `talk/index.html S.${l} 의 문구는 ${Object.keys(TK).length}개여야 해요(지금 ${TS[l].length}개${miss.length ? ', 빠진 것 ' + miss.join(',') : ''})`);
    }
  }
  // 소개 문구의 언어 개수. 10 이상인 숫자만 본다 — "영어·일본어 2개 언어", "7개 언어로 대화했어요" 같은 예시는 지원 언어 수가 아니다
  for (const f of ['index.html', 'home/index.html']) {
    const raw = f === 'index.html' ? html : fs.readFileSync(path.join(ROOT, f), 'utf8');
    // 태그를 뺀 글도 본다 — <b>23</b><span>개 언어</span> 처럼 숫자와 글자가 태그로 나뉜 곳(소개 홈페이지 '장점'의 큰 숫자). 줄 번호가 맞도록 한 줄 안의 태그만 뺀다
    for (const txt of [raw, raw.replace(/<[^>\n]*>/g, '')])
      for (const mm of txt.matchAll(/(\d+)\s*개\s*언어/g))
        if (+mm[1] >= 10 && +mm[1] !== base.length)
          bad('언어 목록', `${f}:${txt.slice(0, mm.index).split('\n').length} "${mm[0]}"라고 적혀 있는데 번역 언어는 ${base.length}개예요 — 숫자를 맞추세요`);
  }
}

// 13) 필수 라이브러리 (감사 ST-02) — 구글·cdnjs 서버가 막히거나 답이 없으면 앱이 아예 안 열려서 lib/ 에 넣어 두고 쓴다.
//     내용이 바뀌었는지(SHA256SUMS), 화면마다 Firebase 버전이 같은지, 그리고 바깥 서버의 파일을 기다리는 <script>·글꼴을 다시 넣지 않았는지 본다.
{
  const K = '필수 라이브러리';
  const sums = new Map(fs.readFileSync(path.join(ROOT, 'lib/SHA256SUMS'), 'utf8').trim().split('\n').map(l => l.split(/\s+/).reverse()));
  const files = fs.readdirSync(path.join(ROOT, 'lib'), { recursive: true }).map(f => String(f).split(path.sep).join('/')).filter(f => f.endsWith('.js'));
  for (const f of new Set([...files, ...sums.keys()])) {
    const at = path.join(ROOT, 'lib', f);
    if (!fs.existsSync(at)) bad(K, `lib/SHA256SUMS 에 있는 lib/${f} 파일이 없어요`);
    else if (crypto.createHash('sha256').update(fs.readFileSync(at)).digest('hex') !== sums.get(f)) bad(K, `lib/${f} 가 받은 그대로가 아니에요(SHA256SUMS 와 다름) — 고치지 말고 lib/README.md 대로 다시 받으세요`);
  }
  const versions = {};
  for (const page of ['index.html', 'class/teacher.html', 'class/student.html', 'talk/index.html', 'learn/index.html', 'sw.js', 'firebase-messaging-sw.js']) {
    const text = fs.readFileSync(path.join(ROOT, page), 'utf8');
    for (const mm of text.matchAll(/firebase(?:js\/|-)(\d+\.\d+\.\d+)\//g)) (versions[mm[1]] = versions[mm[1]] || new Set()).add(page);
    if (!page.endsWith('.html')) continue;
    for (const mm of text.matchAll(/<script\b([^>]*)\bsrc="([^"]+)"([^>]*)>/g)) {
      const src = mm[2].split('?')[0];
      if (/^https?:/.test(src)) { if (!/\basync\b/.test(mm[1] + mm[3])) bad(K, `${page} 가 바깥 서버의 ${src} 를 기다려요 — 그 서버가 멈추면 화면이 안 떠요. lib/ 에 넣거나(꼭 필요한 것) async 를 붙이세요`); }
      else if (/(^|\/)lib\//.test(src) && !fs.existsSync(path.join(ROOT, path.dirname(page), src))) bad(K, `${page} 가 불러오는 ${src} 파일이 없어요`);
    }
    for (const mm of text.matchAll(/<link\b[^>]*\bhref="https?:[^"]*"[^>]*>/g))
      if (/rel="stylesheet"/.test(mm[0]) && !/media="print"/.test(mm[0])) bad(K, `${page} 가 바깥 서버의 글꼴·디자인을 기다려요(${mm[0].slice(0, 90)}…) — media="print" onload="this.media='all'" 을 붙이세요`);
  }
  if (Object.keys(versions).length !== 1) bad(K, `Firebase 버전이 화면마다 달라요: ${Object.entries(versions).map(([v, p]) => v + ' (' + [...p].join(', ') + ')').join(' / ')}`);
}

// ── 만두 클래스 두 화면과 마주보기 통역이 불러오는 스크립트를 화면마다 문서 순서대로 (11·12 가 같이 쓴다, 감사 CQ-02·AR-01, B-12) ──
// 이 화면들은 앱(index.html)과 따로 열리고 서로 전역 이름을 나누지 않는다 → 앱과 섞지 않고 화면마다 따로 모은다.
// 라이브러리(lib/ 의 Firebase·QR, 바깥의 Sentry)는 파일 대신 12) 의 전역 이름으로 처리한다.
const CLASS_PAGES = ['class/teacher.html', 'class/student.html'];
const OWN_PAGES = [...CLASS_PAGES, 'talk/index.html'];
const classScripts = {};   // 화면 → [{name, code, lineOffset, src?}]
const classHtml = {};
for (const page of OWN_PAGES) {
  const text = classHtml[page] = fs.readFileSync(path.join(ROOT, page), 'utf8');
  const list = classScripts[page] = [];
  for (const mm of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    const src = (mm[1].match(/\bsrc="([^"]+)"/) || [])[1];
    if (src) {
      if (/^https?:/.test(src)) continue;
      const clean = path.posix.join(path.posix.dirname(page), src.split('?')[0]);
      if (clean.startsWith('lib/')) continue;   // 필수 라이브러리는 13) 이 본다
      if (!fs.existsSync(path.join(ROOT, clean))) { bad('파일', `${page} 가 불러오는 ${clean} 파일이 없어요`); continue; }
      if (!/\?v=\d+$/.test(src)) bad('버전', `${page} 가 불러오는 ${src} 에 ?v= 버전 표시가 없어요 — 파일을 고칠 때마다 1씩 올려야 휴대폰이 새 파일을 받아요`);
      list.push({ name: clean, code: fs.readFileSync(path.join(ROOT, clean), 'utf8'), lineOffset: 0, src });
    } else if (mm[2].trim()) {
      const lineOffset = text.slice(0, mm.index).split('\n').length - 1;
      list.push({ name: `${page}(${lineOffset + 1}줄 안쪽 스크립트)`, code: mm[2], lineOffset });
    }
  }
}
// class/ 의 .js 를 어느 화면도 불러오지 않으면(옮기다 빠뜨렸거나 안 쓰는 파일이 남음) 알린다 — report.js 는 마주보기 통역(talk/)도 쓴다
for (const f of fs.readdirSync(path.join(ROOT, 'class')).filter(f => f.endsWith('.js')))
  if (!CLASS_PAGES.some(page => classScripts[page].some(s => s.name === 'class/' + f))) bad('파일', `class/${f} 를 만두 클래스 화면이 불러오지 않아요`);

// 11) 만두 클래스 번역 언어 목록이 곳마다 같은지 (감사 CQ-01, B-11) — 기준은 학생 화면의 언어 목록(class/student.js LANGS, 국기·이름이 함께 있는 곳).
//     교수님 화면(class/teacher.js LANG_NAMES·LANG_KO·NOTR)이나 보안 규칙(match /languages/{lang} 의 목록)에서 하나라도 빠지면 그 언어 학생만 조용히 번역을 못 받거나
//     교수님 화면에 'km'처럼 코드가 보인다(실제로 규칙에 ne·km·my 가 빠져 있었다). 서버 목록(mandu-server class_translate.py CLASS_LANGS)은 서버 시험 test_class.py 가 본다.
//     '한국어(자막만)'(감사 B-10)은 번역 언어가 아니라 화면 전용이라 LANGS 밖에 있고, 비교하지 않는다.
//     학생 화면 문구 표 T 는 언어마다 T.en 과 같은 문구가 다 있어야 한다(없는 언어는 통째로 영어로 보이는 것이 정상).
{
  const K = '만두 클래스 언어';
  const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
  // `const 이름 = ...` 의 값(배열·객체)을 acorn 으로 읽는다 — 정규식으로 자르면 문구 속 쉼표·콜론에 속기 쉽다.
  // 그 화면이 불러오는 파일 중 이름이 있는 파일에서 찾는다(파일을 나누거나 옮겨도 따라간다). 찾은 파일 이름은 file 에
  const exprAt = (page, name) => {
    const head = `const ${name} = `, s = classScripts[page].find(x => x.code.includes(head));
    if (!s) { bad(K, `${page} 가 불러오는 파일에서 ${name} 를 찾지 못했어요`); return null; }
    try { return Object.assign(acorn.parseExpressionAt(s.code, s.code.indexOf(head) + head.length, { ecmaVersion: 'latest' }), { file: s.name }); }
    catch (e) { bad(K, `${s.name} 의 ${name} 를 읽지 못했어요: ${e.message}`); return null; }
  };
  const ST = 'class/student.html', TE = 'class/teacher.html';
  const str = n => (n && n.type === 'Literal' && typeof n.value === 'string') ? n.value : null;
  const obj = n => (n && n.type === 'ObjectExpression')
    ? Object.fromEntries(n.properties.map(p => [p.key.type === 'Identifier' ? p.key.name : p.key.value, p.value])) : null;
  const diff = (list, base) => {
    const miss = base.filter(x => !list.includes(x)), extra = list.filter(x => !base.includes(x));
    return [miss.length ? '빠진 언어 ' + miss.join(',') : '', extra.length ? '더 있는 언어 ' + extra.join(',') : ''].filter(Boolean).join(' / ');
  };
  const langsNode = exprAt(ST, 'LANGS');
  const SL = langsNode ? langsNode.file + ' LANGS' : 'LANGS';   // 기준 목록이 있는 곳(학생 화면)
  const base = langsNode && langsNode.type === 'ArrayExpression' ? langsNode.elements.map(e => str(e && e.elements && e.elements[0])) : [];
  if (!base.length || base.includes(null)) bad(K, `${SL} 를 [코드, 국기, 이름] 목록으로 읽지 못했어요`);
  else {
    if (new Set(base).size !== base.length) bad(K, `${SL} 에 같은 언어가 두 번 있어요`);
    // 교수님 화면: 언어 이름(학생 수·자막 표시)·한국어 이름(내려받기 버튼·파일 이름)
    for (const name of ['LANG_NAMES', 'LANG_KO']) {
      const node = exprAt(TE, name), o = obj(node), at = node ? node.file : TE;
      if (!o) { bad(K, `${at} ${name} 를 객체로 읽지 못했어요`); continue; }
      const d = diff(Object.keys(o), base);
      if (d) bad(K, `${at} ${name} 의 언어가 학생 화면(${SL})과 달라요(${d}) — 교수님 화면에 그 언어가 안 보이거나 코드로 보여요`);
      for (const [k, v] of Object.entries(o)) if (!str(v)) bad(K, `${at} ${name}.${k} 가 글자가 아니에요`);
    }
    // 보안 규칙: 학생이 접속 언어를 등록할 수 있는 목록 — 빠지면 등록이 막혀 서버가 그 언어로 번역하지 않는다
    const rm = rules.match(/match \/languages\/\{lang\}[\s\S]*?lang in \[([^\]]*)\]/);
    if (!rm) bad(K, 'firestore.rules 에서 만두 클래스 언어 목록(match /languages/{lang} … lang in [...])을 찾지 못했어요');
    else {
      const d = diff([...rm[1].matchAll(/'([^']+)'/g)].map(x => x[1]), base);
      if (d) bad(K, `firestore.rules 의 만두 클래스 언어 목록이 학생 화면(${SL})과 달라요(${d}) — 빠진 언어 학생은 등록이 막혀 번역을 못 받아요`);
    }
    // 학생 화면 문구 표 T: 언어마다 T.en 과 같은 문구가 다 있는지, 목록에 없는 언어가 없는지
    const tNode = exprAt(ST, 'T'), T = obj(tNode), TF = tNode ? tNode.file : ST;
    const en = T && obj(T.en);
    if (!en) bad(K, `${TF} 문구 표 T 에서 en 을 읽지 못했어요`);
    else {
      const keys = Object.keys(en);
      for (const [l, node] of Object.entries(T)) {
        if (l !== 'ko' && !base.includes(l)) bad(K, `${TF} 문구 표 T 에 학생 화면 목록에 없는 언어 ${l} 가 있어요`);
        const o = obj(node);
        if (!o) { bad(K, `${TF} 문구 표 T.${l} 를 읽지 못했어요`); continue; }
        const miss = keys.filter(k => !str(o[k])), extra = Object.keys(o).filter(k => !keys.includes(k));
        if (miss.length) bad(K, `${TF} 문구 표 T.${l} 에 빠진 문구가 있어요(${miss.join(',')}) — 그 칸만 영어로 보여요`);
        if (extra.length) bad(K, `${TF} 문구 표 T.${l} 에 T.en 에 없는 문구가 있어요(${extra.join(',')})`);
      }
      // 교수님 화면 NOTR(번역 없는 문장 표시) = 학생 화면 T.<언어>.notr — 교수님이 내려받은 언어별 파일과 학생이 저장한 파일이 같아야 한다(감사 B-9)
      const nNode = exprAt(TE, 'NOTR'), notr = obj(nNode), NF = nNode ? nNode.file : TE;
      if (!notr) bad(K, `${NF} NOTR 를 객체로 읽지 못했어요`);
      else {
        const want = Object.keys(T).filter(l => l !== 'ko');
        const d = diff(Object.keys(notr), want);
        if (d) bad(K, `${NF} NOTR 의 언어가 학생 화면 문구 표 T 와 달라요(${d})`);
        for (const l of want) {
          const a = str(notr[l]), b = str(obj(T[l]) && obj(T[l]).notr);
          if (a !== null && b !== null && a !== b) bad(K, `${NF} NOTR.${l} "${a}" 가 학생 화면 T.${l}.notr "${b}" 와 달라요 — 교수님이 내려받은 파일과 학생이 저장한 파일이 달라져요`);
        }
      }
      // 끝난 수업 다시 보기 안내(T.<언어>.replay, 감사 B-17)에는 날짜 자리 {d} 가 있어야 한다 — 없으면 '언제까지'가 빠진다
      for (const [l, node] of Object.entries(T)) {
        const r = str(obj(node) && obj(node).replay);
        if (r !== null && !r.includes('{d}')) bad(K, `${TF} 문구 표 T.${l}.replay 에 날짜 자리 {d} 가 없어요 — 학생이 언제까지 볼 수 있는지 안 보여요`);
      }
    }
  }
  // 끝난 수업 다시 보기 기간 (감사 UX-01, B-17): 화면(class/common.js REVIEW_DAYS)과 보안 규칙(classReplay 의 duration.value(N, 'd'))이 같아야 한다 —
  // 다르면 학생 화면은 '○일까지 다시 볼 수 있어요'라는데 규칙이 막거나, 교수님 화면의 날짜가 틀린다. 자막은 7일 뒤 지워지므로 그보다 짧아야 한다
  {
    const K2 = '만두 클래스 다시 보기';
    for (const page of [ST, TE]) {
      const rd = exprAt(page, 'REVIEW_DAYS');
      const days = rd && rd.type === 'Literal' && typeof rd.value === 'number' ? rd.value : null;
      const rr = rules.match(/function classReplay\(code\)[\s\S]*?duration\.value\((\d+), 'd'\)/);
      if (days === null) bad(K2, `${page} 가 불러오는 파일의 REVIEW_DAYS 를 숫자로 읽지 못했어요`);
      else if (!rr) bad(K2, "firestore.rules 에서 끝난 수업 다시 보기(function classReplay … duration.value(N, 'd'))를 찾지 못했어요");
      else if (Number(rr[1]) !== days) bad(K2, `다시 보기 기간이 화면(${rd.file} REVIEW_DAYS = ${days}일)과 보안 규칙(classReplay ${rr[1]}일)에서 달라요`);
      else if (!(days > 0 && days < 7)) bad(K2, `다시 보기 기간(${days}일)은 자막 보관 7일보다 짧아야 해요`);
    }
  }
  // 진행 중인 수업의 기준 시간 (감사 UX-05 ③, B-20): 화면(class/common.js OPEN_HOURS — 학기 과목 QR로 들어온 학생이 '이번 회차'로 옮겨 갈지,
  // 교수님이 새 회차 전에 지난 회차를 끝낼지 정한다)과 보안 규칙(classOpen 의 duration.value(N, 'h'))이 같아야 한다 —
  // 다르면 학생 화면이 자막을 읽지 못할 회차로 옮겨 가거나, 읽을 수 있는 회차를 두고 '진행 중인 수업이 없어요'라고 한다
  {
    const K3 = '만두 클래스 진행 중 기준';
    const ro = rules.match(/function classOpen\(code\)[\s\S]*?duration\.value\((\d+), 'h'\)/);
    for (const page of [ST, TE]) {
      const oh = exprAt(page, 'OPEN_HOURS');
      const hours = oh && oh.type === 'Literal' && typeof oh.value === 'number' ? oh.value : null;
      if (hours === null) bad(K3, `${page} 가 불러오는 파일의 OPEN_HOURS 를 숫자로 읽지 못했어요`);
      else if (!ro) bad(K3, "firestore.rules 에서 진행 중인 수업(function classOpen … duration.value(N, 'h'))을 찾지 못했어요");
      else if (Number(ro[1]) !== hours) bad(K3, `진행 중 기준이 화면(${oh.file} OPEN_HOURS = ${hours}시간)과 보안 규칙(classOpen ${ro[1]}시간)에서 달라요`);
    }
  }
}

// 12) 만두 클래스 두 화면과 마주보기 통역의 스크립트 (감사 CQ-02·AR-01, B-12) — 앱과 같은 기준으로 문법, 없는 함수·변수, innerHTML.
//     화면마다 불러오는 순서대로 이어 붙여 본다: 화면 파일이 common.js 의 이름($·show 등)을 쓰는 것은 괜찮고, 다른 화면에만 있는
//     함수를 쓰면 '없는 이름'이 된다. 같은 이름을 두 파일에서 만들면(예: common.js 와 student.js 에 모두 const $) 브라우저는
//     뒤 파일 전체를 실행하지 않는다 → 그 화면이 멈추므로 같이 잡는다.
{
  // 사람이 쓴 값: 수업 이름·자막(한국어·번역·말하는 중 글)·교수님 계정 이름·입력창 값·통역에서 말한 글. 화면에 넣을 때는 textContent 로
  const FIELDS = /\.(title|ko|tr|text|displayName|ownerName|value)\b/;
  const NAMES = 'title|classTitle|text|liveText|lastLiveShown|interim|showT|out|big|small|finalText|lastSeen';
  const VARS = new RegExp(`\\$\\{[^}]*\\b(${NAMES})\\b[^}]*\\}|(?:\\+|HTML\\s*=)\\s*(${NAMES})\\b|\\b(${NAMES})\\s*\\+`);
  for (const page of OWN_PAGES) {
    const list = classScripts[page];
    let parsed = true;
    for (const s of list) {
      try { acorn.parse(s.code, { ecmaVersion: 'latest', sourceType: 'script' }); }
      catch (e) { parsed = false; bad('문법', `${s.name} ${e.loc ? e.loc.line + s.lineOffset + '줄' : ''}: ${e.message}`); }
    }
    if (!parsed) continue;
    // 바깥 라이브러리 이름은 그 화면이 실제로 불러올 때만 허용. classReport 는 report.js·common.js 가 window 에 붙인다
    const pageHtml = classHtml[page];
    const libs = { classReport: 'readonly' };
    if (/firebase-app-compat\.js/.test(pageHtml)) libs.firebase = 'readonly';
    if (/lib\/qrcode-[\d.]+min\.js/.test(pageHtml)) libs.QRCode = 'readonly';
    let joined = '';
    const map = [];   // map[이어붙인 줄] = [스크립트 순번, 원래 줄]
    list.forEach((s, i) => { s.code.split('\n').forEach((_, k) => map.push([i, k + 1])); joined += s.code + '\n'; });
    const linter = new Linter({ configType: 'flat' });
    for (const r of linter.verify(joined, [{ languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals: { ...globals.browser, ...libs } }, rules: { 'no-undef': 'error' } }])) {
      const [i, line] = map[r.line - 1] || [0, r.line];
      const where = `${list[i].name} ${line + list[i].lineOffset}줄`;
      if (r.fatal) bad('문법', `${page}: ${where} — ${r.message.replace(/^Parsing error: /, '')} → 이 파일 코드 전체가 돌지 않아요(앞 파일, 특히 common.js 에 같은 이름이 있는지 보세요)`);
      else bad('없는 이름', `${where}: ${r.message} (${page} 가 불러오는 파일 어디에도 없어요)`);
    }
    for (const s of list) {
      s.code.split('\n').forEach((ln, k) => {
        if (!/(innerHTML|outerHTML)\s*\+?=|insertAdjacentHTML\(/.test(ln)) return;
        // 조건으로만 쓴 경우(d.title ? … , x.text === … , .length)는 화면에 들어가지 않으므로 뺀다
        const line = stripEsc(ln).replace(new RegExp(FIELDS.source + '(\\s*(\\?(?!\\.)|&&|===?|!==?)|\\.length)', 'g'), '');
        const hit = line.match(FIELDS) || line.match(VARS);
        if (hit) bad('XSS', `${s.name}:${s.lineOffset + k + 1} 사람이 쓴 값(${hit.slice(1).find(Boolean)})을 innerHTML 로 넣어요 — textContent 를 쓰세요(수업 이름·자막·말한 글에 <img onerror=…> 를 넣으면 다른 사람 화면에서 코드가 돈다)`);
      });
    }
  }
}

// 14) 첫 화면들의 단추는 진짜 단추여야 한다 (감사 UX-01) — <span onclick>·<div onclick> 은 키보드(Tab)로 갈 수 없고, 화면 읽어 주기도 단추인 줄 모른다.
//     글자처럼 보이는 단추는 <button type="button" class="txt-btn"> 을 쓴다(style.css — 누르는 자리 44px).
{
  const from = html.indexOf('<div id="lang-screen"'), to = html.indexOf('<div id="main-screen"');
  if (from < 0 || to < from) bad('첫 화면 단추', 'index.html 에서 첫 화면들(lang-screen ~ main-screen 앞)을 찾지 못했어요 — check.mjs 14)를 새 구조에 맞게 고치세요');
  for (const t of html.slice(from, to).matchAll(/<([a-z]+)\b([^>]*)>/g)) {
    const what = `<${t[1]}${t[2].replace(/\s+/g, ' ').slice(0, 70)}…>`;
    if (/\bonclick=/.test(t[2]) && !(t[1] === 'button' || (t[1] === 'a' && /\bhref="(?!javascript:|#")/.test(t[2])))) bad('첫 화면 단추', `${what} — 키보드로 누를 수 없어요. <button type="button" class="txt-btn"> 으로 바꾸세요`);
    if (/^(button|a|input|select)$/.test(t[1]) && /\btabindex="-1"/.test(t[2])) bad('첫 화면 단추', `${what} — tabindex="-1" 이라 키보드로 갈 수 없어요`);
  }
}

// 15) 검색·AI 노출 (SEO·GEO) — 소개 홈페이지의 검색용 요약(JSON-LD)은 화면에 보이는 글과 같아야 한다(다르면 검색엔진이 믿지 않고, AI가 옛 요금을 답한다).
{
  const K = '검색 노출', SITE = 'https://mandu.bizmy.net/';
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const text = s => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const home = read('home/index.html');
  let graph = [];
  try { graph = JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph']; }
  catch (e) { bad(K, `home/index.html 의 검색용 요약(JSON-LD)을 읽을 수 없어요: ${e.message}`); }
  const shown = [...home.matchAll(/<details[^>]*>\s*<summary>([\s\S]*?)<\/summary>\s*<div class="ans">([\s\S]*?)<\/div>/g)].map(m => [text(m[1]), text(m[2])]);
  const told = (graph.find(x => x['@type'] === 'FAQPage')?.mainEntity || []).map(x => [x.name, x.acceptedAnswer.text]);
  if (!shown.length) bad(K, 'home/index.html 에서 자주 묻는 질문을 찾지 못했어요');
  for (let i = 0; i < Math.max(shown.length, told.length); i++)
    if (String(shown[i]) !== String(told[i])) bad(K, `home/index.html 자주 묻는 질문 ${i + 1}번("${(shown[i] || told[i])[0]}")이 위쪽 검색용 요약(JSON-LD FAQPage)과 달라요 — 똑같이 고치세요`);
  const pricing = text(read('pricing.html')), price = shown.find(x => x[0].startsWith('요금은'))?.[1] || '';
  for (const o of graph.find(x => x['@type'] === 'WebApplication')?.offers || []) {
    const won = o.price === '0' ? '무료' : `${Number(o.price).toLocaleString('en-US')}원 / 월`, chars = (o.description.match(/[\d,]+자/) || [])[0];
    if (!pricing.includes(`${o.name}${won}${chars}`)) bad(K, `home/index.html 검색용 요약의 ${o.name} 요금(${won}, ${chars})이 pricing.html 과 달라요`);
    if (!price.includes(chars) || (o.price !== '0' && !price.includes(won.replace(' / 월', '')))) bad(K, `home/index.html '요금은 얼마인가요?' 답의 ${o.name} 요금이 검색용 요약과 달라요`);
  }
  // 업데이트 소식: 홈페이지의 4개 = 전체 소식(home/updates/) 맨 위 4개, 날짜는 최신부터, 주소(id)는 겹치지 않게
  const ups = (src, link) => [...src.matchAll(/<li class="up"([^>]*)>([\s\S]*?)<\/li>/g)].map(m => ({
    id: (link ? m[2].match(/href="updates\/#([^"]+)"/) : m[1].match(/\bid="([^"]+)"/))?.[1], date: m[2].match(/<time datetime="(\d{4}-\d\d-\d\d)"/)?.[1],
    tag: text(m[2].match(/<span class="up-tag[^>]*>([\s\S]*?)<\/span>/)?.[1] || ''), title: text(m[2].match(/<h3>([\s\S]*?)<\/h3>/)?.[1] || ''), body: text(m[2].match(/<p class="up-tx">([\s\S]*?)<\/p>/)?.[1] || '') }));
  const few = ups(home, true), all = ups(read('home/updates/index.html'), false);
  if (few.length !== 4) bad(K, `home/index.html '업데이트 소식'은 4개여야 해요(지금 ${few.length}개)`);
  few.forEach((u, i) => { if (JSON.stringify(u) !== JSON.stringify(all[i])) bad(K, `home/index.html 업데이트 소식 ${i + 1}번("${u.title}")이 home/updates/index.html 의 ${i + 1}번("${all[i]?.title}")과 달라요 — 똑같이 고치세요`); });
  all.forEach((u, i) => {
    if (!u.id || !u.date || !u.tag || !u.title || !u.body) bad(K, `home/updates/index.html ${i + 1}번 소식("${u.title}")에 빠진 칸이 있어요`);
    if (i && u.date > all[i - 1].date) bad(K, `home/updates/index.html "${u.title}"(${u.date})이 더 오래된 소식 아래에 있어요 — 최신 소식을 위로`);
    if (all.findIndex(x => x.id === u.id) !== i) bad(K, `home/updates/index.html 의 id="${u.id}"가 두 번 쓰였어요`);
  });
  if (!read('robots.txt').includes(`Sitemap: ${SITE}sitemap.xml`)) bad(K, 'robots.txt 에 사이트맵 주소가 없어요');
  for (const m of read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)) {
    const p = m[1].replace(SITE, ''), f = p === '' || p.endsWith('/') ? p + 'index.html' : p;
    if (!fs.existsSync(path.join(ROOT, f))) { bad(K, `sitemap.xml 의 ${m[1]} 페이지가 없어요`); continue; }
    const page = read(f);
    if (/<meta name="robots" content="noindex/.test(page)) bad(K, `sitemap.xml 에 있는 ${f} 가 noindex(검색 제외)예요`);
    if (!page.includes(`<link rel="canonical" href="${m[1]}"`)) bad(K, `${f} 의 대표 주소(canonical)가 sitemap.xml 의 ${m[1]} 과 달라요`);
  }
}

// 15) 잠든 서버를 깨우는 시간 (감사 ST-02) — 메신저·마주보기 통역·만두 클래스는 서로 파일을 불러오지 않아 같은 값을 따로 적어 둔다.
// 한 곳만 바뀌면 그 화면만 자는 서버를 몰아서 부르거나(더 거절당한다) 너무 일찍 포기한다
{
  const val = (f, name) => {
    const x = (fs.readFileSync(path.join(ROOT, f), 'utf8').match(new RegExp(`\\b${name}\\s*=\\s*(\\[[^\\]]*\\]|[\\d.e* ]+)`)) || [])[1];
    return !x ? '못 찾음' : x[0] === '[' ? JSON.parse(x).join() : String(x.split('*').reduce((a, b) => a * Number(b), 1));
  };
  for (const [what, ...at] of [
    ['다시 깨우는 간격', ['js/server-wake.js', 'WAKE_WAITS'], ['talk/index.html', 'WAKE_WAITS'], ['class/common.js', 'WAKE_WAITS']],
    ['잠들었을 수 있다고 보는 시간', ['js/server-wake.js', 'SERVER_NAP_MS'], ['talk/index.html', 'NAP_MS'], ['class/common.js', 'NAP_MS']],
    ['켜 둔 화면이 서버를 부르는 간격', ['talk/index.html', 'KEEP_MS'], ['class/teacher-send.js', 'KEEP_MS']],
    ['만지지 않아도 깨워 두는 시간', ['talk/index.html', 'LEFT_ON_MS'], ['class/teacher-send.js', 'LEFT_ON_MS']],
    ['깨어나는 서버를 기다리는 시간', ['js/send-translate.js', 'TR_WAKE_MS'], ['talk/index.html', 'GIVE_UP_MS'], ['class/teacher.js', 'CREATE_WAIT']],
  ]) {
    const got = at.map(([f, name]) => [f, val(f, name)]);
    if (got.some(x => x[1] === '못 찾음' || x[1] !== got[0][1])) bad('잠든 서버', `${what}이 화면마다 달라요: ${got.map(x => x.join(' ')).join(' · ')}`);
  }
  // 한도는 깨우는 데 가장 오래 걸릴 때(쉬는 시간을 다 쓰고, 마지막 요청이 75초까지 기다릴 때)보다 길어야 한다 — 짧으면 서버가 막 깨어나는데 먼저 포기한다
  const longest = val('js/server-wake.js', 'WAKE_WAITS').split(',').reduce((a, b) => a + Number(b), 75000), limit = Number(val('js/send-translate.js', 'TR_WAKE_MS'));
  if (!(limit > longest)) bad('잠든 서버', `깨어나는 서버를 기다리는 한도(${limit / 1000}초)가 깨우는 데 걸릴 수 있는 시간(${longest / 1000}초)보다 짧아요`);
}

finish();
function finish() {
  const uniq = [...new Set(problems)];
  const ownN = OWN_PAGES.reduce((n, p) => n + classScripts[p].length, 0);
  console.log(`검사한 스크립트 ${scripts.length}개 (${loaded.length}개 파일) · 전역 이름 ${topNames.size}개 · 따로 여는 화면(만두 클래스·마주보기 통역) ${OWN_PAGES.length}개(스크립트 ${ownN}개)`);
  if (!uniq.length) { console.log('✅ 정적 검사 통과'); process.exit(0); }
  console.log(`❌ 문제 ${uniq.length}건`);
  uniq.forEach(p => console.log(' - ' + p));
  process.exit(1);
}
