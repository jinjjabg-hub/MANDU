// ── 말하면 바로 보내기 (대화방 음성 자동 보내기) + 차례대로 듣기 ──
// 왜: 음성 입력 → 보내기 버튼 → 다시 마이크… 를 매번 누르는 게 귀찮았다. 만두 클래스처럼
//     말을 하다 멈추면 그 문장을 바로 보낸다.
// 차례대로 듣기: 처음엔 두 폰이 계속 듣게 했더니, 마주 앉으면 내 말이 상대 폰에도 들려 '상대 메시지'로 보내졌다.
//   그래서 한 번에 한 폰만 듣는다 — 내가 말해 보내지면 내 마이크는 꺼지고(상대 차례),
//   상대 메시지가 오면 내 마이크가 자동으로 켜진다(내 차례). 구글 번역 대화 모드·통역기와 같은 방식.
// 흐름: 🎤 한 번 → 내 차례(듣기) → 문장 보냄 → 상대 차례(마이크 꺼짐) → 상대 메시지 도착(js/chat.js → voiceAutoOnOthers) → 내 차례 …
//   - 상대 차례에 🎤 를 누르면 바로 내 차례(연달아 말하기). 내 차례에 🎤 를 누르거나 [멈춤]이면 완전히 끔.
//   - 내 차례에 말 없이 4번(약 20~30초) → 상대 차례로. 5분 동안 아무 일 없으면 · 대화방을 나가면 · 앱이 숨으면 완전히 끔.
//   - 듣는 동안 입력창 위 띠에 [자동 보내기] 스위치 — 끄면 예전처럼 입력창에만 넣고 보내기는 직접(js/chat-tools.js toggleVoiceInput).
//     설정은 이 기기에 저장(mandu_voice_auto, 기본 켜짐).
// 기록: 시작·보낸 문장 수·오류만 모아서 서버 /api/funnel/event(talk_chat_*)로 → 운영자 화면 '마주보기 통역' 표. 말한 내용은 안 보낸다.
const VOICE_AUTO_SILENT_MAX=4;   // 아무 말 없이 이만큼 연속으로 끝나면 멈춘다
const VOICE_AUTO_IDLE_MS=5*60*1000;   // 이만큼 아무 일(말·메시지)이 없으면 완전히 끈다
const VOICE_AUTO_TURN_DELAY=700;      // 상대 메시지가 오고 이만큼 뒤에 듣기 시작(알림음이 잡히지 않게)
// on: 켜져 있음(내 차례든 상대 차례든) · listening: 지금 내 차례(마이크 켜짐)
// myTs: 내 마지막 메시지가 서버에 저장된 시각(ms) — 두 폰이 같은 말을 동시에 보냈을 때 누가 들을지 가리는 데 쓴다
const _va={on:false,listening:false,rec:null,room:null,silent:0,idle:null,myTs:0,queue:Promise.resolve(),stat:{}};

function voiceAutoEnabled(){try{return localStorage.getItem('mandu_voice_auto')!=='0';}catch(e){return true;}}
function _voiceAutoSetEnabled(on){try{localStorage.setItem('mandu_voice_auto',on?'1':'0');}catch(e){}}
// 지금 켜져 있는지(내 차례든 상대 차례든) — js/notif-sound.js 알림음이 이때는 목소리 대신 기본음을 쓴다(마이크에 잡히지 않게)
function voiceAutoIsOn(){return !!_va.on;}

// 안드로이드 크롬은 조각마다 '지금까지 말한 전체'를 다시 주기도 한다 → 앞 내용을 포함하면 바꿔 끼우고, 새 내용만 뒤에 붙인다
function _voiceMerge(results){
  let transcript='';
  for(let i=0;i<results.length;i++){
    const part=(results[i][0].transcript||'').trim();
    if(!part)continue;
    if(!transcript||part.indexOf(transcript)===0)transcript=part;
    else if(transcript.slice(-part.length)!==part)transcript+=' '+part;
  }
  return transcript;
}

// ── 듣는 동안 입력창 위에 보이는 띠 ──
// mode: 'listen' = 내 차례(자동 보내기) · 'wait' = 상대 차례(마이크 꺼짐) · 'manual' = 예전 방식(입력창에만 넣기) 듣는 중
function voiceBarShow(mode){
  let bar=document.getElementById('voice-auto-bar');
  if(!bar){
    const area=document.querySelector('#chat-screen .chat-input-area')||document.querySelector('.chat-input-area');
    if(!area||!area.parentNode)return;
    bar=document.createElement('div');bar.id='voice-auto-bar';bar.className='voice-auto-bar';
    area.parentNode.insertBefore(bar,area);
  }
  const auto=mode!=='manual';
  bar.classList.toggle('wait',mode==='wait');
  bar.innerHTML='<span class="vab-dot"></span><span class="vab-t"></span>'+
    '<button class="vab-sw'+(auto?' on':'')+'" onclick="voiceAutoSwitch()"><span class="ms">'+(auto?'toggle_on':'toggle_off')+'</span><span class="vab-sw-t"></span></button>'+
    '<button class="vab-stop" onclick="voiceStopAll()"></button>';
  bar.querySelector('.vab-t').textContent=mode==='listen'?_L('내 차례 · 말을 멈추면 바로 보내요','Your turn · sends when you pause')
    :mode==='wait'?_L('상대 차례 · 답이 오면 마이크가 켜져요','Their turn · mic turns on when they reply')
    :_L('듣는 중 · 보내기를 눌러 보내요','Listening · tap send to send');
  bar.querySelector('.vab-sw-t').textContent=_L('자동 보내기','Auto-send');
  bar.querySelector('.vab-stop').textContent=_L('멈춤','Stop');
  bar.style.display='flex';
}
function voiceBarHide(){const bar=document.getElementById('voice-auto-bar');if(bar)bar.style.display='none';}

