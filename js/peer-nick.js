// MANDU — 상대 이름 바꾸기(나만 보는 별명): users/{내 uid}.peerNicks = {상대 uid: 내가 정한 이름}
// index.html에서 불러오는 순서가 중요하다(CLAUDE.md 참고). 이 파일은 함수만 정의하고, 불러오는 순간 실행하는 코드는 없다.
// ══════════════════════════════════════════════════════
//  - 내 문서에만 적는다(보안 규칙상 본인만 읽음) → 상대에게 보이지 않고 알림도 가지 않는다. 내 다른 기기에는 바로 맞춰진다.
//  - 화면의 사람 이름은 대부분 js/chat.js _memberLabel·_roomTitle 을 거치므로 거기서 별명을 쓴다. 친구 목록은 _friendName.
//    휴대폰 알림 제목은 서버(mandu-server server/notify.py)가 받는 사람의 peerNicks 를 보고 바꾼다.
//  - **다른 사람이 볼 수 있는 곳에는 별명을 쓰지 않는다**: 방 문서에 적는 이름·안내 글, 초대 링크, 내보낸 파일(js/chat-export.js),
//    한 화면으로 대화(js/one-screen.js, 손님과 같이 보는 화면) — _memberLabel·_roomTitle 에 {orig:true}.
//  - 바꾸는 곳: 대화방 메뉴(⋮), 대화 상대 목록(대화방 제목을 누르면), 친구 옆 ⋮. 원래 이름은 그 화면들에 함께 보인다. 손님(가입 전)은 못 쓴다.
//  - 단체방 이름을 나만 보이게 바꾸는 것은 users.roomNames (js/chat.js saveRoomRename)
// ══════════════════════════════════════════════════════
let myPeerNicks={};
function _peerNick(uid){return (uid&&Object.prototype.hasOwnProperty.call(myPeerNicks,uid)&&String(myPeerNicks[uid]||'').trim())||'';}
function _friendName(u){return _peerNick(u.uid)||u.displayName||'';}
function _origNameLine(name){return _L('원래 이름: {name}','Original name: {name}',{name:name});}

// 내 문서를 받을 때마다(js/chat.js _watchProfiles, js/rooms.js loadMutedRooms) — 바뀌었으면 화면을 다시 그린다
function _setPeerNicks(map){
  const next=Object.assign({},map||{}),a=Object.keys(next),b=Object.keys(myPeerNicks);
  if(a.length===b.length&&a.every(function(k){return next[k]===myPeerNicks[k];}))return;
  myPeerNicks=next;
  _repaintNames();
}
function _repaintNames(){
  if(_lastRoomsSnap&&typeof _roomsRender==='function')_roomsRender(_lastRoomsSnap);
  _scheduleFriendRender();
  if(!currentRoomId||!_currentRoomData)return;
  _chatRawName=_roomTitle(currentRoomId,_currentRoomData);
  _renderChatHeader(_currentRoomData);
  document.querySelectorAll('#messages .msg-sender').forEach(function(/** @type {any} */el){
    if(el.dataset.uid)el.textContent=_senderName(el.dataset.uid,el.dataset.name);
  });
  if(document.getElementById('roommembers-sheet').classList.contains('open'))showRoomMembers();
}

