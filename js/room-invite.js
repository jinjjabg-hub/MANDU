// MANDU — 그룹 초대 링크·QR (멤버가 만들어 공유 → 받은 사람은 가입하지 않아도 이름만 넣고 들어온다)
// js/chat.js에서 나눔(감사 CQ-01). 파일 순서가 중요하다: index.html이 불러오는 순서대로 실행된다(CLAUDE.md 참고).
// ── 그룹 초대 링크·QR ─────────────────────────────────────────────
// 그룹 대화방 멤버가 링크·QR을 만들어 공유하면, 받은 사람은 (가입 안 해도) 이름만 넣고 그 방에 들어온다.
// 초대 코드 발급과 멤버 추가는 서버가 한다 (/api/rooms/invite, /api/rooms/join).
function _canInviteRoom(){
  const r=_currentRoomData;
  return !!(r&&currentUser&&!currentUser.isAnonymous&&r.type==='group'&&!r.storeUid);
}
function _inviteLink(code){return BASE_URL+'?join='+encodeURIComponent(code);}

function closeRoomInvite(){['invite-sheet','invite-sheet-bd'].forEach(function(id){const e=document.getElementById(id);if(e)e.remove();});}
async function showRoomInvite(reset){
  if(!_canInviteRoom())return;
  const roomId=currentRoomId,roomName=_currentRoomData.name||_roomTitle(currentRoomId,_currentRoomData,{orig:true});   // 받는 사람도 보는 이름이라 나만 보는 이름은 쓰지 않는다
  if(reset&&!confirm(_L('새 링크를 만들면 지금까지 공유한 링크와 QR로는 더 이상 들어올 수 없어요. 새로 만들까요?','A new link will stop the old link and QR from working. Create a new one?')))return;
  showToast(_L('초대 링크를 만드는 중…','Creating invite link…'));
  const r=await _serverPost('/api/rooms/invite',{roomId:roomId,reset:!!reset},true);
  if(!r.ok){showToast(_L('초대 링크를 만들지 못했어요. 잠시 후 다시 시도해주세요','Could not create the invite link. Please try again.'));return;}
  if(currentRoomId!==roomId)return;
  const link=_inviteLink(r.data.code);
  closeRoomInvite();
  const bd=document.createElement('div');bd.id='invite-sheet-bd';bd.className='mod-sheet-bd';bd.onclick=closeRoomInvite;
  const sh=document.createElement('div');sh.id='invite-sheet';sh.className='mod-sheet invite-sheet';
  sh.innerHTML='<div class="mod-sheet-title"></div><div class="inv-name"></div><div class="inv-sub"></div><div id="room-invite-qr"></div><div class="inv-link"></div>'+
    '<div class="inv-btns"><button id="inv-copy"></button><button class="sub" id="inv-save"></button></div><button class="inv-reset" id="inv-reset"></button>';
  document.body.appendChild(bd);document.body.appendChild(sh);
  sh.querySelector('.mod-sheet-title').textContent=_L('링크·QR로 초대','Invite with link or QR');
  sh.querySelector('.inv-name').textContent=roomName;
  sh.querySelector('.inv-sub').textContent=_L('QR을 찍거나 링크를 열면 가입하지 않아도 이름만 넣고 바로 이 방에 들어와요. 각자 자기 언어로 번역돼 보여요.','Anyone who scans the QR or opens the link can join this chat with just a name, no sign-up. Everyone reads in their own language.');
  sh.querySelector('.inv-link').textContent=link;
  generateQR('room-invite-qr',link,200);
  const copy=document.getElementById('inv-copy');copy.textContent=_L('링크 복사','Copy link');
  copy.onclick=function(){
    if(navigator.share&&/Android|iPhone|iPad/i.test(navigator.userAgent)){navigator.share({title:roomName,text:_L('만두 대화방에 초대합니다','Join my MANDU chat'),url:link}).catch(function(){});return;}
    navigator.clipboard.writeText(link).then(function(){showToast(_L('초대 링크를 복사했어요','Invite link copied'));}).catch(function(){prompt(_L('링크 복사','Copy link')+':',link);});
  };
  const save=document.getElementById('inv-save');save.textContent=_L('QR 저장','Save QR');
  save.onclick=function(){
    const c=document.querySelector('#room-invite-qr canvas');if(!c)return;
    const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download='mandu-invite.png';a.click();
    showToast(t('toast_qr_saved'));
  };
  const rs=document.getElementById('inv-reset');rs.textContent=_L('새 링크 만들기 (예전 링크 막기)','New link (disable the old one)');
  rs.onclick=function(){showRoomInvite(true);};
}
// 초대받은 사람: 로그인 전 화면에 방 이름 보여주기
async function loadInviteInfo(){
  const sub=document.querySelector('#guest-screen .guest-host-sub');
  if(sub)sub.textContent=_G('grp');
  _renderGuestWelcome(null);
  _renderGuestRefHint('');
  const r=await _serverPost('/api/rooms/invite-info',{code:joinCode},false);
  if(!r.ok){if(_onGuestScreen())_guestStuck(r.status===404?'expired':'fail');return;}
  if(sub)sub.textContent=_G('grp_n').replace('{n}',r.data.memberCount);
  _setGuestState('ok',r.data.name||_G('grp_chat'));
}
let _joining=false;
async function joinByInvite(){
  if(!joinCode||!currentUser||_joining)return;
  _joining=true;
  try{
    if(currentUser.isAnonymous)_initGuestLang(currentUser.uid);
    // 내 언어도 같이 보낸다 — 서버가 방의 memberLangs 에 적어, 들어오자마자 오는 메시지부터 내 언어로 번역된다
    const myLangSel=document.getElementById('my-lang');
    const joinLang=(myLangSel&&myLangSel.value)||(typeof _myStoredLang==='function'?_myStoredLang():'')||'';
    const r=await _serverPost('/api/rooms/join',{code:joinCode,lang:joinLang},true);
    if(!r.ok){
      if(currentUser.isAnonymous&&(r.status===404||!r.status)){_guestStuck(r.status?'expired':'fail');return;}   // 이유를 첫 화면에 (js/guest-link.js)
      showToast(r.status===404?_L('초대 링크가 만료됐거나 잘못됐어요','This invite link is invalid or expired'):
        r.status===409?_L('대화방 인원이 가득 찼어요','This chat is full'):_L('대화방에 들어가지 못했어요. 다시 시도해주세요','Could not join the chat. Please try again.'));
      if(currentUser.isAnonymous){_guestStartBusy(false);await loadGuestLink();}
      return;
    }
    history.replaceState(null,'',location.pathname); // 새로고침해도 다시 참여 요청하지 않도록
    const myName=currentUser.displayName||localStorage.getItem('mandu_guest_name')||'';
    if(r.data.joined){
      const msg=t('addmember_system_msg').replace('{names}',myName||_L('새 멤버','A new member'));
      const roomRef=db.collection('rooms').doc(r.data.roomId);
      try{
        await roomRef.collection('messages').add({type:'system',text:msg,createdAt:firebase.firestore.FieldValue.serverTimestamp()});
        await roomRef.set({lastMessage:msg,lastMessageTime:firebase.firestore.FieldValue.serverTimestamp(),lastMessageUid:currentUser.uid},{merge:true});
      }catch(e){console.warn('입장 메시지 실패:',e);}
    }
    openRoom(r.data.roomId,r.data.name||_L('그룹 대화','Group chat'),'',true);
    if(currentUser.isAnonymous)_guestStartBusy(false);
  }finally{_joining=false;}
}
