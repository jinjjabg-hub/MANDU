// 만두 클래스 — 교수님 화면(class/teacher.html)의 코드. 같이 쓰는 것($·show·Firebase 설정·날짜 글자)은 common.js 에 있고 먼저 불러온다.
// 고치면 teacher.html 의 teacher.js?v= 를 1 올린다. 화면에 보이는 글은 한국어만 쓴다(교수님용).

// ── 설정 ─────────────────────────────────────────────
const SERVER = 'https://mandu-server.onrender.com';
// 같은 프로젝트·같은 기본 앱 → mandu.bizmy.net 에서 만두 메신저에 로그인돼 있으면 여기서도 그대로 로그인
firebase.initializeApp(CLASS_FIREBASE);   // 설정 값은 common.js
const auth = firebase.auth();
const db = firebase.firestore();
const LANG_NAMES = {en:'English',ja:'日本語',zh:'中文',es:'Español',fr:'Français',de:'Deutsch',vi:'Tiếng Việt',th:'ภาษาไทย',mn:'Монгол',hi:'हिन्दी',pt:'Português',ar:'العربية',id:'Indonesia',it:'Italiano',da:'Dansk',ru:'Русский',uz:'Oʻzbekcha',si:'සිංහල',ta:'தமிழ்',ne:'नेपाली',km:'ខ្មែរ',my:'မြန်မာ'};
const SHORT_MIN = 5;        // 5자 미만 조각은 다음 조각과 합친다
const SHORT_WAIT = 1500;    // 1.5초 안에 다음 조각이 없으면 그냥 보낸다
const LIVE_EVERY = 1000;    // 말하는 중 자막 전송 간격 (1초 — Firestore 문서당 권장 쓰기 속도 이내, 읽기 비용 절반)
const FORCE_SPLIT = 220;    // 쉬지 않고 이만큼 말하면 강제로 문장을 끊는다 (학생 자막이 너무 늦지 않게)

// $(id)·show(id, 보이기)는 common.js
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ── 브라우저 확인 ───────────────────────────────────────
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const UA = navigator.userAgent;
const isIOS = /iPad|iPhone|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isChrome = /Chrome\//.test(UA) && !/Edg\/|OPR\/|SamsungBrowser|Whale/.test(UA) && !isIOS;
let speechBlocked = false;
if (!SR || isIOS) {
  speechBlocked = true;
  $('browserWarn').innerHTML = '⚠ <b>교수님 화면은 Chrome에서 열어주세요.</b><br>이 브라우저(특히 아이폰·아이패드)는 연속 음성 인식을 지원하지 않습니다. 노트북 Chrome을 권장합니다.';
  show('browserWarn', true);
} else if (!isChrome) {
  $('browserWarn').innerHTML = '⚠ 교수님 화면은 <b>Chrome</b>에서 가장 안정적입니다. 지금 브라우저에서는 음성 인식이 끊길 수 있어요.';
  show('browserWarn', true);
}

// 서버 깨우기 (Render 무료 서버는 15분 동안 요청이 없으면 잠들어 첫 응답이 30초 이상 걸릴 수 있다)
// 페이지를 열 때, [시작]을 누를 때, 수업 화면이 열려 있는 동안 10분마다 깨운다 (감사 ST-02) — 쉬는 시간 뒤 첫 문장이 늦지 않게.
// 저장소의 5분마다 깨우기(.github/workflows/keep-server-awake.yml)는 GitHub가 예약 작업을 미뤄 실제로는 하루 몇 번만 돈다
// (2026-11-29~12-07 8일 동안 18번) → 수업 화면이 직접 깨운다. 탭을 밤새 열어 두어도 계속 깨우지 않도록 페이지를 연 뒤 12시간까지만.
const OPENED_AT = Date.now();
function wakeServer() { fetch(SERVER + '/api/ping', {cache:'no-store'}).catch(()=>{}); }
wakeServer();
setInterval(() => { if (classRef && mode !== 'ended' && Date.now() - OPENED_AT < 12 * 3600e3) wakeServer(); }, 10 * 60e3);

// ── 로그인 ─────────────────────────────────────────────
let me = null;
auth.onAuthStateChanged(u => {
  me = (u && !u.isAnonymous) ? u : null;
  $('who').textContent = me ? (me.displayName || me.email || '') : '';
  show('btnLogout', !!me);
  teachOk = null; notTeacherShown = false; show('teachWarn', false);   // 계정이 바뀌면 처음부터 다시 묻는다
  if (!me) { showView('vLogin'); return; }
  checkTeacher();
  if (!classCode) goHome();
});
// 로그인 오류를 쉬운 한국어로 (감사 UX-06) — 예전에는 'auth/invalid-credential' 같은 영문 코드만 보였다.
// 문구는 메신저 로그인(js/account.js)과 같게. 교수님이 로그인 창을 닫은 것은 오류가 아니라 아무것도 띄우지 않는다.
// 여기 없는 코드는 오류 알림으로 보내고(어떤 오류가 실제로 나는지 보려고), 화면에는 코드를 함께 보인다.
const LOGIN_WRONG = '이메일 또는 비밀번호가 틀렸어요. Google로 가입하셨다면 [Google로 로그인]을 눌러 주세요.';
const LOGIN_WHY = {
  'auth/invalid-credential': LOGIN_WRONG, 'auth/invalid-login-credentials': LOGIN_WRONG,
  'auth/wrong-password': LOGIN_WRONG, 'auth/user-not-found': LOGIN_WRONG,
  'auth/invalid-email': '이메일 형식이 올바르지 않아요. 다시 확인해 주세요.',
  'auth/missing-password': '비밀번호를 넣어 주세요.',
  'auth/too-many-requests': '여러 번 틀려서 잠시 막혔어요. 잠시 후 다시 시도해 주세요.',
  'auth/network-request-failed': '인터넷 연결을 확인하고 다시 시도해 주세요.',
  'auth/popup-blocked': '로그인 창이 막혔어요. 주소창 오른쪽에서 팝업 차단을 풀고 다시 눌러 주세요.',
  'auth/user-disabled': '사용이 중지된 계정이에요. 운영자에게 문의해 주세요.'
};
function loginFail(e) {
  const code = (e && e.code) || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' || code === 'auth/user-cancelled') return;
  if (!LOGIN_WHY[code]) classReport('로그인', code || e);
  $('loginErr').textContent = LOGIN_WHY[code] || '로그인하지 못했어요. 잠시 후 다시 시도해 주세요. (' + (code || (e && e.message) || '?') + ')';
}
$('btnGoogle').onclick = () => { $('loginErr').textContent = ''; auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(loginFail); };
$('btnEmail').onclick = () => { $('loginErr').textContent = ''; auth.signInWithEmailAndPassword($('email').value.trim(), $('pw').value).catch(loginFail); };
$('btnLogout').onclick = () => { if (mode === 'live' && !confirm('송출 중입니다. 로그아웃할까요?')) return; stopRec(); auth.signOut(); location.reload(); };

function showView(v) { ['vLogin','vHome','vRoom'].forEach(x => show(x, x === v)); }

// ── 수업을 열 수 있는 계정인지 (감사 UX-04, B-6) ──────────────────
// 예전에는 명단에 없는 교수님이 학생들 앞에서 첫 문장을 말한 뒤에야 '허용되지 않음' 알림을 봤다.
// 로그인하자마자 서버에 물어, 아니면 [수업 만들기] 대신 안내와 운영자 연락처를 보여 준다. 판단은 서버만 한다(화면에 명단을 두지 않는다).
// 서버가 잠들어 답이 늦거나 오류가 나면 막지 않는다 — 허용된 교수님의 흐름은 그대로(번역할 때 서버가 다시 확인한다).
const OPERATOR_MAIL = 'jinjjabg@gmail.com';   // privacy.html·terms.html 의 운영자 연락처와 같게
let teachOk = null;   // 서버 답: null(아직 모름) / true / false
async function checkTeacher() {
  const who = me;   // 묻는 동안 계정이 바뀌면 그 답은 버린다
  const ask = async fresh => {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 70000);   // 잠든 서버가 깨어나는 30~60초까지는 기다린다
    try {
      const res = await fetch(SERVER + '/api/class/can-teach', {
        headers: {'Authorization': 'Bearer ' + await who.getIdToken(fresh)}, cache: 'no-store', signal: ctl.signal});
      if (!res.ok) { classReport('교수님 확인', 'HTTP ' + res.status); return null; }
      return (await res.json()).ok === true;
    } finally { clearTimeout(timer); }
  };
  try {
    let ok = await ask(false);
    // 방금 이메일 인증을 마쳤다면 저장된 로그인 정보가 아직 '인증 전'일 수 있다 → 새로 받아 한 번 더 묻는다
    if (ok === false && who.email && me === who) { try { await who.reload(); } catch (e) {} ok = await ask(true); }
    if (me !== who) return;
    if (ok === false) notTeacher(); else teachOk = ok;
  } catch (e) {}   // 인터넷이 끊겼거나 서버가 답하지 않으면 막지 않는다
}
function notTeacher() {
  teachOk = false;
  notTeacherShown = true;   // 첫 문장에서 같은 내용의 알림창을 또 띄우지 않는다
  $('teachWho').textContent = me.email || ((me.displayName || '이름 없는 계정') + ' · 계정 번호 ' + me.uid);   // 이메일이 없으면 운영자가 찾을 수 있게 번호를
  const body = '만두 클래스를 쓰고 싶습니다.\n\n만두 계정: ' + (me.email || '(이메일 없음)') + '\n계정 번호: ' + me.uid + '\n학교·수업: \n';
  $('teachMail').href = 'mailto:' + OPERATOR_MAIL + '?subject=' + encodeURIComponent('[만두 클래스] 사용 신청') + '&body=' + encodeURIComponent(body);
  show('teachVerify', !!me.email && !me.emailVerified);
  show('teachRoom', !!classCode);
  show('teachWarn', true);
  show('vHome', false);   // [수업 만들기]·[이어서 하기] 대신 안내만 (이미 수업 화면이면 그대로 두고 안내를 더한다)
}