// 이름을 적는 창. orig: 상대가 쓰는 원래 이름
function openPeerNick(uid,orig){
  if(!uid||!currentUser||currentUser.isAnonymous||uid===currentUser.uid)return;
  const cur=_peerNick(uid);
  const inp=document.createElement('input');
  inp.className='rn-input peer-nick-input';inp.maxLength=30;inp.enterKeyHint='done';inp.value=cur;inp.placeholder=orig;
  const save=function(){_savePeerNick(uid,inp.value,orig);};
  const items=[{icon:'check',label:_L('저장','Save'),fn:save}];
  if(cur)items.push({icon:'undo',label:_L('원래 이름으로 되돌리기','Restore the original name'),fn:function(){_savePeerNick(uid,'',orig);}});
  _modSheet(_L('이름 바꾸기 (나만 보여요)','Rename (only you see it)')+'\n'+_origNameLine(orig),items);
  document.querySelector('#mod-sheet .mod-sheet-title').after(inp);
  inp.onkeydown=function(e){if(e.key==='Enter'&&!e.isComposing){e.preventDefault();closeModSheet();save();}};
  setTimeout(function(){inp.focus();},50);
}
// 비우거나 원래 이름과 같으면 별명을 지운다. 화면에 먼저 반영하고 저장 — 실패하면 되돌린다
function _savePeerNick(uid,raw,orig){
  const v=Array.from(String(raw||'').replace(/\s+/g,' ').trim()).slice(0,30).join('').trim();
  const nick=v&&v!==orig?v:'',old=_peerNick(uid);
  if(nick===old)return;
  const put=function(x){const m=Object.assign({},myPeerNicks);if(x)m[uid]=x;else delete m[uid];_setPeerNicks(m);};
  put(nick);
  showToast(nick?_L('이름을 바꿨어요 (나만 보여요)','Renamed (only you see it)'):_L('원래 이름으로 되돌렸어요','Original name restored'));
  db.collection('users').doc(currentUser.uid).set({peerNicks:{[uid]:nick||firebase.firestore.FieldValue.delete()}},{merge:true}).catch(function(e){
    console.warn('상대 이름 저장 실패:',e);put(old);
    showToast(_L('이름을 바꾸지 못했어요. 다시 시도해주세요','Could not rename. Please try again'));
  });
}

// 대화방 메뉴(⋮) 한 줄 — 1:1·매장 손님방은 상대 이름, 단체방은 방 이름 (js/rooms.js openChatSafetyMenu). 없으면 null
function renameMenuItem(){
  const d=_currentRoomData;if(!d||!currentUser||currentUser.isAnonymous)return null;
  const p=_roomPeer(d);
  if(p)return {icon:'edit',label:_L('상대 이름 바꾸기 (나만 보여요)','Rename this person (only you see it)'),fn:function(){openPeerNick(p,_memberLabel(d,p,'',{orig:true,noDup:true}));}};
  if(d.type==='group'&&!d.storeUid)return {icon:'edit',label:_L('방 이름 바꾸기 (나만 보여요)','Rename this chat (only you see it)'),fn:function(){showRoomMembers();startRoomRename();}};
  return null;
}

// 검색(js/chat-tools.js runSearch): 내가 정한 이름·원래 이름·방 이름·멤버 이름으로 대화방 찾기
function _searchRooms(q){
  if(!_lastRoomsSnap||!_lastRoomsSnap.docs)return [];
  return _lastRoomsSnap.docs.filter(function(doc){
    if(!_roomVisible(doc))return false;
    const r=doc.data(),mn=r.memberNames||{};
    const names=[_roomTitle(doc.id,r),r.type==='group'?r.name:''];
    Object.keys(mn).forEach(function(u){if(u!==currentUser.uid)names.push(mn[u],_peerNick(u));});
    return names.some(function(x){return String(x||'').toLowerCase().includes(q);});
  }).sort(function(a,b){return _tsMs(b.data().lastMessageTime)-_tsMs(a.data().lastMessageTime);}).slice(0,30);
}
function _searchRoomItem(doc){
  const r=doc.data(),name=_roomTitle(doc.id,r),p=_roomPeer(r),group=r.type==='group';
  const photo=p?(r.memberPhotos||{})[p]||'':'';
  const el=document.createElement('div');el.className='room-item';
  el.innerHTML='<div class="av-wrap"><div class="av"></div></div><div class="room-info"><div class="room-name-row"><span class="room-name"></span></div><div class="room-last"></div></div>';
  if(p)_avatarInto(el.querySelector('.av'),photo);else el.querySelector('.av').innerHTML='<span class="ms">group</span>';
  el.querySelector('.room-name').textContent=name;
  // 별명을 붙인 방은 원래 이름, 단체방은 멤버 이름
  el.querySelector('.room-last').textContent=p?(_peerNick(p)?_origNameLine(_memberLabel(r,p,'',{orig:true,noDup:true})):''):_otherMemberNames(r).join(', ');
  el.onclick=function(){closeSearch();openRoom(doc.id,name,group?'':photo,group);};
  return el;
}
