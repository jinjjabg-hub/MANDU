// MANDU — 추천인 제도, 운영자 화면(추천 현황·번역 차감 시뮬레이션), 날짜 도우미(getYearMonth 등)
// index.html에서 옮김. 파일 순서가 중요하다: index.html이 불러오는 순서대로 실행된다(CLAUDE.md 참고).
// ── 추천인 제도 ─────────────────────────────────────────────
// 서버가 기록·보너스 지급을 맡는다(회원이 직접 고칠 수 없게). 추천 관계는 운영자만 관리자 화면에서 본다.
async function _serverGet(path){
  for(let attempt=0;attempt<3;attempt++){
    try{
      const res=await fetch(SERVER_URL+path,{headers:{Authorization:'Bearer '+await currentUser.getIdToken()}});
      if(res.ok)return {ok:true,data:await res.json()};
      if(res.status<500)return {ok:false,status:res.status};
    }catch(e){}
    if(attempt<2)await new Promise(function(r){setTimeout(r,2500+attempt*2500);});
  }
  return {ok:false,status:0};
}
let _refMe=null;
function _fmtDate(iso){const d=new Date(iso);return isNaN(d.getTime())?'':(d.getMonth()+1)+'/'+d.getDate();}
// 관리자 메뉴는 서버가 관리자라고 확인해 줄 때만 보인다. 확인 전·실패·계정을 바꿔 로그인했을 때는 먼저 숨긴다
// (예전엔 관리자가 로그아웃한 뒤 같은 휴대폰에서 다른 사람이 로그인하면 앱을 다시 열 때까지 관리자 메뉴가 남아 있었다)
const _ADMIN_ROWS=['ref-admin-row','err-admin-row','trsim-admin-row','langcmp-admin-row'];
function _hideAdminRows(){_ADMIN_ROWS.forEach(function(id){const e=document.getElementById(id);if(e)e.style.display='none';});}
async function initReferral(){
  _hideAdminRows();_refMe=null;
  if(!currentUser||currentUser.isAnonymous)return;
  const set=function(id,v){const e=document.getElementById(id);if(e)e.textContent=v;};
  const show=function(id,on){const e=document.getElementById(id);if(e)e.style.display=on?'':'none';};
  set('ref-section-label',_L('추천','Referrals'));
  set('ref-link-label',_L('내 추천 링크 복사','Copy my referral link'));
  set('ref-link-sub',_L('이 링크로 가입하면 추천인으로 기록돼요','People who sign up with this link are recorded as referred by you'));
  set('ref-claim-label',_L('추천인 입력하기','Enter who referred you'));
  set('ref-admin-label',_L('추천 현황 (관리자)','Referrals (admin)'));
  set('ref-admin-sub',_L('누가 누구를 통해 가입했는지 · 결제 · 감사장','Who referred whom · payments · thank-you notes'));
  show('ref-section-label',true);show('ref-card',true);
  const r=await _serverGet('/api/referral/me');
  if(!r.ok)return;
  _refMe=r.data;
  show('ref-claim-row',!!_refMe.canClaim);
  if(_refMe.canClaim)set('ref-claim-sub',_L('{d}까지 · 입력하면 보너스 5천 자','Until {d} · get a 5,000-character bonus',{d:_fmtDate(_refMe.claimUntil)}));
  const info=[];
  if(_refMe.referred&&_refMe.referrerManduid)info.push(_L('추천인 @{id}','Referred by @{id}',{id:_refMe.referrerManduid}));
  if(_refMe.bonus>0)info.push(_L('보너스 {n}자 · {d}까지','Bonus {n} chars · until {d}',{n:_refMe.bonus.toLocaleString(),d:_fmtDate(_refMe.bonusExpiresAt)}));
  show('ref-info-row',info.length>0);
  if(info.length){set('ref-info-label',info[0]);set('ref-info-sub',info.slice(1).join(' · '));}
  show('ref-admin-row',!!_refMe.isAdmin);
  show('err-admin-row',!!_refMe.isAdmin);
  show('trsim-admin-row',!!_refMe.isAdmin);
  show('langcmp-admin-row',!!_refMe.isAdmin);
}
function copyReferralLink(){
  if(!currentManduid)return;
  _copyText('https://mandu.bizmy.net/?ref='+currentManduid,_L('추천 링크를 복사했어요. 카톡으로 보내 보세요','Referral link copied'));
}
async function claimReferral(code,method){
  const r=await _serverPost('/api/referral/claim',{code:code,method:method},true);
  if(r.ok&&r.data&&r.data.ok){
    try{localStorage.removeItem('mandu_ref');}catch(e){}
    showToast(_G('r_saved'));
    initReferral();renderUsageUI&&renderUsageUI();
    return true;
  }
  if(r.ok&&r.data&&r.data.code==='NOT_NEW_ACCOUNT')return false;
  // 서버 안내문은 한국어라, 오류 코드로 휴대폰 언어 문구를 고른다
  const errCode=r.data&&r.data.detail&&r.data.detail.code;
  const ek={REFERRER_NOT_FOUND:'e_notfound',SELF_REFERRAL:'e_self',REFERRAL_CYCLE:'e_cycle',CLAIM_EXPIRED:'e_expired',ALREADY_REFERRED:'e_already'}[errCode];
  showToast(_G(ek||'r_fail'));
  return false;
}
// 가입 직후: 링크·QR로 들어왔으면 자동 기록, 아니면 "추천해 준 분이 있나요?" 물어보기
async function afterNewAccountReferral(){
  if(!currentUser||currentUser.isAnonymous)return;
  let saved=null;try{saved=JSON.parse(localStorage.getItem('mandu_ref')||'null');}catch(e){}
  if(saved&&saved.id&&saved.id!==currentManduid&&Date.now()-saved.at<7*864e5){
    if(await claimReferral(saved.id,'link'))return;
  }
  // 예전엔 가입한 모두에게 추천인 입력 창을 띄웠다 → 가입 단계를 줄이려고 없앴다. 7일 안에 설정 > '추천인 입력'(ref-claim-row)에서 넣을 수 있다.
}
function askReferralCode(method){
  closeModSheet();
  const bd=document.createElement('div');bd.id='mod-sheet-bd';bd.className='mod-sheet-bd';bd.onclick=closeModSheet;
  const sh=document.createElement('div');sh.id='mod-sheet';sh.className='mod-sheet phone-sheet';
  sh.innerHTML='<div class="mod-sheet-title"></div><div style="padding:0 8px 4px;">'+
    '<div class="msg" id="ref-ask-desc" style="margin:0 2px 10px;"></div>'+
    '<div class="row"><input id="ref-code-input" type="text" autocomplete="off" autocapitalize="none" spellcheck="false"></div>'+
    '<button class="primary" id="ref-code-btn"></button>'+
    '<button class="mod-sheet-btn cancel" id="ref-skip-btn" style="width:100%;margin-top:6px;"></button></div>';
  document.body.appendChild(bd);document.body.appendChild(sh);
  sh.querySelector('.mod-sheet-title').textContent=_G('r_title');
  document.getElementById('ref-ask-desc').textContent=_G('r_desc');
  const inp=document.getElementById('ref-code-input');inp.placeholder='@'+_L('만두ID','ManduID');
  // 링크·QR로 들어왔던 가게(추천인) ID를 미리 채워 둔다 — 손님은 누구를 넣어야 할지 몰라도 바로 입력 가능
  try{const sv=JSON.parse(localStorage.getItem('mandu_ref')||'null');if(sv&&sv.id&&sv.id!==currentManduid)inp.value=sv.id;}catch(e){}
  const btn=document.getElementById('ref-code-btn');btn.textContent=_G('r_submit');
  btn.onclick=async function(){
    const v=inp.value.trim().replace(/^@/,'').toLowerCase();
    if(!/^[a-z0-9_]{3,20}$/.test(v)){showToast(_G('r_check'));return;}
    btn.disabled=true;
    if(await claimReferral(v,method))closeModSheet();
    btn.disabled=false;
  };
  const skip=document.getElementById('ref-skip-btn');
  skip.textContent=method==='signup'?_G('r_skip'):_G('r_cancel');
  skip.onclick=closeModSheet;
  setTimeout(function(){inp.focus();},60);
}
// 운영자 전용: 추천 현황 (A → B → C → D 줄기, 결제, 감사장 체크)
// ※ 이 아래 운영자 화면(추천 현황·번역 차감 시뮬레이션·AI vs 구글 비교)은 운영자만 보므로 한국어(일부 영어)만 둔다 — L_T 번역 대상 아님
let _refAdmin=null,_refAdminFilter='all';
async function openReferralAdmin(){
  closeReferralAdmin();
  const ov=document.createElement('div');ov.id='ref-admin';
  ov.style.cssText='position:fixed;inset:0;z-index:9000;background:var(--background);display:flex;flex-direction:column;';
  ov.innerHTML='<div style="display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid var(--outline-variant);">'+
    '<button class="back-btn" id="ref-admin-close"><span class="ms">arrow_back</span></button>'+
    '<div style="font-size:17px;font-weight:800;flex:1;" id="ref-admin-title"></div></div>'+
    '<div id="ref-admin-sum" style="padding:12px 16px 4px;"></div><div class="discover-chips" id="ref-admin-tabs"></div>'+
    '<div id="ref-admin-list" style="flex:1;overflow:auto;padding:6px 16px 24px;"><div class="discover-spinner"></div></div>';
  document.body.appendChild(ov);
  document.getElementById('ref-admin-close').onclick=closeReferralAdmin;
  document.getElementById('ref-admin-title').textContent=_L('추천 현황','Referrals');
  const r=await _serverGet('/api/admin/referrals');
  if(!r.ok){document.getElementById('ref-admin-list').textContent=_L('불러오지 못했어요 (관리자만 볼 수 있어요)','Could not load (admins only)');return;}
  _refAdmin=r.data;_renderReferralAdmin();
}
// 운영자 전용: 번역 차감 방식 시뮬레이션 (서버가 지난 30일 실제 데이터로 계산한 집계 숫자만 받는다)
async function openTranslationSim(){
  closeTranslationSim();
  const ov=document.createElement('div');ov.id='trsim-admin';
  ov.style.cssText='position:fixed;inset:0;z-index:9000;background:var(--background);display:flex;flex-direction:column;';
  ov.innerHTML='<div style="display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid var(--outline-variant);">'+
    '<button class="back-btn" onclick="closeTranslationSim()"><span class="ms">arrow_back</span></button>'+
    '<div style="font-size:17px;font-weight:800;flex:1;">번역 차감 시뮬레이션</div></div>'+
    '<div id="trsim-body" style="flex:1;overflow:auto;padding:12px 16px 32px;font-size:13px;line-height:1.6;"><div class="discover-spinner"></div><div style="text-align:center;color:var(--outline);">계산 중… (1분쯤 걸릴 수 있어요)</div></div>';
  document.body.appendChild(ov);
  const r=await _serverGet('/api/admin/translation-sim?days=30');
  const body=document.getElementById('trsim-body');if(!body)return;
  if(!r.ok){body.textContent='불러오지 못했어요 (관리자만 볼 수 있어요)';return;}
  const d=r.data,n=function(v){return Math.round(v||0).toLocaleString();};
  const td='padding:6px 4px;border-bottom:1px solid var(--outline-variant);text-align:right;white-space:nowrap;';
  const kv=function(o){return Object.keys(o||{}).sort().map(function(k){return k+': '+o[k]+'개';}).join(' · ')||'—';};
  let rows='';
  Object.keys(d.policies||{}).forEach(function(k){const p=d.policies[k];
    rows+='<tr><td style="'+td+'text-align:left;white-space:normal;">'+_esc(p.label)+'</td><td style="'+td+'">'+n(p.total)+'</td><td style="'+td+'">'+n(p.p50)+'</td><td style="'+td+'">'+n(p.p90)+'</td><td style="'+td+'">'+n(p.max)+'</td><td style="'+td+'">'+p.over_free+'명</td></tr>';});
  body.innerHTML='<div style="margin-bottom:12px;">지난 '+d.days+'일 · 대화방 '+n(d.rooms)+'개 · 메시지 '+n(d.messages)+'개(평균 '+d.avgMsgChars+'자) · 사람 '+n(d.people)+'명</div>'+
    '<div style="margin-bottom:4px;">방 인원: '+_esc(kv(d.roomSizes))+'</div>'+
    '<div style="margin-bottom:4px;">방 안 언어 수: '+_esc(kv(d.roomLangCounts))+'</div>'+
    '<div style="margin-bottom:12px;color:var(--outline);">번역 언어를 기록으로 확인한 사람 '+Math.round((d.langGuessedShare||0)*100)+'% (나머지는 같은 방 사람들 언어로 추정) · AI 번역 비율 '+Math.round((d.aiShare||0)*100)+'%</div>'+
    '<div style="font-weight:800;margin:8px 0 4px;">차감 방식별 사용자 부담 (글자)</div>'+
    '<div style="overflow-x:auto;"><table style="border-collapse:collapse;width:100%;"><tr style="color:var(--outline);"><td style="'+td+'text-align:left;">방식</td><td style="'+td+'">전체</td><td style="'+td+'">중간값</td><td style="'+td+'">상위10%</td><td style="'+td+'">최대</td><td style="'+td+'">무료 한도 초과</td></tr>'+rows+'</table></div>'+
    '<div style="font-weight:800;margin:16px 0 4px;">만두 번역 원가 (추정)</div>'+
    '<div>지금 구조(받는 사람마다 호출): <b>'+n(d.costWon.now)+'원</b><br>언어별 1번만 호출: <b>'+n(d.costWon.perLanguage)+'원</b></div>'+
    '<div style="font-weight:800;margin:16px 0 4px;">실제 기록(지금 방식으로 실제 차감된 것)</div>'+
    '<div>번역 '+n(d.actual.events)+'건 · '+n(d.actual.chars)+'자 (채팅 '+n(d.actual.chat_chars)+'자) · 캐시 적중 '+n(d.actual.cache_hits)+'건</div>'+
    '<div style="margin-top:12px;color:var(--outline);font-size:12px;">시뮬레이션은 메시지마다 번역한다고 가정해서, 앱 안 사전·캐시로 건너뛴 번역이 있는 실제 기록보다 조금 클 수 있어요. 원가는 구글 100만 자당 $20, AI(Haiku 5.5) 토큰 단가, 환율 1,400원 기준 추정치예요.</div>';
  _appendRouteStats(body).then(function(){return _appendClassUsage(body);}).then(function(){return _appendCacheStats(body);}).then(function(){return _appendLoginStats(body);}).then(function(){return _appendErrorStats(body);});
}
// 운영자 전용: 번역 경로별 호출 수 (지난 30일) — "읽을 때 번역"을 없애도 되는지 판단용 (서버 /api/admin/route-stats)
// 채팅의 읽을 때 번역(read_shared·read_chat·read_older)이 한동안 0에 가까우면 지난 메시지가 다 보낼 때 번역으로 넘어간 것이다.
async function _appendRouteStats(body){
  const r=await _serverGet('/api/admin/route-stats?days=30');
  if(!r.ok||!body.isConnected)return;
  const d=r.data,n=function(v){return Math.round(v||0).toLocaleString();};
  const NAMES={send:'보낼 때 번역',read_shared:'읽을 때 · 공용(메시지별 1번)',read_chat:'읽을 때 · 예전 방식(채팅)',read_older:'읽을 때 · 지난 메시지 버튼',
    read_system:'시스템 안내',read_ai_retry:'AI로 다시 번역',read_dict_preview:'내 사전 미리보기',read_dict_save:'내 사전 저장'};
  const td='padding:5px 4px;border-bottom:1px solid var(--outline-variant);text-align:right;white-space:nowrap;';
  const keys=Object.keys(d.total||{}).sort(function(a,b){return (d.total[b]||0)-(d.total[a]||0);});
  const recent=(d.daily||[]).slice(0,7).reverse();
  let rows='<tr style="color:var(--outline);"><td style="'+td+'text-align:left;">경로</td><td style="'+td+'">30일</td>'+recent.map(function(x){return '<td style="'+td+'">'+_esc(x.day.slice(4,6)+'/'+x.day.slice(6))+'</td>';}).join('')+'</tr>';
  keys.forEach(function(k){
    rows+='<tr><td style="'+td+'text-align:left;white-space:normal;">'+_esc(NAMES[k]||k)+'</td><td style="'+td+'">'+n(d.total[k])+'</td>'+
      recent.map(function(x){return '<td style="'+td+'">'+n((x.counts||{})[k])+'</td>';}).join('')+'</tr>';
  });
  const sec=document.createElement('div');
  sec.innerHTML='<div style="font-weight:800;margin:20px 0 4px;">번역 경로별 호출 수 (지난 30일)</div>'+
    '<div style="margin-bottom:6px;">채팅 읽을 때 번역 <b>'+n(d.readChat)+'</b>번 · 보낼 때 번역 <b>'+n(d.send)+'</b>번</div>'+
    (d.speed&&d.speed.n?'<div style="margin-bottom:6px;">번역 속도(최근 7일, 서버가 쓴 시간): 평균 <b>'+(d.speed.ms/d.speed.n/1000).toFixed(1)+'초</b> · 3초 넘은 번역 '+n(d.speed.slow)+'번 / '+n(d.speed.n)+'번 <span style="color:var(--outline);">(잠든 서버가 깨어나는 시간은 빠져 있어요)</span></div>':'')+
    (keys.length?'<div style="overflow-x:auto;"><table style="border-collapse:collapse;width:100%;">'+rows+'</table></div>':'<div style="color:var(--outline);">아직 기록이 없어요 (서버 업데이트 이후부터 쌓여요)</div>')+
    '<div style="margin-top:8px;color:var(--outline);font-size:12px;">채팅의 "읽을 때" 세 줄이 2주 넘게 거의 0이면, 지난 메시지가 모두 보낼 때 번역으로 넘어간 것이라 읽을 때 번역(채팅용)을 없애도 돼요. 내 사전·AI 다시 번역·시스템 안내는 계속 이 경로를 써요.</div>';
  body.appendChild(sec);
}
// 운영자 전용: 만두 클래스 수업별 번역 원가 (감사 FN-13, B-13) — 예전에는 교수님 화면에 원가·AI 토큰이 보였다(단가도 화면에 고정).
// 이제 교수님 화면은 문장 수·번역 언어 수만, 원가는 여기서만. 서버 /api/admin/class-usage(mandu-server server/class_usage.py)가
// 수업마다 기록된 모델의 단가로 계산한다. 수업은 마지막 변경 7일 뒤 지워지므로 최근 수업만 보인다. 수업 이름은 교수님이 쓴 글이라 _esc.
async function _appendClassUsage(body){
  const r=await _serverGet('/api/admin/class-usage');
  if(!r.ok||!body.isConnected)return;
  const d=r.data,t=d.total||{},n=function(v){return Math.round(v||0).toLocaleString();};
  const won=function(v){return v==null?'단가 모름':(v<100?v.toFixed(1):n(v))+'원';};
  const per=function(v){return v==null?'—':v.toFixed(2)+'원';};
  const td='padding:5px 4px;border-bottom:1px solid var(--outline-variant);text-align:right;white-space:nowrap;';
  const sub='color:var(--outline);font-size:11px;';
  const ST={ready:'대기',live:'송출 중',paused:'일시정지',ended:'끝남'};
  // 휴대폰에서도 원가가 먼저 보이게: 수업 · 문장 · 원가 · 문장당 · 언어 · 번역(모델·토큰)
  let rows='<tr style="color:var(--outline);"><td style="'+td+'text-align:left;">수업</td><td style="'+td+'">문장</td><td style="'+td+'">원가</td><td style="'+td+'">문장당</td><td style="'+td+'">언어</td><td style="'+td+'text-align:left;">번역</td></tr>';
  (d.rows||[]).forEach(function(x){
    const eng=x.model
      ?_esc(String(x.model).replace(/^claude-/,''))+'<div style="'+sub+'">토큰 입력 '+n(x.aiInTokens)+' · 출력 '+n(x.aiOutTokens)+(x.googleChars?' · 구글 '+n(x.googleChars)+'자':'')+'</div>'
      :'구글 번역<div style="'+sub+'">'+n(x.googleChars)+'자</div>';
    rows+='<tr><td style="'+td+'text-align:left;white-space:normal;">'+_esc(x.day)+' · '+_esc(x.code)+' <span style="color:var(--outline);">'+_esc(ST[x.status]||x.status)+'</span>'+
      (x.title?'<div style="'+sub+'">'+_esc(x.title)+'</div>':'')+'</td>'+
      '<td style="'+td+'">'+n(x.segments)+'</td><td style="'+td+'"><b>'+won(x.won)+'</b></td><td style="'+td+'">'+per(x.wonPerSeg)+'</td>'+
      '<td style="'+td+'">'+(x.langs==null?'—':n(x.langs))+'</td><td style="'+td+'text-align:left;white-space:normal;min-width:110px;">'+eng+'</td></tr>';
  });
  const unknown=t.unknownModels||[];
  const sec=document.createElement('div');
  sec.innerHTML='<div style="font-weight:800;margin:20px 0 4px;">만두 클래스 수업별 번역 원가 (추정)</div>'+
    '<div style="margin-bottom:6px;">남아 있는 수업 중 문장이 있는 수업 <b>'+n(t.classes)+'</b>개 · 문장 '+n(t.segments)+'개 · 원가 약 <b>'+n(t.won)+'원</b> · 문장당 약 '+per(t.wonPerSeg||0)+'</div>'+
    (unknown.length?'<div style="margin-bottom:6px;color:var(--error);">단가를 모르는 모델: '+_esc(unknown.join(', '))+' — 이 수업들은 원가 합계에서 빠졌어요. 서버 server/class_usage.py 의 CLASS_MODEL_USD_PER_M 에 단가를 넣어 주세요.</div>':'')+
    ((d.rows||[]).length?'<div style="overflow-x:auto;"><table style="border-collapse:collapse;width:100%;">'+rows+'</table></div>':'<div style="color:var(--outline);">아직 말한 문장이 있는 수업이 없어요</div>')+
    '<div style="margin-top:8px;color:var(--outline);font-size:12px;">AI 번역은 수업마다 기록된 모델의 토큰 단가, 구글 번역은 100만 자당 $20, 환율 '+n(d.wonPerUsd)+'원 기준 추정치예요. '+
    '"언어"는 그 수업에서 번역한 언어 수예요(이 기록을 시작하기 전 수업은 —). 수업은 마지막 변경 '+n(d.keepDays)+'일 뒤 지워져서 최근 수업만 보여요. 교수님 화면에는 원가 대신 문장 수·번역 언어 수만 보여요.</div>';
  body.appendChild(sec);
}
// 운영자 전용: 번역 반복 측정 — "번역 결과를 서버에 오래 저장해 두면 얼마나 아낄까?" (서버 /api/admin/cache-stats, mandu-server server/trstat.py)
// 실제로 번역 API를 부른 것 중 같은 문장+언어가 최근 30일 안에 이미 번역된 적 있는 몫을, 저장 조건별로 보여 준다.
async function _appendCacheStats(body){
  const r=await _serverGet('/api/admin/cache-stats?days=14');
  if(!r.ok||!body.isConnected)return;
  const d=r.data,n=function(v){return Math.round(v||0).toLocaleString();};
  const td='padding:5px 4px;border-bottom:1px solid var(--outline-variant);text-align:right;white-space:nowrap;';
  const ENG={google:'구글 번역',ai:'AI 번역'},KIND={read:'읽을 때 번역',send:'보낼 때 번역',class:'수업 자막(구글)'};
  let html='<div style="font-weight:800;margin:20px 0 4px;">번역 반복 측정 (공용 번역 저장소를 만들면 얼마나 아낄까)</div>'+
    '<div style="margin-bottom:6px;">지난 '+d.days+'일 중 기록 있는 날 <b>'+d.measuredDays+'</b>일'+(d.on?'':' · <b>측정 꺼짐</b>(TRSTAT_ON=0)')+'</div>';
  if(!d.measuredDays){
    html+='<div style="color:var(--outline);">아직 기록이 없어요 (서버 업데이트 이후 실제 번역이 일어나면 쌓여요)</div>';
  }else{
    ['google','ai'].forEach(function(e){const g=(d.engines||{})[e];if(!g||!g.calls)return;
      let rows='<tr style="color:var(--outline);"><td style="'+td+'text-align:left;">저장 조건</td><td style="'+td+'">아낀 횟수</td><td style="'+td+'">원가</td><td style="'+td+'">한 달</td></tr>';
      (g.scenarios||[]).forEach(function(x){
        rows+='<tr><td style="'+td+'text-align:left;white-space:normal;">'+_esc(x.label)+'</td><td style="'+td+'">'+n(x.calls)+' ('+x.pctCalls+'%)</td><td style="'+td+'"><b>'+x.pctCost+'%</b></td><td style="'+td+'">'+n(x.wonMonth)+'원</td></tr>';});
      html+='<div style="font-weight:700;margin:10px 0 2px;">'+_esc(ENG[e])+' — 실제 호출 '+n(g.calls)+'번 · '+n(g.chars)+'자 · 한 달 원가 추정 '+n(g.wonMonth)+'원</div>'+
        '<div style="overflow-x:auto;"><table style="border-collapse:collapse;width:100%;">'+rows+'</table></div>';
    });
    const ks=Object.keys(d.kinds||{}).filter(function(k){return d.kinds[k].calls;});
    if(ks.length){
      let rows='<tr style="color:var(--outline);"><td style="'+td+'text-align:left;">경로</td><td style="'+td+'">호출</td><td style="'+td+'">글자</td><td style="'+td+'">반복</td><td style="'+td+'">추천안</td></tr>';
      ks.forEach(function(k){const x=d.kinds[k];
        rows+='<tr><td style="'+td+'text-align:left;">'+_esc(KIND[k]||k)+'</td><td style="'+td+'">'+n(x.calls)+'</td><td style="'+td+'">'+n(x.chars)+'</td><td style="'+td+'">'+n(x.repChars)+'</td><td style="'+td+'">'+n(x.su3Chars)+'</td></tr>';});
      html+='<div style="font-weight:700;margin:10px 0 2px;">경로별</div><div style="overflow-x:auto;"><table style="border-collapse:collapse;width:100%;">'+rows+'</table></div>';
    }
  }
  html+='<div style="margin-top:8px;color:var(--outline);font-size:12px;">"원가"는 아꼈을 원가의 비율, "한 달"은 그 금액이에요(경로별 표는 글자 수). "원가" 칸이 핵심이에요. 1~2주 모은 뒤 구글 번역의 <b>추천안(짧은 말 + 3명 이상)</b>이 10% 이상이면 저장소를 만들 가치가 있어요. '+
    '"모두 저장"은 최대치일 뿐, 대화 내용을 서버에 오래 두게 되어 권하지 않아요. AI 번역은 앞 대화에 따라 결과가 달라져서 그대로 저장해 쓰기 어려워요(참고용). '+
    '원문·사용자 ID는 저장하지 않고 되돌릴 수 없는 지문만 30일 둬요. 끝나면 Render 환경변수 TRSTAT_ON=0 으로 꺼요.'+(d.skipped?' · 바빠서 건너뛴 기록 '+n(d.skipped)+'건':'')+'</div>';
  const sec=document.createElement('div');sec.innerHTML=html;
  body.appendChild(sec);
}
// 운영자 전용: 로그인 방법별 사용자 수 — 로그인 방법을 줄여도 되는지 판단용 (서버 /api/admin/login-stats)
// "이 방법만"인 사람은 그 방법을 끄면 로그인할 수 없게 된다.
async function _appendLoginStats(body){
  const r=await _serverGet('/api/admin/login-stats');
  if(!r.ok||!body.isConnected)return;
  const d=r.data,n=function(v){return Math.round(v||0).toLocaleString();};
  const NAMES={kakao:'카카오',google:'구글',email:'이메일',apple:'Apple',phone:'전화번호',anonymous:'손님(익명)',other:'기타'};
  const td='padding:5px 4px;border-bottom:1px solid var(--outline-variant);text-align:right;white-space:nowrap;';
  const keys=Object.keys(d.methods||{}).sort(function(a,b){return d.methods[b].users-d.methods[a].users;});
  let rows='<tr style="color:var(--outline);"><td style="'+td+'text-align:left;">방법</td><td style="'+td+'">전체</td><td style="'+td+'">최근 '+d.activeDays+'일</td><td style="'+td+'">이 방법만</td><td style="'+td+'">이 방법만·최근</td></tr>';
  keys.forEach(function(k){const m=d.methods[k];
    rows+='<tr><td style="'+td+'text-align:left;">'+_esc(NAMES[k]||k)+((d.enabled||[]).indexOf(k)>=0?' (켜짐)':'')+'</td><td style="'+td+'">'+n(m.users)+'</td><td style="'+td+'">'+n(m.active)+'</td><td style="'+td+'">'+n(m.only)+'</td><td style="'+td+'">'+n(m.onlyActive)+'</td></tr>';
  });
  const sec=document.createElement('div');
  sec.innerHTML='<div style="font-weight:800;margin:20px 0 4px;">로그인 방법별 사용자 수</div>'+
    '<div style="margin-bottom:6px;">전체 계정 '+n(d.total)+'개 · 최근 '+d.activeDays+'일 로그인 '+n(d.activeTotal)+'명</div>'+
    '<div style="overflow-x:auto;"><table style="border-collapse:collapse;width:100%;">'+rows+'</table></div>'+
    '<div style="margin-top:8px;color:var(--outline);font-size:12px;">한 사람이 여러 방법을 연결했으면 각 방법에 모두 세요. "이 방법만·최근"이 0인 방법은 꺼도 지금 쓰는 사람이 로그인 못 하게 되지 않아요. 전화번호·Apple은 Render 환경변수 LOGIN_PROVIDERS 에서 빼면 꺼져요.</div>';
  body.appendChild(sec);
}
// 운영자 전용: 손님 → 가입 전환 (서버 /api/admin/funnel, mandu-server server/funnel_stats.py)
// 손님 대화 끝 화면(js/guest-exit.js)·대화 중 가입 띠의 버튼을 몇 명이 눌렀는지. '사람'은 하루 기준(같은 사람이 이틀 누르면 2명)
const _FUNNEL_NAMES={exit_shown:'끝 화면이 보임',exit_google:'└ Google로 가입 누름',exit_other:'└ 카카오·이메일 누름',exit_app:'└ 앱 받기 누름',
  exit_stay:'└ 대화로 돌아가기',exit_leave:'└ 그냥 나가기',banner_shown:'대화 중 가입 띠가 보임',banner_signup:'└ 띠의 가입하기 누름',
  signup_google:'✅ Google 가입 완료 (대화 그대로)',signup_other:'✅ 카카오·이메일 로그인 완료',done_app:'└ 가입 후 앱 받기 누름'};
