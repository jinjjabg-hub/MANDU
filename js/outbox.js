// ── 보내기 보관함: 보내지 못한 메시지 지키기 (감사 ST-01) ──
// 왜: 예전엔 보내기를 누르면 입력창부터 비우고 저장했다. 저장이 안 되면 쓴 글이 사라지는데 화면에는 보낸 것처럼 남아 있었다.
//     (재현: 인터넷이 끊긴 채 보내고 앱을 닫으면 글이 없어짐 · 저장이 거절돼도 '안 읽음 1'로 보임)
//     보내는 동안 다른 방으로 옮기면 그 방의 미리보기·알림으로 내용이 새기도 했고, 사진은 아예 옮긴 방으로 갔다.
// 무엇: 글·스티커·사진·파일·한 화면으로 대화가 모두 outboxSend 하나로 보낸다.
//  1) 누르는 순간 보낼 방을 정하고, 내용을 이 기기(localStorage mandu_outbox_{uid})에 적어 둔 뒤 저장한다.
//  2) 저장됐다는 답을 받으면(방 미리보기도 같이 저장된다) 기기에서 지우고, 그 방에 번역 요청·알림을 한다.
//  3) 못 보냈으면 말풍선 아래 '보내지 못했어요 [다시 보내기] [삭제]'. 앱을 닫았다 열어도 그 방에 남아 있고 대화 목록에도 표시된다.
//  - 인터넷이 잠깐 끊긴 동안은 Firestore 가 들고 있다가 이어지면 알아서 보낸다 → 그동안은 시계 표시만 (js/account.js _paintReceipt).
//  - 두 번 가지 않는다: 메시지 번호(id)를 앱이 먼저 정하고 다시 보낼 때도 같은 번호를 쓴다. 이미 저장된 번호면 보안 규칙이 막는다 → 보낸 것으로 친다.
//  - 못 보낸 횟수는 운영자 화면 '최근 7일 오류'에 남는다(내용은 보내지 않는다).
const OUTBOX_MAX=200;           // 이보다 많이 쌓이면 오래된 것부터 버린다
const OUTBOX_CLOCK_MS=1000;     // 이만큼 지나도 저장되지 않으면 시계 표시
const OUTBOX_NOTE_MS=10*1000;   // 이만큼 지나면 '연결되면 자동으로 보내요'까지
const _outLive={};              // 지금 보내는 중 {메시지 번호: 시작한 시각} — 앱을 닫으면 없어진다
/** @type {{uid:string,list:any[]}|null} */
let _outMem=null;               // 기기에 적을 수 없을 때 앱을 켠 동안만 들고 있는 목록

// ── 기기에 적어 두기 ── 한 건: {id 메시지 번호, room 방, msg 내용(보낸 시각 빼고), at 보내기를 누른 시각, src 말한 언어}
function _outKey(uid){return 'mandu_outbox_'+uid;}
function _outAll(uid){
  if(_outMem&&_outMem.uid===uid)return _outMem.list;
  try{
    const a=JSON.parse(localStorage.getItem(_outKey(uid))||'[]');
    return Array.isArray(a)?a.filter(function(e){return e&&e.id&&e.room&&e.msg;}):[];
  }catch(e){return [];}
}
function _outStore(uid,list){
  list=list.slice(-OUTBOX_MAX);
  const save=function(){if(list.length)localStorage.setItem(_outKey(uid),JSON.stringify(list));else localStorage.removeItem(_outKey(uid));};
  _outMem=null;
  try{save();return;}catch(e){}
  // 기기 저장 공간이 꽉 찼다 → 다시 만들 수 있는 번역 기록(js/translate.js)을 잠깐 비우고 한 번 더
  try{localStorage.removeItem(TR_CACHE_KEY);save();_saveTrCacheNow();}catch(e){_outMem={uid:uid,list:list};}
}
// 목록에서 뺀다. 이미 없으면(다른 창에서 마무리했거나 지웠다) false
function _outForget(e){
  const uid=e.msg.uid,all=_outAll(uid),left=all.filter(function(x){return x.id!==e.id;});
  if(left.length===all.length)return false;
  _outStore(uid,left);return true;
}