// ── 수업 만들기 / 이어하기 ────────────────────────────────
let classCode = null, classRef = null, mode = 'ready', unsubs = [];
const LAST_KEY = 'mandu_class_last';
const SAVE_KEY = 'mandu_class_allow_save';   // 교수님이 마지막으로 고른 '학생 자막 저장 허용' — 다음 수업도 같은 값으로 만든다 (감사 B-7)
const REVIEW_KEY = 'mandu_class_allow_review';   // 교수님이 마지막으로 고른 '끝난 뒤 학생 다시 보기' — 다음 수업도 같은 값으로 (감사 B-17)
// 끝난 수업 다시 보기(B-17)는 2027년 1월 4일 0시(한국 시각)부터 [종료]하는 수업에 적용한다 — 개인정보처리방침에 '바뀌면 시행 7일 전부터
// 알린다'고 약속했다(privacy.html 4-1). 그 전에 종료하면 끝난 시각(endedAt)을 적지 않아 보안 규칙(classReplay)이 다시 보기를 열지 않는다.
// 이 날이 지나면 이 확인은 지워도 된다(머지가 늦어지면 날짜도 함께 미룬다).
const REVIEW_FROM = Date.UTC(2027, 0, 3, 15);

// [이어서 하기] — 내 계정의 끝나지 않은 수업을 모두 보여 준다 (감사 UX-05 ①, B-16).
// 예전에는 이 브라우저에서 마지막으로 연 수업(localStorage)만 보여서, 강의실 PC에서 시작한 수업을 연구실 노트북에서 이어 갈 수 없었다.
// 목록은 '지난 수업 자막'과 같은 '내 수업만' 읽기(보안 규칙도 주인 = 나 인 목록만 허용)에서 고른다.
// 이 브라우저의 마지막 수업이 맨 위(첫 버튼 #btnResume), 나머지는 최근에 시작·일시정지한 순서로 10개까지. 목록을 못 읽으면 예전처럼 마지막 수업만.
// 다른 창에서 송출 중인 수업을 열면 그 창은 그대로 두고 안내한다(아래 '두 창 동시 송출 막기').
const RESUME_MAX = 10;
async function goHome() {
  if (teachOk === false) { showView(''); notTeacher(); return; }   // 명단에 없는 계정: 안내만
  showView('vHome');
  show('resumeBox', false);
  loadCourses();   // 학기 과목 목록(B-20) — 지난 수업 목록과 따로 읽는다
  const who = me;   // 읽는 동안 계정이 바뀌면 그 결과는 버린다
  let last = null;
  try { last = localStorage.getItem(LAST_KEY); } catch (e) {}
  const mine = await loadPast();
  if (me !== who) return;
  let open = (mine || []).filter(r => r.d.status !== 'ended');
  if (!mine && last) {
    try {
      const s = await db.collection('classes').doc(last).get();
      const d = s.data();
      if (s.exists && d.owner === who.uid && d.status !== 'ended') open = [{code: last, d}];
    } catch (e) {}
    if (me !== who) return;
  }
  open.sort((a, b) => (b.code === last ? 1 : 0) - (a.code === last ? 1 : 0) || tsMs(b.d.updatedAt) - tsMs(a.d.updatedAt));
  showResume(open.slice(0, RESUME_MAX));
}
// 버튼 둘째 줄: 지금 상태 + 마지막으로 시작·일시정지한 날. '송출 중'이면 다른 창(다른 컴퓨터)이 지금 송출하고 있을 수 있다는 뜻
const RESUME_ST = {live: '🔴 송출 중', paused: '⏸ 일시정지', ready: '시작 안 함'};
function showResume(list) {
  const more = $('resumeMore');
  more.innerHTML = '';
  list.forEach(({code, d}, i) => {
    let b = $('btnResume');
    if (i) { b = document.createElement('button'); b.className = 'btn ghost'; more.appendChild(b); }
    const name = roundName(d);   // 학기 과목의 회차면 '과목 이름 · N회차' (B-20)
    b.textContent = `이어서 하기 · ${code}${name ? ' · ' + name : ''}`;   // 수업 이름은 교수님이 쓴 글 → textContent
    const ms = tsMs(d.updatedAt) || tsMs(d.createdAt);   // 같은 이름의 수업(매주 '운영체제' 등)을 날짜로 구별
    const sub = document.createElement('small');
    // 앞 공백: 화면 읽어 주기·복사할 때 수업 이름과 붙지 않게 (줄 맨 앞 공백이라 보이는 모양은 같다)
    sub.textContent = ' ' + [RESUME_ST[d.status] || '', ms ? mdKo(ms) : ''].filter(Boolean).join(' · ');
    if (sub.textContent.trim()) b.appendChild(sub);
    b.onclick = () => openClass(code);
  });
  show('resumeBox', list.length > 0);
}

// 수업 만들기는 서버가 한다 (감사 SC-02, B-14) — 서버(mandu-server class_translate.py /api/class/create)가 교수 명단을 확인하고
// 6자리 코드로 수업 문서를 만든다(교수님 이름은 넣지 않는다, 감사 SC-03). 예전에는 이 화면이 문서를 직접 만들어서,
// 명단에 없는 계정도 수업을 열고 학생들에게 가짜 '자막'(거짓 공지·외부 링크)을 띄울 수 있었다.
// 잠든 서버가 깨어나는 30~60초는 기다린다(교수님 확인과 같은 70초). 5초가 넘으면 기다리는 중이라고 알린다.
// 서버가 거절하면(명단 밖) 로그인 때와 같은 안내(B-6). 시작·일시정지·종료는 지금처럼 이 화면이 직접 고친다.
const CREATE_TIMEOUT = 70000, CREATE_SLOW = 5000;
// 서버에 만들기를 부탁한다(수업·회차·학기 과목 같이 씀) — 답(JSON)을 돌려준다. 안 됐으면 {why: 'TIMEOUT' | 'HTTP 409 이유' | 오류, reason},
// 명단 밖이면(NOT_TEACHER) 로그인 때와 같은 안내를 띄우고 null
async function serverCreate(path, body, msg, doing) {
  msg.classList.remove('err'); msg.textContent = doing;
  const slow = setTimeout(() => { msg.textContent = '서버를 기다리는 중이에요. 처음에는 1분쯤 걸릴 수 있어요…'; }, CREATE_SLOW);
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), CREATE_TIMEOUT);
  try {
    const res = await fetch(SERVER + path, {
      method: 'POST', headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + await me.getIdToken()},
      body: JSON.stringify(body), signal: ctl.signal});
    const j = await res.json().catch(() => ({}));
    const reason = (j.detail || {}).code || '';
    if (res.ok) { msg.textContent = ''; return j; }
    if (res.status === 403 && reason === 'NOT_TEACHER') { msg.textContent = ''; notTeacher(); return null; }
    return {why: 'HTTP ' + res.status + (reason ? ' ' + reason : ''), reason};
  } catch (e) {
    return {why: ctl.signal.aborted ? 'TIMEOUT' : e, reason: ''};
  } finally { clearTimeout(timer); clearTimeout(slow); }
}
// 만들지 못한 까닭을 알린다 — 정해 둔 이유(과목 수 상한 등)는 그 안내만, 나머지는 오류 알림에도 남긴다
const CREATE_WHY = {
  TOO_MANY_COURSES: '학기 과목은 30개까지 만들 수 있어요. 쓰지 않는 과목을 지운 뒤 다시 만들어 주세요.',   // 서버 CLASS_COURSE_MAX
  NOT_YET: '학기 과목은 2027년 1월 6일부터 만들 수 있어요.',
  NO_COURSE: '이 과목을 찾을 수 없어요. 다른 창에서 지웠을 수 있어요. 과목 목록을 새로 고쳤어요.'
};
function createFail(msg, what, noun, j) {
  msg.classList.add('err');
  if (CREATE_WHY[j.reason]) { msg.textContent = CREATE_WHY[j.reason]; return; }
  const why = j.why || 'HTTP 200';   // 200 인데 코드가 이상한 답
  classReport(what, why);
  msg.textContent = why === 'TIMEOUT' ? '서버가 답하지 않아요. 잠시 후 다시 눌러 주세요.'
    : typeof why === 'string' ? noun + ' 만들지 못했어요. 잠시 후 다시 눌러 주세요. (' + why + ')'
    : noun + ' 만들지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.';
}
// 다음 수업을 만들 때 쓰는 허용 값 — 교수님이 마지막으로 고른 값(이 브라우저에 기억, 감사 B-7·B-17)
function allowPrefs() {
  let saveOff = false, reviewOff = false;
  try { saveOff = localStorage.getItem(SAVE_KEY) === '0'; reviewOff = localStorage.getItem(REVIEW_KEY) === '0'; } catch (e) {}
  return {allowSave: !saveOff, allowReview: !reviewOff};
}
$('btnCreate').onclick = async () => {
  if (teachOk === false) return notTeacher();
  const btn = $('btnCreate'), msg = $('createMsg');
  btn.disabled = true;
  const title = $('title').value.trim();   // 자르기는 서버가 보안 규칙과 같은 기준으로 한다
  const j = await serverCreate('/api/class/create', {title, ...allowPrefs()}, msg, '수업을 만드는 중…');
  btn.disabled = false;
  if (!j) return;
  if (!j.why && /^[0-9]{6}$/.test(j.code || '')) { await openClass(j.code); return; }
  createFail(msg, '수업 만들기', '수업을', j);
};

