// ── 메시지 공감(이모지 반응) ──
// 카카오톡처럼 메시지마다 ❤️ 👍 같은 확인 표시를 남긴다. "봤어요/좋아요"를 글로 답하지 않아도 되고, 번역 글자도 쓰지 않는다.
// - 누르는 곳: 받은 메시지 시간 위의 작은 😊+ 단추, 메시지를 길게 누르면 나오는 메뉴 맨 위 줄, 이미 붙은 공감 칩(한 번 더 누르면 취소).
// - 저장: 메시지 문서의 reactions.{내 uid} = ['❤️','👍'] — 서버를 거치지 않고 바로 적는다(누르자마자 보이고, 인터넷이 끊겨도 나중에 저장).
//   보안 규칙(firestore.rules reactionsOk)이 '내 칸만·아래 목록에 있는 것만·한 메시지에 REACTION_MAX 개까지'를 지킨다.
// - 모두의 화면: js/chat.js 가 바뀐 메시지를 받아 _paintReactions 로 그린다. 처음 그릴 때는 js/translate.js renderMsg.
// - 이모지를 더하거나 빼려면: 아래 REACTIONS 와 firestore.rules reactionList() 를 함께 고친다(다르면 자동 검사가 실패한다).
//   'mandu-06' 같은 이름은 만두 스티커 그림(stickers/)이다.
const REACTIONS=[
  '❤️','👍','✅','😂','😍','🙏','mandu-06',
  '🥳','🫶','😘','🥰','😊','👏','🙌','👌','💪','🤝','✌️','🫡','🙇',
  '😀','🤣','😎','🤩','🤗','😋','😅','😮','😱','🤔','👀','🥺','😢','😭','😴','😡',
  '💯','🔥','🎉','⭐','💐','🎁','☕','🍀','❌','❓',
  'mandu-01','mandu-02','mandu-05','mandu-09','mandu-11','mandu-12','mandu-14','mandu-15','mandu-16','mandu-17','mandu-20','mandu-24'
];
const REACTION_QUICK=7;   // 목록 앞에서 이만큼을 길게 누르기 메뉴 맨 위에 바로 보여 준다
const REACTION_MAX=10;    // 한 사람이 한 메시지에 남길 수 있는 개수 — firestore.rules reactionsOk 와 같게

// 공감을 남길 수 있는 메시지인지 (저장된 일반 메시지, 지운 메시지·안내 글 제외)
function _canReact(d,w){
  return !!(d&&w&&d._id&&currentUser&&currentRoomId&&d.type!=='system'&&!w.classList.contains('msg-deleted'));
}

// 이모지 하나 그리기 — 글자 또는 만두 스티커 그림. 상대가 적은 값이라 목록에 없으면 그리지 않는다
function _reactionIcon(r){
  const s=document.createElement('span');s.className='rx-ico';
  const src=stickerUrl(r);
  if(src){const im=document.createElement('img');im.src=src;im.alt=_stickerLabel();im.draggable=false;s.appendChild(im);}
  else s.textContent=r;
  return s;
}
function _reactionName(r){return stickerUrl(r)?_stickerLabel():r;}

// reactions 칸 → [{r:'❤️', uids:[...]}] (목록 순서대로 — 누를 때마다 자리가 바뀌지 않게). 내가 차단한 사람 것은 뺀다
function _reactionGroups(map){
  const by={};
  Object.keys(map&&typeof map==='object'?map:{}).forEach(function(uid){
    if(!Array.isArray(map[uid])||isBlocked(uid))return;
    map[uid].forEach(function(r){
      if(REACTIONS.indexOf(r)<0)return;
      const a=by[r]||(by[r]=[]);if(a.indexOf(uid)<0)a.push(uid);
    });
  });
  return REACTIONS.filter(function(r){return by[r];}).map(function(r){return {r:r,uids:by[r]};});
}

// 말풍선 아래 공감 칩 줄 그리기 (공감이 없으면 줄도 없다)
function _paintReactions(w,d){
  if(!w||!d)return;
  w._rx=d.reactions||{};
  const old=w.querySelector('.rx-row');
  const groups=d.deleted||w.classList.contains('msg-deleted')?[]:_reactionGroups(w._rx);
  w.classList.toggle('has-rx',groups.length>0);
  if(!groups.length){if(old)old.remove();return;}
  const row=document.createElement('div');row.className='rx-row';
  groups.forEach(function(g){
    const mine=!!currentUser&&g.uids.indexOf(currentUser.uid)>=0;
    const b=document.createElement('button');b.type='button';b.className='rx-chip'+(mine?' on':'');
    b.setAttribute('aria-pressed',String(mine));
    b.setAttribute('aria-label',_reactionName(g.r)+' '+g.uids.length);
    const n=document.createElement('span');n.className='rx-n';n.textContent=String(g.uids.length);
    b.appendChild(_reactionIcon(g.r));b.appendChild(n);
    b.onclick=function(){toggleReaction(w,d,g.r);};
    row.appendChild(b);
  });
  row.appendChild(_reactionTool('add',_L('공감 남기기','React'),function(){openReactionPicker(w,d);}));
  row.appendChild(_reactionTool('person',_L('공감한 사람','Reactions'),function(){showReactionPeople(w);}));
  if(old)old.replaceWith(row);else w.appendChild(row);
}
function _reactionTool(icon,label,fn){
  const b=document.createElement('button');b.type='button';b.className='rx-chip rx-tool';b.setAttribute('aria-label',label);b.title=label;
  const i=document.createElement('span');i.className='ms';i.textContent=icon;b.appendChild(i);b.onclick=fn;
  return b;
}

