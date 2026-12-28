// MANDU — 대화방 제목·사람 이름 보여 주기(사칭 막기 포함), 대화 상대 목록, 방 이름·이 방에서 내 이름 바꾸기
// js/chat.js에서 나눔(감사 CQ-01). 파일 순서가 중요하다: index.html이 불러오는 순서대로 실행된다(CLAUDE.md 참고).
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

// 방에 적힌 내 이름·사진이 지금 프로필과 다르면 내 칸만 고친다 (남의 이름은 그 사람만 바꿀 수 있어서, 각자 자기 것을 맞춘다)
// 방마다 앱을 연 동안 한 번만 — 두 기기의 이름·사진 정보가 다르면(한쪽이 예전 값) 서로 덮어쓰기를 끝없이 반복할 수 있어서
const _roomNameSynced={};
// 이 방에서 쓰는 내 이름: 방마다 정한 별명(rooms.memberNicks.{내uid})이 있으면 그것, 없으면 프로필 이름
function _myNicknameIn(data){return String(((data&&data.memberNicks)||{})[currentUser?currentUser.uid:'']||'').trim();}
function _myNameIn(data){return _myNicknameIn(data)||(currentUser&&currentUser.displayName)||'';}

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