// ── 보내기 ──
// room: 보낼 방 · msg: 내용(text·sticker·imageUrl·fileUrl …) · src: 말한 언어를 알 때(js/one-screen.js)
// 돌려주는 값: id = 메시지 번호, done = 저장되면 true·못 보냈으면 false. 인터넷이 끊겨 있으면 이어질 때까지 답이 없으므로 다음 일이 막히는 곳에서는 기다리지 않는다
function outboxSend(room,msg,src){
  const e={id:_outRef(room).doc().id,room:room,at:Date.now(),src:src||'',
    msg:Object.assign({uid:currentUser.uid,displayName:currentUser.displayName||localStorage.getItem('mandu_guest_name')||'게스트'},msg)};
  _outStore(e.msg.uid,_outAll(e.msg.uid).concat(e));
  return {id:e.id,done:_outTry(e)};
}
function _outRef(room){return db.collection('rooms').doc(room).collection('messages');}
async function _outTry(e){
  _outLive[e.id]=Date.now();
  [OUTBOX_CLOCK_MS,OUTBOX_NOTE_MS].forEach(function(ms){setTimeout(function(){if(outboxPending(e.id))_paintReceipt(_outWrap(e.id));},ms+50);});
  let err=null,savedAt=0,whole=false;
  try{whole=await _outWrite(e);}
  catch(x){
    err=x;
    // 저장은 됐는데 답을 못 받고 앱이 닫혔던 글을 다시 보냈으면 '이미 있음'으로 막힌다 → 보낸 것이다
    const s=await _outRef(e.room).doc(e.id).get({source:'server'}).catch(function(){return null;});
    if(s&&s.exists){err=null;savedAt=_tsMs(s.data().createdAt);}
  }
  delete _outLive[e.id];
  if(err){_outFail(e,err);return false;}
  _outSent(e,whole,savedAt);
  return true;
}
// 메시지·방 미리보기·내 읽음 표시를 한 번에 저장한다. 메시지만 저장했으면 false (감사 PF-01)
//  - 방 문서가 바뀔 때마다 그 방을 보고 있는 모두가 다시 읽는다(요금) → 두 번(미리보기, 내 읽음) 고치던 것을 한 번으로.
//  - 미리보기를 나중에 따로 저장하면 그 시각이 메시지보다 늦어서, 그사이 벌써 읽은 사람의 목록에 '안 읽음 1'이 남았다.
//  - 한 화면으로 대화는 oneMsgAt 이 lastMessageTime 과 같아야 다른 직원 폰이 소리를 내지 않는다(js/one-screen.js oneScreenLast).
async function _outWrite(e){
  const ref=_outRef(e.room).doc(e.id),b=db.batch();
  const msg=Object.assign({},e.msg,{createdAt:firebase.firestore.FieldValue.serverTimestamp()});
  b.set(ref,msg);
  b.set(db.collection('rooms').doc(e.room),Object.assign(_outPreview(e.msg),_outOnScreen(e.room)?_readMark():{}),{merge:true});
  try{await b.commit();return true;}
  catch(x){
    if(e.msg.one||!x||x.code!=='permission-denied')throw x;
    // 메시지는 쓸 수 있는데 방 문서는 못 고치는 방(예전에 만들어져 방 정보가 지금 보안 규칙과 맞지 않는 방)일 수 있다 → 메시지만이라도 보낸다
    const w=_outWrap(e.id);if(w)w.remove();
    await ref.set(msg);
    return false;
  }
}
// 대화 목록 미리보기 글
function _outLabel(m){return m.sticker?'['+_stickerLabel()+']':m.imageUrl?'[사진]':m.fileUrl?'[파일] '+(m.fileName||''):m.text;}
function _outPreview(m){
  const FV=firebase.firestore.FieldValue,p={lastMessage:_outLabel(m),lastMessageTime:FV.serverTimestamp(),lastMessageUid:m.uid};
  if(m.one)p.oneMsgAt=FV.serverTimestamp();
  return p;
}