// ── 학기 과목 — 매주 같은 QR (감사 UX-05 ③, B-20) ─────────────────────
// 왜: 수업 코드는 수업마다 새로 생겨서 QR 을 강의계획서·학습관리시스템(LMS)·단톡방에 미리 올려 둘 수 없었다(강의실에서 새 코드를
//     다시 나눠 주는 동안 먼저 들어온 학생은 빈 수업에 남았다). 과목을 한 번 만들면 학기 내내 같은 QR(과목 코드 8자리)을 쓰고,
//     수업마다 [▶ N회차 시작]을 누르면 서버가 새 회차(지금의 6자리 수업 그대로)를 만들어 과목에 이어 붙인다 → 그 QR로 들어온 학생
//     화면은 저절로 그 회차로 옮겨 간다(class/student.js '학기 과목'). 지난 회차는 끝난 뒤 3일(B-17) 동안 학생 화면 목록에 보인다.
//  - 과목 문서(courses/{8자리})는 서버만 만들고 고친다(firestore.rules courses). 이 화면은 내 과목 목록을 읽고, 지우기만 직접 한다.
//  - 한 과목에 진행 중인 회차는 하나만: 지난 회차가 아직 진행 중이면(12시간 안에 시작·일시정지) 끝낼지 묻고, [종료]처럼 끝낸 뒤 새 회차를 만든다
//    (그 회차를 송출하던 다른 창은 '다른 창에서 종료' 안내와 함께 멈춘다).
//  - 과목 문서는 마지막 회차를 만든 뒤 180일 지나면 서버가 지운다(개인정보처리방침 4-1) — 시행일(COURSE_FROM) 전에는 만들 수 없다.
// 이 날이 지나면 COURSE_FROM 확인은 지워도 된다(머지가 늦어지면 서버 CLASS_COURSE_FROM·privacy.html 과 함께 미룬다).
const COURSE_FROM = Date.UTC(2027, 0, 5, 15);   // = 한국 시각 2027-01-06 0시
// 진행 중인지는 common.js classOpenNow(보안 규칙 classOpen 과 같은 12시간 기준)
const roundOf = d => /^[0-9]{8}$/.test(d.course || '') && Number(d.round) > 0 ? Number(d.round) : 0;   // 학기 과목의 몇 회차인지(아니면 0)
const studentUrl = q => location.origin + location.pathname.replace(/teacher\.html.*$/, '') + 'student.html?' + q;
let coursesSeq = 0;   // 목록을 두 번 읽는 사이(로그인 직후 + 과목을 만든 뒤) 먼저 시작한 쪽이 늦게 끝나도 새 목록을 덮지 않게
// want = 방금 서버가 만든 과목 코드: 목록에 아직 없으면 잠깐 뒤 다시 읽는다(두 번까지). Firestore 는 같은 목록을 읽던 중인 앞 요청이
// 있으면 그 답(과목을 만들기 전)을 함께 줄 수 있다 — 실제 조건 시험(에뮬레이터)에서 로그인하자마자 만들면 새 과목이 안 보였다
async function loadCourses(want = '', tries = 2) {
  const who = me, my = ++coursesSeq;
  if (!who) return;
  const early = Date.now() < COURSE_FROM;
  $('btnCourse').disabled = early;
  $('courseFrom').textContent = early ? ' 학기 과목은 2027년 1월 6일부터 만들 수 있어요.' : '';
  // 그 전에는 과목이 있을 수 없다(서버가 만들지 않는다) — 읽지 않는다(읽기 비용, 그리고 화면이 보안 규칙보다 먼저 나가는 몇 분 동안 거절 오류도 없게)
  if (early) { show('courseList', false); return; }
  let snap;
  try { snap = await db.collection('courses').where('owner', '==', who.uid).get(); }
  catch (e) { if (my === coursesSeq) classReport('학기 과목 목록', e); return; }
  if (me !== who || my !== coursesSeq) return;
  if (want && tries > 0 && !snap.docs.some(s => s.id === want)) {
    await new Promise(r => setTimeout(r, 700));
    if (me === who && my === coursesSeq) return loadCourses(want, tries - 1);
    return;
  }
  const rows = snap.docs.map(s => ({code: s.id, d: s.data() || {}})).sort((a, b) => tsMs(b.d.updatedAt) - tsMs(a.d.updatedAt));
  const box = $('courseList');
  box.innerHTML = '';
  rows.forEach(({code, d}) => {
    const n = Number(d.round) || 0;
    const row = document.createElement('div'); row.className = 'past course';
    const pt = document.createElement('div'); pt.className = 'pt';
    const name = document.createElement('b'); name.textContent = d.title || '이름 없는 과목';   // 교수님이 쓴 글 → textContent
    const info = document.createElement('span'); info.className = 'muted';
    info.textContent = '과목 코드 ' + code + ' · ' + (n ? n + '회차까지 · 마지막 수업 ' + mdKo(tsMs(d.updatedAt)) : '아직 수업 없음');
    pt.append(name, info);
    const go = document.createElement('button'); go.className = 'small-btn go'; go.textContent = '▶ ' + (n + 1) + '회차 시작';
    go.onclick = () => startRound(code, d, go);
    const qr = document.createElement('button'); qr.className = 'small-btn'; qr.textContent = 'QR·링크';
    qr.onclick = () => showQr(studentUrl('course=' + code), code, (d.title || '') + ' — 학기 내내 같은 QR');
    const del = document.createElement('button'); del.className = 'small-btn'; del.textContent = '지우기';
    del.onclick = () => deleteCourse(code, d, del);
    row.append(pt, go, qr, del);
    box.appendChild(row);
  });
  show('courseList', rows.length > 0);
}
$('btnCourse').onclick = async () => {
  if (teachOk === false) return notTeacher();
  if (Date.now() < COURSE_FROM) return;
  const btn = $('btnCourse'), msg = $('courseMsg');
  btn.disabled = true;
  const j = await serverCreate('/api/class/course/create', {title: $('courseTitle').value.trim()}, msg, '과목을 만드는 중…');
  btn.disabled = false;
  if (!j) return;
  if (!j.why && /^[0-9]{8}$/.test(j.code || '')) {
    $('courseTitle').value = '';
    msg.textContent = '과목을 만들었어요. [QR·링크]로 QR을 크게 띄우거나 링크를 복사해 강의계획서·LMS에 올려 두세요.';
    await loadCourses(j.code);
    return;
  }
  createFail(msg, '과목 만들기', '과목을', j);
};
// [▶ N회차 시작] — 지난 회차가 아직 진행 중이면 끝낼지 먼저 묻는다(한 과목에 진행 중인 회차는 하나만 — 학생 화면은 새 회차로 옮겨 간다)
async function startRound(course, d, btn) {
  if (teachOk === false) return notTeacher();
  const msg = $('courseMsg');
  msg.classList.remove('err'); msg.textContent = '';
  btn.disabled = true;
  try {
    const cur = /^[0-9]{6}$/.test(d.current || '') ? d.current : '';
    let cd = null;
    if (cur) { try { cd = (await db.collection('classes').doc(cur).get()).data(); } catch (e) {} }
    if (cd && classOpenNow(cd) && cd.owner === me.uid) {
      const rn = roundOf(cd) ? roundOf(cd) + '회차' : '지난 회차';
      if (!confirm(`${rn}가 아직 끝나지 않았어요.\n${rn}를 끝내고 ${(Number(d.round) || 0) + 1}회차를 시작할까요?\n\n(이 과목 QR로 보던 학생은 새 회차로 저절로 옮겨 가요)`)) return;
      const end = {status: 'ended', updatedAt: FV.serverTimestamp(), ownerName: FV.delete()};
      if (Date.now() >= REVIEW_FROM) end.endedAt = FV.serverTimestamp();   // [종료]와 같게 — 끝난 뒤 3일 다시 보기(B-17)
      try { await db.collection('classes').doc(cur).update(end); }
      catch (e) {
        classReport('지난 회차 끝내기', e);
        msg.classList.add('err'); msg.textContent = '지난 회차를 끝내지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.';
        return;
      }
    }
    const j = await serverCreate('/api/class/create', {course, ...allowPrefs()}, msg, '회차를 만드는 중…');
    if (!j) return;
    if (!j.why && /^[0-9]{6}$/.test(j.code || '')) { await openClass(j.code); return; }
    if (j.reason === 'NO_COURSE') loadCourses();
    createFail(msg, '회차 만들기', '수업을', j);
  } finally { btn.disabled = false; }
}
async function deleteCourse(code, d, btn) {
  if (!confirm(`'${d.title || code}' 과목을 지울까요?\n\n지우면 이 과목 QR·코드(${code})로는 더 들어올 수 없어요.\n지금까지의 수업 자막은 수업마다 7일 동안 아래 '지난 수업 자막'에 그대로 있어요.`)) return;
  btn.disabled = true;
  try { await db.collection('courses').doc(code).delete(); }
  catch (e) { classReport('학기 과목 지우기', e); alert('지우지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'); btn.disabled = false; return; }
  await loadCourses();
}
// QR 크게 보기(화면에 띄우기) — 수업 화면의 [QR 크게 보기]와 과목 목록의 [QR·링크]가 같이 쓴다. 링크는 복사해 LMS·단톡방에 붙인다
let qrUrl = '';
function fillQr(box, url, size) {
  box.innerHTML = '';
  new QRCode(box, {text: url, width: size, height: size, correctLevel: QRCode.CorrectLevel.M});
}
function showQr(url, code, name) {
  qrUrl = url;
  fillQr($('qrFullBox'), url, 900);
  $('qrFullCode').textContent = code;
  $('qrFullCode').classList.toggle('long', code.length > 6);
  $('qrFullName').textContent = name || '';
  $('qrFullLink').textContent = url;
  $('btnQrCopy').textContent = '링크 복사';
  show('qrFull', true);
}
$('btnQrCopy').onclick = async () => {
  try { await navigator.clipboard.writeText(qrUrl); $('btnQrCopy').textContent = '복사했어요 ✓'; }
  catch (e) { $('btnQrCopy').textContent = '복사하지 못했어요 — 아래 주소를 직접 복사해 주세요'; }
};

