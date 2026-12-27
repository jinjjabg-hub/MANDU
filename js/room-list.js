// MANDU — 대화방 목록(채팅 탭): 실시간 받기, 안 읽은 메시지 수·앱 아이콘 숫자, 새 메시지 알림음, 목록 그리기
// js/chat.js에서 나눔(감사 CQ-01). 파일 순서가 중요하다: index.html이 불러오는 순서대로 실행된다(CLAUDE.md 참고).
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

// 채팅 목록 미리보기: 단톡방이면 '보낸 사람: 내용'. 미리보기 글은 방 멤버가 적는 값이라, 누가 적었는지(lastMessageUid —
// 보안 규칙상 미리보기를 바꾼 본인으로만 적힌다)를 앞에 보여 준다. 한 화면으로 대화(js/one-screen.js)는 가게 계정이 손님 말도 적으므로 이름을 빼고 글만.
function _previewText(r){
  const msg=String(r.lastMessage||'');
  if(r.type!=='group'||!r.lastMessageUid||oneScreenLast(r))return msg;
  const who=r.lastMessageUid===currentUser.uid?_L('나','Me'):_memberLabel(r,r.lastMessageUid,'');
  return who+': '+msg;
}

// 채팅 목록 구독으로 이미 받아 둔 방 정보(없으면 null)
function _cachedRoomData(roomId){
  if(!_lastRoomsSnap||!_lastRoomsSnap.docs)return null;
  const d=_lastRoomsSnap.docs.find(function(x){return x.id===roomId;});
  return d?d.data():null;
}
