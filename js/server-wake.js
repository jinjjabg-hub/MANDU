// MANDU — 잠든 서버 깨우기 · 번역을 오래 기다릴 때 안내 · 오래 기다린 사람 세기
// index.html에서 불러오는 순서가 중요하다(CLAUDE.md 참고). 이 파일은 함수만 정의하고, 처음 깨우기는 js/app-start.js 가 부른다.
//
// 왜: 서버(Render 무료)는 15분 동안 요청이 없으면 잠들고, 깨어나는 데 보통 49초·길면 63초가 걸린다(2026-12에 39번 잰 값).
//     깨우는 요청을 받지 않고 바로 거절할 때도 있다(429). 예전엔 앱을 열 때 한 번만 깨워 봐서 거절당하면 서버가 계속 잤고,
//     그동안 받는 사람은 '번역 중...'만, 보낸 사람은 아무것도 못 보다가 1분 뒤 '번역하지 못했어요'를 봤다.
// 하는 일: ① 깨어날 때까지 몇 번 더 깨운다 ② 6초 넘게 기다리면 이유를 알린다 ③ 기다린 사람을 세어 운영자 화면에 보여 준다
// 마주보기 통역(talk/index.html '잠든 서버 깨우기')·만두 클래스(class/common.js 같은 이름)도 같은 방식·같은 시간이다. 그 화면들은 이 파일을 불러오지 않는다
// — 시간이나 안내 문구를 바꿀 때는 세 곳을 함께(시간이 같은지는 tests/frontend/check.mjs 가 본다).

// ── ① 깨우기 ──
// 짧은 사이에 요청이 몰리면 Render 가 더 거절할 수 있다 → 자는 동안에는 깨우는 일(wakeServer) 하나만 서버를 부르고, 나머지는 그 결과를 같이 기다린다.
const SERVER_NAP_MS=10*60*1000;                    // 서버가 답한 지 이만큼 지났으면 잠들었을 수 있다(실제로는 15분)
const WAKE_WAITS=[4000,8000,15000,30000,30000];    // 못 깨웠으면 이만큼 쉬고 다시(모두 약 1분 30초)
const WAKE_ANSWER_MS=75000;                        // 한 번 부르고 답을 기다리는 시간 — 깨어나는 데 걸리는 시간보다 길게
let _serverOkAt=0,_wokeAt=0,_waking=null;          // 마지막으로 답한 때 · 자다가 깨어난 때 · 깨우는 중이면 그 일(Promise)

// 서버가 답했다 = 깨어 있다
function serverAnswered(){
  if(serverMayNap())_wokeAt=Date.now();
  _serverOkAt=Date.now();
  _waitSendSoon();   // 자는 동안 모아 둔 기록(③)을 보낸다
}
function serverMayNap(){return Date.now()-_serverOkAt>SERVER_NAP_MS;}
// 깨어나는 중이거나 방금 깨어났다 → 기다리던 번역이 곧 올 수 있다. 35초: 보낸 사람 휴대폰은 길면 30초 쉬었다가 깨어난 것을 안다
function serverWaking(){return serverMayNap()?!!_waking:Date.now()-_wokeAt<35000;}

// 서버를 깨운다 → 깨어나면 true, 여러 번 해도 안 되면 false. 이미 깨우는 중이면 그 일을 같이 기다린다
function wakeServer(){
  if(!_waking)_waking=_wakeLoop().then(function(ok){_waking=null;return ok;});
  return _waking;
}
// 앱을 켜 둔 채 오래 쉬었으면 깨운다 — 화면으로 돌아올 때·인터넷이 다시 이어질 때(js/app-start.js), 대화방을 열 때(js/chat.js), 번역을 기다릴 때(②)
function wakeServerIfIdle(){if(serverMayNap())wakeServer();}
async function _wakeLoop(){
  let refused=false;
  for(let i=0;;i++){
    if(await _ping())return true;
    if(navigator.onLine===false)return false;   // 인터넷이 끊겼다 — 이어지면 다시 깨운다
    if(i>=WAKE_WAITS.length){if(refused)_waitNote('wake_fail');return false;}
    // 두 번 연달아 실패 — 서버의 거절인지 인터넷 문제인지. 거절한 답은 브라우저가 앱에 보여 주지 않아 둘 다 그냥 '실패'로 보인다
    // → 내용을 못 읽는 방식(no-cors)으로 불러서 무엇이든 답이 오면 인터넷은 되는 것이다
    if(i===1&&await _callServer('no-cors',function(){return true;})){refused=true;_waitNote('wake_refused');}
    await new Promise(function(r){setTimeout(r,WAKE_WAITS[i]);});
  }
}
async function _ping(){
  const d=await _callServer('cors',function(r){return r.ok?r.json():null;});
  if(!d)return false;
  serverAnswered();
  try{_usePing(d);}catch(e){_reportError('js',(e&&e.message)||e,'');}   // 설정을 적용하다 난 오류를 '못 깨움'으로 여기지 않게
  return true;
}
// 서버를 한 번 부른다 → use(답)의 결과. 답이 없으면 null
/** @param {RequestMode} mode @param {function(Response):any} use */
function _callServer(mode,use){
  const c=new AbortController(),tm=setTimeout(function(){c.abort();},WAKE_ANSWER_MS);
  return fetch(SERVER_URL+'/api/ping',{mode:mode,cache:'no-store',signal:c.signal}).then(use).catch(function(){return null;}).finally(function(){clearTimeout(tm);});
}
// 깨우면서 함께 받는 서버 설정: AI 번역을 쓸 수 있는지·대화 보관 기간 메뉴·플랜 한도·로그인 방법
function _usePing(d){
  window._aiAvailable=!!d.ai;initAiTranslate();
  window._roomKeepOn=!!d.roomKeep;   // 대화 보관 기간 메뉴 (js/room-keep.js)
  window._overageFrom=d.overageFrom||null;
  // 플랜 한도는 서버 값을 기준으로 (숫자만 받아들임)
  if(d.planLimits&&typeof d.planLimits==='object'){
    Object.keys(d.planLimits).forEach(function(k){const v=d.planLimits[k];if(typeof v==='number'&&v>=0)PLAN_LIMITS[k]=v;});
  }
  initLoginOptions(d);
}