// 수업 문서 고치기 — 예전 수업에 저장돼 있던 교수님 이름(ownerName)도 함께 지운다 (감사 SC-03).
// 시작·일시정지·종료·저장 허용·다시 보기 허용을 바꿀 때 모두 이것을 쓴다(보안 규칙이 나중에 이름 칸을 막아도 예전 수업을 계속 쓸 수 있게).
function classUpdate(fields) { return classRef.update({...fields, ownerName: FV.delete()}); }

async function openClass(code) {
  closeWatchers();   // 다른 수업을 보고 있었다면 그 수업의 학생 수·사용량 받기를 먼저 끊는다
  micReset();        // 그 수업의 맨 위 안내(마이크·다른 창)도 지운다
  classCode = code;
  classRef = db.collection('classes').doc(code);
  try { localStorage.setItem(LAST_KEY, code); } catch (e) {}
  const d = (await classRef.get()).data() || {};
  mode = d.status === 'live' ? 'paused' : (d.status || 'ready');   // 새로 열면 송출은 멈춘 상태로 시작
  // 송출 중(live)으로 남은 수업은 일시정지로 바꾼다 — 이 탭이 송출하다 새로 고쳤거나(창 번호가 같다) 예전 화면이 시작한 수업(번호 없음)이라
  // 지금은 아무도 송출하지 않으므로. 다른 창 번호면 그 창이 아직 송출 중일 수 있어 그대로 둔다(안내는 watchClass, 감사 UX-05 ②)
  if (d.status === 'live' && castMine(d.castTab)) classUpdate({status: 'paused', updatedAt: FV.serverTimestamp()}).catch(e => classReport('상태 변경', e));
  $('classTitle').textContent = roundName(d);
  $('allowSave').checked = d.allowSave !== false;   // 없으면 허용
  $('allowReview').checked = d.allowReview !== false;   // 없으면 허용 (B-17)
  endedMs = tsMs(d.endedAt);
  // 학기 과목의 회차면 QR·코드는 과목 것(학기 내내 같은 QR) — 학생은 그 QR로 들어와 지금 회차로 저절로 옮겨 간다 (감사 B-20)
  const round = roundOf(d), qcode = round ? d.course : code;
  $('codeText').textContent = qcode;
  $('codeText').classList.toggle('long', qcode.length > 6);
  show('courseNote', round > 0);
  const url = studentUrl(round ? 'course=' + d.course : 'room=' + code);
  $('joinLink').textContent = url;
  fillQr($('qr'), url, 480);
  roomQr = [url, qcode, round ? (d.title || '') + ' — 학기 내내 같은 QR' : (d.title || '')];
  showView('vRoom');
  render();
  watchViewers();
  watchStats();
  watchClass();
}
let roomQr = ['', '', ''];   // 지금 연 수업의 [QR 크게 보기] — 주소·코드·이름
$('btnQrFull').onclick = () => showQr(...roomQr);
// 화면에 보이는 수업 이름 — 학기 과목의 회차면 '과목 이름 · N회차'
function roundName(d) { const r = roundOf(d); return (d.title || '') + (r ? (d.title ? ' · ' : '') + r + '회차' : ''); }
// 수업 문서의 허용 칸 하나만 바꾸는 스위치 — 고른 값은 이 브라우저에 기억해 다음 수업도 같은 값으로 만든다. 못 바꿨으면 되돌리고 알린다.
//  · allowSave(학생 자막 저장 허용, 감사 UX-01·B-7): 학생 화면의 [자막 저장] 버튼이 바로 보이거나 숨는다. 교수님 뜻을 따르는 표시일 뿐
//    보안 장치는 아니다(화면 글자는 베낄 수 있다).
//  · allowReview(끝난 뒤 학생 다시 보기 허용, 감사 UX-01·B-17): 끄면 수업이 끝난 뒤 학생이 자막을 새로 불러오지 못한다 — 보안 규칙(classReplay)이 막는다.
//    수업이 끝난 뒤에도 바꿀 수 있다(지난 수업 목록에서도).
function classSwitch(field, key, what) {
  $(field).onchange = async () => {
    const on = $(field).checked;
    try {
      await classUpdate({[field]: on});
      try { localStorage.setItem(key, on ? '1' : '0'); } catch (e) {}
    } catch (e) {
      $(field).checked = !on;
      classReport(what + ' 바꾸기', e);
      alert('바꾸지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    }
    renderReview();
  };
}
classSwitch('allowSave', SAVE_KEY, '자막 저장 허용');
classSwitch('allowReview', REVIEW_KEY, '다시 보기 허용');
$('btnQrClose').onclick = () => show('qrFull', false);

// ── 접속 학생(언어별) · 사용량 ────────────────────────────
let viewerDocs = {}, viewerTimer = 0;
function watchViewers() {
  viewerDocs = {};
  unsubs.push(classRef.collection('languages').onSnapshot(snap => {
    snap.docChanges().forEach(ch => { viewerDocs[ch.doc.id] = ch.doc.data({serverTimestamps:'estimate'}).u || {}; });
    renderViewers();
  }, e => classReport('학생 수 표시', e)));
  viewerTimer = setInterval(renderViewers, 30000);
}
// 수업을 닫을 때 받던 것(학생 수·사용량)과 30초 다시 세기를 모두 끊는다 (감사 CQ-03) — 예전에는 모아 두기만 하고 끊지 않아,
// 끝난 수업 화면을 열어 둔 동안 학생이 나갈 때마다 계속 읽었다(읽을 때마다 Firestore 비용).
function closeWatchers() {
  unsubs.forEach(u => { try { u(); } catch (e) {} });
  unsubs = [];
  clearInterval(viewerTimer); viewerTimer = 0;
}
// 서버(_class_active_langs)와 같은 기준으로 센다: 5분 안의 신호만, 미래 시각은 무시, 학생 1명은 가장 최근 언어 1개로만 (감사 SC-01)
// 미래 쪽은 5분까지 봐준다 — 서버는 정확한 시계라 1분이지만, 이 화면은 교수님 PC 시계를 쓰므로 PC 시계가 조금 늦어도 학생이 사라지지 않게
function renderViewers() {
  const now = Date.now(), cutoff = now - 300000, latest = now + 300000;
  const last = {};   // 학생 uid -> [마지막 신호 시각, 언어]
  Object.keys(viewerDocs).forEach(lang => {
    if (!LANG_NAMES[lang]) return;
    Object.entries(viewerDocs[lang]).forEach(([u, ts]) => {
      const ms = ts && ts.toMillis ? ts.toMillis() : 0;
      if (ms <= cutoff || ms > latest) return;
      if (!last[u] || ms > last[u][0] || (ms === last[u][0] && lang < last[u][1])) last[u] = [ms, lang];
    });
  });
  const count = {};
  Object.values(last).forEach(([, lang]) => { count[lang] = (count[lang] || 0) + 1; });
  const chips = Object.keys(count).sort().map(lang => `<span class="chip">${LANG_NAMES[lang]} ${count[lang]}명</span>`);
  $('viewers').innerHTML = chips.length ? chips.join('') : '<span class="muted">아직 없음 — 학생이 없으면 번역하지 않습니다</span>';
}
// 사용량은 문장 수·번역 언어 수만 (감사 FN-13) — 번역 원가·AI 토큰은 교수님이 알 필요 없는 운영 정보라
// 운영자 화면에서만 본다(단가는 서버가 모델에 맞춰 계산: mandu-server server/class_usage.py). 번역 언어(langs)는 서버가 쌓는다.
function watchStats() {
  unsubs.push(classRef.collection('stats').doc('usage').onSnapshot(s => {
    const d = s.data(); if (!d) return;
    const langs = Array.isArray(d.langs) ? d.langs.length : 0;
    $('stats').textContent = '문장 ' + (d.segments || 0) + '개' + (langs ? ' · 번역 언어 ' + langs + '개' : '');
  }, e => classReport('사용량 표시', e)));
}

// ── 화면 상태 ──────────────────────────────────────────
function render() {
  const b = $('banner');
  b.className = mode;
  $('bannerText').textContent = {live:'🔴 송출 중', paused:'⏸ 일시정지', ready:'대기 중 — [시작]을 누르세요', ended:'수업 종료'}[mode];
  $('btnStart').disabled = speechBlocked || !(mode === 'ready' || mode === 'paused');
  $('btnPause').disabled = mode !== 'live';
  $('btnEnd').disabled = mode === 'ended';
  $('btnStart').textContent = mode === 'paused' ? '▶ 다시 시작' : '▶ 시작';
  if (mode !== 'live') $('micText').textContent = '';
  show('endNote', mode === 'ended');
  if (mode === 'ended') {
    $('btnEnd').textContent = '새 수업 만들기';
    $('btnEnd').disabled = false;
  } else $('btnEnd').textContent = '■ 종료';
  renderReview();
}
// 끝난 뒤 학생 다시 보기(감사 UX-01, B-17) 안내 — 종료 안내에 '학생은 ○월 ○일 오후 ○:○○까지 다시 볼 수 있어요'(끝난 시각이 있고 켰을 때),
// 스위치 설명에는 적용일 전이면 '1월 4일부터'. endedMs = 수업 문서의 끝난 시각(서버 시각, 이 창이나 다른 창이 [종료]한 때)
let endedMs = 0;
function renderReview() {
  const until = endedMs ? endedMs + REVIEW_DAYS * 864e5 : 0;
  $('reviewNote').textContent = mode !== 'ended' ? ''
    : !$('allowReview').checked ? ' 끝난 뒤 학생 다시 보기는 꺼 두어서, 자막은 교수님만 볼 수 있어요.'
    : until > Date.now() ? ' 학생은 ' + whenKo(until) + '까지 QR로 자막을 다시 볼 수 있어요.'
    : '';
  $('reviewFrom').textContent = Date.now() < REVIEW_FROM ? ' (2027년 1월 4일부터 끝나는 수업에 적용돼요)' : '';
}
function setMic(t) { if (mode === 'live') $('micText').textContent = t; }

// cast: 이 창이 송출을 시작한다 — 수업 문서에 이 창 번호(castTab)를 함께 적는다(아래 '두 창 동시 송출 막기')
async function setStatus(s, cast) {
  castBusy++;   // 고치는 동안 받은 수업 상태는 '다른 창'으로 보지 않는다(castCheck)
  const base = {status: s, updatedAt: FV.serverTimestamp()}, more = {};
  if (cast) more.castTab = TAB_ID;
  // [종료]한 서버 시각 — 학생 '끝난 뒤 다시 보기'(REVIEW_DAYS, 감사 B-17)를 여기서 센다. 적용일(REVIEW_FROM) 전에는 적지 않는다
  if (s === 'ended' && Date.now() >= REVIEW_FROM) more.endedAt = FV.serverTimestamp();
  let err = null;
  try { await classUpdate({...base, ...more}); }
  catch (e) { err = e; }
  // 보안 규칙이 아직 새 칸(창 번호·끝난 시각)을 모르면(새 화면과 규칙이 함께 나가는 몇 분) 그 칸 없이 다시 적는다 —
  // 시작·종료는 늘 되게(두 창 감지·다시 보기만 잠깐 안 됨)
  if (err && Object.keys(more).length && err.code === 'permission-denied') {
    if (!castRuleWarned) { castRuleWarned = true; classReport(cast ? '송출 창 표시' : '끝난 시각 표시', err); }
    try { await classUpdate(base); err = null; } catch (e) { err = e; }
  }
  castBusy--;
  if (err) { console.warn('status', err); classReport('상태 변경', err); }
  // 고치는 동안 받은 상태는 건너뛰었다 → 지금 상태를 새로 읽어 다시 본다. 갖고 있던 상태는 이 창이 고치기 전 것일 수 있어 쓰지 않는다
  // (예: [다시 시작] 직전에 받은 '다른 창 번호'를 보고 방금 시작한 이 창을 멈추는 일이 없게)
  const ref = classRef;
  if (!castBusy && ref) ref.get().then(snap => { if (ref === classRef && !castBusy) { castDoc = snap.data() || {}; castCheck(); } }).catch(() => {});
}

$('btnStart').onclick = async () => {
  micReset();
  wakeServer();
  mode = 'live'; render();
  try { sessionStorage.setItem(CAST_KEY, TAB_ID); } catch (e) {}   // 이 탭을 새로 고쳐도 '내가 송출하던 수업'인 줄 알게
  await setStatus('live', true);
  await wakeOn();
  startRec(true);
};
async function pauseNow() {
  mode = 'paused';
  stopRec();               // 듣던 중인 말은 버린다 → 일시정지 이후 말은 학생에게 가지 않는다
  flushShort();            // 일시정지 전에 말한 짧은 조각은 보낸다
  clearLive();
  render();
  await setStatus('paused');
}
$('btnPause').onclick = () => { micReset(); pauseNow(); };
$('btnEnd').onclick = async () => {
  if (mode === 'ended') { location.reload(); return; }
  if (!confirm('수업을 종료할까요? 학생 화면에 "수업이 끝났습니다"가 표시됩니다.')) return;
  micReset();
  mode = 'ended';
  stopRec(); flushShort(); clearLive(); render();
  await setStatus('ended');
  wakeOff();
  try { localStorage.removeItem(LAST_KEY); } catch (e) {}
  closeLater();
};
// 번역 중이던 마지막 문장(최대 10초)까지 사용량에 반영된 뒤 학생 수·사용량·수업 상태 받기를 끊는다 (감사 CQ-03)
function closeLater() {
  const endedRef = classRef;
  setTimeout(() => {
    if (mode !== 'ended' || classRef !== endedRef) return;   // 그사이 다른 수업을 열었으면 그 수업 것은 그대로 둔다
    closeWatchers();
    $('viewers').innerHTML = '<span class="muted">수업이 끝나 학생 수를 더 세지 않아요</span>';
  }, TR_TIMEOUT + 5000);
}
window.addEventListener('beforeunload', e => { if (mode === 'live') { e.preventDefault(); e.returnValue = ''; } });

// ── 두 창 동시 송출 막기 (감사 UX-05 ②, B-16) ─────────────────────
// 왜: 같은 수업을 두 창(강의실 PC와 노트북, 또는 같은 PC의 탭 두 개)에서 열어 둘 다 [시작]하면 마이크 두 개가 같은 말을 받아
//     학생 화면에 같은 자막이 두 번씩 올라가고 번역도 두 번 된다.
// 창마다 임의의 번호(TAB_ID, 페이지를 열 때마다 새로)를 만들어 [시작]할 때 수업 문서 castTab 에 적는다. 수업 문서를 지켜보다가
// 송출 중인데 다른 창 번호로 바뀌면(= 다른 창이 [시작]) 이 창은 송출을 멈추고 안내한다 — 나중에 [시작]한 창이 이어 간다.
// 이 창이 멈출 때 수업 상태(status)는 바꾸지 않는다(지금 송출하는 그 창의 상태라서). 다른 창에서 일시정지·종료하면 이 창도 따라간다
// (학생 화면은 '일시정지'인데 이 창이 계속 자막을 보내는 일이 없게).
// 마지막으로 송출한 번호는 이 탭의 sessionStorage 에도 둔다 → 새로 고친 탭이 '내가 송출하던 수업'을 알아보고 예전처럼 일시정지로 바꾼다.
// 보안 규칙: castTab 은 교수님만, 16자리 번호만(firestore.rules classes). 학생이 바꿔 교수님 화면을 멈추게 할 수 없다.
const CAST_KEY = 'mandu_class_cast';
const TAB_ID = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');
// castNote: 맨 위 안내가 '다른 창' 안내면 그 종류 — 'info'(다른 창이 송출 중: 그 창이 멈추면 지운다) · 'stop'(이 창이 멈춘 까닭: [다시 시작]까지 둔다)
// castBusy: 이 창이 수업 상태를 고치는 중 — 그동안 받은 상태(보안 규칙이 막아 되돌려진 상태 등)는 다른 창 것으로 보지 않고, 다 고친 뒤 다시 본다
let castNote = '', castRuleWarned = false, castBusy = 0, castDoc = null;
function castMine(tab) {   // 수업 문서의 송출 창 번호가 이 탭 것(또는 번호 없음 — 예전 화면)인지
  let lastCast = null;
  try { lastCast = sessionStorage.getItem(CAST_KEY); } catch (e) {}
  return !tab || tab === TAB_ID || tab === lastCast;
}
function castWarn(text, kind, bad) { castNote = text ? kind : ''; micWarn(text, bad); }
function watchClass() {
  const ref = classRef;
  castDoc = null;
  unsubs.push(ref.onSnapshot(s => {
    if (ref !== classRef) return;
    castDoc = s.data() || {};
    const d = s.data({serverTimestamps: 'estimate'}) || {};
    // 다른 창이나 다른 컴퓨터의 '지난 수업' 목록에서 저장 허용·다시 보기 허용을 바꾸면 이 창 스위치도 따라간다(B-17)
    $('allowSave').checked = d.allowSave !== false;
    if ($('allowReview').checked !== (d.allowReview !== false)) { $('allowReview').checked = d.allowReview !== false; renderReview(); }
    // 끝난 시각(B-17) — 이 창이 [종료]한 직후엔 아직 서버 시각이 없어 어림값으로, 다른 창이 종료했으면 그 시각으로
    const t = tsMs(d.endedAt);
    if (t !== endedMs) { endedMs = t; renderReview(); }
    castCheck();
  }, e => classReport('수업 상태 받기', e)));
}
function castCheck() {
  const d = castDoc;
  if (!d || castBusy || mode === 'ended') return;
  if (d.status === 'ended') endedElsewhere();
  else if (d.status === 'live' && !castMine(d.castTab)) otherCast();
  else if (d.status === 'paused' && mode === 'live') pausedElsewhere();
  else if (castNote === 'info') castWarn('');   // 그 창이 멈췄다 → '송출 중' 안내를 지운다
}
function otherCast() {
  if (mode === 'live') {
    mode = 'paused';
    stopRec(); flushShort(); render();   // '말하는 중' 자막(live/now)은 지금 송출하는 창이 쓰는 것이라 지우지 않는다
    castWarn('🖥 다른 창(또는 다른 컴퓨터)에서 이 수업의 송출을 시작해서 이 창은 일시정지했어요. 여기서 이어 가려면 [다시 시작]을 누르세요.', 'stop', true);
    return;
  }
  if (mode === 'ready') { mode = 'paused'; render(); }   // 수업이 이미 시작됐다 → '대기 중' 대신 일시정지 화면([다시 시작])
  if (!castNote) castWarn('🖥 다른 창(또는 다른 컴퓨터)에서 이 수업을 송출 중일 수 있어요. 여기서 [다시 시작]을 누르면 여기서 이어지고, 그 창은 저절로 일시정지돼요.', 'info');
}
function pausedElsewhere() {
  mode = 'paused';
  stopRec(); flushShort(); clearLive(); render();
  castWarn('🖥 다른 창(또는 다른 컴퓨터)에서 이 수업이 일시정지돼서 이 창도 멈췄어요. 여기서 이어 가려면 [다시 시작]을 누르세요.', 'stop', true);
}
function endedElsewhere() {
  mode = 'ended';
  stopRec(); shortBuf = ''; clearTimeout(shortTimer); clearLive(); render(); wakeOff();   // 듣던 말·짧은 조각은 버린다(수업이 이미 끝났다)
  try { localStorage.removeItem(LAST_KEY); } catch (e) {}
  castWarn('🖥 다른 창(또는 다른 컴퓨터)에서 이 수업을 종료했어요.', 'stop');
  closeLater();
}

// ── 화면 꺼짐 방지 ──────────────────────────────────────
let wakeLock = null;
async function wakeOn() { try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {} }
function wakeOff() { try { wakeLock && wakeLock.release(); } catch (e) {} wakeLock = null; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && mode === 'live') wakeOn(); });

