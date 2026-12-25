// MANDU — 1:1 대화 보관 기간 (서버 /api/rooms/keep, mandu-server: server/room_keep.py)
// index.html에서 불러오는 순서가 중요하다(CLAUDE.md 참고). 이 파일은 함수만 정의하고, 불러오는 순간 실행하는 코드는 없다.
// ══════════════════════════════════════════════════════
//  - 대화방 메뉴(⋮) > '대화 보관 기간': 30일·1년·계속 보관(기본). 1:1 회원 대화방에서만 보인다(단체방·손님방은 계속 보관/따로 정리).
//  - 줄이는 것은 상대가 동의해야 적용된다: 지워질 범위를 보여 주고 제안 → 상대가 방을 열면 같은 범위를 보고 동의·거절.
//    늘리거나 '계속 보관'으로 되돌리는 것은 두 사람 누구나 바로. 적용 뒤 하루는 지우지 않는다.
//  - 방 문서의 keep·keepAsk 는 서버만 적는다(firestore.rules keepSame). 지우는 것도 서버만 한다.
//  - 서버 스위치(ROOM_KEEP_ON)가 켜져 있을 때만 메뉴가 보인다: /api/ping 의 roomKeep → window._roomKeepOn (js/app-start.js)
// ══════════════════════════════════════════════════════
const ROOM_KEEP_CHOICES=[30,365,0];   // 서버 ROOM_KEEP_DAYS 와 같게 (0 = 계속 보관)
const _keepAskShown={};               // 이번에 앱을 연 동안 이미 보여 준 제안

function _keepName(days){return days===365?_L('1년 보관','Keep for 1 year'):days===30?_L('30일 보관','Keep for 30 days'):_L('계속 보관','Keep forever');}
function _keepUsable(roomId,d){
  return window._roomKeepOn===true&&!!currentUser&&!currentUser.isAnonymous&&!!d&&d.type==='direct'&&(d.members||[]).length===2
    &&!d.storeUid&&!d.isGuestRoom&&!/^(guest|store|tester)_/.test(roomId||'');
}
function _keepDays(d){const k=d&&d.keep;return k&&(k.days===30||k.days===365)?k.days:0;}

