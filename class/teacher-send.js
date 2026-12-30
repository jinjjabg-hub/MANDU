// 만두 클래스 — 교수님 화면(class/teacher.html)이 서버와 주고받는 일: 서버가 잠들지 않게 하기 · 문장 보내기(한국어 먼저, 번역은 되는 대로) · 기다린 횟수 세기.
// 불러오는 순서: common.js → 이 파일 → teacher.js. 여기서는 함수와 값만 만든다 — me·mode·classRef·teachOk 는 teacher.js 것이라 이 파일을 불러올 때는 아직 없다.
// 불러오자마자 하는 일(처음 깨우기·타이머·화면 만지기 감지)은 teacher.js '잠든 서버'에 둔다. 고치면 teacher.html 의 teacher-send.js?v= 를 1 올린다.

const within = (job, ms) => Promise.race([job, sleep(ms)]);   // ms 안에 끝나지 않으면 undefined

// ── 서버가 잠들지 않게 (감사 ST-02, 깨우기는 common.js) ─────────────────
// 1분마다 보고(keepAwake), 서버가 답한 지 8분이 지났으면 부른다 → 쉬는 시간 뒤 첫 문장도 바로 번역된다. 발표 자료를 띄우느라 이 탭이 안 보여도 부른다.
// 끝난 수업과, 6시간 동안 만지지도 말하지도 않은 화면은 부르지 않는다(무료 시간 아끼기 — talk/index.html 과 같은 시간).
// 예전엔 10분마다 한 번이라 그때 인터넷이 잠깐만 끊겨도 서버가 잠들었고(다음 번은 20분째), 페이지를 연 지 12시간이 지나면 멈춰서
// 켜 둔 채 밤을 넘긴 강의실 PC에서는 수업 중에 잠들었다.
const KEEP_MS = 8 * 60e3, LEFT_ON_MS = 6 * 3600e3;
let usedAt = Date.now();   // 마지막으로 만지거나 말한 때
const inUse = () => !!me && teachOk !== false && mode !== 'ended';
function wakeIfIdle() { if (inUse() && mayNap()) wakeServer(); }
function used() { usedAt = Date.now(); wakeIfIdle(); }
async function keepAwake() {
  if (inUse() && Date.now() - usedAt < LEFT_ON_MS && Date.now() - okAt > KEEP_MS) await wakeServer();
  if (!mayNap()) { flushLate(); sendWaits(); }
}
// 수업 화면 안내(#napNote) — 지금 상태대로 1초마다. 깨어 있는 서버는 1초 안에 답하므로 깨운 지 6초가 넘었을 때만 띄운다
function paintNap() {
  const t = !mayNap() || !inUse() ? ''
    : wakeEnd === 'asleep' ? '⚠ 번역 서버가 아직 답하지 않아요. 한국어 자막은 그대로 나가고, 서버는 계속 깨우고 있어요. 깨어나면 번역을 더할게요.'
    : waking && Date.now() - wakeFrom >= 6000 ? '⏳ 번역 서버를 깨우는 중이에요. 처음 한 번은 1분쯤 걸려요. 한국어 자막은 바로 나가고 번역은 저절로 더해지니, 그대로 수업하셔도 돼요.'
    : '';
  if ($('napNote').textContent !== t) { $('napNote').textContent = t; show('napNote', !!t); }
}

