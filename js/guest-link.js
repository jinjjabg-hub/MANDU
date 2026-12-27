// MANDU — 손님 링크·QR(?u=·?host=·?join=)의 첫 화면: 가게 찾기, "바로 대화 시작하기", 안 될 때 이유별 안내 (감사 ST-03)
// 왜: 없는 링크와 인터넷 연결 실패가 똑같이 이름 자리에 '—', 누르면 '오류가 발생했어요'로만 보여서, 손님은 새 QR을 받아야 하는지
//     인터넷을 확인해야 하는지 알 수 없었다. 전에 왔던 손님은 아예 빈 화면이었다 → 이유와 다음에 할 일을 말해 준다.
// 그룹 초대(?join=)의 서버 요청은 js/room-invite.js loadInviteInfo·joinByInvite 가 하고, 화면 상태는 여기 _setGuestState 로 알린다.

// 상태: wait 찾는 중 · ok 찾음 · none 없는 링크 · expired 만료된 초대 · fail 연결 안 됨. 못 들어가는 상태에서 감출 것은 style.css '#guest-screen.stuck'
let _guestState='',_guestName='';           // _guestName: 찾은 가게·방 이름
let _guestBusy=false,_guestRetry=false,_guestStartTimer=null;   // "바로 대화 시작하기" 단추
function _setGuestState(st,name){
  _guestState=st;if(name!==undefined)_guestName=name;
  _paintGuest();
}
// 상태대로 글자를 그린다 — 화면 언어가 바뀌면(js/ui-lang.js renderGuestLabels) 다시 부른다
function _paintGuest(){
  const el=function(id){return document.getElementById(id);},st=_guestState;
  const b=el('guest-start-btn'),gs=el('guest-screen'),dead=st==='none'||st==='expired';
  if(!b||!gs)return;
  gs.classList.toggle('stuck',dead||st==='fail');gs.classList.toggle('dead',dead);
  if(st)el('guest-host-name').textContent=st==='ok'?(_guestName||'—'):_G({wait:'connecting',none:'none_t',expired:'expired',fail:'fail_t'}[st]);
  el('guest-notice').textContent=dead?_G(st+'_d'):st==='fail'?_netFailText():'';
  if(gs.classList.contains('stuck'))el('guest-host-photo').src=DEFAULT_AVATAR;
  b.disabled=_guestBusy;b.style.opacity=_guestBusy?'0.6':'';
  b.textContent=_G(_guestBusy?'connecting':(_guestRetry||st==='fail')?'retry':'start');
}
function _netFailText(){return _L('인터넷 연결을 확인하고 다시 시도해 주세요','Check your internet connection and try again.');}
function _isNetErr(e){return /network|unavailable|offline|timeout|deadline|Failed to fetch|Load failed/i.test(((e&&e.code)||'')+' '+((e&&e.message)||''));}