// 저장됐다 → 보낸 그 방에 번역 요청·알림 (지금 어느 방을 보고 있든)
// whole: 방 미리보기·내 읽음 표시까지 같이 저장됐다. 아니면 여기서 따로 적는다
// savedAt: 방금이 아니라 전에 저장된 메시지면 그 시각 — 그 뒤에 온 메시지의 미리보기를 덮지 않는다
function _outSent(e,whole,savedAt){
  if(!_outForget(e))return;
  _paintReceipt(_outWrap(e.id));   // 시계 → 안 읽은 사람 수
  const m=e.msg,here=_outOnScreen(e.room);
  if(m.trMode==='send'&&m.text&&(m.one||!isSkippable(m.text)))requestSendTranslate(e.room,e.id,m.text,e.src);
  if(whole){if(here)_clearRoomNotifications(e.room);}
  else{
    if(here)markRead(e.room);
    const rd=_cachedRoomData(e.room)||(e.room===currentRoomId&&_currentRoomData)||{};
    if(!savedAt||_tsMs(rd.lastMessageTime)<savedAt)
      db.collection('rooms').doc(e.room).set(_outPreview(m),{merge:true}).catch(function(x){console.warn('방 미리보기 저장 실패:',x&&x.code);});
  }
  if(m.one)return;   // 같은 자리에서 한 말 — 알림·부재 응답은 없다
  // 받는 사람들의 안 읽음 수는 서버(/api/notify)가 올린다 — 앱은 남의 숫자를 바꿀 수 없다(firestore.rules)
  _outMembers(e.room).then(function(list){sendPushNotification(e.room,list.filter(function(u){return u!==m.uid;}),_outLabel(m),e.id);});
  if(m.text||m.sticker){
    if(isGuest)checkGuestUpgrade();
    if(here)_autoAway();
  }
  requestTesterReply(e.room);
}
function _outOnScreen(room){return room===currentRoomId&&document.getElementById('chat-screen').style.display==='flex';}
function _outMembers(room){
  if(room===currentRoomId&&currentRoomMembers.length)return Promise.resolve(currentRoomMembers);
  const rd=_cachedRoomData(room);
  if(rd&&rd.members)return Promise.resolve(rd.members);
  return db.collection('rooms').doc(room).get().then(function(s){return (s.data()||{}).members||[];}).catch(function(){return [];});
}

// 저장하지 못했다(방에서 나가졌거나 보안 규칙이 막음) → 보낸 것처럼 보이는 말풍선을 걷어내고 '보내지 못했어요'로
function _outFail(e,err){
  const code=(err&&err.code)||'?';
  console.warn('메시지 저장 실패:',code);
  _reportError('js','[메시지] 저장 실패 '+code,'');
  const w=_outWrap(e.id);if(w)w.remove();
  if(!currentUser||currentUser.uid!==e.msg.uid)return;
  if(e.room===currentRoomId)_outBubble(e);
  if(!_outOnScreen(e.room))showToast(_L('보내지 못한 메시지가 있어요','You have an unsent message'));
  _outRefreshList();
}

