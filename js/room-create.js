// MANDU — 새 대화 만들기(1:1·그룹)와 대화 중 멤버 추가(친구를 골라 방에 넣는 일)
// js/chat.js에서 나눔(감사 CQ-01). 파일 순서가 중요하다: index.html이 불러오는 순서대로 실행된다(CLAUDE.md 참고).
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
