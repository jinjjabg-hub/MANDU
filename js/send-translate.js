// MANDU — 보낼 때 번역 (서버 /api/messages/translate, mandu-server: server/send_translate.py)
// index.html에서 불러오는 순서가 중요하다(CLAUDE.md 참고). 이 파일은 함수만 정의하고, 불러오는 순간 실행하는 코드는 없다.
// ══════════════════════════════════════════════════════
//  - 보내는 사람: 메시지에 trMode:'send' 를 붙여 저장 → 서버에 번역 요청(requestSendTranslate)
//  - 서버: 방 멤버 언어(rooms/{방}.memberLangs) 중 보낸 사람 언어를 뺀 언어마다 1번 번역해 메시지에 translations 로 저장
//  - 받는 사람: 저장된 번역 중 내 언어 것을 보여 주기만 한다(renderServerTranslation). 번역 API를 부르지 않는다.
//  - 지난 메시지(trMode 없음)는 예전처럼 js/translate.js 의 translateEx 로 번역한다.
// ══════════════════════════════════════════════════════
const SEND_TR_URL=SERVER_URL+'/api/messages/translate';

function _myStoredLang(){
  if(!currentUser)return '';
  try{return localStorage.getItem('mandu_lang_'+currentUser.uid)||'';}catch(e){return '';}
}
// AI 테스터 방은 예전 방식(서버 테스터가 따로 처리)
function usesSendTranslate(roomId){return !!roomId&&!(typeof _isTesterRoom==='function'&&_isTesterRoom(roomId));}

// ── 방 문서에 내 언어 적기 (서버가 보내는 순간 이 값으로 번역할 언어를 정한다) ──
// force: 내가 직접 한 일(메시지 보내기·언어 바꾸기) — 다르면 바로 적는다.
// force 없이(방 목록·방 화면이 바뀔 때마다 자동으로) 부를 때는 방마다 앱을 연 동안 '한 번만' 적는다.
//  왜: 언어는 기기마다 따로 저장돼서, 같은 계정으로 PC·휴대폰을 함께 켜 두고 두 기기 언어가 다르면
//      서로 덮어쓰기를 끝없이 반복해 Firestore 하루 사용량을 몇 시간 만에 다 썼다(2026-11-27).
const _roomLangAutoSynced={};
function syncMyRoomLang(roomId,data,force){
  const lang=_myStoredLang();
  if(!lang||!currentUser||!roomId||!data)return Promise.resolve();
  if((data.memberLangs||{})[currentUser.uid]===lang)return Promise.resolve();
  if(!force){
    if(_roomLangAutoSynced[roomId])return Promise.resolve();
    _roomLangAutoSynced[roomId]=1;
  }
  return db.collection('rooms').doc(roomId).set({memberLangs:{[currentUser.uid]:lang}},{merge:true}).catch(function(){});
}
// 언어를 바꾸면 내 모든 방에 새 언어를 적는다
function syncAllRoomLangs(){
  if(!currentUser)return;
  db.collection('rooms').where('members','array-contains',currentUser.uid).get().then(function(snap){
    snap.forEach(function(d){syncMyRoomLang(d.id,d.data(),true);});
  }).catch(function(){});
  if(currentRoomId&&_currentRoomData)updateRoomLangNote(_currentRoomData);
}

// ── 입력창 위 "이 방은 N개 언어로 번역됩니다" ──
function roomTranslateLangCount(data){
  const me=currentUser?currentUser.uid:'',my=_myStoredLang();
  const langs=(data&&data.memberLangs)||{},seen={};
  ((data&&data.members)||[]).forEach(function(u){
    const l=langs[u];
    if(u!==me&&l&&l!==my)seen[l]=1;
  });
  return Object.keys(seen).length;
}
function updateRoomLangNote(data){
  const el=document.getElementById('room-lang-note');if(!el)return;
  const n=(currentRoomId&&usesSendTranslate(currentRoomId))?roomTranslateLangCount(data):0;
  if(n>0){el.textContent=t('room_lang_note').replace('{n}',n);el.style.display='';}
  else{el.textContent='';el.style.display='none';}
}

// ── 플랜 변경 (앱에서는 결제 화면을 열 수 없어 웹 안내) ──
function openPlanChange(){
  if(document.documentElement.classList.contains('is-app')){showToast(t('usage_web_upgrade_note'));return;}
  try{showPlanSheet();}catch(e){}
}