// 링크의 가게(사람) 찾기 → {host:공개 정보} 또는 {why:'none'(없는 링크)|'fail'(연결 안 됨)}. 회원이 링크로 열 때도 쓴다(js/account.js)
async function _findGuestHost(){
  try{
    if(!hostUID){
      const id=String(guestManduidParam||'').trim().replace(/^@/,'').toLowerCase();   // 주소를 손으로 옮겨 적으며 붙은 @·대문자
      const ix=await db.collection('manduid_index').doc(id).get();
      if(!ix.exists)return {why:'none'};
      hostUID=ix.data().uid;
    }
    const d=await _profileRef(hostUID).get();
    return d.exists?{host:Object.assign(d.data(),{uid:hostUID})}:{why:'none'};
  }catch(e){
    console.warn('손님 링크 찾기 실패:',e);
    if(e&&e.code==='invalid-argument')return {why:'none'};   // 주소의 값이 이상함(빈 값·/ 가 섞임)
    if(!_isNetErr(e))try{_reportError('js','[손님 링크] 찾기 '+String((e&&(e.code||e.message))||e),'');}catch(x){}   // 인터넷이 아니라 우리 쪽 문제면 운영자가 알게
    return {why:'fail'};
  }
}
// 로그인 전 손님: 화면부터 띄우고(예전엔 가게 정보를 다 받을 때까지 빈 화면이었다) 이름·안내를 채운다
async function loadGuestLink(){
  if(_guestState!=='fail'){_setGuestState('wait');document.getElementById('guest-host-photo').src=DEFAULT_AVATAR;}
  show('guest-screen');
  if(joinCode){await loadInviteInfo();return;}
  const f=await _findGuestHost();
  if(f.host)_setGuestHost(f.host);else if(_onGuestScreen())_guestStuck(f.why);
}
// 찾는 동안 손님이 먼저 [시작]을 눌러 대화방에 들어가 있으면, 늦게 온 실패로 첫 화면에 되돌리지 않는다
function _onGuestScreen(){return document.getElementById('guest-screen').style.display==='flex';}
function _setGuestHost(d){
  document.getElementById('guest-host-photo').src=d.photoURL||DEFAULT_AVATAR;
  _renderGuestWelcome(d.store);
  _renderGuestRefHint(d.manduid);
  _setGuestState('ok',d.displayName||'');
}
// 들어갈 수 없다 → 이유를 첫 화면에 (다시 온 손님은 첫 화면 없이 바로 대화방을 열다가 막히므로 화면도 띄운다)
function _guestStuck(st){
  _guestStartBusy(false);
  _setGuestState(st);
  if(!_onGuestScreen())show('guest-screen');
  if(st==='none')try{_reportError('js','[손님 링크] 없는 가게·상대','');}catch(e){}   // 못 쓰게 된 QR이 돌아다니는지 운영자가 알 수 있게(ID는 보내지 않는다)
}
// 연결이 안 됐을 때 [다시 시도하기] — 인터넷이 다시 이어지면 저절로도 부른다
async function retryGuestLink(){
  if(_guestBusy)return;
  _guestStartBusy(true);
  if(currentUser&&currentUser.isAnonymous)await _enterGuestRoom();else await loadGuestLink();
  _guestStartBusy(false);
}
whenAllLoaded(function(){window.addEventListener('online',function(){
  if(_guestState==='fail'&&_onGuestScreen())retryGuestLink();
});});