// ── 음성 인식 (끊기면 자동 재시작) ─────────────────────────
let rec = null, recOn = false, lastErr = '', lastAttempt = 0, lastResultAt = 0, restartTimer = null;
let interim = '';
// 마이크·인터넷 문제 알리기 (감사 ST-03) — 예전에는 마이크를 쓸 수 없어도 '다시 연결 중'만 끝없이 되풀이돼 수업이 조용히 멈췄다
//  · audio-capture(마이크 없음·다른 프로그램이 사용 중): 바로 일시정지하고 원인을 보여 준다 → 학생 화면에도 '일시정지'
//  · 같은 오류로 3번 연속 다시 켜지지 않으면: 자동 재시작을 멈추고(일시정지) 원인을 보여 준다.
//    no-speech(말이 없음)는 정상이라 세지 않고, network 는 아래처럼 따로 본다. 말을 알아들으면 다시 0부터 센다
//  · network(인터넷) 오류가 10초 넘게 이어지면 안내만 띄우고 다시 시도는 계속한다 → 말을 알아듣거나 15초 동안 오류가 없으면 안내를 지운다
const MIC_FAIL_MAX = 3, NET_WARN_MS = 10000, NET_GAP_MS = 15000;
let failErr = '', failN = 0, netSince = 0, netLast = 0;
const MIC_WHY = {
  'audio-capture': '마이크를 찾을 수 없어요. 연결과 다른 프로그램(Zoom 등)을 확인해 주세요.',
  'aborted': '음성 인식이 자꾸 끊겨요. 다른 탭이나 창에서 만두 클래스나 음성 입력을 쓰고 있지 않은지 확인해 주세요.',
  'language-not-supported': '이 브라우저는 한국어 음성 인식을 지원하지 않아요. 노트북 Chrome에서 열어 주세요.'
};
const PAGE_TITLE = document.title;
function micWarn(text, bad) {   // 수업 화면 맨 위 안내 — 빈 글이면 숨긴다
  $('micWarn').textContent = text || '';
  $('micWarn').classList.toggle('bad', !!bad);
  show('micWarn', !!text);
  document.title = text ? '⚠ ' + PAGE_TITLE : PAGE_TITLE;   // 발표 자료 등 다른 화면을 보고 있어도 탭 제목에서 보이게
}
function micStop(code) {   // 자동 재시작을 멈추고 일시정지
  netSince = netLast = 0;
  pauseNow();
  micWarn('🎤 ' + (MIC_WHY[code] || '음성 인식이 자꾸 멈춰요. Chrome을 다시 열어 주세요.') + ' 해결한 뒤 [다시 시작]을 눌러 주세요. (' + code + ')', true);
}
function micFail(code) {   // 같은 오류가 3번 연속이면 멈춘다 — 멈췄으면 true
  failN = code === failErr ? failN + 1 : 1; failErr = code;
  if (failN < MIC_FAIL_MAX) return false;
  micStop(code);
  return true;
}
function netErr() {
  const now = Date.now();
  if (!netSince || now - netLast > NET_GAP_MS) netSince = now;
  netLast = now;
  netCheck();
}
function netCheck() {
  if (!netSince) return;
  const now = Date.now();
  if (now - netLast > NET_GAP_MS) netClear();   // 한동안 인터넷 오류가 없었다 → 다시 연결됨
  // 인터넷 오류가 10초 넘게 이어졌을 때만 안내한다(1번만 난 오류로는 띄우지 않는다)
  else if (netLast - netSince >= NET_WARN_MS && mode === 'live') micWarn('📶 인터넷 연결이 불안정해서 지금은 자막이 나가지 않아요. 연결되면 저절로 이어집니다.');
}
function netClear() { if (netSince) { netSince = netLast = 0; micWarn(''); } }
function micOk() { failErr = ''; failN = 0; netClear(); }   // 말을 알아들었다 = 마이크·인터넷 모두 정상
function micReset() { lastErr = ''; failErr = ''; failN = 0; netSince = netLast = 0; castNote = ''; micWarn(''); }

