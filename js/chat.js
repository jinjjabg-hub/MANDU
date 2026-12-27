// MANDU — 그룹 초대, 대화방 목록, 친구, 방 만들기, 대화방 열기·메시지, 알림음, 대화 중 멤버 추가
// index.html에서 옮김. 파일 순서가 중요하다: index.html이 불러오는 순서대로 실행된다(CLAUDE.md 참고).
// ── 그룹 초대 링크·QR ─────────────────────────────────────────────
// 그룹 대화방 멤버가 링크·QR을 만들어 공유하면, 받은 사람은 (가입 안 해도) 이름만 넣고 그 방에 들어온다.
// 초대 코드 발급과 멤버 추가는 서버가 한다 (/api/rooms/invite, /api/rooms/join).
function _canInviteRoom(){
  const r=_currentRoomData;
  return !!(r&&currentUser&&!currentUser.isAnonymous&&r.type==='group'&&!r.storeUid);
}
function _inviteLink(code){return BASE_URL+'?join='+encodeURIComponent(code);}
async function _serverPost(path,body,needAuth){
  for(let attempt=0;attempt<3;attempt++){
    try{
      const headers={'Content-Type':'application/json'};
      if(needAuth)headers.Authorization='Bearer '+await currentUser.getIdToken();
      const res=await fetch(SERVER_URL+path,{method:'POST',headers:headers,body:JSON.stringify(body)});
      if(res.ok)return {ok:true,data:await res.json()};
      if(res.status<500){let d=null;try{d=await res.json();}catch(e){}return {ok:false,status:res.status,data:d};}
    }catch(e){}
    if(attempt<2)await new Promise(function(r){setTimeout(r,2500+attempt*2500);}); // 서버가 잠들어 있으면 깨어날 때까지
  }
  return {ok:false,status:0};
}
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

function handleBack(){
  if(oneScreenIsOn()){closeOneScreen();return;}   // 한 화면으로 대화 중이면 그 화면만 닫는다 (js/one-screen.js)
  // 손님은 바로 첫 화면으로 보내지 않고 '대화 끝' 화면(가입·앱 받기)을 먼저 보여 준다 (js/guest-exit.js)
  if(isGuest){showGuestExit();}else{currentTab='chats';showMain();}
}

let _roomsSoundReady=false,_roomsSoundReadyAt=0;const _roomLastSoundMs={};
let _roomsBadge=null;   // 마지막으로 센 안 읽은 메시지 합계
// 이 방에서 내가 안 읽은 메시지 수(없으면 0): 마지막 메시지를 남이 보냈고, 내가 그 뒤로 방을 보지 않았을 때만 센다.
//  - 서버가 더하는 수(unreadCount)만 보면, 방을 보면서 바로 읽은 메시지도 서버가 조금 늦게 +1 해서 다 읽었는데 앱 아이콘에 1이 남았다.
//  - readBy 에 내 칸은 있는데 값이 비어 있으면 방금 읽어 서버 시각을 기다리는 중이다 → 읽은 것.
function _roomUnread(r){
  const me=currentUser.uid,rb=r.readBy||{},last=_tsMs(r.lastMessageTime);
  if(!last||!r.lastMessageUid||r.lastMessageUid===me)return 0;
  if(me in rb&&(!rb[me]||_tsMs(rb[me])>=last))return 0;
  return Math.max(1,Number((r.unreadCount||{})[me])||0);
}
// 마지막 메시지 시각(ms, 없으면 0). 방금 보내 아직 저장되지 않은 글은 서버 시각이 비어 있다(null) → 지금으로 친다(목록 맨 아래로 내려가지 않게)
function _roomTimeMs(r){return r.lastMessageTime===null?Date.now():_tsMs(r.lastMessageTime);}
// 안 읽은 메시지 합계를 내 문서(users/{uid}.unreadTotal)에 맞춰 둔다 — 서버가 푸시 알림에 붙이는 아이콘 숫자의 기준
// (서버가 사람마다 모든 방을 다시 읽지 않게).
//  - 줄었으면(읽음) 바로 적는다: 읽고 곧바로 앱을 닫아도 다음 알림 숫자가 맞게.
//  - 늘었으면 5초 뒤에도 다를 때만 적는다: 새 메시지는 서버(/api/notify)가 +1 한다. 앱까지 바로 적으면 1통에 2가 되기도 했다.
let _unreadSynced=null,_unreadSyncTimer=null;
function _syncUnreadTotal(n){
  if(currentUser.isAnonymous)return;
  const me=currentUser.uid;
  const saved=function(){const v=(usersMap[me]||{}).unreadTotal;return typeof v==='number'?v:_unreadSynced;};
  const write=function(){
    if(!currentUser||currentUser.uid!==me||n===saved())return;
    _unreadSynced=n;if(usersMap[me])usersMap[me].unreadTotal=n;
    db.collection('users').doc(me).set({unreadTotal:n},{merge:true}).catch(function(){});
  };
  clearTimeout(_unreadSyncTimer);
  if(saved()!==null&&n<saved())write();
  else _unreadSyncTimer=setTimeout(write,5000);   // 앱을 막 켜서 내 문서를 아직 못 받았을 때도 기다린다(대개 같은 값이라 쓸 일이 없다)
}
// 대화 목록 구독은 한 사람당 하나만. 예전엔 showMain()(대화방에서 뒤로 올 때마다)·화면 언어 적용 때마다 구독을 새로 열고
// 옛 구독을 닫지 않아서, 앱을 오래 쓸수록 같은 목록을 여러 번 읽었다(Firestore 읽기·쓰기가 몇 배로 늘어남).
let _unsubRooms=null,_roomsFor=null;
function loadRooms(){
  if(!currentUser)return;
  if(_unsubRooms&&_roomsFor===currentUser.uid){   // 이미 구독 중 → 마지막 목록으로 다시 그리기만
    if(_lastRoomsSnap&&typeof _roomsRender==='function'){try{_roomsRender(_lastRoomsSnap);}catch(e){}}
    return;
  }
  if(_unsubRooms){try{_unsubRooms();}catch(e){}_unsubRooms=null;}
  _roomsFor=currentUser.uid;
  _lastRoomsSnap=null;_roomsBadge=null;   // 다른 계정의 목록이 남아 있지 않게
  const list=document.getElementById('room-list');
  const sub=document.getElementById('chats-sub');
  _unsubRooms=db.collection('rooms').where('members','array-contains',currentUser.uid)
    .onSnapshot(_roomsRender=function(snap){
      // 다른 방(지금 열어 둔 방 제외)에 상대가 새 메시지를 보내면 알림음 — 첫 로딩·내가 보낸 메시지는 제외
      if(_roomsSoundReady&&snap.docChanges&&!document.hidden){
        const chatOpen=document.getElementById('chat-screen').style.display==='flex';
        snap.docChanges().forEach(function(c){
          if(c.type==='removed')return;
          const r=c.doc.data();
          if(!r.lastMessageTime||!r.lastMessageUid||r.lastMessageUid===currentUser.uid)return;
          if(chatOpen&&c.doc.id===currentRoomId)return; // 열린 방은 메시지 리스너가 소리를 냄
          if(isRoomMuted(c.doc.id))return; // 알림 끈 방
          if(oneScreenLast(r))return; // 가게 기기 한 대로 마주 보고 하는 대화 — 소리 내지 않는다 (js/one-screen.js)
          const ms=r.lastMessageTime.toMillis();
          if(ms>(_roomLastSoundMs[c.doc.id]||0)&&ms>_roomsSoundReadyAt)playNotificationSound(c.doc.id);
        });
      }
      snap.docs.forEach(function(d){const lt=d.data().lastMessageTime;if(lt)_roomLastSoundMs[d.id]=Math.max(_roomLastSoundMs[d.id]||0,lt.toMillis());});
      // 방마다 내 언어를 적어 둔다(다를 때만) — 보낼 때 서버가 멤버 언어로 번역 (js/send-translate.js)
      snap.docs.forEach(function(d){syncMyRoomLang(d.id,d.data());});
      if(!_roomsSoundReady){_roomsSoundReady=true;_roomsSoundReadyAt=Date.now()-5000;}
      const fresh=snap!==_lastRoomsSnap;   // 새로 받은 목록인가(받아 둔 목록으로 다시 그리는 때가 아니라)
      _lastRoomsSnap=snap;
      if(fresh)_feedOpenRoom(snap);
      list.innerHTML='';
      if(snap.empty){
        _renderGroupCards([]);
        sub.textContent=t('chats_empty_title');
        list.innerHTML='<div class="empty-state"><div class="empty-emoji">'+MANDU_LOGO_HTML+'</div><div class="empty-title">'+t('chats_empty_title')+'</div><div class="empty-desc">'+t('chats_empty_desc')+'</div></div>';
        return;
      }
      const at={};snap.docs.forEach(function(d){at[d.id]=_roomTimeMs(d.data());});
      const docs=snap.docs.filter(function(d){return _roomVisible(d);}).sort(function(a,b){return at[b.id]-at[a.id];});
      // 자동 친구 = 1:1로 대화한 상대 + 매장↔손님 관계만. 단톡방 멤버는 자동으로 넣지 않는다(직접 추가).
      // 대화방을 지워도 친구 목록에서는 빠지지 않게, 숨긴 방도 포함해서 집계
      _roomContactUids=new Set();
      snap.docs.filter(function(d){return _roomVisible(d,true);}).forEach(function(doc){
        const r=doc.data();const me=currentUser.uid;
        if(r.type!=='group'){
          (r.members||[]).forEach(function(uid){if(uid!==me)_roomContactUids.add(uid);});
        }else if(r.storeUid&&r.customerUid){
          if(me===r.storeUid)_roomContactUids.add(r.customerUid);
          else if(me===r.customerUid)_roomContactUids.add(r.storeUid);
        }
      });
      _recomputeContacts();
      _renderGroupCards(docs);
      const unread=docs.filter(function(d){return _roomUnread(d.data())>0;}).length;
      // 앱 아이콘 숫자 = 안 읽은 '메시지' 수 합계 (카카오톡처럼). 알림 끈 방은 빼고 센다 — 서버(/api/notify)도 같은 기준.
      // 지원: iOS 16.4+ 홈화면 앱, PC Chrome/Edge 설치 앱. 안드로이드는 런처가 알림 개수로 표시.
      const badgeCount=docs.reduce(function(sum,d){return isRoomMuted(d.id)?sum:sum+_roomUnread(d.data());},0);
      if(fresh||badgeCount!==_roomsBadge)_syncUnreadTotal(badgeCount);   // 그리기만 다시 할 때는 하지 않는다(기기 둘이 서로 덮어쓰기를 되풀이하지 않게)
      _roomsBadge=badgeCount;
      // 안 읽은 메시지가 하나도 없으면 알림창에 남은 만두 알림도 모두 지운다 (안드로이드 아이콘 숫자 = 알림 개수)
      if(badgeCount===0&&document.visibilityState==='visible')_clearRoomNotifications('');
      if('setAppBadge' in navigator){
        if(badgeCount>0)navigator.setAppBadge(badgeCount).catch(function(){});
        else navigator.clearAppBadge().catch(function(){});
      }
      sub.textContent=unread>0?t('chats_unread_count').replace('{n}',unread):t('chats_room_count').replace('{n}',docs.length);
      if(!docs.length){
        sub.textContent=t('chats_empty_title');
        list.innerHTML='<div class="empty-state"><div class="empty-emoji">'+MANDU_LOGO_HTML+'</div><div class="empty-title">'+t('chats_empty_title')+'</div><div class="empty-desc">'+t('chats_empty_desc')+'</div></div>';
        return;
      }
      const unsent=outboxFailedRooms();   // 보내지 못한 글이 있는 방 (js/outbox.js)
      docs.forEach(function(doc){
        const r=doc.data();
        const isGroup=r.type==='group';
        const name=_roomTitle(doc.id,r);
        const photo=!isGroup&&r.memberPhotos?Object.entries(r.memberPhotos).filter(function(e){return e[0]!==currentUser.uid;})[0]?.[1]:'';
        const partnerUid=!isGroup?Object.keys(r.memberNames||{}).find(function(k){return k!==currentUser.uid;}):null;
        const unreadN=_roomUnread(r);
        const pLang=partnerUid?localStorage.getItem('mandu_lang_'+partnerUid)||'':null;
        const last=unsent[doc.id]?'<span class="ms">error</span>'+_L('보내지 못한 메시지가 있어요','You have an unsent message')
          :r.lastMessage?_esc(_previewText(r)):r.lastMessageDeleted?_esc(_msgDeletedLabel()):t('chat_start_hint');
        const item=document.createElement('div');
        item.className='room-item';
        item.innerHTML=
          '<div class="av-wrap"><div class="av">'+(_safeUrl(photo)?'<img src="'+_esc(_safeUrl(photo))+'" alt="">':( isGroup?'<span class="ms">group</span>':'<span class="ms">person</span>'))+'</div></div>'+
          '<div class="room-info"><div class="room-name-row"><span class="room-name">'+_esc(name)+'</span>'+(isRoomMuted(doc.id)?'<span class="ms" style="font-size:15px;opacity:.5;margin-left:2px;" title="'+_L('알림 꺼짐','Muted')+'">notifications_off</span>':'')+(r.isGuestRoom?'<span class="country-pill">'+t('guest_badge')+'</span>':'')+(r.roomType==='lecture'?'<span class="country-pill">'+t('lecture_badge')+'</span>':'')+(pLang&&!r.isGuestRoom?'<span class="country-pill">'+(LANG_FLAGS[pLang]||'')+' '+pLang.toUpperCase()+'</span>':'')+'</div>'+
          '<div class="room-last'+(unsent[doc.id]?' unsent':'')+'">'+last+'</div></div>'+
          '<div class="room-meta"><span class="room-time">'+(r.lastMessageTime===null?'<span class="ms">schedule</span>':formatTime(r.lastMessageTime))+'</span>'+(unreadN?'<span class="unread-badge">'+unreadN+'</span>':'')+'<button class="room-del" title="'+_L('삭제','Delete')+'"><span class="ms">delete</span></button></div>';
        item.querySelector('.room-del').onclick=function(e){e.stopPropagation();deleteRoom(doc.id,name);};
        item.onclick=function(){openRoom(doc.id,name,photo,isGroup);};
        list.appendChild(item);
      });
    },function(err){
      // 에러 콜백이 없으면 에러 발생 시(권한 거부 등) "불러오는 중..."에서 영원히 멈춤
      console.error('loadRooms 실패:',err);
      _unsubRooms=null;_roomsFor=null; // 다음에 다시 구독할 수 있게
      if(_openRoomFeed&&!_openRoomFeed.stop)_watchRoomDoc(_openRoomFeed);   // 열어 둔 방은 따로 받는다
      sub.textContent=_L('불러오기 실패','Failed to load');
      list.innerHTML='<div class="empty-state"><div class="empty-emoji"><span class="ms">error</span></div><div class="empty-title">'+_L('채팅 목록을 불러오지 못했어요','Couldn\'t load your chats')+'</div><div class="empty-desc">'+_esc(err&&err.message?err.message:'')+'</div></div>';
    });
}