// 대화방 메뉴 한 줄 (js/rooms.js openChatSafetyMenu). 쓸 수 없는 방이면 null
function roomKeepMenuItem(){
  const d=_currentRoomData;if(!_keepUsable(currentRoomId,d))return null;
  const ask=d.keepAsk;
  const state=!ask?_keepName(_keepDays(d)):ask.by===currentUser.uid?_L('상대의 답을 기다리는 중','Waiting for a reply'):_L('상대의 제안 보기','See the request');
  return {icon:'auto_delete',label:_L('대화 보관 기간','Chat history')+' · '+state,fn:openRoomKeep};
}
function openRoomKeep(){
  const room=currentRoomId,d=_currentRoomData;if(!_keepUsable(room,d))return;
  const ask=d.keepAsk;
  if(ask&&ask.by!==currentUser.uid){_showKeepAsk(room,ask);return;}
  const cur=_keepDays(d);
  const items=ROOM_KEEP_CHOICES.map(function(days){
    return {icon:days===cur?'radio_button_checked':'radio_button_unchecked',label:_keepName(days),fn:function(){_pickKeep(room,days,cur);}};
  });
  if(ask)items.push({icon:'undo',label:_L('제안 취소하기','Cancel my request'),fn:function(){_keepCall(room,{action:'decline',ask:ask.id});}});
  _modSheet(_L('기간이 지난 메시지는 두 사람 모두에게서 지워져요. 기간을 줄이려면 상대가 동의해야 하고, 다시 늘리는 것은 언제든 바로 할 수 있어요.',
    'Messages older than this are deleted for both of you. Shortening it needs the other person\'s consent; you can extend it again at any time.'),items);
}
async function _pickKeep(room,days,cur){
  if(days===cur){const a=(_currentRoomData||{}).keepAsk;if(!a)return;}
  if(days===0||days===cur||(cur&&days>cur)){   // 더 오래 보관 → 바로
    const r=await _keepCall(room,{action:'set',days:days});
    if(r)showToast(_L('저장했어요','Saved'));
    return;
  }
  const p=await _keepCall(room,{action:'preview',days:days});
  if(!p||room!==currentRoomId)return;
  _modSheet(_keepName(days)+'\n'+_keepRange(p),[{icon:'send',label:_L('상대에게 제안하기','Ask the other person'),fn:async function(){
    const r=await _keepCall(room,{action:'set',days:days});
    if(r&&r.state==='asked')showToast(_L('제안했어요. 상대가 동의하면 적용돼요','Request sent. It applies once the other person agrees.'));
  }},{icon:'download',label:_L('대화 내보내기','Export chat'),fn:openChatExport}]);   // 지워지기 전에 파일로 남길 수 있게 (js/chat-export.js)
}
// 지금 기준으로 지워질 메시지 수·날짜
function _keepRange(p){
  if(!p.count)return _L('지금 지워질 메시지는 없어요. 앞으로 이 기간이 지난 메시지는 사진·번역과 함께 두 사람 모두에게서 지워지고, 되돌릴 수 없어요.',
    'No messages will be deleted now. From now on, messages older than this are deleted for both of you, with photos and translations. This cannot be undone.');
  const day=function(ms){return new Date(ms).toLocaleDateString(_uiLang||undefined);};
  return _L('지금까지의 메시지 {n}개({a} ~ {b})가 사진·번역과 함께 두 사람 모두에게서 지워져요. 동의하고 하루 뒤부터 지워지고, 지워진 뒤에는 되돌릴 수 없어요.',
    '{n} existing messages ({a} – {b}) will be deleted for both of you, with photos and translations. Deletion starts one day after consent and cannot be undone.',{n:p.count,a:day(p.from),b:day(p.to)});
}
// 상대가 보낸 제안: 지워질 범위를 보고 동의·거절
async function _showKeepAsk(room,ask){
  const p=await _keepCall(room,{action:'preview',days:ask.days});
  const now=(_currentRoomData||{}).keepAsk;
  if(!p||room!==currentRoomId||!now||now.id!==ask.id)return;
  _modSheet(_L('상대가 이 대화의 보관 기간을 바꾸자고 했어요: {p}','The other person asked to change this chat\'s history setting: {p}',{p:_keepName(ask.days)})+'\n'+_keepRange(p),[
    {icon:'close',label:_L('거절하기','Decline'),fn:function(){_keepCall(room,{action:'decline',ask:ask.id});}},
    {icon:'check',label:_L('동의하기','Agree'),danger:true,fn:function(){_keepCall(room,{action:'accept',ask:ask.id});}},
    {icon:'download',label:_L('대화 내보내기','Export chat'),fn:openChatExport}
  ]);
}
// 방을 열었거나 방 정보가 바뀔 때 (js/chat.js openRoom) — 답하지 않은 제안이 있으면 한 번 보여 준다. 글을 쓰는 중이면 다음에
function roomKeepOnRoom(room,d){
  const ask=d&&d.keepAsk;
  if(!ask||!ask.id||ask.by===currentUser.uid||_keepAskShown[ask.id]||!_keepUsable(room,d))return;
  if(document.getElementById('msg-input').value.trim()||document.getElementById('mod-sheet'))return;
  _keepAskShown[ask.id]=1;
  _showKeepAsk(room,ask);
}
// 적용됐다는 안내 글 — 서버가 남긴 keepDays 로 보는 사람 언어의 문장을 만든다(번역 글자를 쓰지 않는다, js/translate.js renderMsg)
function keepNoteText(days){
  return days?_L('대화 보관 기간이 바뀌었어요: {p}. 기간이 지난 메시지는 하루 뒤부터 지워져요','Chat history setting changed: {p}. Older messages are deleted starting in one day',{p:_keepName(days)})
    :_L('이 대화는 계속 보관해요','This chat is now kept forever');
}
async function _keepCall(room,body){
  try{
    const idToken=await currentUser.getIdToken();
    const res=await fetch(SERVER_URL+'/api/rooms/keep',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+idToken},body:JSON.stringify(Object.assign({room:room},body))});
    if(res.ok)return await res.json();
  }catch(e){}
  showToast(_L('처리하지 못했어요. 잠시 후 다시 시도해주세요','Something went wrong. Please try again later.'));
  return null;
}
