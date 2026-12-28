// MANDU — 친구 탭: 친구 프로필 받기, 친구 추가·숨기기·즐겨찾기, 친구 목록·그룹 줄 그리기
// js/chat.js에서 나눔(감사 CQ-01). 파일 순서가 중요하다: index.html이 불러오는 순서대로 실행된다(CLAUDE.md 참고).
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