// 받은 메시지의 시간 위에 붙는 작은 공감 단추 (js/translate.js renderMsg). 공감이 하나라도 있으면 칩 줄의 + 가 대신한다
function _reactionAddBtn(w,d){
  const b=document.createElement('button');b.type='button';b.className='rx-add';
  b.setAttribute('aria-label',_L('공감 남기기','React'));
  const i=document.createElement('span');i.className='ms';i.textContent='add_reaction';b.appendChild(i);
  b.onclick=function(){openReactionPicker(w,d);};
  return b;
}

// 이모지 단추 여러 개를 box 에 넣는다. 내가 이미 누른 것은 표시
function _fillReactionButtons(box,list,w,d){
  const my=(currentUser&&w._rx&&w._rx[currentUser.uid])||[];
  list.forEach(function(r){
    const on=my.indexOf(r)>=0;
    const b=document.createElement('button');b.type='button';b.className='rx-pick'+(on?' on':'');
    b.setAttribute('aria-label',_reactionName(r));b.setAttribute('aria-pressed',String(on));
    b.appendChild(_reactionIcon(r));
    b.onclick=function(){closeModSheet();toggleReaction(w,d,r);};
    box.appendChild(b);
  });
}
// 길게 누르기 메뉴(js/rooms.js _attachMsgMenu) 맨 위에 자주 쓰는 공감 한 줄
function _addReactionBar(w,d){
  const sh=document.getElementById('mod-sheet');if(!sh)return;
  const bar=document.createElement('div');bar.className='rx-bar';
  _fillReactionButtons(bar,REACTIONS.slice(0,REACTION_QUICK),w,d);
  const more=document.createElement('button');more.type='button';more.className='rx-pick rx-more';
  more.setAttribute('aria-label',_L('공감 더 보기','More reactions'));
  const i=document.createElement('span');i.className='ms';i.textContent='add';more.appendChild(i);
  more.onclick=function(){openReactionPicker(w,d);};
  bar.appendChild(more);
  sh.insertBefore(bar,sh.firstChild.nextSibling);
}
// 전체 공감 고르기
function openReactionPicker(w,d){
  if(!_canReact(d,w))return;
  _modSheet(_L('공감 남기기','React'),[]);
  const sh=document.getElementById('mod-sheet');
  const g=document.createElement('div');g.className='rx-grid';
  _fillReactionButtons(g,REACTIONS,w,d);
  sh.insertBefore(g,sh.lastChild);
}

// 누르면 남기고, 다시 누르면 취소
function toggleReaction(w,d,r){
  if(!_canReact(d,w)||REACTIONS.indexOf(r)<0)return;
  const my=(w._rx&&w._rx[currentUser.uid])||[];
  const on=my.indexOf(r)<0;
  if(on&&my.length>=REACTION_MAX){showToast(_L('한 메시지에 공감은 {n}개까지 남길 수 있어요','You can add up to {n} reactions per message',{n:REACTION_MAX}));return;}
  if(on&&navigator.vibrate)try{navigator.vibrate(10);}catch(e){}
  _saveReaction(currentRoomId,d._id,r,on).catch(function(e){
    console.warn('공감 저장 실패:',e&&e.code);
    showToast(_L('공감을 남기지 못했어요. 잠시 후 다시 해 주세요','Couldn\'t react. Please try again later.'));
  });
}
// uid 에 점(.)·콜론이 있어도 되게 FieldPath 로 내 칸만 고친다
function _saveReaction(roomId,msgId,r,on){
  const FV=firebase.firestore.FieldValue;
  return db.collection('rooms').doc(roomId).collection('messages').doc(msgId)
    .update(new firebase.firestore.FieldPath('reactions',currentUser.uid),on?FV.arrayUnion(r):FV.arrayRemove(r));
}

// 누가 어떤 공감을 남겼는지
function showReactionPeople(w){
  const data=_currentRoomData||{},people={},order=[];
  _reactionGroups(w._rx).forEach(function(g){g.uids.forEach(function(u){if(!people[u]){people[u]=[];order.push(u);}people[u].push(g.r);});});
  _modSheet(_L('공감한 사람','Reactions')+' '+order.length,[]);
  const sh=document.getElementById('mod-sheet');
  sh.lastChild.textContent=_L('닫기','Close');
  order.forEach(function(u){
    const row=document.createElement('div');row.className='rm-row rx-person';
    const av=document.createElement('div');av.className='rm-av';
    const ph=_safeUrl((data.memberPhotos||{})[u]);
    if(ph){const im=document.createElement('img');im.src=ph;im.alt='';av.appendChild(im);}
    else{const i=document.createElement('span');i.className='ms';i.textContent='person';av.appendChild(i);}
    const nm=document.createElement('div');nm.className='rm-name';nm.textContent=_memberLabel(data,u,'');
    const rs=document.createElement('div');rs.className='rx-person-list';
    people[u].forEach(function(r){rs.appendChild(_reactionIcon(r));});
    row.appendChild(av);row.appendChild(nm);
    if(currentUser&&u===currentUser.uid){const me=document.createElement('span');me.className='rm-me';me.textContent=_L('나','Me');row.appendChild(me);}
    row.appendChild(rs);
    sh.insertBefore(row,sh.lastChild);
  });
}

// 메시지에서 공감만 뺀 내용의 지문 — 공감만 바뀐 것이면 번역·읽음 숫자를 다시 그리지 않고 화면도 밀지 않는다(js/chat.js)
function _msgBodySig(data){
  const o=Object.assign({},data);delete o.reactions;
  return JSON.stringify(o);
}