function startRec(fresh) {
  if (mode !== 'live' || recOn) return;
  clearTimeout(restartTimer);
  lastAttempt = Date.now();
  const r = new SR();
  r.lang = 'ko-KR'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
  r.onstart = () => { if (r !== rec) return; recOn = true; lastResultAt = Date.now(); setMic('🎤 듣는 중'); };
  r.onresult = ev => { if (r === rec) { micOk(); onResult(ev); } };
  r.onerror = ev => {
    if (r !== rec) return;
    const err = lastErr = ev.error;
    if (err !== 'no-speech' && err !== 'aborted') classReport('음성 인식', err);
    if (err === 'not-allowed' || err === 'service-not-allowed') {
      mode = 'paused'; render(); setStatus('paused');
      alert('마이크 사용이 허용되지 않았어요. 주소창 왼쪽 자물쇠 → 마이크 → 허용 후 [시작]을 다시 눌러 주세요.');
    } else if (err === 'audio-capture') micStop(err);
    else if (err === 'network') netErr();
    else if (err !== 'no-speech') micFail(err);
  };
  r.onend = () => {
    if (r !== rec) return;
    recOn = false; interim = ''; renderInterim();
    if (mode === 'live') {
      setMic('🔄 다시 연결 중…');
      restartTimer = setTimeout(startRec, lastErr === 'network' ? 1000 : 150);   // 자동 재시작 — 교수님은 아무것도 안 눌러도 된다
    }
    lastErr = '';
  };
  rec = r;
  try { r.start(); } catch (e) { recOn = false; if (!micFail('start ' + ((e && e.name) || 'error'))) restartTimer = setTimeout(startRec, 600); }
}
function stopRec() {
  clearTimeout(restartTimer);
  const r = rec; rec = null; recOn = false; interim = ''; renderInterim();
  try { r && r.abort(); } catch (e) {}
}
// 감시: 재시작이 어떤 이유로 안 됐거나, 인식이 멈춘 채 응답이 없으면 다시 켠다
setInterval(() => {
  if (mode !== 'live') return;
  netCheck();
  if (!recOn && Date.now() - lastAttempt > 3000) startRec();
  else if (recOn && Date.now() - lastResultAt > 60000) { try { rec.stop(); } catch (e) {} lastResultAt = Date.now(); }
}, 2000);