// 전체 가입자를 내려받지 않는다 — 내 프로필·친구·대화 상대 문서만 한 명씩 구독 (firestore.rules에서 목록 조회 금지)
function loadUsers(){
  if(!currentUser)return;
  if(_usersLoadedFor===currentUser.uid)return; // showMain이 여러 번 불려도 구독은 한 번만
  if(_usersLoadedFor){Object.keys(_profileUnsubs).forEach(function(k){_profileUnsubs[k]();});_profileUnsubs={};_profileFirst={};_friendsNeeded=false;usersMap={};if(_unsubFriends)_unsubFriends();}
  _usersLoadedFor=currentUser.uid;
  _watchProfiles([currentUser.uid]);
  _unsubFriends=db.collection('friends').doc(currentUser.uid).onSnapshot(function(s){
    const d=s.data()||{};
    myFriendData={added:d.added||{},hidden:d.hidden||{},fav:d.fav||{}};
    _recomputeContacts();
  },function(e){console.warn('friends listener 실패:',e);});
}
// 친구 프로필(이름·사진)은 친구가 나오는 화면(친구 탭·새 대화·멤버 추가·검색·직원 고르기)을 처음 열 때 받는다.
// 예전엔 앱을 켤 때마다 친구 수만큼 읽었다 — 친구가 200명이면 켤 때마다 200번 (감사 PF-01).
// 한 번 받으면 앱을 켠 동안 실시간으로 맞춰진다. 돌려주는 값: 모두 받으면(늦어도 5초 뒤) 끝나는 약속
let _friendsNeeded=false,_profileFirst={};   // _profileFirst: 사람마다 {done 처음 답을 받았나, p 그때 끝나는 약속, ok}
function needFriends(){
  if(!_friendsNeeded){_friendsNeeded=true;_recomputeContacts();}
  const all=Array.from(myContactUids).map(function(uid){return (_profileFirst[uid]||{}).p;});
  return Promise.race([Promise.all(all),new Promise(function(r){setTimeout(r,5000);})]);
}
function _friendsLoading(){return Array.from(myContactUids).some(function(uid){return !(_profileFirst[uid]||{}).done;});}
function _friendsLoadingHtml(){return '<div class="empty-state"><div class="empty-desc">'+_L('불러오는 중...','Loading...')+'</div></div>';}
function _watchProfiles(uids){
  (uids||[]).forEach(function(uid){
    if(!uid||_profileUnsubs[uid])return;
    const first=_profileFirst[uid]={done:false,p:null,ok:null};
    first.p=new Promise(function(r){first.ok=function(){first.done=true;r();};});
    // 내 문서는 users(본인만 읽기 가능), 다른 사람은 공개 프로필
    const ref=(currentUser&&uid===currentUser.uid)?db.collection('users').doc(uid):_profileRef(uid);
    _profileUnsubs[uid]=ref.onSnapshot(function(d){
      if(d.exists){const u=d.data();u.uid=d.id;usersMap[d.id]=u;}else delete usersMap[d.id];
      if(currentUser&&uid===currentUser.uid)_setPeerNicks(d.exists?d.data().peerNicks:null);   // 나만 보는 상대 이름 (js/peer-nick.js)
      _scheduleFriendRender();first.ok();
    },function(e){console.warn('프로필 구독 실패:',uid,e&&e.code);first.ok();});
  });
}
let _friendRenderTimer=null;
function _scheduleFriendRender(){
  clearTimeout(_friendRenderTimer);
  _friendRenderTimer=setTimeout(function(){
    const kw=document.getElementById('friend-search')?document.getElementById('friend-search').value:'';
    renderUserList(kw);
    if(_storeDraft&&document.getElementById('store-staff-list'))_storeRenderStaff();
    if(typeof _refreshDiscoverLists==='function')_refreshDiscoverLists();
  },80);
}
// 친구 = 1:1 대화 상대(+매장↔손님) ∪ 직접 추가한 사람
function _recomputeContacts(){
  if(!currentUser)return;
  const set=new Set(_roomContactUids);
  Object.keys(myFriendData.added||{}).forEach(function(uid){set.add(uid);});
  set.delete(currentUser.uid);
  myContactUids=set;
  if(_friendsNeeded)_watchProfiles(Array.from(set));
  _scheduleFriendRender();
}
// 친구 탭 '그룹' 줄: 내가 속한 단톡방(숨긴 방·매장 손님방 제외)을 최근 대화순으로
function _renderGroupCards(docs){
  const box=document.querySelector('#panel-friends .groups-scroll');if(!box)return;
  box.querySelectorAll('.group-card').forEach(function(e){e.remove();});
  const addCard=box.querySelector('.group-add-card');
  docs.filter(function(d){const r=d.data();return r.type==='group'&&!r.storeUid;}).slice(0,30).forEach(function(d){
    const r=d.data();const name=_myRoomName(d.id)||r.name||_L('그룹 대화','Group chat');
    const c=document.createElement('div');c.className='group-card';
    c.innerHTML='<div class="group-card-av"><span class="ms">groups</span></div><div class="group-card-name"></div><div class="group-card-cnt"></div>';
    c.querySelector('.group-card-name').textContent=name;
    c.querySelector('.group-card-cnt').textContent=_L('{n}명','{n} people',{n:(r.members||[]).length});
    c.onclick=function(){openRoom(d.id,name,'',true);};
    box.insertBefore(c,addCard);
  });
}
function _esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
// 외부에서 온 주소는 http(s)만 허용 — javascript: 같은 위험한 주소 차단 (XSS 방지)
function _safeUrl(u){u=String(u==null?'':u).trim();return /^https?:\/\//i.test(u)?u:'';}
function _avatarInto(el,url){el.textContent='';url=_safeUrl(url);if(url){const img=document.createElement('img');img.src=url;img.alt='';el.appendChild(img);}else el.innerHTML='<span class="ms">person</span>';}
function _friendsRef(){return db.collection('friends').doc(currentUser.uid);}
// field: added | hidden | fav — 화면에 먼저 반영하고 저장
function _setFriendFlag(field,uid,on){
  if(!currentUser||currentUser.isAnonymous||!uid)return Promise.resolve();
  const FV=firebase.firestore.FieldValue;
  const m=Object.assign({},myFriendData[field]||{});
  if(on)m[uid]=Date.now();else delete m[uid];
  myFriendData[field]=m;
  _recomputeContacts();
  return _friendsRef().set({[field]:{[uid]:on?Date.now():FV.delete()},updatedAt:FV.serverTimestamp()},{merge:true})
    .catch(function(e){console.warn('친구 설정 저장 실패:',e);showToast(_L('저장하지 못했어요. 다시 시도해주세요','Could not save. Please try again.'));});
}
function addFriend(uid){
  if(!uid||uid===currentUser.uid)return;
  if(isBlocked(uid)){showToast(_L('차단한 사용자예요','You blocked this user'));return;}
  _setFriendFlag('added',uid,true);
  if(myFriendData.hidden&&myFriendData.hidden[uid])_setFriendFlag('hidden',uid,false);
  showToast(_L('친구로 추가했어요','Added to friends'));
}

// 내 지인만 — 친구 탭·새 채팅방·멤버 추가에서 전체 가입자가 보이지 않게
function isFriendHidden(uid){return !!(myFriendData.hidden&&myFriendData.hidden[uid]);}
function isFriendFav(uid){return !!(myFriendData.fav&&myFriendData.fav[uid]);}
// 정렬: 이름순(한글·영문·숫자 자연 정렬). 즐겨찾기는 목록 맨 위 별도 묶음
function _friendSort(a,b){
  return _friendName(a).localeCompare(_friendName(b),['ko','en'],{sensitivity:'base',numeric:true});
}
function _knownUsers(){return Object.keys(usersMap).filter(function(k){return currentUser&&k!==currentUser.uid&&!usersMap[k].isGuest;}).map(function(k){return usersMap[k];});}
function myFriends(){return _knownUsers().filter(function(u){return myContactUids.has(u.uid)&&!isBlocked(u.uid)&&!isFriendHidden(u.uid);}).sort(_friendSort);}
// 친구 옆 ⋮ 메뉴 — 차단 없이 목록에서만 치우는 '숨기기' 제공
function openFriendMenu(u){
  if(!currentUser||currentUser.isAnonymous)return;
  const items=[];
  items.push(isFriendFav(u.uid)
    ?{icon:'star',label:_L('즐겨찾기 해제','Remove from favorites'),fn:function(){_setFriendFlag('fav',u.uid,false);}}
    :{icon:'star_outline',label:_L('즐겨찾기에 추가','Add to favorites'),fn:function(){_setFriendFlag('fav',u.uid,true);showToast(_L('즐겨찾기에 추가했어요','Added to favorites'));}});
  items.push({icon:'edit',label:_L('이름 바꾸기 (나만 보여요)','Rename (only you see it)'),fn:function(){openPeerNick(u.uid,u.displayName||_L('익명','Anonymous'));}});   // js/peer-nick.js
  items.push({icon:'visibility_off',label:_L('친구 숨기기','Hide friend'),fn:function(){hideFriend(u.uid);}});
  items.push({icon:'block',label:_L('차단하기','Block'),danger:true,fn:function(){blockUser(u.uid);}});
  _modSheet((_friendName(u)||_L('친구','Friend'))+(_peerNick(u.uid)?'\n'+_origNameLine(u.displayName||''):''),items);
}
function hideFriend(uid){
  _setFriendFlag('hidden',uid,true);
  if(isFriendFav(uid))_setFriendFlag('fav',uid,false);
  showToast(_L('숨겼어요. 설정 > 숨긴 친구에서 되돌릴 수 있어요','Hidden. Undo in Settings > Hidden friends.'));
}
function unhideFriend(uid){_setFriendFlag('hidden',uid,false);showToast(_L('친구 목록에 다시 보여요','Friend restored'));}
async function showHiddenFriends(){
  if(!currentUser||currentUser.isAnonymous)return;
  const ids=Object.keys(myFriendData.hidden||{});
  if(!ids.length){showToast(_L('숨긴 친구가 없어요','No hidden friends'));return;}
  const items=[];
  for(const uid of ids){
    let u=usersMap[uid];
    if(!u)u=await _getProfile(uid);
    const name=u?(_friendName(u)+(u.manduid?' @'+u.manduid:'')):uid.slice(0,6);
    items.push({icon:'visibility',label:_L('다시 보이기: ','Unhide: ')+name,fn:function(){unhideFriend(uid);}});
  }
  _modSheet(_L('숨긴 친구','Hidden friends'),items);
}
function _friendItem(u){
  const lang=localStorage.getItem('mandu_lang_'+u.uid)||'';
  const item=document.createElement('div');
  item.className='user-item';
  item.innerHTML='<div class="av-wrap"><div class="av"></div></div>'+
    '<div class="user-info"><div class="user-name"></div><div class="user-status"></div></div>'+
    '<div class="friend-acts">'+(currentUser.isAnonymous?'':'<button class="act-btn friend-more" title="'+_L('더보기','More')+'"><span class="ms">more_vert</span></button>')+'<button class="act-btn"><span class="ms">chat_bubble</span></button></div>';
  _avatarInto(item.querySelector('.av'),u.photoURL);
  item.querySelector('.user-name').textContent=(_friendName(u)||_L('익명','Anonymous'))+(lang&&LANG_FLAGS[lang]?' '+LANG_FLAGS[lang]:'');
  item.querySelector('.user-status').textContent=[u.manduid?'@'+u.manduid:'',_peerNick(u.uid)?_origNameLine(u.displayName||''):''].filter(Boolean).join(' · ');
  const more=item.querySelector('.friend-more');
  if(more)more.onclick=function(e){e.stopPropagation();openFriendMenu(u);};
  item.onclick=function(){startDM(u);};
  return item;
}
function renderUserList(keyword){
  const list=document.getElementById('user-list');
  if(!list)return;
  const q=(keyword||'').trim().toLowerCase();
  const contacts=myFriends();
  const filtered=q
    ?contacts.filter(function(u){
        return (u.displayName||'').toLowerCase().includes(q)||_peerNick(u.uid).toLowerCase().includes(q)||
               (u.manduid||'').toLowerCase().includes(q.replace('@',''));
      })
    :contacts;
  list.innerHTML='';
  if(contacts.length===0&&_friendsLoading()){list.innerHTML=_friendsLoadingHtml();return;}
  if(contacts.length===0){
    list.innerHTML='<div class="empty-state"><div class="empty-emoji">'+MANDU_LOGO_HTML+'</div><div class="empty-title">'+t('friends_empty_title')+'</div><div class="empty-desc">'+t('friends_empty_desc')+'</div><button class="empty-btn" onclick="copyMyLink()">'+t('friends_empty_btn')+'</button></div>';
    return;
  }
  if(filtered.length===0){
    list.innerHTML='<div class="empty-state"><div class="empty-emoji"><span class="ms">search_off</span></div><div class="empty-title">'+t('friends_no_results')+'</div></div>';
    return;
  }
  const favs=q?[]:filtered.filter(function(u){return isFriendFav(u.uid);});
  const rest=q?filtered:filtered.filter(function(u){return !isFriendFav(u.uid);});
  const secLbl=function(txt){const el=document.createElement('div');el.className='friend-sec-lbl';el.textContent=txt;list.appendChild(el);};
  if(favs.length){
    secLbl(_L('즐겨찾기','Favorites')+' '+favs.length);
    favs.forEach(function(u){list.appendChild(_friendItem(u));});
    if(rest.length)secLbl(_L('친구','Friends')+' '+rest.length);
  }
  rest.forEach(function(u){list.appendChild(_friendItem(u));});
}

function filterFriends(keyword){renderUserList(keyword);}

async function startDM(partner){
  if(partner&&isBlocked(partner.uid)){showToast(_L('차단한 사용자예요. 설정 > 차단한 사용자에서 해제할 수 있어요','You blocked this user. Unblock in Settings > Blocked users.'));return;}
  const ids=[currentUser.uid,partner.uid].sort();
  const roomId=ids.join('_');
  const firstOpen=await _isFirstOpen(roomId);
  // 처음 만들 때만 상대 이름·사진까지 적는다. 이미 있는 방에서는 내 칸만 고친다(남의 이름은 본인만 바꿀 수 있음 — firestore.rules)
  const me=currentUser.uid,ref=db.collection('rooms').doc(roomId);
  const full={
    type:'direct',members:ids,
    memberNames:{[me]:currentUser.displayName,[partner.uid]:partner.displayName},
    memberPhotos:{[me]:currentUser.photoURL||'',[partner.uid]:partner.photoURL||''},
    lastMessage:'',lastMessageTime:firebase.firestore.FieldValue.serverTimestamp()
  };
  if(firstOpen)await ref.set(full,{merge:true});
  else{
    try{await ref.set({memberNames:{[me]:_myNameIn(_cachedRoomData(roomId))||''},memberPhotos:{[me]:currentUser.photoURL||''}},{merge:true});}
    catch(e){await ref.set(full,{merge:true});} // 방이 아직 없으면(드묾) 새로 만든다
  }
  openRoom(roomId,partner.displayName,partner.photoURL,false);
  if(firstOpen)_autoGreet(roomId,partner.uid,partner);
}

function showCreate(){
  selectedUsers=[];
  show('create-screen');
  _drawCreateList();
  needFriends().then(function(){if(document.getElementById('create-screen').style.display!=='none')_drawCreateList();});
}
function _drawCreateList(){
  const list=document.getElementById('select-user-list');
  list.innerHTML='';
  const friends=myFriends();
  if(!friends.length&&_friendsLoading()){list.innerHTML=_friendsLoadingHtml();return;}
  if(!friends.length){
    list.innerHTML='<div class="empty-state"><div class="empty-emoji">'+MANDU_LOGO_HTML+'</div><div class="empty-title">'+t('friends_empty_title')+'</div><div class="empty-desc">'+_L('내 링크·QR을 보내거나, 검색에서 @만두ID로 찾아 대화를 시작하세요','Share your link or QR, or search an exact @ManduID to start a chat')+'</div></div>';
  }
  friends.forEach(function(u){
    const item=document.createElement('div');
    item.className='user-item';
    item.innerHTML='<div class="av"></div><div class="user-info"><div class="user-name">'+_esc(_friendName(u)||_L('익명','Anonymous'))+'</div>'+(u.manduid?'<div class="user-status">@'+_esc(u.manduid)+'</div>':'')+'</div><span class="ms check-icon">check_circle</span>';
    _avatarInto(item.querySelector('.av'),u.photoURL);
    if(selectedUsers.some(function(x){return x.uid===u.uid;}))item.classList.add('selected');
    item.onclick=function(){
      const idx=selectedUsers.findIndex(function(x){return x.uid===u.uid;});
      if(idx>=0){selectedUsers.splice(idx,1);item.classList.remove('selected');}
      else{selectedUsers.push(u);item.classList.add('selected');}
    };
    list.appendChild(item);
  });
}

async function createRoom(){
  if(selectedUsers.length===0){showToast(_L('대화 상대를 선택하세요!','Choose who to chat with!'));return;}
  const lectureEl=document.getElementById('create-lecture');
  const isLecture=!!(lectureEl&&lectureEl.checked);
  if(selectedUsers.length===1&&!isLecture){await startDM(selectedUsers[0]);return;}
  const name=document.getElementById('group-name').value.trim()||'그룹 채팅';
  const members=[currentUser.uid].concat(selectedUsers.map(function(u){return u.uid;}));
  const memberNames={[currentUser.uid]:currentUser.displayName};
  const memberPhotos={[currentUser.uid]:currentUser.photoURL||''};
  selectedUsers.forEach(function(u){memberNames[u.uid]=u.displayName;memberPhotos[u.uid]=u.photoURL||'';});
  const roomDoc={
    type:'group',name:name,members:members,memberNames:memberNames,memberPhotos:memberPhotos,
    lastMessage:'',lastMessageTime:firebase.firestore.FieldValue.serverTimestamp()
  };
  // 강의 방: 번역 글자는 방장(만든 사람) 한도에서 차감. schoolId 는 나중에 학교 요금제를 붙일 자리(지금은 비움)
  if(isLecture){roomDoc.roomType='lecture';roomDoc.ownerUid=currentUser.uid;roomDoc.schoolId=null;}
  if(lectureEl)lectureEl.checked=false;
  const ref=await db.collection('rooms').add(roomDoc);
  openRoom(ref.id,name,'',true);
}

// 방을 열면 그 방의 알림을 알림창에서 지운다 (안드로이드는 알림 개수가 아이콘 숫자가 되므로 함께 줄어든다)
function _clearRoomNotifications(roomId){
  try{
    if(!('serviceWorker' in navigator)||!navigator.serviceWorker.getRegistrations)return;
    navigator.serviceWorker.getRegistrations().then(function(regs){
      regs.forEach(function(reg){
        if(!reg.getNotifications)return;
        // 태그로만 찾으면 놓치는 경우가 있어 전부 받아 방 번호(data.roomId)로도 확인한다. roomId 가 없으면 전부 지운다
        reg.getNotifications().then(function(ns){
          ns.forEach(function(n){
            const rid=(n.data&&n.data.roomId)||'';
            if(!roomId||n.tag==='room-'+roomId||rid===roomId)n.close();
          });
        }).catch(function(){});
      });
    }).catch(function(){});
  }catch(e){}
}
// 채팅방 헤더: 이름을 줄줄이 늘어놓지 않고 '신상우 외 3명' + 인원수로 짧게 보여준다. 전체 명단은 헤더를 누르면 시트로.
let _chatRawName='',_chatIsGroup=false;
function _isAutoGroupName(n){return /, /.test(n||'')||/ 외$/.test(n||'');}
function _otherMemberNames(data,opts){
  const mn=(data&&data.memberNames)||{};const mem=(data&&data.members)||Object.keys(mn);
  return mem.filter(function(u){return (!currentUser||u!==currentUser.uid)&&mn[u];}).map(function(u){return _memberLabel(data,u,'',opts&&{orig:opts.orig});});
}
// ── 보낸 사람 이름 흉내 막기 ──
// 화면에 보이는 사람 이름은 메시지에 적힌 이름(앱이 아무 글자나 넣을 수 있음)이 아니라 방의 memberNames[그 사람 uid]를 쓴다.
// memberNames 의 칸은 본인만 바꿀 수 있다(firestore.rules memberMapOk). 그래도 내 칸에 남의 이름을 적을 수는 있으므로
//  - 방 안에 같은 이름이 둘 이상이면 이름 뒤에 #uid 끝 4자리를 붙여 구분하고
//  - 운영자를 사칭하는 이름은 'MANDU 사용자'로 바꿔 보여 준다(서버 알림 notify.py 의 _IMPERSONATION_RE 와 같은 규칙)
//  - 방에 이름 칸이 없으면(나간 사람) 메시지에 적힌 이름에 '(나간 멤버)'를 붙인다
const _IMPERSONATION_RE=/(mandu|만두).{0,6}(고객|센터|운영|관리|공식|support|admin|official|team)|고객\s*센터|customer\s*(service|support)/i;
// 내가 정한 별명(js/peer-nick.js)이 있으면 그것을 보여 준다. opts.orig: 원래 이름 — 다른 사람도 볼 수 있는 곳(내보낸 파일·한 화면으로 대화)에 쓴다
function _memberLabel(data,uid,fallback,opts){
  const mn=(data&&data.memberNames)||{};
  let name=String((uid&&mn[uid])||'').trim().slice(0,30);
  const known=!!name,orig=!!(opts&&opts.orig),nick=orig?'':_peerNick(uid);
  if(!name)name=String(fallback||'').trim().slice(0,30)||_L('익명','Anonymous');
  if(nick)name=nick;
  else if(_IMPERSONATION_RE.test(name))name=_L('MANDU 사용자','MANDU user');
  else if(known&&uid&&!(opts&&opts.noDup)){
    const same=Object.keys(mn).some(function(k){return k!==uid&&(String(mn[k]||'').trim().slice(0,30)===name||(!orig&&_peerNick(k)===name));});   // 내가 붙인 별명을 흉내 내도 구분된다
    if(same)name+=' #'+String(uid).slice(-4);
  }
  if(!known&&uid&&data&&data.members&&data.members.indexOf(uid)<0)name=_L('{name} (나간 멤버)','{name} (left)',{name:name});
  return name;
}
// 이 방에서 '상대' 한 사람: 1:1 상대, 매장 방이면 손님에게는 매장·매장 쪽에는 손님. 단체방이면 ''
function _roomPeer(r){
  const me=currentUser?currentUser.uid:'';
  if(r.type==='group')return r.storeUid&&r.customerUid?(r.customerUid===me?r.storeUid:r.customerUid):'';
  return Object.keys(r.memberNames||{}).find(function(k){return k!==me;})||'';
}
// 대화방 제목: 나만 보이는 방 이름 → 내가 정한 상대 별명 → 방·상대의 원래 이름. opts.orig: 원래 이름만
// 이름 흉내 막기: 1:1·매장 상대 이름도 _memberLabel 로 (운영자 사칭 이름은 'MANDU 사용자')
function _roomTitle(id,r,opts){
  const orig=!!(opts&&opts.orig),p=_roomPeer(r),o={noDup:true,orig:orig};
  if(r.type!=='group')return p?_memberLabel(r,p,'',o):t('chat_default_room_name');
  return (!orig&&(_myRoomName(id)||_peerNick(p)))||(r.customerUid===currentUser.uid&&r.memberNames&&r.memberNames[r.storeUid]&&_memberLabel(r,r.storeUid,'',o))
    ||(!orig&&_isAutoGroupName(r.name)&&(r.members||[]).some(function(u){return !!_peerNick(u);})?'':r.name)   // 멤버 이름을 늘어놓은 자동 이름이면 별명으로 다시 만든다
    ||_shortGroupTitle(_otherMemberNames(r,o));
}
function _senderName(uid,fallback){return _memberLabel(_currentRoomData,uid,fallback);}
// 채팅 목록 미리보기: 단톡방이면 '보낸 사람: 내용'. 미리보기 글은 방 멤버가 적는 값이라, 누가 적었는지(lastMessageUid —
// 보안 규칙상 미리보기를 바꾼 본인으로만 적힌다)를 앞에 보여 준다. 한 화면으로 대화(js/one-screen.js)는 가게 계정이 손님 말도 적으므로 이름을 빼고 글만.
function _previewText(r){
  const msg=String(r.lastMessage||'');
  if(r.type!=='group'||!r.lastMessageUid||oneScreenLast(r))return msg;
  const who=r.lastMessageUid===currentUser.uid?_L('나','Me'):_memberLabel(r,r.lastMessageUid,'');
  return who+': '+msg;
}
function _shortGroupTitle(others){
  if(!others.length)return t('chat_default_room_name');
  if(others.length===1)return others[0];
  return others[0]+_L(' 외 {n}명',' +{n}',{n:others.length-1});
}
function _renderChatHeader(data){
  const titleEl=document.getElementById('chat-title');
  const cntEl=document.getElementById('chat-member-count');
  const rd=data||_cachedRoomData(currentRoomId);
  let title=(rd&&!_myRoomName(currentRoomId)&&_peerNick(_roomPeer(rd)))||_chatRawName;
  if(_chatIsGroup&&_isAutoGroupName(_chatRawName)){
    let others;
    if(data&&data.memberNames)others=_otherMemberNames(data);
    else{const me=currentUser&&currentUser.displayName;others=_chatRawName.replace(/ 외$/,'').split(', ').filter(function(x){return x&&x!==me;});}
    title=_shortGroupTitle(others);
  }
  titleEl.textContent=title;
  titleEl.title=_chatRawName;
  const n=data&&data.members?data.members.length:0;
  if(_chatIsGroup&&n>0){cntEl.innerHTML='<span class="ms">group</span>'+n+' ·';cntEl.classList.add('show');}
  else{cntEl.textContent='';cntEl.classList.remove('show');}
}
function showRoomMembers(){
  const data=_currentRoomData;if(!data||!currentUser)return;
  const mn=data.memberNames||{},mp=data.memberPhotos||{};
  const mem=(data.members||Object.keys(mn)).slice().sort(function(a,b){return (a===currentUser.uid?-1:0)-(b===currentUser.uid?-1:0);});
  document.getElementById('roommembers-title').textContent=_L('대화 상대 {n}명','Members ({n})',{n:mem.length});
  document.getElementById('roommembers-list').innerHTML=mem.map(function(u){
    const ph=_safeUrl(mp[u]);
    const nick=_peerNick(u),known=!!mn[u];
    return '<div class="rm-row"><div class="rm-av">'+(ph?'<img src="'+_esc(ph)+'" alt="">':'<span class="ms">person</span>')+'</div>'
      +'<div class="rm-name">'+_esc(known?_memberLabel(data,u,''):_L('알 수 없음','Unknown'))+(nick&&known?'<div class="rm-orig">'+_esc(_origNameLine(_memberLabel(data,u,'',{orig:true})))+'</div>':'')+'</div>'
      +(u===currentUser.uid?'<span class="rm-me">'+_L('나','Me')+'</span>'
        :known&&!currentUser.isAnonymous?'<button class="rm-edit" data-uid="'+_esc(u)+'" title="'+_esc(_L('이름 바꾸기 (나만 보여요)','Rename (only you see it)'))+'"><span class="ms">edit</span></button>':'')+'</div>';
  }).join('');
  document.querySelectorAll('#roommembers-list .rm-edit').forEach(function(/** @type {any} */b){
    b.onclick=function(){openPeerNick(b.dataset.uid,_memberLabel(data,b.dataset.uid,'',{orig:true,noDup:true}));};
  });
  // 방 이름 바꾸기: 일반 그룹방만 (매장 방은 매장 이름이 제목이라 제외)
  const box=document.getElementById('roomname-box');
  const canRename=data.type==='group'&&!data.storeUid&&!currentUser.isAnonymous;
  box.style.display=canRename?'':'none';box.classList.remove('editing');
  if(canRename){
    document.getElementById('roomname-label').textContent=_L('방 이름 (나에게만 보여요)','Chat name (only you see it)');
    document.getElementById('roomname-cur').textContent=_myRoomName(currentRoomId)||(_isAutoGroupName(data.name)||!data.name?_L('(이름 없음) ','(No name) ')+document.getElementById('chat-title').textContent:data.name);
    document.getElementById('roomname-edit-txt').textContent=_L('이름 바꾸기','Rename');
    document.getElementById('roomname-cancel-txt').textContent=_L('취소','Cancel');
    document.getElementById('roomname-save').textContent=_L('저장','Save');
    document.getElementById('roomname-all-txt').textContent=_L('모든 멤버에게도 바꾸기','Change for everyone');
  }
  box.classList.toggle('can-all',canRename&&_canRenameForAll(data));
  document.getElementById('roomname-all').checked=false;
  // 이 방에서 내 이름(별명): 모든 방에서 (손님 제외). 다른 멤버 모두에게 보인다.
  const nb=document.getElementById('mynick-box');
  const canNick=!currentUser.isAnonymous;
  nb.style.display=canNick?'':'none';nb.classList.remove('editing');
  if(canNick){
    document.getElementById('mynick-label').textContent=_L('이 방에서 내 이름 (모두에게 보여요)','My name in this chat (everyone sees it)');
    _renderMyNickCur(data);
    document.getElementById('mynick-edit-txt').textContent=_L('이름 바꾸기','Rename');
    document.getElementById('mynick-cancel-txt').textContent=_L('취소','Cancel');
    document.getElementById('mynick-save').textContent=_L('저장','Save');
  }
  document.getElementById('roommembers-backdrop').classList.add('open');
  document.getElementById('roommembers-sheet').classList.add('open');
}
function startRoomRename(){
  const d=_currentRoomData||{};
  const inp=document.getElementById('roomname-input');
  inp.value=_myRoomName(currentRoomId)||(_isAutoGroupName(d.name)?'':(d.name||''));
  inp.placeholder=_L('예: BNI 파이오니어 챕터','e.g. Project team');
  document.getElementById('roomname-box').classList.add('editing');
  setTimeout(function(){inp.focus();},50);
}
function cancelRoomRename(){document.getElementById('roomname-box').classList.remove('editing');}
let _renaming=false;
// 방 이름은 나에게만 적용된다(users/{내uid}.roomNames). 다른 멤버의 방 이름은 바뀌지 않고, 안내 메시지도 남기지 않는다.
// 비우고 저장하면 원래 이름으로 돌아간다.
async function saveRoomRename(){
  if(_renaming||!currentRoomId||!currentUser)return;
  const name=document.getElementById('roomname-input').value.replace(/\s+/g,' ').trim().slice(0,30);
  const d=_currentRoomData||{};
  const shared=_isAutoGroupName(d.name)?'':(d.name||'');
  const roomId=currentRoomId,FV=firebase.firestore.FieldValue;
  if(document.getElementById('roomname-all').checked&&_canRenameForAll(d)){await _saveSharedRoomName(name);return;}
  const value=(name&&name!==shared)?name:null;   // 원래 이름과 같거나 비우면 내 이름 지우기
  if((value||'')===_myRoomName(roomId)){cancelRoomRename();return;}
  _renaming=true;const btn=document.getElementById('roomname-save');btn.disabled=true;
  try{
    await db.collection('users').doc(currentUser.uid).set({roomNames:{[roomId]:value||FV.delete()}},{merge:true});
    if(value)myRoomNames[roomId]=value;else delete myRoomNames[roomId];
    _chatRawName=value||d.name||_chatRawName;
    _renderChatHeader(_currentRoomData);
    document.getElementById('roomname-cur').textContent=value||document.getElementById('chat-title').textContent;
    cancelRoomRename();
    if(_lastRoomsSnap&&typeof _roomsRender==='function')_roomsRender(_lastRoomsSnap);
    showToast(value?_L('방 이름을 바꿨어요 (나에게만 보여요)','Chat renamed (only you see this)'):_L('원래 방 이름으로 돌아갔어요','Back to the original name'));
  }catch(e){
    console.error('방 이름 변경 실패:',e);
    showToast(_L('이름을 바꾸지 못했어요. 다시 시도해주세요','Could not rename. Please try again'));
  }finally{_renaming=false;btn.disabled=false;}
}
// ── 방 이름을 모든 멤버에게 바꾸기 ──
// 일반 그룹방만(매장 방·강의 방 제외, 손님 제외). 누가 바꿨는지 방에 안내 메시지를 남긴다(몰래 광고방으로 바꾸는 것 방지).
function _canRenameForAll(d){
  return !!d&&d.type==='group'&&!d.storeUid&&!d.roomType&&!!currentUser&&!currentUser.isAnonymous;
}
async function _saveSharedRoomName(raw){
  let name=String(raw||'').replace(/\s+/g,' ').trim().slice(0,30);
  if(!name){showToast(_L('이름을 입력하세요','Please enter a name'));return;}
  if(_isAutoGroupName(name))name=name.replace(/, /g,' · ').replace(/ 외$/,'외'); // 자동 이름(멤버 나열)으로 오해하지 않게
  const roomId=currentRoomId,d=_currentRoomData||{},FV=firebase.firestore.FieldValue;
  if(name===d.name&&!_myRoomName(roomId)){cancelRoomRename();return;}
  _renaming=true;const btn=document.getElementById('roomname-save');btn.disabled=true;
  try{
    const ref=db.collection('rooms').doc(roomId);
    await ref.update({name:name});
    await ref.collection('messages').add({type:'system',
      text:_L('{name}님이 방 이름을 \'{title}\'(으)로 바꿨어요','{name} renamed the chat to "{title}"',{name:_myNameIn(d),title:name}).slice(0,300),
      createdAt:FV.serverTimestamp()}).catch(function(){});
    if(_myRoomName(roomId)){   // 나만 보이는 이름이 있으면 지워서 나도 새 이름을 본다
      delete myRoomNames[roomId];
      db.collection('users').doc(currentUser.uid).set({roomNames:{[roomId]:FV.delete()}},{merge:true}).catch(function(){});
    }
    _chatRawName=name;
    _renderChatHeader(_currentRoomData);
    document.getElementById('roomname-cur').textContent=name;
    cancelRoomRename();
    if(_lastRoomsSnap&&typeof _roomsRender==='function')_roomsRender(_lastRoomsSnap);
    showToast(_L('방 이름을 모두에게 바꿨어요','Chat renamed for everyone'));
  }catch(e){
    console.error('방 이름(모두) 변경 실패:',e);
    showToast(_L('이름을 바꾸지 못했어요. 다시 시도해주세요','Could not rename. Please try again'));
  }finally{_renaming=false;btn.disabled=false;}
}
// ── 이 방에서 내 이름(별명) ──
// rooms.memberNicks.{내uid} 에 적고, 다른 사람에게 보이는 memberNames.{내uid}도 같이 바꾼다.
// 비우거나 프로필 이름과 같게 저장하면 별명을 지우고 프로필 이름으로 돌아간다(프로필 이름을 바꾸면 따라 바뀜).
function _renderMyNickCur(data){
  const nick=_myNicknameIn(data);
  document.getElementById('mynick-cur').textContent=nick||_L('{name} (프로필 이름)','{name} (profile name)',{name:(currentUser&&currentUser.displayName)||''});
}
function startMyNickEdit(){
  const inp=document.getElementById('mynick-input');
  inp.value=_myNicknameIn(_currentRoomData);
  inp.placeholder=(currentUser&&currentUser.displayName)||'';
  document.getElementById('mynick-box').classList.add('editing');
  setTimeout(function(){inp.focus();},50);
}
function cancelMyNickEdit(){document.getElementById('mynick-box').classList.remove('editing');}
let _nickSaving=false;
async function saveMyNick(){
  if(_nickSaving||!currentRoomId||!currentUser||currentUser.isAnonymous)return;
  const v=document.getElementById('mynick-input').value.replace(/\s+/g,' ').trim().slice(0,30);
  const nick=(v&&v!==currentUser.displayName)?v:'';
  const d=_currentRoomData||{};
  if(nick===_myNicknameIn(d)){cancelMyNickEdit();return;}
  const me=currentUser.uid,FV=firebase.firestore.FieldValue,roomId=currentRoomId;
  _nickSaving=true;const btn=document.getElementById('mynick-save');btn.disabled=true;
  try{
    await db.collection('rooms').doc(roomId).set({
      memberNicks:{[me]:nick||FV.delete()},
      memberNames:{[me]:nick||currentUser.displayName||''}
    },{merge:true});
    const nd=Object.assign({},d,{memberNicks:Object.assign({},d.memberNicks||{})});
    if(nick)nd.memberNicks[me]=nick;else delete nd.memberNicks[me];
    _renderMyNickCur(nd);
    cancelMyNickEdit();
    showToast(nick?_L('이 방에서 내 이름을 바꿨어요','Your name in this chat was changed'):_L('프로필 이름으로 돌아갔어요','Back to your profile name'));
  }catch(e){
    console.error('방 별명 변경 실패:',e);
    showToast(_L('이름을 바꾸지 못했어요. 다시 시도해주세요','Could not rename. Please try again'));
  }finally{_nickSaving=false;btn.disabled=false;}
}
function closeRoomMembers(){
  cancelRoomRename();cancelMyNickEdit();
  document.getElementById('roommembers-backdrop').classList.remove('open');
  document.getElementById('roommembers-sheet').classList.remove('open');
}
// ── 대화방 입력창이 가려지는지 손님 휴대폰에서 스스로 확인 ──
// 왜: 일부 안드로이드(15 이상, 앱이 위아래 줄 밑까지 그려지는 edge-to-edge)에서 입력창이 아래 버튼 밑에 숨었다.
// style.css 가 env(safe-area-inset-*)로 띄우지만, 가려지는 높이를 알려 주지 않는 휴대폰도 있다.
//  1) 화면이 휴대폰 전체 높이만큼인데(=위아래 줄 밑까지 그려짐) 가려지는 높이가 0이면 → 위 28px·아래 48px 를 직접 띄운다(body.e2e-fix)
//  2) 그래도 입력창이 화면 밖으로 밀려 있으면 → 운영자 화면 '최근 7일 오류'에 휴대폰 종류·화면 크기를 남긴다(개인정보 없음)
function _safeInsets(){
  const d=document.createElement('div');
  d.style.cssText='position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);';
  document.body.appendChild(d);const cs=getComputedStyle(d);
  const r={t:parseFloat(cs.paddingTop)||0,b:parseFloat(cs.paddingBottom)||0};d.remove();return r;
}
function _deviceTag(){
  const ua=navigator.userAgent||'';
  const pick=function(re){const m=ua.match(re);return m?m[0]:'';};
  return [pick(/Android [\d.]+/),pick(/; ?(SM-[A-Z0-9]+|Pixel [^;)]+|[A-Z]{2,}[-_ ]?[A-Z0-9]{3,})(?=[;)])/).replace(/^; ?/,''),pick(/SamsungBrowser\/\d+/)||pick(/Chrome\/\d+/),
    (window.matchMedia&&matchMedia('(display-mode: standalone)').matches)?'app':'web'].filter(Boolean).join(' ');
}
let _e2eReported=false;
function _checkEdgeToEdge(){
  try{
    if(!/Android/i.test(navigator.userAgent||''))return;
    const ins=_safeInsets();
    const full=window.innerHeight>=screen.height-2;   // 휴대폰 화면 전체 높이 이상 = 위아래 줄 밑까지 그려지는 중(예전엔 '정확히 같을 때'만 잡아서 놓쳤다)
    const fix=full&&ins.t<1&&ins.b<1;
    document.body.classList.toggle('e2e-fix',fix);
    // 실제로 눈에 보이는 맨 아래(휴대폰 화면 높이와 보이는 화면 높이 중 작은 쪽)보다 아래 버튼·입력창이 내려가 있으면 그만큼 더 띄운다
    document.body.style.removeProperty('--extra-b');
    const cs=document.getElementById('chat-screen');
    const inChat=cs&&cs.style.display!=='none'&&cs.offsetParent!==null;
    const bar=inChat?cs.querySelector('.chat-input-area'):document.querySelector('.bottom-nav');
    if(!bar||!(/** @type {HTMLElement} */(bar)).offsetParent)return;
    const vh=Math.min((window.visualViewport&&window.visualViewport.height)||window.innerHeight,window.innerHeight>=screen.height-2?screen.height:Infinity);
    const over=Math.round(bar.getBoundingClientRect().bottom-vh);
    if(over>2)document.body.style.setProperty('--extra-b',over+'px');
    if((over>2||fix)&&!_e2eReported){
      _e2eReported=true;
      _reportError('js','[입력창] '+(over>2?'화면 밖 '+over+'px':'가려짐 높이 모름→직접 띄움')+' ih='+window.innerHeight+' sh='+screen.height+' inset='+ins.t+'/'+ins.b+' '+_deviceTag(),'');
    }
  }catch(e){}
}
whenAllLoaded(function(){
  let tm=null;const later=function(){clearTimeout(tm);tm=setTimeout(_checkEdgeToEdge,300);};
  window.addEventListener('resize',later);
  if(window.visualViewport)window.visualViewport.addEventListener('resize',later);
  later();
  setTimeout(_checkEdgeToEdge,1500);setTimeout(_checkEdgeToEdge,4000);   // 로그인·화면 그려진 뒤 한 번 더(아래 메뉴 줄이 늦게 나타나는 경우)
});
function openRoom(roomId,name,photo,isGroup){
  wakeServerIfIdle();   // 오래 쉰 서버를 미리 깨운다 (js/app-start.js)
  closeOneScreen();   // 다른 방 알림을 눌러 옮겨 왔을 때 (js/one-screen.js)
  _clearRoomNotifications(roomId);
  setTimeout(_checkEdgeToEdge,800);   // 입력창이 가려지는지 확인(위)
  // 알림 허용은 처음 대화방에 들어갈 때 묻는다(가입 직후에 묻지 않음 — js/account.js initFCM)
  try{if(currentUser&&!currentUser.isAnonymous&&!isGuest&&window.Notification&&Notification.permission==='default')initFCM(true);}catch(e){}
  const known=_listedRoom(roomId);   // 대화 목록에서 이미 받고 있는 방 정보(없으면 null)
  currentRoomId=roomId;lastMyMsgWrap=null;_currentRoomData=known;currentRoomMembers=(known&&known.members)||[];   // 앞에 본 방의 멤버가 남아 있지 않게
  if(myHiddenRooms[roomId]){delete myHiddenRooms[roomId];_writeHidden(roomId,false).catch(function(){});} // 삭제했던 방을 다시 열면 목록에 복귀
  _updateChatBell();
  _chatRawName=name;_chatIsGroup=!!isGroup;
  _renderChatHeader(null);
  updateRoomLangNote(null);oneScreenOnRoom(null);
  const icon=document.getElementById('chat-icon');
  icon.textContent='';
  const safePhoto=_safeUrl(photo);
  if(safePhoto){const pi=document.createElement('img');pi.src=safePhoto;pi.alt='';pi.style.cssText='width:100%;height:100%;object-fit:cover;';icon.appendChild(pi);}
  else icon.innerHTML=isGroup?'<span class="ms">group</span>':'<span class="ms">person</span>';
  show('chat-screen');
  const lang=localStorage.getItem('mandu_lang_'+(currentUser?currentUser.uid:''));
  if(lang)document.getElementById('my-lang').value=lang;
  markRead(roomId);
  loadMessages();
  if(unsubRoom)unsubRoom();
  unsubRoom=_watchOpenRoom(roomId,function(data){
    currentRoomMembers=data.members||[];_currentRoomData=data;
    _syncMyMemberName(roomId,data);
    if(data.type==='group'){_chatIsGroup=true;if(_myRoomName(roomId))_chatRawName=_myRoomName(roomId);else if(data.name&&!(data.customerUid===currentUser.uid&&data.storeUid))_chatRawName=data.name;}
    _renderChatHeader(data);
    updateReadReceipt(data.readBy||{});
    syncMyRoomLang(roomId,data);updateRoomLangNote(data); // 내 언어 적기 + "이 방은 N개 언어로 번역됩니다"
    roomKeepOnRoom(roomId,data);   // 상대가 보관 기간을 제안했으면 보여 준다 (js/room-keep.js)
    oneScreenOnRoom(data);   // [한 화면으로 대화] 단추 · 손님 폰의 대화 저장 안내 (js/one-screen.js)
  });
}
// 열어 둔 방의 정보(멤버·읽음·언어)를 실시간으로 받는다 → 그만 받을 때 부를 함수를 돌려준다.
// 대화 목록 구독(loadRooms)이 내 방을 모두 받고 있으므로 거기서 그 방만 골라 쓴다. 예전엔 같은 방을 따로 또 구독해서 방 문서가
// 바뀔 때마다(메시지 하나에 몇 번씩) 보고 있는 사람마다 한 번씩 더 읽었다(감사 PF-01). 방을 열 때 다시 읽지 않아 대화도 더 빨리 뜬다.
// 목록에 없는 방(손님, 알림을 눌러 목록보다 먼저 연 방)만 따로 구독하고, 목록이 오면 그때부터 목록에서 받는다.
let _openRoomFeed=null;   // 열어 둔 방 {id, fn 받을 함수, stop 따로 구독하고 있으면 그만두는 함수}
function _listedRoom(roomId){return _unsubRooms&&currentUser&&_roomsFor===currentUser.uid?_cachedRoomData(roomId):null;}
function _watchOpenRoom(roomId,fn){
  const feed=_openRoomFeed={id:roomId,fn:fn,stop:null};
  if(_listedRoom(roomId))setTimeout(function(){const data=_openRoomFeed===feed&&_listedRoom(roomId);if(data)fn(data);},0);
  else _watchRoomDoc(feed);
  return function(){if(feed.stop)feed.stop();feed.stop=null;if(_openRoomFeed===feed)_openRoomFeed=null;};
}
function _watchRoomDoc(feed){
  feed.stop=db.collection('rooms').doc(feed.id).onSnapshot(function(snap){const data=snap.data();if(data)feed.fn(data);},
    function(err){console.error('room listener 실패:',err);});
}
// 대화 목록이 새로 왔을 때(loadRooms)
function _feedOpenRoom(snap){
  const f=_openRoomFeed,doc=f&&snap.docs.find(function(d){return d.id===f.id;});if(!doc)return;
  const moved=!!f.stop;if(moved){f.stop();f.stop=null;}
  if(!moved&&!snap.docChanges().some(function(c){return c.doc.id===f.id;}))return;
  try{f.fn(doc.data());}catch(e){setTimeout(function(){throw e;},0);}   // 여기서 난 오류로 대화 목록까지 멈추지 않게(오류 알림은 그대로 간다)
}

