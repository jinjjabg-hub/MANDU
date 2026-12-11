// ── 말하면 바로 보내기 (대화방 음성 자동 보내기) ──
// 왜: 음성 입력 → 보내기 버튼 → 다시 마이크… 를 매번 누르는 게 귀찮았다. 만두 클래스처럼
//     말을 하다 멈추면 그 문장을 바로 보내고, 이어서 자동으로 다시 듣는다. 상대도 똑같이 하면 손을 안 대고 대화가 이어진다.
// 어떻게: 폰 음성 인식(문장 1개씩, continuous=false)이 말이 끊겨 끝나면 → sendMessage()(보낼 때 번역 그대로) → 0.15초 뒤 다시 듣기.
//   - 🎤 를 다시 누르거나, 대화방이 바뀌거나, 앱이 화면에서 사라지거나, 말 없이 4번(약 20~30초) 지나면 멈춘다.
//   - 듣는 동안 입력창 위 띠에 [자동 보내기] 스위치 — 끄면 예전처럼 입력창에만 넣고 보내기는 직접(js/chat-tools.js toggleVoiceInput).
//     설정은 이 기기에 저장(mandu_voice_auto, 기본 켜짐).
// 기록: 시작·보낸 문장 수·오류만 모아서 서버 /api/funnel/event(talk_chat_*)로 → 운영자 화면 '마주보기 통역' 표. 말한 내용은 안 보낸다.
const VOICE_AUTO_SILENT_MAX=4;   // 아무 말 없이 이만큼 연속으로 끝나면 멈춘다
const _va={on:false,rec:null,room:null,silent:0,queue:Promise.resolve(),stat:{}};

function voiceAutoEnabled(){try{return localStorage.getItem('mandu_voice_auto')!=='0';}catch(e){return true;}}
function _voiceAutoSetEnabled(on){try{localStorage.setItem('mandu_voice_auto',on?'1':'0');}catch(e){}}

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
// auto: true = 자동 보내기 중, false = 예전 방식(입력창에만 넣기) 듣는 중
function voiceBarShow(auto){
  let bar=document.getElementById('voice-auto-bar');
  if(!bar){
    const area=document.querySelector('#chat-screen .chat-input-area')||document.querySelector('.chat-input-area');
    if(!area||!area.parentNode)return;
    bar=document.createElement('div');bar.id='voice-auto-bar';bar.className='voice-auto-bar';
    area.parentNode.insertBefore(bar,area);
  }
  bar.innerHTML='<span class="vab-dot"></span><span class="vab-t"></span>'+
    '<button class="vab-sw'+(auto?' on':'')+'" onclick="voiceAutoSwitch()"><span class="ms">'+(auto?'toggle_on':'toggle_off')+'</span><span class="vab-sw-t"></span></button>'+
    '<button class="vab-stop" onclick="voiceStopAll()"></button>';
  bar.querySelector('.vab-t').textContent=auto?_L('듣는 중 · 말을 멈추면 바로 보내요','Listening · sends when you pause'):_L('듣는 중 · 보내기를 눌러 보내요','Listening · tap send to send');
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
function toggleVoiceAuto(){if(_va.on)voiceAutoStop();else voiceAutoStart();}
function voiceAutoStart(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){showToast(t('voice_input_unsupported'));return;}
  if(!currentRoomId||!currentUser)return;
  _va.on=true;_va.room=currentRoomId;_va.silent=0;
  _vaCount('talk_chat_start');
  const mic=document.getElementById('mic-btn');if(mic)mic.classList.add('listening');
  voiceBarShow(true);
  _vaListenOnce();
}
function voiceAutoStop(){
  if(!_va.on)return;
  _va.on=false;
  const r=_va.rec;_va.rec=null;
  if(r){try{r.abort();}catch(e){}}
  const mic=document.getElementById('mic-btn');if(mic)mic.classList.remove('listening');
  const input=document.getElementById('msg-input');if(input&&input.dataset.vaLive==='1'){input.value='';input.dataset.vaLive='';autoResize(input);}
  voiceBarHide();
  _vaFlush();
}

// 한 문장 듣기 — 끝나면(말이 끊기면) 보내고 다시 듣는다
function _vaListenOnce(){
  if(!_va.on)return;
  const scr=document.getElementById('chat-screen');
  if(currentRoomId!==_va.room||document.visibilityState==='hidden'||(scr&&scr.style.display==='none')){voiceAutoStop();return;}
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  const input=document.getElementById('msg-input');
  const r=new SR();
  r.lang=_voiceLang();r.interimResults=true;r.continuous=false;r.maxAlternatives=1;
  let text='',err=null;
  r.onresult=function(e){
    text=_voiceMerge(e.results);
    if(input&&_va.on){input.value=text;input.dataset.vaLive='1';autoResize(input);}   // 말하는 동안 입력창에 보여 준다
  };
  r.onerror=function(e){err=e.error;};
  r.onend=function(){
    if(_va.rec!==r)return;   // 이미 멈췄거나 새로 시작함
    _va.rec=null;
    if(input&&input.dataset.vaLive==='1'){input.value='';input.dataset.vaLive='';autoResize(input);}
    if(!_va.on)return;
    text=(text||'').trim();
    if(text){
      _va.silent=0;
      _vaSend(text);
    }else if(err==='not-allowed'||err==='service-not-allowed'||err==='audio-capture'){
      _vaCount('talk_chat_err');voiceAutoStop();
      showToast(_L('마이크를 쓸 수 없어요. 휴대폰 설정에서 마이크를 허용해 주세요','Can\'t use the microphone. Allow it in your phone settings.'));return;
    }else if(err==='network'||err==='language-not-supported'){
      _vaCount('talk_chat_err');voiceAutoStop();showToast(t('voice_input_error'));return;
    }else if(++_va.silent>=VOICE_AUTO_SILENT_MAX){
      voiceAutoStop();showToast(_L('말이 없어서 듣기를 멈췄어요','Stopped listening (no speech)'));return;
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
      _vaCount('talk_chat_sent');
      return done;
    }).catch(function(e){console.warn('자동 보내기 실패:',e);_vaCount('talk_chat_err');});
  });
}

whenAllLoaded(function(){   // 모든 js/ 파일을 불러온 뒤 등록 (CLAUDE.md "불러오는 순서")
  // 앱이 화면에서 사라지면(다른 앱·화면 끔) 듣기를 멈춘다 — 주머니 속에서 엉뚱한 소리가 보내지지 않게
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden'){voiceStopAll();_vaFlush();}});
});