// 띠의 [자동 보내기] 스위치: 듣던 것을 멈추고 반대 방식으로 바로 다시 듣는다
function voiceAutoSwitch(){
  const next=!voiceAutoEnabled();
  _voiceAutoSetEnabled(next);
  voiceStopAll();
  showToast(next?_L('자동 보내기를 켰어요. 말을 멈추면 바로 보내요','Auto-send on. Messages send when you pause.')
               :_L('자동 보내기를 껐어요. 말한 내용은 입력창에 들어가요','Auto-send off. Your words go into the message box.'));
  setTimeout(function(){if(currentRoomId)toggleVoiceInput();},250);
}
// 자동 보내기·예전 음성 입력 둘 다 멈춤
function voiceStopAll(){
  voiceAutoStop();
  if(typeof _voiceRecognition!=='undefined'&&_voiceRecognition&&_isListening){try{_voiceRecognition.stop();}catch(e){}}
  voiceBarHide();
}

// ── 사용 기록 (모아서 보낸다) ──
function _vaCount(ev){_va.stat[ev]=(_va.stat[ev]||0)+1;}
function _vaFlush(){
  const st=_va.stat;_va.stat={};
  if(!currentUser||!Object.keys(st).length)return;
  currentUser.getIdToken().then(function(tok){
    Object.keys(st).forEach(function(ev){
      fetch(SERVER_URL+'/api/funnel/event',{method:'POST',keepalive:true,
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+tok},body:JSON.stringify({ev:ev,n:Math.min(st[ev],50)})}).catch(function(){});
    });
  }).catch(function(){});
}

// ── 켜기·끄기 ──
// 🎤: 꺼져 있으면 켬(내 차례) · 상대 차례면 바로 내 차례 · 내 차례면 완전히 끔
function toggleVoiceAuto(){
  if(!_va.on)voiceAutoStart();
  else if(_va.listening)voiceAutoStop();
  else _vaListenTurn();
}
function voiceAutoStart(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){showToast(t('voice_input_unsupported'));return;}
  if(!currentRoomId||!currentUser)return;
  _va.on=true;_va.room=currentRoomId;
  _vaCount('talk_chat_start');
  _vaListenTurn();
}
function voiceAutoStop(){
  if(!_va.on)return;
  _va.on=false;
  _vaMicOff();
  clearTimeout(_va.idle);
  voiceBarHide();
  _vaFlush();
}
// 5분 동안 아무 일이 없으면 완전히 끈다 (켜 둔 걸 잊어도 나중에 마이크가 갑자기 켜지지 않게)
function _vaTouch(){
  clearTimeout(_va.idle);
  _va.idle=setTimeout(function(){if(_va.on){voiceAutoStop();showToast(_L('말이 없어서 듣기를 멈췄어요','Stopped listening (no speech)'));}},VOICE_AUTO_IDLE_MS);
}
function _vaMicOff(){
  _va.listening=false;
  const r=_va.rec;_va.rec=null;
  if(r){try{r.abort();}catch(e){}}
  const mic=document.getElementById('mic-btn');if(mic)mic.classList.remove('listening');
  const input=document.getElementById('msg-input');if(input&&input.dataset.vaLive==='1'){input.value='';input.dataset.vaLive='';autoResize(input);}
}
// 내 차례: 마이크 켜고 듣기
function _vaListenTurn(){
  if(!_va.on)return;
  _va.listening=true;_va.silent=0;_vaTouch();
  const mic=document.getElementById('mic-btn');if(mic)mic.classList.add('listening');
  voiceBarShow('listen');
  _vaListenOnce();
}
// 상대 차례: 마이크 끄고 상대 메시지를 기다림 (마주 앉았을 때 내 폰이 상대 말을 주워 담지 않게)
function _vaWaitTurn(){
  if(!_va.on)return;
  _vaMicOff();
  voiceBarShow('wait');
}
// 내 메시지가 서버에 저장되면(js/chat.js) 그 시각을 기억
function voiceAutoMine(ms){if(ms>_va.myTs)_va.myTs=ms;}
// 상대 메시지가 오면(js/chat.js 메시지 받는 곳) — 상대 차례였으면 내 차례로. ms = 그 메시지가 서버에 저장된 시각
// 두 사람이 동시에 🎤 를 켜 둬서 같은 말이 두 폰에서 거의 동시에 보내졌다면(메아리), 내 마지막 메시지보다 '늦게' 저장된
// 상대 메시지일 때만 내 차례로 넘어간다 → 두 폰 중 한 폰만 듣게 되어 메아리가 이어지지 않는다
function voiceAutoOnOthers(ms){
  if(!_va.on||_va.listening||currentRoomId!==_va.room)return;
  _vaTouch();
  setTimeout(function(){
    if(!_va.on||_va.listening||currentRoomId!==_va.room||document.visibilityState==='hidden')return;
    if(ms&&_va.myTs&&ms<=_va.myTs)return;   // 내 메시지보다 먼저 저장된 상대 메시지 = 동시에 보내진 것 → 상대가 듣는다
    _vaListenTurn();
  },VOICE_AUTO_TURN_DELAY);   // 그사이 내 메시지 저장 시각도 들어온다
}