// ── 보낸 뒤 서버에 번역 요청 ──
// Render 무료 서버는 잠들면 깨는 데 최대 1분 → 연결 실패·서버 오류면 몇 번 다시 시도
// src: 어느 언어로 말했는지 알 때(js/one-screen.js 말하기 단추). 없으면 글을 보고 정한다
// 끝내 못 했으면 내 말풍선 아래에도 [다시 번역]을 보여 준다(_trFailed)
async function requestSendTranslate(roomId,msgId,text,src){
  if(!currentUser||!roomId||!msgId)return;
  const body=JSON.stringify({room:roomId,msg:msgId,src:src||detectLang(text)||''});
  const waits=[2000,4000,8000,15000,30000];
  for(let attempt=0;attempt<=waits.length;attempt++){
    try{
      const idToken=await currentUser.getIdToken();
      const res=await fetch(SEND_TR_URL,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+idToken},body:body});
      if(!res.ok){
        if(res.status>=500&&attempt<waits.length){await new Promise(function(r){setTimeout(r,waits[attempt]);});continue;}
        _trFailed(roomId,msgId);
        return;
      }
      const data=await res.json();
      if(data.busy)return;
      _afterSendTranslate(data);
      return;
    }catch(e){
      if(attempt<waits.length){await new Promise(function(r){setTimeout(r,waits[attempt]);});continue;}
      _trFailed(roomId,msgId);
      return;
    }
  }
}
function _afterSendTranslate(data){
  if(data.untranslated){
    if(data.reason==='quota'&&data.paidBy==='sender'){
      // 내 한도가 모자라 원문으로 갔다 → 플랜 변경 안내
      _modSheet(t('quota_short_sender'),[{icon:'upgrade',label:t('quota_plan_change'),fn:openPlanChange}]);
    }else{
      showToast(t('tr_untranslated_sent'));
    }
    return;
  }
  if(data.limit&&!_usage80WarnShown&&data.used/data.limit>=0.8){
    _usage80WarnShown=true;
    showToast(t('usage_80_warn_toast'));
  }
}

// 원문으로 온 이유 — 손님 한도에 걸린 손님 메시지면 가게 쪽(사장님·직원)에는 이유를 알려 준다(서버 trReason).
// 손님에게는 예전처럼 한 줄 안내. guest_month: 무료 플랜은 손님 번역이 한 달 한도의 절반까지 / guest_off: 매장 설정에서 손님 번역을 끔
function _untranslatedNote(d){
  const r=_currentRoomData||{};
  const storeSide=!!(r.storeUid&&currentUser&&r.customerUid!==currentUser.uid);
  if(storeSide&&d.trReason==='guest_month')return _L('무료 플랜은 손님 번역을 한 달 한도의 절반까지만 써서 원문으로 왔어요. 요금제를 바꾸거나 글자를 충전하면 계속 번역돼요','Received in the original language: on the free plan, customer translations use at most half of your monthly quota. Change your plan or buy characters to keep translating');
  if(storeSide&&d.trReason==='guest_off')return _L('손님 번역을 꺼 두어 원문으로 왔어요','Received in the original language because translation for customers is turned off');
  return t('tr_untranslated_notice');
}