let lastFinal = '', lastFinalAt = 0;
function onResult(ev) {
  if (mode !== 'live') return;
  lastResultAt = Date.now();
  let txt = '';
  for (let i = ev.resultIndex; i < ev.results.length; i++) {
    const res = ev.results[i], t = res[0].transcript;
    if (res.isFinal) onFinal(t); else txt += t;
  }
  interim = txt.trim();
  renderInterim();
  if (interim.length > FORCE_SPLIT) { try { rec.stop(); } catch (e) {} }   // 확정 결과를 받고 onend에서 바로 재시작
}

// 짧은 조각 합치기
let shortBuf = '', shortTimer = null;
function onFinal(t) {
  t = (t || '').trim();
  if (!t) return;
  // 안드로이드 Chrome은 같은 문장을 반복해서 확정으로 보내는 경우가 있다 → 중복 제거
  const now = Date.now();
  if (now - lastFinalAt < 3000) {
    if (t === lastFinal) return;
    if (lastFinal && t.startsWith(lastFinal)) { t = t.slice(lastFinal.length).trim(); if (!t) return; }
  }
  lastFinal = t; lastFinalAt = now;
  const text = shortBuf ? shortBuf + ' ' + t : t;
  shortBuf = ''; clearTimeout(shortTimer);
  if (text.replace(/\s/g, '').length < SHORT_MIN) {
    shortBuf = text;
    shortTimer = setTimeout(flushShort, SHORT_WAIT);
    return;
  }
  sendSegment(text);
}
function flushShort() { clearTimeout(shortTimer); if (shortBuf) { const t = shortBuf; shortBuf = ''; sendSegment(t); } }

// ── 말하는 중 자막 (1초마다만 전송) ───────────────────────
let liveSent = '', liveBusy = false;
function renderInterim() { $('interim').textContent = interim ? '🎤 ' + interim : ''; }
setInterval(() => {
  if (mode !== 'live' || !classRef || liveBusy) return;
  const t = interim.slice(-300);
  if (t === liveSent) return;
  liveBusy = true; liveSent = t;
  classRef.collection('live').doc('now').set({text: t, t: FV.serverTimestamp()})
    .catch(() => { liveSent = null; }).finally(() => { liveBusy = false; });
}, LIVE_EVERY);
function clearLive() {
  liveSent = '';
  if (classRef) classRef.collection('live').doc('now').set({text: '', t: FV.serverTimestamp()}).catch(()=>{});
}

// ── 문장 보내기 (서버가 번역 + 저장) ───────────────────────
// 번역 요청은 10초까지만 기다린다 (감사 ST-02) — 서버가 잠들었거나 느려도 그 문장이 수십 초 늦지 않게.
// 넘으면 다시 시도하지 않고 한국어만 먼저 보낸다. 서버가 나중에 번역을 마치면 같은 문장에 번역이 더해져 학생 화면도 바뀐다.
// 서버는 AI 번역을 8초까지만 기다리고 구글 번역으로 채우므로(mandu-server class_translate.py CLASS_AI_TIMEOUT) 보통 이 안에 답한다.
const TR_TIMEOUT = 10000;
let lastT = 0, recent = [], notTeacherShown = false;
async function sendSegment(text) {
  let t = Date.now(); if (t <= lastT) t = lastT + 1; lastT = t;
  const id = String(t);
  const context = recent.slice(-2);
  recent.push(text); if (recent.length > 5) recent.shift();
  const line = addLine(text);
  let why = '', slow = false;   // why: 마지막 실패 이유 (자막 글은 넣지 않는다)
  for (let attempt = 0; attempt < 3; attempt++) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TR_TIMEOUT);
    try {
      const tok = await me.getIdToken();
      const res = await fetch(SERVER + '/api/class/translate', {
        method: 'POST', headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok},
        body: JSON.stringify({room: classCode, id, text, context}), signal: ctl.signal
      });
      if (res.ok) { markLine(line, await res.json()); return; }
      const j = await res.json().catch(() => ({}));
      why = 'HTTP ' + res.status + ((j.detail || {}).code ? ' ' + j.detail.code : '');
      if (res.status === 403) {
        if ((j.detail || {}).code === 'NOT_TEACHER' && !notTeacherShown) { notTeacher(); alert('이 계정은 아직 수업 번역이 허용되지 않았어요. 관리자에게 문의해 주세요. (한국어 자막만 나갑니다)'); }
        break;
      }
      if (res.status === 400 || res.status === 409 || res.status === 413) break;
    } catch (e) {
      if (ctl.signal.aborted) { why = 'TIMEOUT ' + TR_TIMEOUT / 1000 + '초 — 한국어 먼저 보냄'; slow = true; break; }   // 다시 시도하지 않는다
      why = e;
    } finally { clearTimeout(timer); }
    await sleep(1200 * (attempt + 1));
  }
  classReport('번역 요청', why);
  // 서버가 안 되거나 늦을 때: 한국어만이라도 학생에게 보낸다
  try {
    await classRef.collection('segments').doc(id).set({ko: text, t, err: 1}, {merge: true});
    markLine(line, {fallback: true, slow});
  } catch (e) { markLine(line, {failed: true}); classReport('한국어 자막 저장', e); }
}
function addLine(text) {
  const el = document.createElement('div');
  el.className = 'line';
  el.innerHTML = '<div></div><div class="st">번역 중…</div>';
  el.firstChild.textContent = text;
  const box = $('lines');
  box.appendChild(el);
  while (box.children.length > 40) box.removeChild(box.firstChild);
  box.scrollTop = box.scrollHeight;
  return el;
}
function markLine(el, d) {
  const st = el.querySelector('.st');
  if (d.failed) { st.textContent = '⚠ 전송 실패 (인터넷 확인)'; st.classList.add('err'); return; }
  if (d.fallback) { st.textContent = d.slow ? '⚠ 번역이 ' + TR_TIMEOUT / 1000 + '초 넘게 걸려 한국어 먼저 보냄' : '⚠ 번역 서버 응답 없음 — 한국어만 전송'; st.classList.add('err'); return; }
  if (!d.targets || !d.targets.length) { st.textContent = d.capped ? '⚠ 오늘 번역 한도 초과 — 한국어만 전송' : '✓ 전송 (번역이 필요한 학생 없음 → 한국어만)'; return; }   // 한국어(자막만) 학생은 있어도 번역할 언어가 아니다(감사 B-10)
  st.textContent = '✓ ' + d.targets.map(l => (d.tr && d.tr[l] ? '' : '⚠') + (LANG_NAMES[l] || l)).join(' · ');
  if (d.missing && d.missing.length) st.classList.add('err');
}

// ── 자막 내려받기 (감사 PV-02, B-9) ─────────────────────────────
// 왜: 수업 자막은 7일 동안만 보관하고, 서버(mandu-server server/retention.py)가 마지막으로 시작·일시정지·종료한 때부터
//     7일이 지나면 자동으로 지운다. 대신 교수님이 그 전에 수업 화면이나 '지난 수업 자막' 목록에서 글 파일(.txt)로 내려받는다.
//     · 한국어 + 모든 번역(한 파일) · 한국어만 · 학생 언어 하나 + 한국어(학생 화면 [자막 저장] 파일과 같은 모양 — 학생에게 보내기 좋다)
// 지울 때 = updatedAt + 7일. 서버가 6시간마다 지우므로 '쯤'이라고 쓴다(만든 지 7일 넘게 이어서 쓴 수업은 7일 지난 자막부터 지운다).
const KEEP_DAYS = 7;
// 내려받기 버튼·파일 이름에 쓰는 한국어 언어 이름. 맨 위 LANG_NAMES에 언어를 더하면 여기에도 더한다(없으면 'km'처럼 코드가 보인다).
const LANG_KO = {en:'영어',ja:'일본어',zh:'중국어',es:'스페인어',fr:'프랑스어',de:'독일어',vi:'베트남어',th:'태국어',mn:'몽골어',hi:'힌디어',pt:'포르투갈어',ar:'아랍어',id:'인도네시아어',it:'이탈리아어',da:'덴마크어',ru:'러시아어',uz:'우즈베크어',si:'싱할라어',ta:'타밀어',ne:'네팔어',km:'크메르어',my:'미얀마어'};
// 번역이 없는 문장 표시 — 학생 화면(student.html T.notr)과 같은 말. 없는 언어는 영어
const NOTR = {en:'(not translated)',ja:'(未翻訳)',zh:'(未翻译)',vi:'(chưa dịch)',es:'(sin traducir)',fr:'(non traduit)',de:'(nicht übersetzt)',th:'(ยังไม่แปล)',mn:'(орчуулаагүй)',hi:'(अनुवाद नहीं)',pt:'(sem tradução)',ar:'(غير مترجم)',id:'(belum diterjemahkan)',it:'(non tradotto)',da:'(ikke oversat)',ru:'(не переведено)',ne:'(अनुवाद छैन)',uz:'(tarjima qilinmagan)'};
const STATUS_KO = {ready:'시작 안 함', live:'끝나지 않음', paused:'끝나지 않음', ended:'끝남'};
const BOM = String.fromCharCode(0xFEFF);   // 맨 앞 표시: 윈도 메모장에서도 한글·외국어가 깨지지 않게
// 날짜 글자 pad2·ymd·hms 는 common.js
const tsMs = v => (v && v.toMillis) ? v.toMillis() : 0;
const mdKo = ms => { const d = new Date(ms); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; };
const whenKo = ms => { const d = new Date(ms), h = d.getHours(); return mdKo(ms) + ' ' + (h < 12 ? '오전 ' : '오후 ') + (h % 12 || 12) + ':' + pad2(d.getMinutes()); };
function deleteText(updatedMs) {
  if (!updatedMs) return '';
  const at = updatedMs + KEEP_DAYS * 864e5;
  return at <= Date.now() ? '곧 자동 삭제' : mdKo(at) + '쯤 자동 삭제';
}