// 방에 적힌 내 이름·사진이 지금 프로필과 다르면 내 칸만 고친다 (남의 이름은 그 사람만 바꿀 수 있어서, 각자 자기 것을 맞춘다)
// 방마다 앱을 연 동안 한 번만 — 두 기기의 이름·사진 정보가 다르면(한쪽이 예전 값) 서로 덮어쓰기를 끝없이 반복할 수 있어서
const _roomNameSynced={};
// 이 방에서 쓰는 내 이름: 방마다 정한 별명(rooms.memberNicks.{내uid})이 있으면 그것, 없으면 프로필 이름
function _myNicknameIn(data){return String(((data&&data.memberNicks)||{})[currentUser?currentUser.uid:'']||'').trim();}
function _myNameIn(data){return _myNicknameIn(data)||(currentUser&&currentUser.displayName)||'';}
// 채팅 목록 구독으로 이미 받아 둔 방 정보(없으면 null)
function _cachedRoomData(roomId){
  if(!_lastRoomsSnap||!_lastRoomsSnap.docs)return null;
  const d=_lastRoomsSnap.docs.find(function(x){return x.id===roomId;});
  return d?d.data():null;
}
function _syncMyMemberName(roomId,data){
  if(!currentUser||currentUser.isAnonymous||!currentUser.displayName)return;
  const me=currentUser.uid,nm=(data.memberNames||{})[me],ph=(data.memberPhotos||{})[me],want=_myNameIn(data);
  if(nm===want&&(ph||'')===(currentUser.photoURL||''))return;
  if(_roomNameSynced[roomId])return;
  _roomNameSynced[roomId]=1;
  db.collection('rooms').doc(roomId).set({memberNames:{[me]:want},memberPhotos:{[me]:currentUser.photoURL||''}},{merge:true}).catch(function(){});
}