// ── 받는 쪽 표시: 저장된 번역 중 내 언어 것 ──
// mine: 내가 보낸 메시지면 번역은 보여 주지 않고 '원문으로 전송' 표시만
function renderServerTranslation(w,b,d,myLang,mine){
  if(!w||!b||!d)return;
  let line=w.querySelector('.msg-translated');
  const note=w.querySelector('.msg-untranslated');
  w._trMsg=d;   // 이 말풍선의 최신 내용 — 기다리는 동안 온 번역을 [다시 번역]이 덮지 않게
  if(d.untranslated){
    if(line&&!w._tr)line.remove();
    if(!note){
      const n=document.createElement('div');n.className='msg-untranslated';
      n.innerHTML='<span class="ms">info</span>';n.appendChild(document.createTextNode(_untranslatedNote(d)));
      w.appendChild(n);
    }
    return;
  }
  if(!myLang)return;
  if(mine){
    // 내 메시지: 번역 중 표시는 없다. 1분이 지나도 번역되지 않았으면 [다시 번역]
    if(d.trDone){if(line)line.remove();return;}
    if(d.trMode==='send'&&!line&&!isSkippable(d.text))_trWait(w,b,d,myLang,true);
    return;
  }
  const tr=d.translations&&d.translations[myLang];
  if(tr){
    if(tr===d.text){if(line&&!w._tr)line.remove();return;}
    if(!line){line=document.createElement('div');line.className='msg-translated';w.appendChild(line);}
    _showTranslation(w,b,line,d.text,{text:tr,engine:(d.trEngine||{})[myLang]||'google'},myLang,[]);
    w._tr.server=true;
    return;
  }
  if(d.trDone){
    if(w._readFallback)return;   // 이미 읽을 때 번역으로 넘어갔다
    if(line&&!w._tr)line.remove();
    // 서버 번역은 끝났는데 내 언어가 없다(방에 내 언어가 적히기 전에 온 메시지, 언어를 바꾼 직후 등)
    // → 원문만 두지 않고 예전 방식(읽을 때 번역, 서버 shared_translate)으로 번역한다
    if(!w._tr&&!w._readFallback&&d.text&&!isSkippable(d.text)&&detectLang(d.text)!==myLang)_readTimeFallback(w,b,d,myLang);
    return;
  }
  // 아직 서버가 번역 중 — 내 언어로 쓴 글이나 번역할 필요 없는 글이면 기다리지 않는다
  if(line||isSkippable(d.text)||detectLang(d.text)===myLang)return;
  _trWait(w,b,d,myLang,false);
}

// ── 번역 중 · 번역하지 못함 [다시 번역] ──
// 보낸 사람이 요청 전에 앱을 닫거나 서버가 응답하지 않으면 번역이 오지 않는다 → 1분 기다린 뒤 원문은 그대로 두고 그 아래에 [다시 번역].
// 누르면 서버가 처음 보낼 때와 똑같이 번역한다: 메시지마다 한 번만 차감, 내는 사람도 그대로(서버 send_translate.py _may_retry).
const TR_WAIT_MS=60000;
function _trLoadingLine(line){
  line.className='msg-translated';line.onclick=null;
  line.innerHTML='<span class="ms">translate</span>'+t('translating_loading');
}
function _trFailLine(line,retry){
  line.className='msg-translated fail';line.onclick=null;line.textContent='';
  line.appendChild(document.createTextNode(_L('번역하지 못했어요','Could not translate')));
  const btn=document.createElement('button');btn.type='button';btn.className='msg-tr-retry';btn.textContent=_L('다시 번역','Translate again');
  btn.onclick=function(e){e.stopPropagation();retry();};
  line.appendChild(btn);
}
// 번역을 기다린다. 지난 메시지는 보낸 뒤 지난 시간을 빼고, 방을 보는 동안 온 메시지(_live)는 지금부터 — 휴대폰 시계가 틀려도 괜찮게
function _trWait(w,b,d,myLang,mine){
  const at=d.editedAt||d.createdAt,ago=!d._live&&at&&at.toMillis?Math.max(0,Date.now()-at.toMillis()):0;
  const left=TR_WAIT_MS-ago;
  if(left<=0){_trShowRetry(w,b,d,myLang,mine);return;}
  if(!mine){const line=document.createElement('div');w.appendChild(line);_trLoadingLine(line);}
  _trTimer(w,b,d,myLang,mine,left);
}
function _trTimer(w,b,d,myLang,mine,ms){
  clearTimeout(w._trTimer);
  w._trTimer=setTimeout(function(){_trShowRetry(w,b,d,myLang,mine);},ms);
}
function _trShowRetry(w,b,d,myLang,mine){
  const m=w._trMsg||d;
  if(w._tr||m.trDone||m.untranslated||m.deleted||m.text!==d.text)return;   // 그 사이 번역이 왔거나 글이 바뀌었다
  if(outboxPending(d._id)){_trTimer(w,b,d,myLang,mine,TR_WAIT_MS);return;}   // 메시지가 아직 저장되지 않았다 — 번역 실패가 아니다 (js/outbox.js)
  let line=w.querySelector('.msg-translated');
  if(!line){line=document.createElement('div');w.appendChild(line);}
  _trFailLine(line,function(){_retrySendTranslate(w,b,line,d,myLang,mine);});
}
function _trFailed(roomId,msgId){
  if(roomId!==currentRoomId||!currentUser)return;
  const w=/** @type {any} */(document.querySelector('#messages [data-mid="'+String(msgId).replace(/"/g,'')+'"]')),d=w&&w._trMsg;
  if(d&&d.uid===currentUser.uid)_trShowRetry(w,w.querySelector('.msg-bubble'),d,_myStoredLang(),_speakerUid(d)===currentUser.uid);
}
async function _retrySendTranslate(w,b,line,d,myLang,mine){
  const room=currentRoomId;if(!room||!currentUser||!d._id)return;
  _trLoadingLine(line);
  let res=null;
  try{
    const idToken=await currentUser.getIdToken();
    res=await fetch(SEND_TR_URL,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+idToken},
      body:JSON.stringify({room:room,msg:d._id,src:detectLang(d.text)||''})});
  }catch(e){}
  if(!w.isConnected||w._tr)return;
  if(res&&res.status===403&&!mine){line.remove();_readTimeFallback(w,b,d,myLang);return;}   // 보낸 사람이 방을 나갔다 → 읽을 때 번역
  if(!res||!res.ok){_trShowRetry(w,b,d,myLang,mine);return;}
  const data=await res.json().catch(function(){return {};});
  if(!data.busy&&d.uid===currentUser.uid)_afterSendTranslate(data);
  // 번역은 메시지에 붙어서 온다(js/chat.js → renderServerTranslation). 다른 곳에서 번역하는 중(busy)이면 조금 더 기다린다
  _trTimer(w,b,d,myLang,mine,data.busy?20000:5000);
}
// 읽을 때 번역을 부르고 line 자리에 보여 준다. 못 했으면 [다시 번역]
function _readTimeTranslate(w,b,line,d,myLang,ctx){
  _trLoadingLine(line);
  translateEx(d.text,myLang,{context:ctx||[],source:'chat',msg:d._id}).then(function(r){
    if(r&&r.text&&r.text!==d.text)_showTranslation(w,b,line,d.text,r,myLang,ctx||[]);
    else if(r&&r.failed)_trFailLine(line,function(){_readTimeTranslate(w,b,line,d,myLang,ctx);});
    else line.remove();
  }).catch(function(){line.remove();});
}