// ── 문장 보내기 (서버가 번역 + 저장) ───────────────────────
// 번역이 늦으면 한국어부터 보내고, 번역은 되는 대로 같은 문장에 더한다 → 학생 화면도 저절로 바뀐다 (감사 ST-02)
//  · 서버가 자고 있으면: 깨우기 시작한 지 3초까지만 기다려 보고 한국어부터(그 뒤 문장은 바로). 번역은 서버가 깨어난 뒤에(아래 '늦은 번역')
//  · 깨어 있는데 10초가 넘거나 답이 없으면: 한국어부터 보내고 조금 뒤 다시. 서버는 AI 번역을 8초까지만 기다리고 구글 번역으로 채우므로
//    (mandu-server class_translate.py CLASS_AI_TIMEOUT) 보통 10초 안에 답한다
// 예전엔 한국어만 보내고 끝이라, 서버가 자는 동안(보통 49초) 말한 문장은 끝까지 번역되지 않았다.
const TR_TIMEOUT = 10000, NAP_PEEK = 3000;
let lastT = 0, recent = [];
async function sendSegment(text) {
  let t = Date.now(); if (t <= lastT) t = lastT + 1; lastT = t;
  const id = String(t);
  const s = {id, t, text, context: recent.slice(-2), line: addLine(text), room: classCode, ref: classRef.collection('segments').doc(id), tries: 0, done: false};
  recent.push(text); if (recent.length > 5) recent.shift();
  usedAt = Date.now();
  const ready = countNap(serverReady());
  const up = await within(ready, Math.max(0, wakeFrom + NAP_PEEK - Date.now())) === 'ok';
  const r = up ? await askTranslate(s) : {later: true};
  if (r.ok) { flushLate(); return; }
  if (r.why) classReport('번역 요청', r.why);
  if (r.later) {
    late.push(s); late.splice(0, late.length - LATE_MAX).forEach(giveUp);
    setTimeout(flushLate, up ? 5000 : 0);   // 5초: 늦게라도 끝내고 있을 서버를 기다려 준다
  }
  // 한국어만이라도 학생에게 보낸다. err: 2 = 번역이 곧 더해진다(학생 화면에 '번역하는 중'), 1 = 번역하지 못했다
  try {
    await s.ref.set({ko: text, t, err: r.later ? 2 : 1}, {merge: true});
    if (!s.done) markLine(s.line, {fallback: true, later: r.later});
  } catch (e) { markLine(s.line, {failed: true}); classReport('한국어 자막 저장', e); }
}
// 한 문장의 번역을 서버에 부탁한다(세 번까지) → {ok} 또는 {why: 마지막 실패 이유(자막 글은 넣지 않는다), later: 나중에 다시 해 볼 만한지}
/** @returns {Promise<{ok?: boolean, why?: any, later?: boolean}>} */
async function askTranslate(s) {
  /** @type {any} */
  let why = '';
  let later = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await sleep(1200 * attempt);
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TR_TIMEOUT);
    try {
      const tok = await me.getIdToken();
      const res = await fetch(SERVER + '/api/class/translate', {
        method: 'POST', headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok},
        body: JSON.stringify({room: s.room, id: s.id, text: s.text, context: s.context}), signal: ctl.signal
      });
      serverAnswered();
      if (res.ok) { s.done = true; markLine(s.line, await res.json()); return {ok: true}; }
      const j = await res.json().catch(() => ({}));
      why = 'HTTP ' + res.status + ((j.detail || {}).code ? ' ' + j.detail.code : '');
      later = res.status >= 500 || res.status === 429;
      if (res.status === 403) {
        if ((j.detail || {}).code === 'NOT_TEACHER' && !notTeacherShown) { notTeacher(); alert('이 계정은 아직 수업 번역이 허용되지 않았어요. 관리자에게 문의해 주세요. (한국어 자막만 나갑니다)'); }
        break;
      }
      if (res.status === 400 || res.status === 409 || res.status === 413) break;
    } catch (e) {
      okAt = 0; later = true;   // 답이 없었다 → 다음에 보내기 전에 깨어 있는지부터 본다
      why = e;
      if (ctl.signal.aborted) { why = 'TIMEOUT ' + TR_TIMEOUT / 1000 + '초 — 한국어 먼저 보냄'; break; }   // 바로 다시 보내면 같은 문장을 두 번 번역할 수 있다
    } finally { clearTimeout(timer); }
  }
  return {why, later};
}
// ── 늦은 번역 — 한국어만 먼저 보낸 문장에 번역 더하기 ──
// 서버가 깨어나면 말한 차례대로 3개씩 보낸다. 서버가 깨어 있는데도 세 번 실패했거나 50개 넘게 밀린 문장은 '번역하지 못함'으로 둔다.
const LATE_MAX = 50, LATE_TRIES = 3;
let late = [], lateBusy = false;
async function flushLate() {
  if (lateBusy || !late.length || !me) return;
  lateBusy = true;
  let again = [];
  try {
    while (late.length && !again.length && await serverReady() === 'ok') {
      const some = late.splice(0, 3), left = await Promise.all(some.map(lateOne));
      again = some.filter((s, i) => left[i]);
    }
  } finally { lateBusy = false; }
  late.unshift(...again);
  if (again.length) setTimeout(flushLate, 15000);
}
async function lateOne(s) {   // → 조금 뒤 다시 해 볼 문장이면 true
  // 기다리다 그만둔 요청을 서버가 끝까지 처리했을 수 있다(engine 은 서버만 쓰는 칸) → 다시 보내지 않는다. 두 번 번역하면 교수님 하루 한도에서도 두 번 빠진다
  const d = await s.ref.get().then(x => x.data() || {}, () => ({}));
  if (d.engine) {
    const missing = Object.keys(d.why || {});
    s.done = true; markLine(s.line, {tr: d.tr, targets: [...Object.keys(d.tr || {}), ...missing], missing});
    return false;
  }
  const r = await askTranslate(s);
  if (r.ok) return false;
  if (r.later && ++s.tries < LATE_TRIES) return true;
  classReport('번역 요청', r.why);
  giveUp(s);
  return false;
}
function giveUp(s) {   // 번역을 더하지 못하고 끝난 문장 — 학생이 [앞부분 번역하기]로 채울 수 있다
  s.done = true; markLine(s.line, {fallback: true});
  s.ref.set({ko: s.text, t: s.t, err: 1}, {merge: true}).catch(() => {});
}