// 손님 "바로 대화 시작하기" 버튼 — 누른 뒤 대화방이 열릴 때까지 "연결 중…"을 보여 준다.
// 왜: 인터넷이 느리면 아무 표시 없이 기다리게 돼 멈춘 것처럼 보였다. 실패하거나 20초가 넘으면 "다시 시도하기"로 바꾼다.
function _guestStartBusy(on,retry){
  if(_guestStartTimer){clearTimeout(_guestStartTimer);_guestStartTimer=null;}
  _guestBusy=!!on;_guestRetry=!!retry;_paintGuest();
  if(on)_guestStartTimer=setTimeout(function(){
    _guestStartTimer=null;
    if(_onGuestScreen()){_guestStartBusy(false,true);showToast(_G('slow'));}
  },20000);
}
function _guestStartFail(where,e){
  console.warn('손님 입장 실패:',where,e);
  const noRoom=where==='room'&&document.getElementById('chat-screen').style.display!=='flex';   // 대화방이 이미 떴으면 화면은 그대로 둔다
  if(_isNetErr(e)){   // 인터넷 문제는 이유를 말해 주고, 서버 오류로 세지 않는다(js/error-report.js 와 같은 기준)
    if(noRoom){_guestStuck('fail');return;}
    _guestStartBusy(false,true);showToast(_netFailText());return;
  }
  _guestStartBusy(false,true);
  showToast(_G('error')+((e&&e.code)?' ('+e.code+')':''));
  if(noRoom&&!_onGuestScreen())loadGuestLink();   // 다시 온 손님은 띄워 둔 화면이 없다
  try{_reportError('js','[손님 입장] '+where+' '+String((e&&(e.code||e.message))||e||''),'');}catch(x){}
}
async function startGuestChat(){
  if(_guestState==='fail'){retryGuestLink();return;}
  const back=auth.currentUser&&auth.currentUser.isAnonymous;   // 전에 왔던 손님 — 이름을 다시 적지 않아도 된다
  const name=document.getElementById('guest-name-input').value.trim()||(back&&localStorage.getItem('mandu_guest_name'))||'';
  if(!name){showToast(_G('name_req'));return;}
  if(_guestBusy)return;
  _guestStartBusy(true);
  try{
    // 로그인 직후 바로 대화방이 만들어지므로, 이름을 먼저 저장해 둬야 방에 손님 이름이 들어간다
    localStorage.setItem('mandu_guest_name',name);
    // "다시 시도"일 때: 이미 손님 계정이 있으면 로그인 상태 처리가 다시 돌지 않으므로 대화방을 직접 연다
    if(back){currentUser=auth.currentUser;await _enterGuestRoom();return;}
    await auth.signInAnonymously();
    await db.collection('users').doc(auth.currentUser.uid).set({
      uid:auth.currentUser.uid,displayName:name,photoURL:'',email:'',
      isGuest:true,lastSeen:firebase.firestore.FieldValue.serverTimestamp()
    },{merge:true});
    localStorage.setItem('mandu_guest_name',name);
  }catch(e){_guestStartFail('signin',e);}
}
// 손님 계정으로 들어온 뒤: 초대받은 방 또는 가게 대화방을 연다
function _enterGuestRoom(){return joinCode?joinByInvite():openGuestRoom();}
async function openGuestRoom(){
  if(!currentUser)return;
  try{
    const f=await _findGuestHost();
    if(!f.host){_guestStuck(f.why);return;}
    // 휴대폰 언어 → 화면 언어 + 번역 언어 초기 설정 (게스트가 이미 바꾼 언어는 그대로)
    _initGuestLang(currentUser.uid);
    await openStoreRoom(f.host,hostUID);
    _guestStartBusy(false);
  }catch(e){_guestStartFail('room',e);}
}

// 손님 → 가입 유도: 가입 후 7일 안에 추천인을 넣으면 무료 5천 자 + 보너스 5천 자 (서버 REFERRAL_SIGNUP_BONUS·REFERRAL_CLAIM_DAYS·BONUS_DAYS)
function _guestRefText(storeId){
  const id=/^[a-z0-9_]{3,20}$/.test(String(storeId||''))?String(storeId):'';
  return _G('ref1')+(id?'<br>'+_G('ref2').replace('{id}','<b>@'+id+'</b>'):'');
}
function _renderGuestRefHint(storeId){
  const el=document.getElementById('guest-ref-hint');if(!el)return;
  el.dataset.id=String(storeId||'');el.innerHTML=_guestRefText(storeId);el.style.display='block';
}
// 손님 첫 화면 안내 문구 — 사장님이 매장 설정에서 정한 글 + (선택) 링크 버튼. 이름을 적기 전에 보인다.
function _renderGuestWelcome(st){
  const box=document.getElementById('guest-welcome');if(!box)return;
  box.textContent='';
  const text=String((st&&st.welcome)||'').trim();
  const url=_safeHttpsUrl(st&&st.welcomeUrl);
  if(!st||!st.welcomeOn||(!text&&!url)){box.style.display='none';return;}
  if(text)box.appendChild(document.createTextNode(text));
  if(url){
    const a=document.createElement('a');a.className='guest-welcome-btn';a.href=url;a.target='_blank';a.rel='noopener noreferrer';
    const ic=document.createElement('span');ic.className='ms';ic.textContent='open_in_new';
    a.appendChild(document.createTextNode(String(st.welcomeBtn||'').trim()||_G('link')));a.appendChild(ic);
    box.appendChild(a);
  }
  box.style.display='block';
}