// 로그인 토큰을 붙여 서버에 보낸다(번역·알림) → 서버의 답. 끝내 안 되면 마지막 답이나 null
// 서버가 깨어 있는데 오류(5xx)거나 연결이 안 되면 쉬었다가 다시 보낸다. 자고 있으면 깨어날 때까지 기다렸다가 바로 보낸다(두 번, 약 3분까지 깨워 본다).
// quick: 사람이 눌러서 보낸 것 — 자는 서버 때문이 아니면 오래 기다리게 하지 않고 바로 끝낸다
async function serverSend(path,body,quick){
  const waits=[2000,4000,8000,15000,30000];
  for(let i=0;;i++){
    if(!currentUser)return null;   // 그 사이 로그아웃했다
    let res=null;
    try{
      const idToken=await currentUser.getIdToken();
      res=await fetch(SERVER_URL+path,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+idToken},body:JSON.stringify(body)});
      serverAnswered();
    }catch(e){}
    if(res&&res.status<500)return res;
    const nap=serverMayNap(),offline=navigator.onLine===false;
    if(i>=waits.length||(quick&&(!nap||offline)))return res;
    if(nap&&await wakeServer())continue;
    if(nap&&!offline&&i)return res;
    await new Promise(function(r){setTimeout(r,waits[i]);});
  }
}

// ── ② 오래 기다릴 때 안내 ──
const WAIT_SAY_SEC=6,WAIT_LONG_SEC=30;   // 깨어 있는 서버의 번역은 보통 1~3초에 온다
function serverNapText(){return _L('번역을 준비하고 있어요. 처음 한 번은 1분쯤 걸려요','Getting the translation ready. The first time takes about a minute');}
// 화면에서 번역을 기다리기 시작하면 부른다(js/send-translate.js). 6초가 넘도록 서버가 답이 없으면 say() 로 이유를 알린다.
// 서버는 깨어 있는데 번역만 조금 늦는 것은 알리지도 세지도 않는다. 화면을 보고 있지 않은 동안은 기다린 시간에 넣지 않는다.
// still(): 아직 기다리는 중인지 · held(): 서버가 아니라 메시지 저장(인터넷)을 기다리는 중인지
function watchTrWait(still,say,held){
  wakeServerIfIdle();
  countTrWait('all');
  let sec=0,said=false,long=false;
  const tick=function(){
    if(!still())return;
    if(held&&held())sec=0;
    else if(!document.hidden)sec++;
    if(!said&&sec>=WAIT_SAY_SEC&&serverMayNap()&&navigator.onLine!==false){said=true;say();countTrWait('slow');}
    if(said&&!long&&sec>=WAIT_LONG_SEC){long=true;countTrWait('long');}
    setTimeout(tick,1000);
  };
  setTimeout(tick,1000);
}