// ── 교수님 화면의 문장 줄 ──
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
  if (d.fallback) {
    st.textContent = d.later ? '⏳ 한국어 먼저 보냄 — 번역은 서버가 준비되면 더해져요' : '⚠ 번역 서버 응답 없음 — 한국어만 전송';
    st.classList.toggle('err', !d.later);
    return;
  }
  if (!d.targets || !d.targets.length) { st.textContent = d.capped ? '⚠ 오늘 번역 한도 초과 — 한국어만 전송' : '✓ 전송 (번역이 필요한 학생 없음 → 한국어만)'; return; }   // 한국어(자막만) 학생은 있어도 번역할 언어가 아니다(감사 B-10)
  st.textContent = '✓ ' + d.targets.map(l => (d.tr && d.tr[l] ? '' : '⚠') + (LANG_NAMES[l] || l)).join(' · ');
  if (d.missing && d.missing.length) st.classList.add('err');
}

// ── 서버가 깨어나기를 기다린 교수님 세기 ──────────────────────
// 메신저(js/server-wake.js ③)와 같은 이름·같은 보관 자리(mandu_waits)라 운영자 화면 '서버가 깨어나기를 기다린 사람'의 회원 칸에 함께 들어간다.
// 보내는 것은 이름과 횟수뿐이다. 서버가 자는 동안에는 이 기록도 보낼 수 없어 모아 두었다가 깨어나면 보낸다(keepAwake).
function waitBox(use) {
  let s = null;
  try { s = JSON.parse(localStorage.getItem('mandu_waits') || 'null'); } catch (e) {}
  const box = {q: (s && s.q) || {}, day: (s && s.day) || {}}, out = use(box);
  try { localStorage.setItem('mandu_waits', JSON.stringify(box)); } catch (e) {}
  return out;
}
const countWait = (ev, n = 1) => waitBox(b => { b.q[ev] = Math.min((b.q[ev] || 0) + n, 50); });   // 서버는 한 번에 50까지 받는다
wakeCount = countWait;
let napCounting = false;
function countNap(job) {   // job = 서버가 깨어나기를 기다리는 일(serverReady) — 그대로 돌려준다
  const today = new Date().toDateString() + ' ' + me.uid;
  if (waitBox(b => { const first = b.day.m !== today; b.day.m = today; return first; })) countWait('wait_m_all');   // 하루 한 번
  if (!mayNap() || napCounting) return job;
  napCounting = true;
  const after = (sec, ev) => setTimeout(() => { if (navigator.onLine !== false) countWait(ev); }, sec * 1000);
  const tms = [after(6, 'wait_m_slow'), after(30, 'wait_m_long')];
  job.then(r => { napCounting = false; tms.forEach(x => clearTimeout(x)); if (r === 'asleep') countWait('wait_m_fail'); });
  return job;
}
async function sendWaits() {
  const q = waitBox(b => { const all = b.q; b.q = {}; return all; }), evs = Object.keys(q);   // 먼저 비운다 — 두 번 보내지 않게
  if (!evs.length) return;
  const tok = me ? await me.getIdToken().catch(() => '') : '';
  if (!tok) { evs.forEach(ev => countWait(ev, q[ev])); return; }
  evs.forEach(ev => fetch(SERVER + '/api/funnel/event', {method: 'POST', headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok}, body: JSON.stringify({ev, n: q[ev]})})
    .catch(() => countWait(ev, q[ev])));
}