// 한 문장 듣기 — 끝나면(말이 끊기면) 보내고 다시 듣는다
function _vaListenOnce(){
  if(!_va.on||!_va.listening)return;
  const scr=document.getElementById('chat-screen');
  if(currentRoomId!==_va.room||document.visibilityState==='hidden'||(scr&&scr.style.display==='none')){voiceAutoStop();return;}
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  const input=document.getElementById('msg-input');
  const r=new SR();
  r.lang=_voiceLang();r.interimResults=true;r.continuous=false;r.maxAlternatives=1;
  let text='',err=null;
  r.onresult=function(e){
    text=_voiceMerge(e.results);
    if(input&&_va.listening){input.value=text;input.dataset.vaLive='1';autoResize(input);}   // 말하는 동안 입력창에 보여 준다
  };
  r.onerror=function(e){err=e.error;};
  r.onend=function(){
    if(_va.rec!==r)return;   // 이미 멈췄거나 새로 시작함
    _va.rec=null;
    if(input&&input.dataset.vaLive==='1'){input.value='';input.dataset.vaLive='';autoResize(input);}
    if(!_va.on||!_va.listening)return;
    text=(text||'').trim();
    if(text){
      _vaSend(text);
      _vaWaitTurn();   // 보냈으면 상대 차례 — 상대 메시지가 오면 다시 켜진다
      return;
    }else if(err==='not-allowed'||err==='service-not-allowed'||err==='audio-capture'){
      _vaCount('talk_chat_err');voiceAutoStop();
      showToast(_L('마이크를 쓸 수 없어요. 휴대폰 설정에서 마이크를 허용해 주세요','Can\'t use the microphone. Allow it in your phone settings.'));return;
    }else if(err==='network'||err==='language-not-supported'){
      _vaCount('talk_chat_err');voiceAutoStop();showToast(t('voice_input_error'));return;
    }else if(++_va.silent>=VOICE_AUTO_SILENT_MAX){
      _vaWaitTurn();return;   // 내 차례에 한동안 말이 없으면 마이크를 끄고 상대를 기다린다
    }
    setTimeout(_vaListenOnce,150);
  };
  _va.rec=r;
  try{r.start();}catch(e){_va.rec=null;_vaCount('talk_chat_err');voiceAutoStop();showToast(t('voice_input_error'));}
}

// 보내기 — 순서가 섞이지 않게 하나씩. 500자가 넘으면 나눠 보낸다(메시지 1개 최대 500자)
function _vaSend(text){
  const room=_va.room;
  const parts=[];
  for(let i=0;i<text.length;i+=MAX_CHARS_PER_MSG)parts.push(text.slice(i,i+MAX_CHARS_PER_MSG));
  parts.forEach(function(p){
    _va.queue=_va.queue.then(function(){
      if(currentRoomId!==room)return;
      const input=document.getElementById('msg-input');if(!input)return;
      const typed=input.dataset.vaLive==='1'?'':input.value;   // 그사이 직접 쓴 글은 지키고 음성 문장만 보낸다
      input.dataset.vaLive='';input.value=p;
      const done=sendMessage();
      input.value=typed;autoResize(input);
      _vaCount('talk_chat_sent');_vaTouch();
      // 저장을 기다리지 않는다 — 인터넷이 끊겨 있으면 다음 문장들이 여기서 멈춰 있다가 앱을 닫을 때 사라졌다. 순서는 Firestore 가 지킨다
      Promise.resolve(done).then(function(ok){if(ok===false)_vaCount('talk_chat_err');});
    }).catch(function(e){console.warn('자동 보내기 실패:',e);_vaCount('talk_chat_err');});
  });
}

whenAllLoaded(function(){   // 모든 js/ 파일을 불러온 뒤 등록 (CLAUDE.md "불러오는 순서")
  // 앱이 화면에서 사라지면(다른 앱·화면 끔) 듣기를 멈춘다 — 주머니 속에서 엉뚱한 소리가 보내지지 않게
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden'){voiceStopAll();_vaFlush();}});
});