// ── ③ 오래 기다린 사람 세기 ──
// 왜: 무료 서버를 계속 쓸지, 잠들지 않는 서버로 바꿀지 숫자를 보고 정하려고.
// 보내는 것은 아래 이름과 횟수뿐이다(메시지·언어·상대는 보내지 않는다). 손님(g)과 회원(m)을 따로 센다 — 서버 server/funnel_stats.py FUNNEL_WAIT_EVENTS 와 같게
//  wait_g_all 번역을 기다린 사람 모두(하루 한 번) · slow 6초 넘게 기다려 안내가 뜸 · long 30초 넘게 · fail 끝내 못 받음
//  wake_refused 서버가 깨우기를 거절함 · wake_fail 여러 번 해도 못 깨움
// 서버가 자는 동안에는 이 기록도 보낼 수 없다 → 기기(mandu_waits)에 모아 두었다가 서버가 답하면 보낸다. 기다리다 앱을 닫은 사람은 다음에 열 때 세어진다.
function countTrWait(step){
  if(!currentUser)return;
  const who=currentUser.isAnonymous?'g':'m';
  if(step==='all'){
    const s=_waitLoad(),today=new Date().toDateString()+' '+currentUser.uid;
    if(s.day[who]===today)return;
    s.day[who]=today;_waitStore(s);
  }
  _waitNote('wait_'+who+'_'+step);
}
function _waitLoad(){
  let s=null;try{s=JSON.parse(localStorage.getItem('mandu_waits')||'null');}catch(e){}
  return {q:(s&&s.q)||{},day:(s&&s.day)||{}};
}
function _waitStore(s){try{localStorage.setItem('mandu_waits',JSON.stringify(s));}catch(e){}}
function _waitPut(ev,n){const s=_waitLoad();s.q[ev]=Math.min((s.q[ev]||0)+n,50);_waitStore(s);}   // 서버는 한 번에 50까지 받는다
function _waitNote(ev){_waitPut(ev,1);_waitSendSoon();}
let _waitTm=null;
function _waitSendSoon(){clearTimeout(_waitTm);_waitTm=setTimeout(_waitSend,4000);}   // 번역이 먼저 가게 조금 뒤에, 여러 개면 모아서
async function _waitSend(){
  if(!currentUser||serverMayNap())return;
  const s=_waitLoad(),q=s.q;s.q={};
  if(!Object.keys(q).length)return;
  _waitStore(s);
  for(const ev of Object.keys(q)){
    const r=await _serverPost('/api/funnel/event',{ev:ev,n:q[ev]},true);
    if(!r.ok)_waitPut(ev,q[ev]);   // 다음에 서버가 답할 때 다시 보낸다
  }
}
// 운영자 화면 '서버가 깨어나기를 기다린 사람' — js/referral.js _appendFunnelStats 가 서버 /api/admin/funnel 의 답(d)으로 부른다
function _appendWaitStats(body,d){
  const tot=d.total||{},u=function(ev){return (tot[ev]&&tot[ev].u)||0;},n=function(v){return v.toLocaleString();};
  const td='padding:5px 4px;border-bottom:1px solid var(--outline-variant);text-align:right;white-space:nowrap;';
  const cell=function(who,step){
    const v=u('wait_'+who+'_'+step),all=u('wait_'+who+'_all');
    return n(v)+'명'+(step!=='all'&&all?' ('+Math.round(v*100/all)+'%)':'');
  };
  let rows='<tr style="color:var(--outline);"><td style="'+td+'text-align:left;">기다린 시간</td><td style="'+td+'">손님</td><td style="'+td+'">회원</td></tr>';
  [['all','번역을 쓴 사람'],['slow','└ 6초 넘게 (안내가 뜸)'],['long','└ 30초 넘게'],['fail','└ 끝내 못 받음']].forEach(function(x){
    rows+='<tr><td style="'+td+'text-align:left;">'+x[1]+'</td><td style="'+td+'">'+cell('g',x[0])+'</td><td style="'+td+'">'+cell('m',x[0])+'</td></tr>';
  });
  const sec=document.createElement('div');
  sec.innerHTML='<div style="font-weight:800;margin:20px 0 4px;">서버가 깨어나기를 기다린 사람 (최근 '+d.days+'일)</div>'+
    '<div style="margin-bottom:6px;">번역을 쓴 손님 '+cell('g','all')+' 중 30초 넘게 기다린 손님 <b>'+cell('g','long')+'</b></div>'+
    '<div style="overflow-x:auto;"><table style="border-collapse:collapse;width:100%;">'+rows+'</table></div>'+
    '<div style="margin-top:6px;">서버가 깨우기를 거절함 '+n(u('wake_refused'))+'명 · 여러 번 해도 못 깨움 '+n(u('wake_fail'))+'명</div>'+
    '<div style="margin-top:8px;color:var(--outline);font-size:12px;">무료 서버는 15분 동안 아무도 쓰지 않으면 잠들고, 깨어나는 데 1분쯤 걸려요. 오래 기다린 손님이 계속 나오면 잠들지 않는 서버로 바꿀지 정할 때 보는 숫자예요. '+
    '서버가 깨어 있을 때 조금 늦은 번역은 세지 않아요. 사람 수는 하루 기준이라 같은 사람이 며칠 쓰면 여러 번 세요. 마주보기 통역과 만두 클래스 교수님 화면에서 기다린 것은 회원 칸에 들어가요(손님·학생도 함께 기다린 거예요). 이번 업데이트 이후부터 쌓여요.</div>';
  body.appendChild(sec);
}
