// ── 보낸 메시지 고치기 ──
// 왜: 오타가 나면 지우고 다시 보내는 수밖에 없었다. 번역 메신저에서는 오타가 곧 엉뚱한 번역이라(예: '5시' → '6시')
//     상대가 잘못된 번역을 믿게 된다. 고치면 번역도 새 글로 다시 만든다.
// - 내가 보낸 글 메시지를 길게 누르면 메뉴에 '메시지 수정'(js/rooms.js _attachMsgMenu). 보낸 지 1시간 안만 — 지우기와 같은 기준.
// - 누르면 입력창에 원래 글이 들어가고 위에 '메시지 수정 중 ✕' 띠가 생긴다(카카오톡처럼). 보내기 버튼 = 저장(js/translate.js sendMessage).
// - 서버(/api/messages/edit — mandu-server server/message_edit.py)가 보낸 사람·시간을 다시 확인하고 글을 바꾼 뒤,
//   새로 보낸 메시지와 똑같이 번역·차감한다(보낼 때 번역 그대로).
// - 모두의 화면: js/chat.js 가 바뀐 메시지를 받아 _repaintEdited 로 말풍선을 새 글로 다시 그리고 시간 옆에 '수정됨'(js/translate.js renderMsg).
// - 앱은 메시지를 직접 고칠 수 없다(firestore.rules) — 그래서 서버를 거친다.
const MSG_EDIT_WINDOW_MS=60*60*1000;   // 서버 MSG_EDIT_WINDOW_SEC 와 같게
const MSG_EDIT_MAX_TIMES=10;           // 서버 MSG_EDIT_MAX_TIMES 와 같게
let _msgEditing=null;                  // 고치는 중인 메시지 {room, id, w, d, before}
let _msgEditSaving=false;
function _msgEditedLabel(){return _L('수정됨','Edited');}

// 메뉴에 '수정'을 보여 줄지: 내가 보낸 글 메시지이고 1시간 안 (사진·파일·스티커·자동 메시지는 안 됨)
function _canEditMsg(d,w){
  if(!d||!w||!currentUser||!currentRoomId||!d._id||d.deleted||d.type==='system'||d.auto)return false;
  if(d.uid!==currentUser.uid)return false;
  if(d.imageUrl||d.fileUrl||d.sticker||typeof d.text!=='string'||!d.text.trim())return false;
  if(!usesSendTranslate(currentRoomId))return false;   // AI 테스터 방은 안 됨
  if((Number(d.editCount)||0)>=MSG_EDIT_MAX_TIMES)return false;
  const ts=Number(w.dataset.ts)||0;
  return !ts||Date.now()-ts<MSG_EDIT_WINDOW_MS;
}
function _msgEditMenuItem(d,w){
  return {icon:'edit',label:_L('메시지 수정','Edit message'),fn:function(){startMsgEdit(d,w);}};
}

function startMsgEdit(d,w){
  const input=document.getElementById('msg-input');if(!input||!d)return;
  if(typeof voiceStopAll==='function')voiceStopAll();   // 음성 자동 보내기가 고치는 글을 보내지 않게
  const before=_msgEditing?_msgEditing.before:input.value;   // 쓰던 글은 수정을 마치면 되돌려 놓는다
  if(_msgEditing&&_msgEditing.w)_msgEditing.w.classList.remove('msg-editing');
  _msgEditing={room:currentRoomId,id:d._id,w:w,d:d,before:before};
  input.value=d.text;autoResize(input);updateCharCounter(input);
  _msgEditBar(true);
  if(w)w.classList.add('msg-editing');
  input.focus();
  try{input.setSelectionRange(input.value.length,input.value.length);}catch(e){}
}

// 수정을 그만둔다 — 입력창은 수정 전에 쓰던 글로 되돌린다
function cancelMsgEdit(){
  if(!_msgEditing)return;
  const e=_msgEditing;_msgEditing=null;
  const input=document.getElementById('msg-input');
  if(input){input.value=e.before||'';autoResize(input);updateCharCounter(input);}
  if(e.w)e.w.classList.remove('msg-editing');
  _msgEditBar(false);
}

