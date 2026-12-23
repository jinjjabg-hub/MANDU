// ── 보낸 메시지 지우기 (감사 MK-02) ──
// 왜: 가격·주소·사진을 잘못 보내도 지울 방법이 없어 손님·상대 화면에 그대로 남았다(카카오톡·라인·왓츠앱은 모두 된다).
// - 내가 보낸 메시지를 길게 누르면 메뉴에 '메시지 삭제'(js/rooms.js _attachMsgMenu). 보낸 지 1시간 안만 —
//   한참 뒤에 약속·가격을 지우는 일은 막는다.
// - 서버(/api/messages/delete — mandu-server server/message_delete.py)가 보낸 사람·시간을 다시 확인하고
//   글·사진·번역을 지운다 → 모두의 화면에 '삭제된 메시지입니다'만 남는다
//   (다른 사람 화면은 js/chat.js 가 바뀐 메시지를 받아 _paintDeleted 로 그린다, 처음 열 때는 js/translate.js renderMsg).
// - 앱은 메시지를 직접 고치거나 지울 수 없다(firestore.rules) — 그래서 서버를 거친다.
const MSG_DELETE_WINDOW_MS=60*60*1000;   // 서버 MSG_DELETE_WINDOW_SEC 와 같게
let _msgDeleting=false;
function _msgDeletedLabel(){return _L('삭제된 메시지입니다','This message was deleted');}

// 메뉴에 '삭제'를 보여 줄지: 내가 보낸 일반 메시지이고 1시간 안. 한 화면으로 대화(js/one-screen.js)에서 손님이 한 말은 가게도 손님도 지울 수 있다.
// 보낸 시각은 서버에 저장된 시각(w.dataset.ts — 저장되면 js/chat.js 가 고쳐 적는다)
function _canDeleteMsg(d,w){
  if(!d||!w||!currentUser||!currentRoomId||!d._id||d.deleted||d.type==='system')return false;
  if(d.uid!==currentUser.uid&&d.spokenBy!==currentUser.uid)return false;   // 매장 자동 메시지(인사말·부재 응답, asUid)는 지우지 않는다
  if(_isTesterRoom(currentRoomId))return false;
  const ts=Number(w.dataset.ts)||0;
  return !ts||Date.now()-ts<MSG_DELETE_WINDOW_MS;
}
function _msgDeleteMenuItem(d,w){
  return {icon:'delete',label:_L('메시지 삭제','Delete message'),danger:true,fn:function(){
    _modSheet(_L('모든 사람의 화면에서 지울까요? 번역도 함께 지워지고 되돌릴 수 없어요','Delete for everyone? Its translations will be deleted too. This can\'t be undone.'),
      [{icon:'delete',label:_L('모두에게서 삭제','Delete for everyone'),danger:true,fn:function(){deleteMyMessage(d,w);}}]);
  }};
}

async function deleteMyMessage(d,w){
  const roomId=currentRoomId;
  if(_msgDeleting||!currentUser||!roomId||!d||!d._id)return;
  _msgDeleting=true;
  showToast(_L('삭제하는 중…','Deleting…'));   // 서버가 잠들어 있으면 깨어나는 데 시간이 걸린다
  const fail=_L('삭제하지 못했어요. 잠시 후 다시 해 주세요','Couldn\'t delete. Please try again later.');
  try{
    const idToken=await currentUser.getIdToken();
    const res=await fetch(SERVER_URL+'/api/messages/delete',{method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+idToken},
      body:JSON.stringify({room:roomId,msg:d._id})});
    if(res.ok){
      if(currentRoomId===roomId)_paintDeleted(w);
      showToast(_L('메시지를 삭제했어요','Message deleted'));
      return;
    }
    let code='';
    try{const j=await res.json();code=(j&&j.detail&&j.detail.code)||'';}catch(e){}
    showToast(code==='TOO_OLD'?_L('보낸 지 1시간이 지난 메시지는 삭제할 수 없어요','Messages can only be deleted within 1 hour of sending'):fail);
  }catch(e){
    showToast(fail);
  }finally{
    _msgDeleting=false;
  }
}

// 지운 메시지 그리기: 말풍선을 '삭제된 메시지입니다'로 바꾸고 번역 줄·링크 카드 등 말풍선 밖 내용을 없앤다.
// 보낸 사람 이름·시간·읽음 표시는 둔다. 말풍선을 새로 만들므로 길게 누르기 메뉴(복사 등)도 함께 사라진다.
function _paintDeleted(w){
  if(!w||w.classList.contains('msg-deleted'))return;
  w.classList.add('msg-deleted');
  Array.prototype.slice.call(w.children).forEach(function(ch){
    if(!ch.classList.contains('msg-sender')&&!ch.classList.contains('msg-row')&&!ch.classList.contains('read-receipt'))ch.remove();
  });
  const b=w.querySelector('.msg-bubble');
  if(b){
    const nb=document.createElement('div');nb.className='msg-bubble msg-deleted-bubble';
    const ic=document.createElement('span');ic.className='ms';ic.textContent='block';
    nb.appendChild(ic);nb.appendChild(document.createTextNode(_msgDeletedLabel()));
    b.replaceWith(nb);
  }
  w._tr=null;
}