// 지난 수업 목록 — 내 수업만(보안 규칙도 owner 로 거른 목록만 허용). 7일 지난 수업은 서버가 지우므로 목록이 길어지지 않는다
// 읽은 목록(최근 만든 순 30개)을 돌려준다 — [이어서 하기]가 끝나지 않은 수업을 여기서 고른다(B-16). 못 읽었으면 null
async function loadPast() {
  const who = me;
  if (!who) return null;
  let snap;
  try { snap = await db.collection('classes').where('owner', '==', who.uid).get(); }
  catch (e) { classReport('지난 수업 목록', e); show('pastBox', false); return null; }
  if (me !== who) return null;
  const rows = snap.docs.map(d => ({code: d.id, d: d.data() || {}}))
    .sort((a, b) => tsMs(b.d.createdAt) - tsMs(a.d.createdAt)).slice(0, 30);
  const box = $('pastList');
  box.innerHTML = '';
  rows.forEach(({code, d}) => {
    const row = document.createElement('div'); row.className = 'past';
    const pt = document.createElement('div'); pt.className = 'pt';
    const name = document.createElement('b'); name.textContent = roundName(d) || '제목 없음';   // 학기 과목의 회차면 'N회차'도(B-20)
    const info = document.createElement('span'); info.className = 'muted';
    info.textContent = [tsMs(d.createdAt) ? whenKo(tsMs(d.createdAt)) : '', '코드 ' + code, STATUS_KO[d.status] || ''].filter(Boolean).join(' · ');
    const del = document.createElement('span'); del.className = 'muted'; del.textContent = deleteText(tsMs(d.updatedAt));
    pt.append(name, info, del);
    const btn = document.createElement('button'); btn.className = 'small-btn'; btn.textContent = '⬇ 내려받기';
    btn.onclick = () => openDownload(code);
    row.append(pt);
    // 끝난 뒤 학생 다시 보기(감사 B-17): 기간 안이면 언제까지인지와 [끄기]/[켜기] — 수업 화면을 닫은 뒤에도 바꿀 수 있게
    const until = d.status === 'ended' && tsMs(d.endedAt) ? tsMs(d.endedAt) + REVIEW_DAYS * 864e5 : 0;
    if (until > Date.now()) {
      const on = d.allowReview !== false;
      const rv = document.createElement('span'); rv.className = 'muted';
      rv.textContent = on ? '학생 다시 보기 ' + whenKo(until) + '까지' : '학생 다시 보기 꺼짐';
      pt.append(rv);
      const rb = document.createElement('button'); rb.className = 'small-btn'; rb.textContent = on ? '다시 보기 끄기' : '다시 보기 켜기';
      rb.onclick = () => pastReview(code, !on, rb);
      row.append(rb);
    }
    row.append(btn);
    box.appendChild(row);
  });
  show('pastBox', rows.length > 0);
  return rows;
}
// 지난 수업 목록에서 '끝난 뒤 학생 다시 보기' 끄기·켜기 (B-17) — 그 칸 하나만 바꾸고 목록을 다시 그린다
async function pastReview(code, on, btn) {
  btn.disabled = true;
  try { await db.collection('classes').doc(code).update({allowReview: on, ownerName: FV.delete()}); }
  catch (e) { classReport('다시 보기 허용 바꾸기', e); alert('바꾸지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'); }
  await loadPast();
}

// 자막 파일 글 — pick: 'all'(한국어 + 모든 번역) / 'ko'(한국어만) / 언어 코드(그 언어 + 한국어, 학생 [자막 저장]과 같은 모양)
function usedLangs(list) {
  const n = {};
  list.forEach(d => Object.keys(d.tr || {}).forEach(l => { if (LANG_NAMES[l] && d.tr[l]) n[l] = (n[l] || 0) + 1; }));
  return Object.keys(n).sort((a, b) => n[b] - n[a] || (a < b ? -1 : 1));   // 많이 번역된 언어부터
}
const segDay = d => typeof d.t === 'number' ? ymd(new Date(d.t)) : '';
function dlText(title, list, pick, nl) {
  const first = segDay(list[0] || {}) || ymd(new Date());
  const langs = pick === 'all' ? usedLangs(list) : [];
  const what = pick === 'all' ? '한국어 + ' + langs.map(l => LANG_NAMES[l]).join(', ')
    : pick === 'ko' ? '한국어' : (LANG_NAMES[pick] || pick);
  const out = ['MANDU Class' + (title ? ' · ' + title : ''), first + ' · ' + what, ''];
  let day = first;
  list.forEach(d => {
    const dd = segDay(d);
    if (dd && dd !== day) { out.push('── ' + dd + ' ──', ''); day = dd; }   // 여러 날 이어서 쓴 수업
    out.push(typeof d.t === 'number' ? '[' + hms(new Date(d.t)) + ']' : '[--:--:--]');
    if (pick === 'all') {
      out.push(d.ko || '');
      langs.forEach(l => { const v = (d.tr || {})[l]; if (v) out.push('[' + LANG_NAMES[l] + '] ' + v); });
    } else if (pick === 'ko') {
      out.push(d.ko || '');
    } else {
      out.push((d.tr || {})[pick] || NOTR[pick] || NOTR.en);   // 번역 → 한국어 원문
      out.push(d.ko || '');
    }
    out.push('');
  });
  return out.join(nl);
}
// 파일 이름: 수업이름_날짜_종류.txt — 파일 이름에 못 쓰는 글자·보이지 않는 글자는 빼고 40자까지
function dlName(title, list, pick) {
  const t = (title || '').replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+/, '').trim();
  const tag = pick === 'all' ? '전체' : pick === 'ko' ? '한국어' : (LANG_KO[pick] || pick);
  return (Array.from(t).slice(0, 40).join('').trim() || 'MANDU Class') + '_' + (segDay(list[0] || {}) || ymd(new Date())) + '_' + tag + '.txt';
}
function saveTxt(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([BOM + text], {type: 'text/plain;charset=utf-8'}));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

// 내려받기 창: 수업 문서(제목·지울 때)와 자막 전체를 읽어 고를 수 있는 파일을 보여 준다
let dlSeq = 0;
async function openDownload(code) {
  const my = ++dlSeq;
  $('dlInfo').textContent = '자막을 불러오는 중…';
  $('dlBtns').innerHTML = '';
  show('dlBox', true);
  $('btnDlClose').focus();
  let c, list;
  try {
    const ref = db.collection('classes').doc(code);
    c = (await ref.get()).data();
    list = c ? (await ref.collection('segments').orderBy('t').get()).docs.map(x => x.data()) : [];
  } catch (e) {
    if (my !== dlSeq) return;
    classReport('자막 내려받기', e);
    $('dlInfo').textContent = '자막을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.';
    return;
  }
  if (my !== dlSeq) return;   // 그사이 창을 닫았거나 다른 수업을 눌렀다
  if (!c) { $('dlInfo').textContent = '이 수업은 이미 지워졌어요. (자막은 7일 동안만 보관돼요)'; return; }
  const title = roundName(c);   // 학기 과목의 회차면 '과목 이름 · N회차' — 파일 이름에도 회차가 들어간다(B-20)
  if (!list.length) { $('dlInfo').textContent = (title || '제목 없음') + ' · 아직 저장된 자막이 없어요.'; return; }
  const del = deleteText(tsMs(c.updatedAt));
  $('dlInfo').textContent = [title || '제목 없음', segDay(list[0]), '문장 ' + list.length + '개', del].filter(Boolean).join(' · ');
  const langs = usedLangs(list);
  const add = (label, pick, ghost) => {
    const b = document.createElement('button');
    b.className = 'btn' + (ghost ? ' ghost' : '');
    b.textContent = label;
    b.onclick = () => saveTxt(dlName(title, list, pick), dlText(title, list, pick, '\r\n'));
    $('dlBtns').appendChild(b);
  };
  if (langs.length) add('⬇ 한국어 + 모든 번역 (한 파일)', 'all');
  add('⬇ 한국어만', 'ko', langs.length > 0);
  if (langs.length) {
    const hint = document.createElement('div');
    hint.className = 'muted'; hint.textContent = '학생에게 보낼 때 — 학생 언어 + 한국어';
    $('dlBtns').appendChild(hint);
    langs.forEach(l => add('⬇ ' + (LANG_KO[l] || l) + ' (' + LANG_NAMES[l] + ') + 한국어', l, true));
  }
}
function closeDownload() { dlSeq++; show('dlBox', false); }
$('btnDl').onclick = () => { if (classCode) openDownload(classCode); };
$('btnDlEnd').onclick = () => { if (classCode) openDownload(classCode); };
$('btnDlClose').onclick = closeDownload;
$('dlBox').onclick = e => { if (e.target === $('dlBox')) closeDownload(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('dlBox').classList.contains('hidden')) closeDownload(); });