function _msgEditBar(on){
  let bar=document.getElementById('msg-edit-bar');
  if(!on){if(bar)bar.remove();return;}
  if(bar)return;
  const area=document.querySelector('.chat-input-area');if(!area)return;
  bar=document.createElement('div');bar.id='msg-edit-bar';bar.className='msg-edit-bar';
  const ic=document.createElement('span');ic.className='ms';ic.textContent='edit';
  const tx=document.createElement('span');tx.className='msg-edit-bar-text';tx.textContent=_L('메시지 수정 중','Editing message');
  const x=document.createElement('button');x.type='button';x.className='msg-edit-bar-x';
  x.setAttribute('aria-label',_L('수정 취소','Cancel editing'));x.onclick=cancelMsgEdit;
  const xi=document.createElement('span');xi.className='ms';xi.textContent='close';x.appendChild(xi);
  bar.appendChild(ic);bar.appendChild(tx);bar.appendChild(x);
  area.parentNode.insertBefore(bar,area);
}

// 보내기 버튼(수정 중일 때) → 서버에 저장
async function saveMsgEdit(){
  const e=_msgEditing;if(!e||_msgEditSaving||!currentUser)return;
  const input=document.getElementById('msg-input');
  const text=String(input&&input.value||'').trim();
  if(e.room!==currentRoomId){cancelMsgEdit();return;}
  if(!text)return;   // 글을 다 지우려면 '메시지 삭제'를 쓴다
  if(text.length>MAX_CHARS_PER_MSG){showToast(_L('메시지는 500자 이하로 입력해주세요','Messages must be 500 characters or fewer'));return;}
  if(text===String(e.d.text||'').trim()){cancelMsgEdit();return;}   // 바뀐 것이 없다
  _msgEditSaving=true;
  showToast(_L('수정하는 중…','Saving…'));   // 서버가 잠들어 있으면 깨어나는 데 시간이 걸린다
  const fail=_L('수정하지 못했어요. 잠시 후 다시 해 주세요','Couldn\'t edit. Please try again later.');
  try{
    const idToken=await currentUser.getIdToken();
    const res=await fetch(SERVER_URL+'/api/messages/edit',{method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+idToken},
      body:JSON.stringify({room:e.room,msg:e.id,text:text,src:detectLang(text)||''})});
    let j=null;try{j=await res.json();}catch(_){}
    if(res.ok){
      if(_msgEditing===e)cancelMsgEdit();
      const tr=j&&j.translate;
      if(tr&&tr.error)showToast(_L('수정했지만 번역하지 못했어요. 상대에게는 원문으로 보여요','Edited, but it couldn\'t be translated. Others will see the original text.'));
      else if(tr&&tr.untranslated)_afterSendTranslate(tr);   // 한도 부족 등 — 보낼 때와 같은 안내
      else showToast(_L('메시지를 수정했어요','Message edited'));
      return;
    }
    const code=(j&&j.detail&&j.detail.code)||'';
    if(code==='TOO_OLD')showToast(_L('보낸 지 1시간이 지난 메시지는 수정할 수 없어요','Messages can only be edited within 1 hour of sending'));
    else if(code==='TOO_MANY_EDITS'||code==='NOT_TEXT'||code==='NOT_SENDER')showToast(_L('이 메시지는 더 수정할 수 없어요','This message can\'t be edited any more'));
    else if(code==='DELETED'||code==='NOT_FOUND')showToast(_msgDeletedLabel());
    else{showToast(fail);return;}   // 잠깐의 오류 — 수정 상태를 두어 다시 보낼 수 있게
    if(_msgEditing===e)cancelMsgEdit();
  }catch(err){
    showToast(fail);
  }finally{
    _msgEditSaving=false;
  }
}

// 고친 메시지 다시 그리기: 같은 자리에 새 글로 말풍선을 새로 만든다(메뉴·번역·링크 카드·'수정됨'까지 처음 그릴 때와 같게).
// renderMsg 는 맨 아래에 붙이므로 그린 뒤 원래 자리로 옮긴다. 맨 마지막 내 메시지·앞 대화(번역 맥락) 기록은 그대로 둔다.
function _repaintEdited(old,md){
  if(!old||!old.parentNode)return;
  const container=old.parentNode;
  const keepLast=lastMyMsgWrap,keepCtx=_recentCtx.slice(),lastBefore=container.lastElementChild;
  renderMsg(md);
  _recentCtx=keepCtx;
  const nw=container.lastElementChild;
  if(!nw||nw===lastBefore||!nw.classList.contains('msg-wrap')){lastMyMsgWrap=keepLast;return;}
  old.replaceWith(nw);
  lastMyMsgWrap=keepLast===old?nw:keepLast;
  if(_msgEditing&&_msgEditing.w===old){_msgEditing.w=nw;_msgEditing.d=md;nw.classList.add('msg-editing');}
}