// 보낼 때 번역에 내 언어가 빠진 메시지 → 읽을 때 번역(메시지 id 를 같이 보내 언어별 1번만 번역·저장, 서버 shared_translate)
function _readTimeFallback(w,b,d,myLang){
  w._readFallback=true;
  const cached=getCachedTranslation(d.text,myLang);
  const line=document.createElement('div');line.className='msg-translated';w.appendChild(line);
  if(cached){_showTranslation(w,b,line,d.text,cached,myLang,[]);return;}
  _readTimeTranslate(w,b,line,d,myLang,[]);
}

// ── 사장님(차감 계정) 한도 안내: 서버가 users/{내uid}.quotaAlert 에 남긴 것 (손님에게는 보이지 않는다) ──
let _unsubQuotaAlert=null;
function watchQuotaAlert(){
  if(!currentUser||currentUser.isAnonymous)return;
  if(_unsubQuotaAlert){_unsubQuotaAlert();_unsubQuotaAlert=null;}
  const uid=currentUser.uid;
  _unsubQuotaAlert=db.collection('users').doc(uid).onSnapshot(function(s){
    const qa=(s.data()||{}).quotaAlert;
    if(!qa||!qa.seq||!currentUser||currentUser.uid!==uid)return;
    let seen=0;try{seen=parseInt(localStorage.getItem('mandu_qa_seen_'+uid)||'0',10)||0;}catch(e){}
    if(qa.seq<=seen)return;
    try{localStorage.setItem('mandu_qa_seen_'+uid,String(qa.seq));}catch(e){}
    const at=qa.at&&qa.at.toDate?qa.at.toDate():null;
    if(at&&Date.now()-at.getTime()>3*24*3600*1000)return; // 오래된 안내는 다시 띄우지 않는다
    const msg=qa.kind==='full'?t('quota_alert_full'):t('quota_alert_near').replace('{pct}',qa.pct||0);
    _modSheet(msg,[{icon:'upgrade',label:t('quota_plan_change'),fn:openPlanChange}]);
  },function(){});
}