// ── 화면 ──
function outboxPending(id){return !!_outLive[id];}
function _outWrap(id){return /** @type {any} */(document.querySelector('#messages [data-mid="'+String(id).replace(/"/g,'')+'"]'));}
// 아직 저장되지 않은 내 메시지의 읽음 칸(js/account.js _paintReceipt): 바로 저장되면 아무것도 안 보이고, 늦어지면 시계 → 안내
function outboxPaintPending(w,el){
  const from=_outLive[w.dataset.mid];if(!from)return false;
  const ms=Date.now()-from;
  el.className='read-receipt sending';el.textContent='';
  if(ms>=OUTBOX_CLOCK_MS)el.appendChild(_gxEl('span','ms','schedule'));
  if(ms>=OUTBOX_NOTE_MS)el.appendChild(document.createTextNode(_L('아직 보내지 못했어요. 연결되면 자동으로 보내요','Not sent yet. It will send when you\'re back online.')));
  return true;
}
// 대화방에 메시지를 그릴 때마다 (js/chat.js loadMessages)
function outboxOnMessages(room){
  const box=document.getElementById('messages'),left={};
  if(!currentUser)return;
  _outAll(currentUser.uid).forEach(function(e){
    if(e.room!==room||outboxPending(e.id))return;
    const w=_outWrap(e.id);
    if(w)_outSent(e,false,Number(w.dataset.ts)||Date.now());   // 저장은 됐는데 마무리하기 전에 앱이 닫혔던 글
    else left[e.id]=e;
  });
  // 보내지 못한 글은 새 메시지가 와도 늘 맨 아래에
  const mixed=box.querySelector('.msg-failed ~ :not(.msg-failed)');
  box.querySelectorAll('.msg-failed').forEach(function(w){
    const id=/** @type {HTMLElement} */(w).dataset.out;
    if(!left[id]){w.remove();return;}
    delete left[id];if(mixed)box.appendChild(w);
  });
  Object.keys(left).forEach(function(id){_outBubble(left[id]);});
}
function _outBubble(e){
  const box=document.getElementById('messages'),before=box.lastElementChild,ctx=_recentCtx,last=lastMyMsgWrap;
  _recentCtx=[];   // 보내지 못한 글은 다음 메시지의 번역 문맥에 넣지 않는다
  renderMsg(Object.assign({},e.msg,{trMode:'',createdAt:{toDate:function(){return new Date(e.at);},toMillis:function(){return e.at;}}}),true);
  _recentCtx=ctx;lastMyMsgWrap=last;
  const w=/** @type {HTMLElement} */(box.lastElementChild);
  if(!w||w===before)return;
  w.classList.add('msg-failed');w.dataset.out=e.id;
  const old=w.querySelector('.read-receipt');if(old)old.remove();
  const line=_gxEl('div','msg-out-fail');line.setAttribute('role','status');
  line.appendChild(_gxEl('span','ms','error'));
  line.appendChild(_gxEl('span','',_L('보내지 못했어요','Not sent')));
  const btn=function(label,fn){const b=_gxEl('button','',label);b.type='button';b.onclick=fn;line.appendChild(b);};
  btn(_L('다시 보내기','Resend'),function(){outboxRetry(e);});
  btn(_L('삭제','Delete'),function(){
    _modSheet(_L('보내지 못한 이 메시지를 삭제할까요?','Delete this unsent message?'),[{icon:'delete',label:_L('삭제','Delete'),danger:true,fn:function(){_outBubbleOff(e.id);_outForget(e);_outRefreshList();}}]);
  });
  w.appendChild(line);
  box.scrollTop=box.scrollHeight;
}
function _outBubbleOff(id){const w=document.querySelector('#messages [data-out="'+String(id).replace(/"/g,'')+'"]');if(w)w.remove();}
function outboxRetry(e){
  if(!currentUser||outboxPending(e.id)||!_outAll(currentUser.uid).some(function(x){return x.id===e.id;}))return;
  _outBubbleOff(e.id);
  _outTry(e);   // 말풍선은 js/chat.js 가 새 메시지로 받아 다시 그린다
}
// 보내지 못한 글이 있는 방 {방: 1} — 대화 목록 표시용 (js/room-list.js loadRooms)
function outboxFailedRooms(){
  const out={};
  if(currentUser)_outAll(currentUser.uid).forEach(function(e){if(!outboxPending(e.id))out[e.room]=1;});
  return out;
}
function _outRefreshList(){if(document.getElementById('main-screen').style.display==='flex')loadRooms();}