// 프로필 이름·사진을 바꾸면 내 모든 방의 내 칸(memberNames·memberPhotos)을 바로 고친다
// (예전엔 내가 그 방을 열어야만 고쳐져서, 안 연 방에서는 상대에게 옛 이름이 계속 보였다)
function syncMyNameToAllRooms(){
  if(!currentUser||currentUser.isAnonymous||!currentUser.displayName)return;
  db.collection('rooms').where('members','array-contains',currentUser.uid).get().then(function(snap){
    snap.forEach(function(d){
      delete _roomNameSynced[d.id];
      _syncMyMemberName(d.id,d.data());
    });
  }).catch(function(){});
}

// 방을 열 때 최근 MSG_PAGE개만 불러온다 (전체를 매번 읽으면 Firestore 읽기·전송량이 방 크기만큼 늘어남).
// 더 보려면 상단 '이전 메시지 더 보기' → 범위를 MSG_PAGE씩 늘려 다시 구독.
const MSG_PAGE=50;
let msgLimit=MSG_PAGE;
function loadMessages(keepLimit){
  if(!keepLimit)msgLimit=MSG_PAGE;
  cancelMsgEdit();   // 말풍선을 새로 그리므로 고치던 것은 그만둔다 (js/msg-edit.js)
  lastMyMsgWrap=null;_recentCtx=[];
  const container=document.getElementById('messages');
  container.innerHTML='';
  if(unsubMsg)unsubMsg();
  let firstLoad=true;
  const bodySigs={};   // 메시지마다 공감을 뺀 내용 (js/reactions.js _msgBodySig)
  const AUTO_TRANSLATE_RECENT=20; // 방 열 때 자동번역은 최근 N개까지만 — 그 이전은 선택
  const banner=document.createElement('div');
  banner.style.cssText='text-align:center;margin:6px auto 16px;display:none;';
  container.appendChild(banner);

  const roomIdNow=currentRoomId;
  // 방에 들어온 시각(joinedAt) 뒤 메시지만 보인다 — 방 문서를 아직 못 받았으면 한 번 읽어 온다
  const roomDataP=(_currentRoomData&&_currentRoomData.members)?Promise.resolve(_currentRoomData)
    :db.collection('rooms').doc(roomIdNow).get().then(function(s){return s.data()||{};}).catch(function(){return {};});
  roomDataP.then(function(rd){
  if(currentRoomId!==roomIdNow)return;
  const joinedAt=currentUser&&((rd&&rd.joinedAt)||{})[currentUser.uid];
  let q=db.collection('rooms').doc(roomIdNow).collection('messages');
  if(joinedAt)q=q.where('createdAt','>=',joinedAt);
  if(unsubMsg)unsubMsg();
  unsubMsg=q.orderBy('createdAt','asc').limitToLast(msgLimit)
    .onSnapshot(function(snap){
      const changes=snap.docChanges().filter(function(c){return c.type==='added';});
      // 바뀐 메시지: 공감(js/reactions.js)만 바뀐 것은 칩만 다시 그리고, 아래의 번역·읽음 표시 등은 건드리지 않는다
      const nearBottom=container.scrollHeight-container.scrollTop-container.clientHeight<80;
      const mods=[],rxMods=[];
      snap.docChanges().forEach(function(c){
        if(c.type==='removed'){delete bodySigs[c.doc.id];return;}
        const sig=_msgBodySig(c.doc.data()),same=bodySigs[c.doc.id]===sig;
        bodySigs[c.doc.id]=sig;
        if(c.type!=='modified')return;
        rxMods.push(c);if(!same)mods.push(c);
      });
      // 보낸 사람이 메시지를 고치면(서버가 editCount 를 올림) 그 말풍선을 새 글로 다시 그린다 (js/msg-edit.js)
      mods.forEach(function(c){
        const md=Object.assign(c.doc.data(),{_id:c.doc.id,_live:true});if(!md.edited||md.deleted)return;
        const el=container.querySelector('[data-mid="'+c.doc.id.replace(/"/g,'')+'"]');
        if(el&&el.dataset.ec!==String(Number(md.editCount)||0))_repaintEdited(el,md);
      });
      // 내가 보낸 메시지가 서버에 저장되면 진짜 보낸 시각으로 읽음 숫자를 다시 센다
      mods.forEach(function(c){
        const md=c.doc.data();if(md.uid!==currentUser.uid||!md.createdAt||!md.createdAt.toMillis)return;
        if(typeof voiceAutoMine==='function')voiceAutoMine(md.createdAt.toMillis());   // 차례대로 듣기(js/voice-auto.js)
        const el=container.querySelector('[data-mid="'+c.doc.id.replace(/"/g,'')+'"]');
        if(el){el.dataset.ts=String(md.createdAt.toMillis());_paintReceipt(el);}
      });
      // 보낸 사람이 메시지를 지우면(서버가 deleted 로 바꿈) 그 자리를 '삭제된 메시지입니다'로 (js/msg-delete.js)
      mods.forEach(function(c){
        if(!c.doc.data().deleted)return;
        _paintDeleted(container.querySelector('[data-mid="'+c.doc.id.replace(/"/g,'')+'"]'));
      });
      // 보낼 때 번역: 서버가 메시지에 번역을 붙이면(수정됨) 그 자리에 표시
      mods.forEach(function(c){
        const md=Object.assign(c.doc.data(),{_id:c.doc.id,_live:true});if(md.trMode!=='send')return;
        const el=container.querySelector('[data-mid="'+c.doc.id.replace(/"/g,'')+'"]');
        if(!el)return;
        const mine=_speakerUid(md)===currentUser.uid;
        renderServerTranslation(el,el.querySelector('.msg-bubble'),md,document.getElementById('my-lang').value,mine);
      });
      // AI 테스터 방: 서버가 내 메시지에 '테스터가 받은 번역'을 나중에 붙이면 그 자리에 표시
      if(_isTesterRoom(currentRoomId))mods.forEach(function(c){
        const el=container.querySelector('[data-mid="'+c.doc.id.replace(/"/g,'')+'"]');
        if(el)_showTesterSeen(el,c.doc.data());
      });
      // 공감 칩 — 고친 메시지는 위에서 말풍선을 새로 만들므로 맨 나중에 그린다
      rxMods.forEach(function(c){
        _paintReactions(container.querySelector('[data-mid="'+c.doc.id.replace(/"/g,'')+'"]'),Object.assign(c.doc.data(),{_id:c.doc.id}));
      });
      if(firstLoad){
        const total=changes.length;
        if(total>=msgLimit){
          const more=document.createElement('button');
          more.innerHTML='<span class=ms-i>expand_less</span> '+_L('이전 메시지 더 보기','Load earlier messages');
          more.style.cssText='display:block;margin:6px auto 12px;padding:8px 16px;border-radius:100px;border:1px solid var(--outline);background:var(--surface);color:var(--on-surface);font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;';
          more.onclick=function(){msgLimit+=MSG_PAGE;loadMessages(true);};
          container.insertBefore(more,banner);
        }
        const pendingOldMsgs=[];
        changes.forEach(function(c,idx){
          const md=Object.assign(c.doc.data(),{_id:c.doc.id});
          const skip=(total-idx)>AUTO_TRANSLATE_RECENT;
          const result=renderMsg(md,skip);
          if(skip&&result)pendingOldMsgs.push(result);
        });
        if(pendingOldMsgs.length>0){
          banner.style.display='block';
          const btn=document.createElement('button');
          btn.textContent='🈁 '+t('translate_older_btn').replace('{n}',pendingOldMsgs.length);
          btn.style.cssText='padding:8px 16px;border-radius:100px;border:1px solid var(--primary);background:var(--surface);color:var(--primary);font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;';
          btn.onclick=function(){
            btn.disabled=true;btn.textContent=t('translating_loading');
            Promise.all(pendingOldMsgs.map(function(it){
              return translateEx(it.text,it.myLang,{context:it.ctx,source:'older',msg:it.msg}).then(function(r){
                if(r.text&&r.text!==it.text){
                  const orig=document.createElement('div');orig.className='msg-translated';
                  it.wrap.appendChild(orig);
                  _showTranslation(it.wrap,it.bubble,orig,it.text,r,it.myLang,it.ctx);
                }else if(r.failed){
                  const fl=document.createElement('div');it.wrap.appendChild(fl);
                  _trFailLine(fl,function(){_readTimeTranslate(it.wrap,it.bubble,fl,{text:it.text,_id:it.msg},it.myLang,it.ctx);});
                }
              });
            })).then(function(){banner.remove();});
          };
          banner.appendChild(btn);
        }
      }else{
        let gotOthers=false,gotTurn=false,othersMs=0;
        changes.forEach(function(c){
          const md=Object.assign(c.doc.data(),{_id:c.doc.id,_live:true});   // _live: 방을 보는 동안 온 메시지 (js/send-translate.js _trWait)
          renderMsg(md);
          if(md.uid!==currentUser.uid)gotOthers=true;
          if(md.one){if(!oneScreenIsOn())oneScreenHeard(md);return;}   // 같은 자리에서 가게 기기에 한 말 — 소리·내 차례 없음 (js/one-screen.js)
          if(md.uid!==currentUser.uid){gotTurn=true;if(md.createdAt&&md.createdAt.toMillis)othersMs=Math.max(othersMs,md.createdAt.toMillis());}
          if(md.uid&&md.uid!==currentUser.uid&&!isRoomMuted(currentRoomId)&&!oneScreenIsOn())playNotificationSound(currentRoomId);
        });
        // 방을 열어 둔 채 받은 메시지도 '읽음'으로 기록한다 (예전엔 방을 다시 열어야만 읽음이 됐다)
        if(gotOthers&&!document.hidden)markRead(currentRoomId);
        if(gotTurn&&typeof voiceAutoOnOthers==='function')voiceAutoOnOthers(othersMs);   // 말하면 바로 보내기: 상대 메시지가 오면 내 차례(js/voice-auto.js)
      }
      const wasFirst=firstLoad;
      firstLoad=false;
      outboxOnMessages(roomIdNow);   // 보내지 못한 글을 맨 아래에 [다시 보내기]와 함께 (js/outbox.js)
      oneScreenOnMessages(roomIdNow,snap);   // 한 화면으로 대화가 열려 있으면 같은 대화를 두 언어로 그린다 (js/one-screen.js)
      // '이전 메시지 더 보기'로 다시 불러온 경우엔 맨 위에 머물러 이어서 읽게 한다
      // 공감만 바뀌었으면 맨 아래를 보고 있을 때만 — 지난 대화를 읽는 중에 누가 공감을 눌러도 화면이 튀지 않게
      const rxOnly=!wasFirst&&!changes.length&&!mods.length;
      if(!(wasFirst&&msgLimit>MSG_PAGE)&&!(rxOnly&&!nearBottom))setTimeout(function(){container.scrollTop=container.scrollHeight;},300);
    },function(err){
      console.error('loadMessages 실패:',err);
      showToast(_L('메시지를 불러오지 못했어요','Couldn\'t load messages'));
    });
  });
}

// ── 알림음 ──
// 기본음(만두·딩·차임…)은 Web Audio API로 직접 만들고, '만두 차임'과 목소리 5종은 sounds/ 폴더의 mp3를 재생한다.
// 브라우저 자동재생 정책: 사용자 터치 없이 만든 AudioContext는 'suspended' 상태라 소리가 안 남.
// (이전엔 매번 새 AudioContext를 만들어서 메시지 수신 시 무음 + 6개 넘으면 생성 자체가 실패)
// → 하나만 만들어 두고 첫 터치/클릭 때 깨워(unlock) 둔 뒤 재사용한다.
let _audioCtx=null;
function _getAudioCtx(){
  if(!_audioCtx){
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)return null;
    try{_audioCtx=new AC();}catch(e){return null;}
  }
  return _audioCtx;
}
function _unlockAudio(){
  const ctx=_getAudioCtx();if(!ctx)return;
  if(ctx.state==='suspended')ctx.resume().catch(function(){});
  // iOS Safari는 제스처 안에서 실제로 무언가를 재생해야 잠금이 풀림 → 무음 버퍼 1회 재생
  try{const b=ctx.createBuffer(1,1,22050);const src=ctx.createBufferSource();src.buffer=b;src.connect(ctx.destination);src.start(0);}catch(e){}
  if(ctx.state==='running'){
    ['touchstart','touchend','click','keydown'].forEach(function(ev){document.removeEventListener(ev,_unlockAudio,true);});
  }
  _preloadUsedSounds();   // 쓰고 있는 mp3 알림음을 미리 받아 둔다(첫 알림이 늦지 않게)
}
['touchstart','touchend','click','keydown'].forEach(function(ev){document.addEventListener(ev,_unlockAudio,true);});
// ── 알림음 종류 ──
// 각 음: f=주파수, t=시작(초), d=길이, to=끝 주파수(미끄러지는 소리), w=파형, v=볼륨
// file=sounds/의 mp3(처음 울릴 때 한 번 받아 둔다), voice=사람 목소리
//   목소리는 '말하면 바로 보내기'(js/voice-auto.js)를 쓰는 동안엔 울리지 않고 기본음으로 바꾼다 — 내 마이크에 잡혀 메시지로 보내질 수 있어서
//   음원을 바꿀 때는 새 이름으로 넣고 아래 file도 바꾼다(같은 이름이면 휴대폰이 예전 소리를 계속 쓸 수 있다)
const NOTIF_SOUNDS={
  mandu:{ko:'만두 (기본)',en:'Mandu (default)',notes:[{f:880,t:0,d:0.18},{f:1320,t:0.09,d:0.18}]},
  mandu_chime:{ko:'만두 차임',en:'Mandu chime',notes:[],file:'/sounds/mandu_01_chime.mp3'},
  voice_bright:{ko:'밝은 여자 목소리',en:'Bright woman\'s voice',notes:[],file:'/sounds/01_woman_bright.mp3',voice:true},
  voice_lively:{ko:'활기찬 목소리',en:'Lively voice',notes:[],file:'/sounds/02_lively.mp3',voice:true},
  voice_baby:{ko:'귀여운 아기 목소리',en:'Cute baby voice',notes:[],file:'/sounds/03_baby_cute.mp3',voice:true},
  voice_calm:{ko:'차분한 여자 목소리',en:'Calm woman\'s voice',notes:[],file:'/sounds/04_woman_calm.mp3',voice:true},
  voice_man:{ko:'친근한 남자 목소리',en:'Friendly man\'s voice',notes:[],file:'/sounds/05_man_friendly.mp3',voice:true},
  ding:{ko:'딩',en:'Ding',notes:[{f:1046,t:0,d:0.6,w:'triangle',v:0.22}]},
  chime:{ko:'차임',en:'Chime',notes:[{f:784,t:0,d:0.22},{f:988,t:0.11,d:0.22},{f:1175,t:0.22,d:0.35}]},
  pop:{ko:'뽁',en:'Pop',notes:[{f:600,to:180,t:0,d:0.09,v:0.28}]},
  bubble:{ko:'뽀로롱',en:'Bubble',notes:[{f:320,to:960,t:0,d:0.14},{f:480,to:1300,t:0.13,d:0.14}]},
  knock:{ko:'똑똑',en:'Knock',notes:[{f:240,t:0,d:0.07,w:'square',v:0.12},{f:240,t:0.14,d:0.07,w:'square',v:0.12}]},
  bell:{ko:'종소리',en:'Bell',notes:[{f:1568,t:0,d:0.9,v:0.12},{f:2093,t:0,d:0.6,v:0.06},{f:1175,t:0.35,d:0.9,v:0.12}]},
  vibrate:{ko:'무음 (진동만)',en:'Silent (vibrate only)',notes:[]}
};
const NOTIF_SOUND_ORDER=['mandu','mandu_chime','voice_bright','voice_lively','voice_baby','voice_calm','voice_man','ding','chime','pop','bubble','knock','bell','vibrate'];
// users/{uid}.soundPrefs = {default:'mandu', rooms:{roomId:'chime'}} — 기기를 바꿔도 유지
let mySoundPrefs={default:'mandu',rooms:{}};
try{const c=JSON.parse(localStorage.getItem('mandu_sound_prefs')||'null');if(c&&NOTIF_SOUNDS[c.default])mySoundPrefs={default:c.default,rooms:c.rooms||{}};}catch(e){}
function _soundName(id){const x=NOTIF_SOUNDS[id]||NOTIF_SOUNDS.mandu;return _L(x.ko,x.en);}
function soundForRoom(roomId){
  const r=roomId&&mySoundPrefs.rooms[roomId];
  const id=(r&&NOTIF_SOUNDS[r])?r:mySoundPrefs.default;
  return NOTIF_SOUNDS[id]?id:'mandu';
}
function _cacheSoundPrefs(){try{localStorage.setItem('mandu_sound_prefs',JSON.stringify(mySoundPrefs));}catch(e){}}
function _updateSoundSub(){
  try{
    const name=_soundName(mySoundPrefs.default);
    document.querySelectorAll('.sound-sub').forEach(function(el){el.textContent=name;});
  }catch(e){}
}
setTimeout(_updateSoundSub,0);
function _applySoundPrefsFromDoc(data){
  const sp=data&&data.soundPrefs;if(!sp)return;
  mySoundPrefs={default:NOTIF_SOUNDS[sp.default]?sp.default:'mandu',rooms:sp.rooms||{}};
  _cacheSoundPrefs();_updateSoundSub();
  if(_audioCtx)_preloadUsedSounds();   // 오디오가 이미 깨어 있으면 바로 받아 둔다(아니면 첫 터치 때 _unlockAudio가 받는다)
}
// ── mp3 알림음: 처음 울릴 때 받아서 풀어 두고(AudioBuffer) 다음부터는 바로 재생 ──
const _soundBufs={},_soundBufLoading={};
function _loadSoundFile(id){
  const snd=NOTIF_SOUNDS[id];
  if(!snd||!snd.file)return Promise.resolve(null);
  if(_soundBufs[id])return Promise.resolve(_soundBufs[id]);
  if(_soundBufLoading[id])return _soundBufLoading[id];
  const ctx=_getAudioCtx();if(!ctx)return Promise.resolve(null);
  _soundBufLoading[id]=fetch(snd.file).then(function(r){
    if(!r.ok)throw new Error('HTTP '+r.status);
    return r.arrayBuffer();
  }).then(function(ab){
    // 옛 사파리는 decodeAudioData가 Promise를 돌려주지 않아서 콜백 방식으로 쓴다
    return new Promise(function(ok,no){const p=ctx.decodeAudioData(ab,ok,no);if(p&&p.catch)p.catch(function(){});});
  }).then(function(buf){
    _soundBufs[id]=buf;delete _soundBufLoading[id];return buf;
  }).catch(function(e){
    delete _soundBufLoading[id];console.warn('알림음 파일을 불러오지 못했어요:',id,e);return null;
  });
  return _soundBufLoading[id];
}
// 지금 쓰는 알림음(기본·방별) 중 mp3인 것만 미리 받아 둔다
function _preloadUsedSounds(){
  const rooms=mySoundPrefs.rooms||{};
  [mySoundPrefs.default].concat(Object.keys(rooms).map(function(k){return rooms[k];})).forEach(function(id){
    if(NOTIF_SOUNDS[id]&&NOTIF_SOUNDS[id].file)_loadSoundFile(id);
  });
}
let _fileSrc=null;   // 지금 울리는 mp3 — 새 알림이 오면 멈추고 새로 울려서 소리가 겹치지 않게
function _playSoundFile(id){
  const snd=NOTIF_SOUNDS[id];
  const ctx=_getAudioCtx();if(!ctx)return;
  _loadSoundFile(id).then(function(buf){
    if(!buf){_beep('mandu');return;}   // 파일을 못 받으면(인터넷 끊김 등) 기본음으로
    const go=function(){
      try{
        if(_fileSrc){try{_fileSrc.stop();}catch(e){}}
        const src=ctx.createBufferSource(),gain=ctx.createGain();
        src.buffer=buf;
        gain.gain.value=snd.v||0.75;   // 음원이 기본음보다 커서 조금 줄인다
        src.connect(gain);gain.connect(ctx.destination);
        src.onended=function(){if(_fileSrc===src)_fileSrc=null;};
        src.start(0);_fileSrc=src;
      }catch(e){/* 오디오 재생 불가 환경은 조용히 무시 */}
    };
    if(ctx.state==='suspended')ctx.resume().then(go).catch(function(){});
    else go();
  });
}
function _beep(id){
  const snd=NOTIF_SOUNDS[id]||NOTIF_SOUNDS.mandu;
  if(snd.file){_playSoundFile(id);return;}
  if(!snd.notes.length)return;
  const ctx=_getAudioCtx();if(!ctx)return;
  const play=function(){
    try{
      const now=ctx.currentTime+0.01;
      snd.notes.forEach(function(n){
        const osc=ctx.createOscillator(),gain=ctx.createGain();
        const st=now+n.t,v=n.v||0.18;
        osc.type=n.w||'sine';
        osc.frequency.setValueAtTime(n.f,st);
        if(n.to)osc.frequency.exponentialRampToValueAtTime(n.to,st+n.d);
        gain.gain.setValueAtTime(0,st);
        gain.gain.linearRampToValueAtTime(v,st+0.01);
        gain.gain.exponentialRampToValueAtTime(0.001,st+n.d);
        osc.connect(gain);gain.connect(ctx.destination);
        osc.start(st);osc.stop(st+n.d+0.02);
      });
    }catch(e){/* 오디오 재생 불가 환경은 조용히 무시 */}
  };
  if(ctx.state==='suspended')ctx.resume().then(play).catch(function(){});
  else play();
}
function _vibrate(){if(navigator.vibrate){try{navigator.vibrate([120,60,120]);}catch(e){}}}
let _lastSoundAt=0;
function playNotificationSound(roomId){
  // 짧은 시간에 여러 번 불려도(메시지 여러 개 동시 도착 등) 한 번만
  const t0=Date.now();if(t0-_lastSoundAt<700)return;_lastSoundAt=t0;
  _vibrate();
  let id=soundForRoom(roomId);
  // '말하면 바로 보내기'를 쓰는 중이면 목소리 알림음이 내 마이크에 잡혀 메시지로 보내질 수 있다 → 그동안만 짧은 기본음
  if(NOTIF_SOUNDS[id].voice&&typeof voiceAutoIsOn==='function'&&voiceAutoIsOn())id='mandu';
  _beep(id);
}
// 목록에서 고르면 바로 미리 들려주고 저장
function _soundSheet(title,current,withDefault,onPick){
  const items=[];
  if(withDefault)items.push({icon:current?'radio_button_unchecked':'check_circle',label:_L('기본 알림음 따르기','Use default sound')+' ('+_soundName(mySoundPrefs.default)+')',fn:function(){onPick(null);}});
  NOTIF_SOUND_ORDER.forEach(function(id){
    items.push({icon:id===current?'check_circle':(id==='vibrate'?'vibration':(NOTIF_SOUNDS[id].voice?'record_voice_over':'music_note')),label:_soundName(id),fn:function(){onPick(id);}});
  });
  _modSheet(title,items);
}
function openSoundPicker(){
  _soundSheet(_L('기본 알림음','Default sound'),mySoundPrefs.default,false,function(id){
    mySoundPrefs.default=id;_cacheSoundPrefs();_updateSoundSub();
    if(id==='vibrate')_vibrate();
    _beep(id);
    showToast(_L('알림음: ','Sound: ')+_soundName(id));
    if(currentUser)db.collection('users').doc(currentUser.uid).set({soundPrefs:{default:id}},{merge:true}).catch(function(e){console.warn('알림음 저장 실패:',e);});
  });
}
function openRoomSoundPicker(){
  if(!currentRoomId)return;
  const roomId=currentRoomId;
  _soundSheet(_L('이 방 알림음','Sound for this chat'),mySoundPrefs.rooms[roomId]||null,true,function(id){
    if(id)mySoundPrefs.rooms[roomId]=id;else delete mySoundPrefs.rooms[roomId];
    _cacheSoundPrefs();
    const eff=soundForRoom(roomId);
    if(eff==='vibrate')_vibrate();
    _beep(eff);
    showToast(_L('이 방 알림음: ','Chat sound: ')+(id?_soundName(id):_L('기본','Default')));
    if(!currentUser)return;
    const FV=firebase.firestore.FieldValue;
    const ref=db.collection('users').doc(currentUser.uid);
    (id?ref.set({soundPrefs:{rooms:{[roomId]:id}}},{merge:true}):ref.update({['soundPrefs.rooms.'+roomId]:FV.delete()}))
      .catch(function(e){console.warn('알림음 저장 실패:',e);});
  });
}

// ── 대화 중 멤버 추가 (1:1 → 그룹 전환 포함) ──────────────────
let _addMemberSelected=[];
function showAddMember(){
  if(!currentRoomId)return;
  const ib=document.getElementById('addmember-invite-btn');
  if(ib){ib.style.display=_canInviteRoom()?'flex':'none';document.getElementById('addmember-invite-lbl').textContent=_L('링크·QR로 초대하기','Invite with link or QR');}
  _addMemberSelected=[];
  _drawAddMemberList();
  updateAddMemberBtn();
  document.getElementById('addmember-backdrop').classList.add('open');
  document.getElementById('addmember-sheet').classList.add('open');
  needFriends().then(function(){if(document.getElementById('addmember-sheet').classList.contains('open'))_drawAddMemberList();});
}
function _drawAddMemberList(){
  const list=document.getElementById('add-member-list');
  list.innerHTML='';
  const candidates=myFriends().filter(function(u){return currentRoomMembers.indexOf(u.uid)===-1;});
  if(candidates.length===0&&_friendsLoading())list.innerHTML=_friendsLoadingHtml();
  else if(candidates.length===0){
    list.innerHTML='<div class="empty-state"><div class="empty-emoji">'+MANDU_LOGO_HTML+'</div><div class="empty-title">'+t('addmember_none')+'</div></div>';
  }else{
    candidates.forEach(function(u){
      const item=document.createElement('div');
      item.className='user-item';
      item.innerHTML='<div class="av"></div><div class="user-info"><div class="user-name">'+_esc(_friendName(u)||_L('익명','Anonymous'))+'</div>'+(u.manduid?'<div class="user-status">@'+_esc(u.manduid)+'</div>':'')+'</div><span class="ms check-icon">check_circle</span>';
      _avatarInto(item.querySelector('.av'),u.photoURL);
      if(_addMemberSelected.some(function(x){return x.uid===u.uid;}))item.classList.add('selected');
      item.onclick=function(){
        const idx=_addMemberSelected.findIndex(function(x){return x.uid===u.uid;});
        if(idx>=0){_addMemberSelected.splice(idx,1);item.classList.remove('selected');}
        else{_addMemberSelected.push(u);item.classList.add('selected');}
        updateAddMemberBtn();
      };
      list.appendChild(item);
    });
  }
}
function updateAddMemberBtn(){
  const btn=document.getElementById('addmember-confirm-btn');
  if(!btn)return;
  btn.disabled=_addMemberSelected.length===0;
  btn.style.opacity=_addMemberSelected.length===0?'.4':'1';
}
function closeAddMember(){
  document.getElementById('addmember-backdrop').classList.remove('open');
  document.getElementById('addmember-sheet').classList.remove('open');
}
async function confirmAddMember(){
  if(_addMemberSelected.length===0||!currentRoomId)return;
  const roomRef=db.collection('rooms').doc(currentRoomId);
  const snap=await roomRef.get();
  const data=snap.data()||{};
  const wasDirect=data.type!=='group';
  const newUids=_addMemberSelected.map(function(u){return u.uid;});
  const update={type:'group',members:firebase.firestore.FieldValue.arrayUnion.apply(null,newUids)};
  _addMemberSelected.forEach(function(u){
    update['memberNames.'+u.uid]=u.displayName;
    update['memberPhotos.'+u.uid]=u.photoURL||'';
    // 들어온 시각 — 새 멤버에게는 이 뒤 메시지만 보인다 (지난 메시지는 보이지 않음)
    if((data.members||[]).indexOf(u.uid)<0)update['joinedAt.'+u.uid]=firebase.firestore.FieldValue.serverTimestamp();
  });
  if(wasDirect){
    const allNames=Object.assign({},data.memberNames||{});
    _addMemberSelected.forEach(function(u){allNames[u.uid]=u.displayName;});
    const nameList=Object.values(allNames);
    update.name=nameList.slice(0,4).join(', ')+(nameList.length>4?' 외':'');
  }
  await roomRef.update(update);
  const names=_addMemberSelected.map(function(u){return u.displayName;}).join(', ');
  await roomRef.collection('messages').add({
    type:'system',text:t('addmember_system_msg').replace('{names}',names),
    createdAt:firebase.firestore.FieldValue.serverTimestamp()
  });
  await roomRef.set({lastMessage:t('addmember_system_msg').replace('{names}',names),lastMessageTime:firebase.firestore.FieldValue.serverTimestamp(),lastMessageUid:currentUser.uid},{merge:true});
  showToast(t('addmember_toast').replace('{names}',names));
  closeAddMember();
  if(wasDirect){
    document.getElementById('chat-title').textContent=update.name;
    const icon=document.getElementById('chat-icon');
    icon.innerHTML='<span class="ms">group</span>';
  }
}

// \uBC88\uC5ED \uC0DD\uB7B5 \uC5EC\uBD80 \uD310\uB2E8\uC6A9. \uD655\uC2E4\uD558\uC9C0 \uC54A\uC73C\uBA74 null \u2192 \uC11C\uBC84(\uAD6C\uAE00 \uC790\uB3D9 \uAC10\uC9C0)\uB85C \uB118\uAE40.
// \uC608\uC804\uC5D4 \uB098\uBA38\uC9C0\uB97C \uC804\uBD80 'en'\uC73C\uB85C \uBD10\uC11C, \uC601\uC5B4 \uC124\uC815 \uC0AC\uC6A9\uC790\uAC00 \uBC1B\uC740 \uC2A4\uD398\uC778\uC5B4\u00B7\uBABD\uACE8\uC5B4 \uB4F1\uC774 \uBC88\uC5ED\uB418\uC9C0 \uC54A\uC558\uC74C.
const EN_STOPWORDS=/\b(the|is|are|was|you|your|and|to|of|in|it|this|that|what|for|with|have|has|do|does|can|will|would|we|my|me|not|be|please|thanks|thank|hello|hi|ok|okay|yes|how|when|where|why|let|see|good|meet|time)\b/i;
// 글자 수가 가장 많은 문자 체계로 언어를 정한다.
// (크메르·미얀마 문자도 센다 — 안 세면 캄보디아어 메시지에 'OK' 같은 영어 낱말 하나만 섞여도 영어로 보고 번역을 건너뛴다)
// (예전엔 한글이 한 글자만 섞여도 'ko'로 봐서, 영어 문장 속에 한국어 이름·인용이 있으면 번역을 건너뛰었다)
const _LANG_SCRIPTS=[['ko',/[\uAC00-\uD7A3\u3131-\u318E]/g],['kana',/[\u3040-\u30FF]/g],['han',/[\u4E00-\u9FFF]/g],
  ['th',/[\u0E00-\u0E7F]/g],['ar',/[\u0600-\u06FF]/g],['hi',/[\u0900-\u097F]/g],['si',/[\u0D80-\u0DFF]/g],['ta',/[\u0B80-\u0BFF]/g],['km',/[\u1780-\u17FF\u19E0-\u19FF]/g],['my',/[\u1000-\u109F]/g],['cyr',/[\u0400-\u04FF]/g],['latin',/[A-Za-z\u00C0-\u024F\u1E00-\u1EFF]/g]];
function _dominantScript(text){
  let best=null,bestN=0;const n={};
  _LANG_SCRIPTS.forEach(function(sc){n[sc[0]]=(text.match(sc[1])||[]).length;});
  // 일본어는 가나+한자를 함께 센다 (한자가 많아도 가나가 있으면 일본어)
  // 한글·가나·한자 한 글자는 라틴 문자 2~3개만큼의 뜻을 담으므로 2.5배로 센다 ('오늘 meeting 몇 시에 해?' → 한국어)
  const cjk=(n.kana+n.han)*2.5;
  const cand=[['ko',n.ko*2.5],[n.kana>0?'ja':'zh',cjk],['th',n.th],['ar',n.ar],['hi',n.hi],['si',n.si],['ta',n.ta],['km',n.km],['my',n.my],['cyr',n.cyr],['latin',n.latin]];
  cand.forEach(function(c){if(c[1]>bestN){best=c[0];bestN=c[1];}});
  return best;
}
// 데바나가리 문자는 힌디어·네팔어가 같이 쓴다. 글자만 보고 'hi'로 정하면 네팔어 메시지가 힌디어 사용자에게 번역되지 않는다.
// 자주 쓰는 낱말로 가린다(네팔어 छ·हो·मेरो… / 힌디어 है·का·में…). 못 가리면 null → 서버(구글 감지)에 맡긴다.
const _NE_WORDS={'छ':1,'छु':1,'छौ':1,'छौं':1,'छन्':1,'छैन':1,'छैनन्':1,'हो':1,'होइन':1,'मेरो':1,'तिम्रो':1,'तिमी':1,'तपाईं':1,'तपाई':1,'तपाईंको':1,'हजुर':1,
  'यो':1,'त्यो':1,'पनि':1,'भयो':1,'हुन्छ':1,'थियो':1,'गर्नुहोस्':1,'गर्छु':1,'गर्छ':1,'कहाँ':1,'किन':1,'कति':1,'राम्रो':1,'हामी':1,'म':1};
const _HI_WORDS={'है':1,'हैं':1,'था':1,'थी':1,'थे':1,'का':1,'की':1,'में':1,'नहीं':1,'भी':1,'यह':1,'वह':1,'क्या':1,'हूँ':1,'हूं':1,'आप':1,'मैं':1,
  'मेरा':1,'मेरी':1,'तुम':1,'हम':1,'और':1,'क्यों':1,'कितना':1,'अच्छा':1,'रहा':1,'रही':1};
function _devanagariLang(text){
  let ne=0,hi=0;
  String(text||'').split(/[\s.,!?;:'"()।॥]+/).forEach(function(w){if(_NE_WORDS[w])ne++;if(_HI_WORDS[w])hi++;});
  return ne>hi?'ne':hi>ne?'hi':null;
}
function detectLang(text){
  const dom=_dominantScript(text||'');
  // 키릴 문자: 몽골어에만 있는 ө·ү가 있으면 몽골어. 없으면 러시아어·몽골어를 가릴 수 없어 서버(구글 감지)에 맡긴다
  if(dom==='cyr')return /[\u04E8\u04E9\u04AE\u04AF]/.test(text)?'mn':null;
  if(dom==='hi')return _devanagariLang(text);
  if(dom&&dom!=='latin')return dom;
  // 라틴 문자 문장: 섞인 다른 문자(인용된 한글 등)는 빼고 판단
  text=String(text||'').replace(/[^\x00-\x7F\u00C0-\u024F\u1E00-\u1EFF]/g,'');
  if(/[\u0103\u1EAF\u1EB1\u1EB3\u1EB5\u1EB7\u01A1\u1EDB\u1EDD\u1EDF\u1EE1\u1EE3\u01B0\u1EE9\u1EEB\u1EED\u1EEF\u1EF1\u0111\u1EA3\u1EA9\u1EAB\u1EAD\u1EBB\u1EBD\u1EB9\u1EC1\u1EC3\u1EC5\u1EC7\u1EC9\u0129\u1ECB\u1ECF\u1ECD\u1ED1\u1ED3\u1ED5\u1ED7\u1ED9\u1EE7\u0169\u1EE5\u1EF3\u1EF7\u1EF9\u1EF5]/i.test(text))return 'vi';
  if(/^[\x00-\x7F]*$/.test(text)&&EN_STOPWORDS.test(text))return 'en';
  return null;
}

