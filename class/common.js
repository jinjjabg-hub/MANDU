// 만두 클래스 두 화면(교수님 class/teacher.html · 학생 class/student.html)이 같이 쓰는 것 (감사 AR-01, B-12)
// 각 화면은 report.js(오류 알림) → Firebase SDK → 이 파일 → 화면 파일(teacher.js · student.js) 순서로 불러온다.
// 모듈이 아닌 일반 <script> 라서 여기서 만든 이름을 화면 파일이 그대로 쓴다. 화면 파일에서 같은 이름을 또 만들면
// 그 화면 코드 전체가 돌지 않으므로 tests/frontend/check.mjs 가 막는다. 이 파일을 고치면 두 html 의 common.js?v= 를 1 올린다.

if (!window.classReport) window.classReport = () => {};   // report.js 를 못 불러와도 화면은 그대로 돈다

// Firebase 웹 설정 — 비밀 키가 아니다(메신저 js/core.js 와 같은 공개 값, 읽고 쓰는 권한은 firestore.rules 가 지킨다).
// 교수님 화면은 메신저와 로그인을 같이 쓰려고 기본 앱으로, 학생 화면은 익명 로그인이 메신저에 섞이지 않게 이름 붙은 앱('mandu-class')으로 연다.
const CLASS_FIREBASE = {
  apiKey:"AIzaSyAmebb0FQ4MxywQlMGgm8zrL2Ta97eskbo",
  authDomain:"mandutok.firebaseapp.com",
  projectId:"mandutok",
  storageBucket:"mandutok.firebasestorage.app",
  messagingSenderId:"1035686595939",
  appId:"1:1035686595939:web:bea62dd7797325cff41756"
};
const FV = firebase.firestore.FieldValue;

const $ = id => document.getElementById(id);
const show = (id, on) => $(id).classList.toggle('hidden', !on);

// ── 잠든 서버 깨우기 ──
// 왜: 무료 서버(Render)는 15분 동안 아무도 쓰지 않으면 잠들고, 깨어나는 데 보통 49초·길면 63초가 걸린다. 깨우는 요청을 바로 거절할 때도 있다(429).
//     예전엔 한 번만 깨워 봐서, 거절당하면 [수업 만들기]가 바로 실패하며 '인터넷 연결을 확인하고…'라고 잘못 알려 줬고, 자는 동안 말한 문장은
//     끝까지 번역되지 않았다.
// 메신저(js/server-wake.js)·마주보기 통역(talk/index.html)과 같은 방식·같은 시간이다. 이 화면들은 앱 파일을 불러오지 않아 따로 둔다 — 시간을 바꿀 때는 세 곳을 함께.
// 자는 동안 서버를 부르는 것은 이것 하나뿐이다(몰리면 더 거절할 수 있다) → 서버에 보낼 일은 serverReady() 가 'ok' 일 때 보낸다.
const SERVER = 'https://mandu-server.onrender.com';
const NAP_MS = 10 * 60e3;                               // 서버가 답한 지 이만큼 지났으면 잠들었을 수 있다(실제로는 15분)
const WAKE_WAITS = [4000, 8000, 15000, 30000, 30000];   // 못 깨웠으면 이만큼 쉬고 다시(모두 약 1분 30초)
let okAt = 0;                                           // 서버가 마지막으로 답한 때 — 답이 없었으면 0 으로 돌려 다음에 보내기 전에 깨어 있는지부터 본다
let waking = null, wakeFrom = 0, wakeEnd = '';          // 깨우는 중이면 그 일 · 깨우기 시작한 때 · 지난번 결과
/** @type {(ev: string) => void} */
let wakeCount = () => {};                               // 거절당함(wake_refused)·끝내 못 깨움(wake_fail)을 세는 일 — 교수님 화면이 넣는다
const sleep = ms => new Promise(r => setTimeout(r, ms));
const mayNap = () => Date.now() - okAt > NAP_MS;
function serverAnswered() { okAt = Date.now(); }
// 서버를 한 번 부른다 → 답이 오면 true. 거절한 답은 브라우저가 내용을 보여 주지 않아 인터넷이 끊긴 것과 똑같이 '실패'로 보인다
// → 'no-cors'(내용은 못 읽고 답이 왔는지만 앎)로도 불러 본다. 답이 오면 인터넷은 되고 서버가 거절한 것이다
/** @param {RequestMode} mode */
function pingServer(mode) {
  const c = new AbortController(), tm = setTimeout(() => c.abort(), 75000);   // 깨어나는 데 걸리는 시간보다 길게
  return fetch(SERVER + '/api/ping', {mode, cache: 'no-store', signal: c.signal})
    .then(r => r.ok || mode === 'no-cors').catch(() => false).finally(() => clearTimeout(tm));
}
// 깨어날 때까지 몇 번 더 깨운다 → 'ok' 깨어남 · 'asleep' 끝내 안 깨어남 · 'offline' 인터넷이 끊김. 이미 깨우는 중이면 그 결과를 같이 기다린다
function wakeServer() {
  if (!waking) {
    wakeFrom = Date.now();
    waking = wakeLoop().then(r => { waking = null; wakeEnd = r; return r; });
  }
  return waking;
}
async function wakeLoop() {
  for (let i = 0; ; i++) {
    if (await pingServer('cors')) { serverAnswered(); return 'ok'; }
    if (navigator.onLine === false) return 'offline';
    if (i === 1) { if (!await pingServer('no-cors')) return 'offline'; wakeCount('wake_refused'); }
    if (i === WAKE_WAITS.length) { wakeCount('wake_fail'); return 'asleep'; }
    await sleep(WAKE_WAITS[i]);
    if (!mayNap()) return 'ok';   // 쉬는 사이 다른 요청에 답이 왔다
  }
}
// 서버에 보내기 전에: 깨어 있으면 바로 'ok', 잠들었을 수 있으면 깨운 결과
const serverReady = () => mayNap() ? wakeServer() : Promise.resolve('ok');

// 날짜·시각 글자 (자막 파일 이름·줄 앞 시각)
const pad2 = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const hms = d => pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());

// 끝난 수업 다시 보기 기간 (감사 UX-01, B-17): 수업이 끝난 뒤 이 날수 동안은 학생이 자막을 다시 불러와 볼 수 있다(교수님이 끄면 안 됨).
// 보안 규칙 firestore.rules classReplay 의 duration.value(3, 'd') 와 같게, 자막 보관(7일)보다 짧게.
// 바꾸면 privacy.html 4-1(한국어·영어)과 교수님 화면 안내 글(teacher.html '끝난 뒤 학생 다시 보기')도 함께 고친다.
const REVIEW_DAYS = 3;

// 진행 중인 수업 (감사 UX-05 ③, B-20 — 학기 과목의 '이번 회차' 찾기): 시작 전·송출 중·일시정지이고 이 시간 안에 상태를 바꾼 수업.
// 보안 규칙 firestore.rules classOpen 의 duration.value(12, 'h') 와 같게(자동 검사가 본다) — 학생이 그 회차 자막을 읽을 수 있는 동안과 같아야
// 학생 화면이 읽지 못할 회차로 옮겨 가거나, 읽을 수 있는 회차를 두고 '진행 중인 수업이 없어요'라고 하지 않는다. 시계는 이 기기 것.
const OPEN_HOURS = 12;
function classOpenNow(d) {
  const u = d && d.updatedAt && typeof d.updatedAt.toMillis === 'function' ? d.updatedAt.toMillis() : 0;
  return !!d && ['ready', 'live', 'paused'].includes(d.status) && u > Date.now() - OPEN_HOURS * 3600e3;
}