async function _appendFunnelStats(body,days){
  const r=await _serverGet('/api/admin/funnel?days='+days);
  if(!r.ok||!body.isConnected)return;
  const d=r.data,tot=d.total||{},n=function(v){return Math.round(v||0).toLocaleString();};
  const td='padding:5px 4px;border-bottom:1px solid var(--outline-variant);text-align:right;white-space:nowrap;';
  const pct=function(a,b){return b?Math.round(a*100/b)+'%':'-';};
  const u=function(k){return (tot[k]&&tot[k].u)||0;};
  let rows='<tr style="color:var(--outline);"><td style="'+td+'text-align:left;">버튼</td><td style="'+td+'">사람</td><td style="'+td+'">횟수</td></tr>';
  (d.events||Object.keys(_FUNNEL_NAMES)).forEach(function(k){const x=tot[k]||{n:0,u:0};
    rows+='<tr><td style="'+td+'text-align:left;">'+_esc(_FUNNEL_NAMES[k]||k)+'</td><td style="'+td+'">'+n(x.u)+'</td><td style="'+td+'">'+n(x.n)+'</td></tr>';
  });
  const sec=document.createElement('div');
  sec.innerHTML='<div style="font-weight:800;margin:20px 0 4px;">손님 → 가입 전환 (최근 '+d.days+'일)</div>'+
    '<div style="margin-bottom:6px;">끝 화면을 본 사람 중 Google 가입 완료 <b>'+pct(u('signup_google'),u('exit_shown')+u('banner_shown'))+'</b> · 끝 화면에서 그냥 나감 '+pct(u('exit_leave'),u('exit_shown'))+'</div>'+
    '<div style="overflow-x:auto;"><table style="border-collapse:collapse;width:100%;">'+rows+'</table></div>'+
    '<div style="margin-top:8px;color:var(--outline);font-size:12px;">사람 수는 하루 기준이라 같은 사람이 며칠 누르면 여러 번 세요. Google 가입 완료는 끝 화면·가입 띠 어디서 가입했든 합친 숫자예요. 이번 업데이트 이후부터 쌓여요.</div>';
  body.appendChild(sec);
  _appendWaitStats(body,d);   // 서버가 깨어나기를 기다린 사람 (js/server-wake.js)
  // 사용방법: 어느 설명이 많이 펼쳐졌는지 (많이 읽힌 항목 = 사람들이 헷갈리는 곳)
  const HN={help_open:'사용방법 메뉴를 염',help_lang:'내 언어 고르기',help_id:'만두 ID 만들기',help_link:'내 링크·QR 보내기',help_friend:'ID로 친구 찾기',help_group:'그룹 대화 만들기',
    help_fix:'번역이 이상할 때',help_dict:'내 사전',help_photo:'사진 속 글자 번역',help_store:'매장 모드',help_tableqr:'테이블 QR 인쇄',help_usage:'사용량 보기',help_referral:'추천인 보너스',
    help_push:'알림이 안 와요',help_install:'홈 화면에 앱 추가',help_ttl:'손님 대화가 사라져요',help_contact:'문의하기'};
  const hk=(d.helpEvents||[]).filter(function(k){return tot[k]&&k!=='help_open'&&HN[k];}).sort(function(a,b){return tot[b].u-tot[a].u;});
  const opened=tot.help_open||{n:0,u:0};
  let hr='';
  hk.forEach(function(k){hr+='<tr><td style="'+td+'text-align:left;">'+_esc(HN[k])+'</td><td style="'+td+'">'+n(tot[k].u)+'</td><td style="'+td+'">'+n(tot[k].n)+'</td></tr>';});
  const hs=document.createElement('div');
  hs.innerHTML='<div style="font-weight:800;margin:20px 0 4px;">사용방법 — 많이 펼친 항목 (최근 '+d.days+'일)</div>'+
    '<div style="margin-bottom:6px;">메뉴를 연 사람 '+n(opened.u)+'명 · '+n(opened.n)+'번</div>'+
    (hr?'<div style="overflow-x:auto;"><table style="border-collapse:collapse;width:100%;"><tr style="color:var(--outline);"><td style="'+td+'text-align:left;">항목</td><td style="'+td+'">사람</td><td style="'+td+'">횟수</td></tr>'+hr+'</table></div>':'<div style="color:var(--outline);">아직 기록이 없어요</div>')+
    '<div style="margin-top:8px;color:var(--outline);font-size:12px;">위쪽 항목일수록 사람들이 설명을 많이 찾은 곳이에요 — 화면 자체를 더 쉽게 고칠 후보예요. 회원 메뉴만 기록돼요(손님 첫 화면은 로그인 전이라 기록 안 됨).</div>';
  body.appendChild(hs);
  // 마주보기 통역(talk/index.html): 음성 인식이 매장에서 실제로 잘 되는지 — 실패가 많으면 '서버 음성 인식(2단계)'을 검토
  const tk=function(k){return tot[k]||{n:0,u:0};};
  const ok=tk('talk_voice_ok').n,fail=tk('talk_voice_fail').n,typed=tk('talk_typed').n,trOk=ok+typed;
  const TN=[['talk_open','통역 화면을 염'],['talk_voice_ok','음성 → 번역 성공'],['talk_voice_fail','음성 인식 실패'],['talk_typed','글자로 입력해 번역'],['talk_tts_none','읽어 줄 목소리 없음(글자만)'],['talk_tr_fail','번역 실패(한도·서버)'],['talk_chat_start','대화방: 말하면 바로 보내기 시작'],['talk_chat_sent','└ 음성으로 보낸 메시지'],['talk_chat_err','└ 마이크·인식 오류로 멈춤'],['talk_one_open','한 화면으로 대화를 엶'],['talk_one_sent','└ 말하거나 써서 남긴 글'],['talk_one_err','└ 마이크·인식·저장 오류'],['talk_one_save','└ 끝난 뒤 손님 폰에 저장 안내가 뜸']];
  let tr2='';
  TN.forEach(function(x){const v=tk(x[0]);tr2+='<tr><td style="'+td+'text-align:left;">'+_esc(x[1])+'</td><td style="'+td+'">'+n(v.u)+'</td><td style="'+td+'">'+n(v.n)+'</td></tr>';});
  const ts=document.createElement('div');
  ts.innerHTML='<div style="font-weight:800;margin:20px 0 4px;">마주보기 통역 (최근 '+d.days+'일)</div>'+
    '<div style="margin-bottom:6px;">음성 인식 실패율 <b>'+pct(fail,ok+fail)+'</b> · 글자 입력 비율 '+pct(typed,trOk)+' · 목소리 없음 '+pct(tk('talk_tts_none').n,trOk)+'</div>'+
    '<div style="overflow-x:auto;"><table style="border-collapse:collapse;width:100%;"><tr style="color:var(--outline);"><td style="'+td+'text-align:left;">항목</td><td style="'+td+'">사람</td><td style="'+td+'">횟수</td></tr>'+tr2+'</table></div>'+
    '<div style="margin-top:8px;color:var(--outline);font-size:12px;">음성 인식 실패율이 높거나(예: 20% 이상) 글자 입력이 많으면 폰 음성 인식이 매장에서 잘 안 된다는 뜻이에요 — 서버 음성 인식(유료)으로 바꿀지 판단하는 숫자예요. 번역 글자 수는 사용 내역의 \'마주보기 통역\'으로 따로 쌓여요.</div>';
  body.appendChild(ts);
  // 손님 휴대폰 언어(js/account.js _funnelGuestLang): 만두에 없는 언어 휴대폰으로 온 손님이 몇 명인지 — 다음에 넣을 번역 언어 후보
  const GL={glang_bn:'벵골어 (방글라데시)',glang_ur:'우르두어 (파키스탄)',glang_lo:'라오어 (라오스)',glang_fil:'필리핀어 (필리핀)',glang_ky:'키르기스어 (키르기스스탄)',
    glang_tg:'타지크어 (타지키스탄)',glang_kk:'카자흐어 (카자흐스탄)',glang_fa:'페르시아어 (이란 등)',glang_uk:'우크라이나어',glang_other:'그 밖의 언어'};
  const gk=(d.langEvents||[]).filter(function(k){return k!=='glang_ok'&&tot[k];}).sort(function(a,b){return tot[b].u-tot[a].u;});
  const gOk=tk('glang_ok').u;let gNo=0;gk.forEach(function(k){gNo+=tot[k].u;});
  let gr='';
  gk.forEach(function(k){gr+='<tr><td style="'+td+'text-align:left;">'+_esc(GL[k]||k)+'</td><td style="'+td+'">'+n(tot[k].u)+'</td><td style="'+td+'">'+pct(tot[k].u,gOk+gNo)+'</td></tr>';});
  const gs=document.createElement('div');
  gs.innerHTML='<div style="font-weight:800;margin:20px 0 4px;">손님 휴대폰 언어 (최근 '+d.days+'일)</div>'+
    '<div style="margin-bottom:6px;">처음 온 손님 '+n(gOk+gNo)+'명 중 만두에 없는 언어 휴대폰 <b>'+n(gNo)+'명 ('+pct(gNo,gOk+gNo)+')</b></div>'+
    (gr?'<div style="overflow-x:auto;"><table style="border-collapse:collapse;width:100%;"><tr style="color:var(--outline);"><td style="'+td+'text-align:left;">휴대폰 언어</td><td style="'+td+'">사람</td><td style="'+td+'">비율</td></tr>'+gr+'</table></div>':'<div style="color:var(--outline);">아직 없는 언어 휴대폰으로 온 손님이 없어요</div>')+
    '<div style="margin-top:8px;color:var(--outline);font-size:12px;">손님 휴대폰의 첫 번째 언어만 보고, 한 기기에서 한 번만 세요. 없는 언어 손님은 지금 영어 등 휴대폰의 다른 언어로 번역을 받아요 — 꾸준히 많은 언어가 다음에 넣을 번역 언어 후보예요. 이번 업데이트 이후부터 쌓여요.</div>';
  body.appendChild(gs);
}
// 운영자 전용: 최근 7일 오류 TOP (서버 /api/admin/errors, mandu-server server/error_stats.py)
async function _appendErrorStats(body){
  const r=await _serverGet('/api/admin/errors?days=7');
  if(!r.ok||!body.isConnected)return;
  const d=r.data,n=function(v){return Math.round(v||0).toLocaleString();};
  const KIND={js:'화면',promise:'화면(비동기)',server:'서버'};
  const sec=document.createElement('div');
  let html='<div style="font-weight:800;margin:20px 0 4px;">최근 7일 오류</div>'+
    '<div style="margin-bottom:6px;">오류 '+n(d.total)+'번 · 종류 '+n(d.kinds)+'개</div>';
  if(!(d.rows||[]).length)html+='<div style="color:var(--outline);">기록된 오류가 없어요 (서버 업데이트 이후부터 쌓여요)</div>';
  (d.rows||[]).slice(0,20).forEach(function(x){
    html+='<div style="padding:8px 10px;border-radius:10px;background:var(--surface-container);margin:6px 0;">'+
      '<div><b>'+n(x.total)+'번</b> · '+_esc(KIND[x.kind]||x.kind)+(x.path?' · '+_esc(x.path):'')+(x.src?' · '+_esc(x.src):'')+'</div>'+
      '<div style="word-break:break-all;">'+_esc(x.msg)+'</div>'+
      (x.last?'<div style="color:var(--outline);font-size:12px;">마지막 '+_esc(new Date(x.last).toLocaleString())+'</div>':'')+'</div>';
  });
  html+='<div style="margin-top:8px;color:var(--outline);font-size:12px;">횟수가 많은 오류부터 보여요. 내용을 복사해 Claude에게 보여 주면 고칠 수 있어요.</div>';
  sec.innerHTML=html;
  body.appendChild(sec);
}
// 운영자 전용: 구글 전용 언어(몽골어·태국어·힌디어)를 AI로 옮겨도 되는지 — 같은 문장을 두 엔진으로 번역하고 한국어로 되돌려 비교
async function openLangCompare(){
  closeLangCompare();
  const ov=document.createElement('div');ov.id='langcmp-admin';
  ov.style.cssText='position:fixed;inset:0;z-index:9000;background:var(--background);display:flex;flex-direction:column;';
  ov.innerHTML='<div style="display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid var(--outline-variant);">'+
    '<button class="back-btn" onclick="closeLangCompare()"><span class="ms">arrow_back</span></button>'+
    '<div style="font-size:17px;font-weight:800;flex:1;">AI 번역 vs 구글 번역 비교</div></div>'+
    '<div id="langcmp-body" style="flex:1;overflow:auto;padding:12px 16px 32px;font-size:13px;line-height:1.6;"><div class="discover-spinner"></div><div style="text-align:center;color:var(--outline);">번역 중… (30초쯤 걸릴 수 있어요)</div></div>';
  document.body.appendChild(ov);
  const r=await _serverPost('/api/admin/compare-langs',{},true);
  const body=document.getElementById('langcmp-body');if(!body)return;
  if(!r.ok){body.textContent=r.status===403?'관리자만 볼 수 있어요':'불러오지 못했어요 (AI 번역 키가 없거나 서버 오류)';return;}
  const d=r.data,names={mn:'몽골어',th:'태국어',hi:'힌디어',si:'싱할라어',ta:'타밀어',ne:'네팔어',km:'크메르어',my:'미얀마어'};
  const box='padding:8px 10px;border-radius:10px;background:var(--surface-container);margin:4px 0;';
  const sub='color:var(--outline);font-size:12px;';
  let html='<div style="margin-bottom:12px;color:var(--outline);">지금 구글로만 번역하는 언어: '+_esc((d.googleOnlyNow||[]).join(', ')||'없음')+' · AI 모델: '+_esc(d.model||'')+'<br>'+
    '각 결과 아래 회색 글은 그 번역을 구글로 다시 한국어로 되돌린 것이에요. 원문 뜻과 가까울수록 좋은 번역이에요. 가능하면 그 나라 사람에게도 보여 주세요.</div>';
  let last='';
  (d.rows||[]).forEach(function(x){
    if(x.lang!==last){last=x.lang;html+='<div style="font-weight:800;font-size:15px;margin:18px 0 6px;">'+_esc(names[x.lang]||x.lang)+'</div>';}
    html+='<div style="margin:10px 0 14px;"><div style="font-weight:700;">'+_esc(x.text)+'</div>'+
      '<div style="'+box+'"><b>구글</b> '+_esc(x.google)+'<div style="'+sub+'">↩ '+_esc(x.googleBack)+'</div></div>'+
      '<div style="'+box+'"><b>AI</b> '+_esc(x.ai||'(실패)')+'<div style="'+sub+'">↩ '+_esc(x.aiBack)+'</div></div></div>';
  });
  body.innerHTML=html;
}
function closeLangCompare(){const e=document.getElementById('langcmp-admin');if(e)e.remove();}
// 운영자 전용: '최근 7일 오류'만 바로 보기 (예전엔 번역 차감 시뮬레이션 맨 아래에 있어 1분씩 기다려야 했다)
async function openErrorAdmin(){
  closeErrorAdmin();
  const ov=document.createElement('div');ov.id='err-admin';
  ov.style.cssText='position:fixed;inset:0;z-index:9000;background:var(--background);display:flex;flex-direction:column;';
  ov.innerHTML='<div style="display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid var(--outline-variant);">'+
    '<button class="back-btn" onclick="closeErrorAdmin()"><span class="ms">arrow_back</span></button>'+
    '<div style="font-size:17px;font-weight:800;flex:1;">오류·손님 가입 전환</div></div>'+
    '<div id="err-admin-body" style="flex:1;overflow:auto;padding:0 16px 32px;font-size:13px;line-height:1.6;"><div class="discover-spinner"></div></div>';
  document.body.appendChild(ov);
  const body=document.getElementById('err-admin-body');
  await _appendFunnelStats(body,30);
  await _appendErrorStats(body);
  if(!body.isConnected)return;
  const sp=body.querySelector('.discover-spinner');if(sp)sp.remove();
  if(!body.children.length)body.textContent='불러오지 못했어요 (관리자만 볼 수 있어요. 서버가 깨어나는 중이면 잠시 뒤 다시 열어 주세요)';
}
function closeErrorAdmin(){const e=document.getElementById('err-admin');if(e)e.remove();}
function closeTranslationSim(){const e=document.getElementById('trsim-admin');if(e)e.remove();}
function closeReferralAdmin(){const e=document.getElementById('ref-admin');if(e)e.remove();}
function _renderReferralAdmin(){
  const d=_refAdmin;if(!d)return;
  const P=d.people||{},rows=d.rows||[],byUid={},kids={};
  rows.forEach(function(x){byUid[x.uid]=x;(kids[x.referrerUid]=kids[x.referrerUid]||[]).push(x);});
  const name=function(u){if(!u||u==='null')return _L('탈퇴한 회원','Deleted account');const p=P[u]||{};return (p.name||'?')+(p.manduid?' @'+p.manduid:'');};   // 추천인이 탈퇴하면 서버가 referrerUid 를 비운다(감사 PV-04)
  const chain=function(u){const out=[];let cur=byUid[u],n=0;while(cur&&n<30){out.unshift(name(cur.referrerUid));cur=byUid[cur.referrerUid];n++;}return out;};
  const paid=rows.filter(function(x){return x.firstPaidAt;}),todo=paid.filter(function(x){return !x.thankedAt;});
  document.getElementById('ref-admin-sum').innerHTML='';
  const sum=document.createElement('div');sum.style.cssText='font-size:13px;color:var(--on-surface-variant);';
  sum.textContent=_L('추천 가입 {a}명 · 결제 {b}명 · 감사장 보낼 사람 {c}명','{a} referred · {b} paid · {c} thank-yous to send').replace('{a}',rows.length).replace('{b}',paid.length).replace('{c}',todo.length);
  document.getElementById('ref-admin-sum').appendChild(sum);
  const tabs=document.getElementById('ref-admin-tabs');tabs.innerHTML='';
  [['all',_L('전체 줄기','All')],['todo',_L('감사장 보낼 사람','To thank')+' '+todo.length],['paid',_L('결제한 사람','Paid')]].forEach(function(t){
    const b=document.createElement('button');b.className='discover-chip'+(_refAdminFilter===t[0]?' on':'');b.textContent=t[1];
    b.onclick=function(){_refAdminFilter=t[0];_renderReferralAdmin();};tabs.appendChild(b);
  });
  const list=document.getElementById('ref-admin-list');list.innerHTML='';
  if(!rows.length){list.textContent=_L('아직 추천으로 가입한 사람이 없어요','No referrals yet');return;}
  const methodLbl={link:_L('링크·QR','link'),signup:_L('가입 시 입력','at signup'),later:_L('나중에 입력','later')};
  const card=function(x,depth,showChain){
    const c=document.createElement('div');
    c.style.cssText='border:1.5px solid var(--outline-variant);border-radius:14px;padding:10px 12px;margin:6px 0 6px '+(depth*16)+'px;background:var(--surface);';
    const top=document.createElement('div');top.style.cssText='display:flex;align-items:center;gap:8px;';
    const nm=document.createElement('div');nm.style.cssText='flex:1;font-weight:800;font-size:14px;';nm.textContent=(depth?'└ ':'')+name(x.uid);top.appendChild(nm);
    if(x.firstPaidAt){
      const lab=document.createElement('label');lab.style.cssText='display:flex;align-items:center;gap:4px;font-size:12px;font-weight:700;color:var(--primary);cursor:pointer;';
      const cb=document.createElement('input');cb.type='checkbox';cb.checked=!!x.thankedAt;
      cb.onchange=async function(){cb.disabled=true;const r=await _serverPost('/api/admin/referrals/thank',{uid:x.uid,thanked:cb.checked},true);cb.disabled=false;
        if(r.ok){x.thankedAt=cb.checked?new Date().toISOString():null;_renderReferralAdmin();}else{cb.checked=!cb.checked;showToast(_L('저장하지 못했어요','Could not save'));}};
      lab.appendChild(cb);lab.appendChild(document.createTextNode(_L('감사장','Thanked')));top.appendChild(lab);
    }
    c.appendChild(top);
    const sub=document.createElement('div');sub.style.cssText='font-size:12px;color:var(--on-surface-variant);margin-top:3px;line-height:1.5;';
    const bits=[_L('가입 ','Joined ')+_fmtDate(x.createdAt)+' ('+(methodLbl[x.method]||'')+')'];
    bits.push(x.firstPaidAt?(_L('첫 결제 ','Paid ')+_fmtDate(x.firstPaidAt)+' · '+String(x.firstPaidPlan||'').toUpperCase()+(x.firstPaidAmount?' '+Number(x.firstPaidAmount).toLocaleString()+_L('원',' KRW'):'')):_L('미결제','Not paid'));
    if(x.thankedAt)bits.push('✔ '+_L('감사장 ','Thanked ')+_fmtDate(x.thankedAt));
    sub.textContent=bits.join(' · ');c.appendChild(sub);
    if(showChain){const ch=document.createElement('div');ch.style.cssText='font-size:12px;color:var(--primary);margin-top:3px;';ch.textContent=_L('소개 줄기: ','Chain: ')+chain(x.uid).concat([name(x.uid)]).join(' → ');c.appendChild(ch);}
    return c;
  };
  if(_refAdminFilter==='all'){
    // 맨 위 추천인(본인은 추천받지 않은 사람)부터 아래로
    const roots=Object.keys(kids).filter(function(u){return !byUid[u];});
    const walk=function(u,depth){(kids[u]||[]).forEach(function(x){list.appendChild(card(x,depth,false));walk(x.uid,depth+1);});};
    roots.forEach(function(u){
      const h=document.createElement('div');h.style.cssText='font-size:13px;font-weight:800;margin:14px 0 2px;';h.textContent=name(u);list.appendChild(h);
      walk(u,1);
    });
  }else{
    const arr=(_refAdminFilter==='todo'?todo:paid).slice().sort(function(a,b){return String(b.firstPaidAt).localeCompare(String(a.firstPaidAt));});
    if(!arr.length){list.textContent=_L('해당하는 사람이 없어요','No one here');return;}
    arr.forEach(function(x){list.appendChild(card(x,0,true));});
  }
}

// 사용량의 '달'은 서버와 같이 한국 시간(KST) 기준 — 해외에서 접속하거나 매월 1일 0~9시에도 서버와 같은 달로 센다
function _kstNow(){const d=new Date(Date.now()+9*3600000);return {y:d.getUTCFullYear(),m:d.getUTCMonth()+1};}
function getYearMonth(){
  const k=_kstNow();
  return k.y+'_'+k.m;
}

// getUserPlan은 아래(2110행 근처)에 Firestore 연동 버전으로 통합됨

