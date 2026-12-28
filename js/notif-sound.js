// MANDU — 알림음: 소리 종류, 재생(직접 만든 소리·sounds/ 의 mp3), 고르기(기본·방마다)
// js/chat.js에서 나눔(감사 CQ-01). 파일 순서가 중요하다: index.html이 불러오는 순서대로 실행된다(CLAUDE.md 참고).
// ── 알림음 ──
// 기본음(만두·딩·차임…)은 Web Audio API로 직접 만들고, '만두 차임'과 목소리 5종은 sounds/ 폴더의 mp3를 재생한다.
// 브라우저 자동재생 정책: 사용자 터치 없이 만든 AudioContext는 'suspended' 상태라 소리가 안 남.
// (이전엔 매번 새 AudioContext를 만들어서 메시지 수신 시 무음 + 6개 넘으면 생성 자체가 실패)
// → 하나만 만들어 두고 첫 터치/클릭 때 깨워(unlock) 둔 뒤 재사용한다.
let _audioCtx=null;
function _getAudioCtx(){
  if(!_audioCtx){
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)return null;
    try{_audioCtx=new AC();}catch(e){return null;}
  }
  return _audioCtx;
}
function _unlockAudio(){
  const ctx=_getAudioCtx();if(!ctx)return;
  if(ctx.state==='suspended')ctx.resume().catch(function(){});
  // iOS Safari는 제스처 안에서 실제로 무언가를 재생해야 잠금이 풀림 → 무음 버퍼 1회 재생
  try{const b=ctx.createBuffer(1,1,22050);const src=ctx.createBufferSource();src.buffer=b;src.connect(ctx.destination);src.start(0);}catch(e){}
  if(ctx.state==='running'){
    ['touchstart','touchend','click','keydown'].forEach(function(ev){document.removeEventListener(ev,_unlockAudio,true);});
  }
  _preloadUsedSounds();   // 쓰고 있는 mp3 알림음을 미리 받아 둔다(첫 알림이 늦지 않게)
}
['touchstart','touchend','click','keydown'].forEach(function(ev){document.addEventListener(ev,_unlockAudio,true);});
// ── 알림음 종류 ──
// 각 음: f=주파수, t=시작(초), d=길이, to=끝 주파수(미끄러지는 소리), w=파형, v=볼륨
// file=sounds/의 mp3(처음 울릴 때 한 번 받아 둔다), voice=사람 목소리
//   목소리는 '말하면 바로 보내기'(js/voice-auto.js)를 쓰는 동안엔 울리지 않고 기본음으로 바꾼다 — 내 마이크에 잡혀 메시지로 보내질 수 있어서
//   음원을 바꿀 때는 새 이름으로 넣고 아래 file도 바꾼다(같은 이름이면 휴대폰이 예전 소리를 계속 쓸 수 있다)
const NOTIF_SOUNDS={
  mandu:{ko:'만두 (기본)',en:'Mandu (default)',notes:[{f:880,t:0,d:0.18},{f:1320,t:0.09,d:0.18}]},
  mandu_chime:{ko:'만두 차임',en:'Mandu chime',notes:[],file:'/sounds/mandu_01_chime.mp3'},
  voice_bright:{ko:'밝은 여자 목소리',en:'Bright woman\'s voice',notes:[],file:'/sounds/01_woman_bright.mp3',voice:true},
  voice_lively:{ko:'활기찬 목소리',en:'Lively voice',notes:[],file:'/sounds/02_lively.mp3',voice:true},
  voice_baby:{ko:'귀여운 아기 목소리',en:'Cute baby voice',notes:[],file:'/sounds/03_baby_cute.mp3',voice:true},
  voice_calm:{ko:'차분한 여자 목소리',en:'Calm woman\'s voice',notes:[],file:'/sounds/04_woman_calm.mp3',voice:true},
  voice_man:{ko:'친근한 남자 목소리',en:'Friendly man\'s voice',notes:[],file:'/sounds/05_man_friendly.mp3',voice:true},
  ding:{ko:'딩',en:'Ding',notes:[{f:1046,t:0,d:0.6,w:'triangle',v:0.22}]},
  chime:{ko:'차임',en:'Chime',notes:[{f:784,t:0,d:0.22},{f:988,t:0.11,d:0.22},{f:1175,t:0.22,d:0.35}]},
  pop:{ko:'뽁',en:'Pop',notes:[{f:600,to:180,t:0,d:0.09,v:0.28}]},
  bubble:{ko:'뽀로롱',en:'Bubble',notes:[{f:320,to:960,t:0,d:0.14},{f:480,to:1300,t:0.13,d:0.14}]},
  knock:{ko:'똑똑',en:'Knock',notes:[{f:240,t:0,d:0.07,w:'square',v:0.12},{f:240,t:0.14,d:0.07,w:'square',v:0.12}]},
  bell:{ko:'종소리',en:'Bell',notes:[{f:1568,t:0,d:0.9,v:0.12},{f:2093,t:0,d:0.6,v:0.06},{f:1175,t:0.35,d:0.9,v:0.12}]},
  vibrate:{ko:'무음 (진동만)',en:'Silent (vibrate only)',notes:[]}
};
const NOTIF_SOUND_ORDER=['mandu','mandu_chime','voice_bright','voice_lively','voice_baby','voice_calm','voice_man','ding','chime','pop','bubble','knock','bell','vibrate'];
// users/{uid}.soundPrefs = {default:'mandu', rooms:{roomId:'chime'}} — 기기를 바꿔도 유지
let mySoundPrefs={default:'mandu',rooms:{}};
try{const c=JSON.parse(localStorage.getItem('mandu_sound_prefs')||'null');if(c&&NOTIF_SOUNDS[c.default])mySoundPrefs={default:c.default,rooms:c.rooms||{}};}catch(e){}
function _soundName(id){const x=NOTIF_SOUNDS[id]||NOTIF_SOUNDS.mandu;return _L(x.ko,x.en);}
function soundForRoom(roomId){
  const r=roomId&&mySoundPrefs.rooms[roomId];
  const id=(r&&NOTIF_SOUNDS[r])?r:mySoundPrefs.default;
  return NOTIF_SOUNDS[id]?id:'mandu';
}
function _cacheSoundPrefs(){try{localStorage.setItem('mandu_sound_prefs',JSON.stringify(mySoundPrefs));}catch(e){}}
function _updateSoundSub(){
  try{
    const name=_soundName(mySoundPrefs.default);
    document.querySelectorAll('.sound-sub').forEach(function(el){el.textContent=name;});
  }catch(e){}
}
setTimeout(_updateSoundSub,0);
function _applySoundPrefsFromDoc(data){
  const sp=data&&data.soundPrefs;if(!sp)return;
  mySoundPrefs={default:NOTIF_SOUNDS[sp.default]?sp.default:'mandu',rooms:sp.rooms||{}};
  _cacheSoundPrefs();_updateSoundSub();
  if(_audioCtx)_preloadUsedSounds();   // 오디오가 이미 깨어 있으면 바로 받아 둔다(아니면 첫 터치 때 _unlockAudio가 받는다)
}
// ── mp3 알림음: 처음 울릴 때 받아서 풀어 두고(AudioBuffer) 다음부터는 바로 재생 ──
const _soundBufs={},_soundBufLoading={};
function _loadSoundFile(id){
  const snd=NOTIF_SOUNDS[id];
  if(!snd||!snd.file)return Promise.resolve(null);
  if(_soundBufs[id])return Promise.resolve(_soundBufs[id]);
  if(_soundBufLoading[id])return _soundBufLoading[id];
  const ctx=_getAudioCtx();if(!ctx)return Promise.resolve(null);
  _soundBufLoading[id]=fetch(snd.file).then(function(r){
    if(!r.ok)throw new Error('HTTP '+r.status);
    return r.arrayBuffer();
  }).then(function(ab){
    // 옛 사파리는 decodeAudioData가 Promise를 돌려주지 않아서 콜백 방식으로 쓴다
    return new Promise(function(ok,no){const p=ctx.decodeAudioData(ab,ok,no);if(p&&p.catch)p.catch(function(){});});
  }).then(function(buf){
    _soundBufs[id]=buf;delete _soundBufLoading[id];return buf;
  }).catch(function(e){
    delete _soundBufLoading[id];console.warn('알림음 파일을 불러오지 못했어요:',id,e);return null;
  });
  return _soundBufLoading[id];
}
// 지금 쓰는 알림음(기본·방별) 중 mp3인 것만 미리 받아 둔다
function _preloadUsedSounds(){
  const rooms=mySoundPrefs.rooms||{};
  [mySoundPrefs.default].concat(Object.keys(rooms).map(function(k){return rooms[k];})).forEach(function(id){
    if(NOTIF_SOUNDS[id]&&NOTIF_SOUNDS[id].file)_loadSoundFile(id);
  });
}
let _fileSrc=null;   // 지금 울리는 mp3 — 새 알림이 오면 멈추고 새로 울려서 소리가 겹치지 않게
function _playSoundFile(id){
  const snd=NOTIF_SOUNDS[id];
  const ctx=_getAudioCtx();if(!ctx)return;
  _loadSoundFile(id).then(function(buf){
    if(!buf){_beep('mandu');return;}   // 파일을 못 받으면(인터넷 끊김 등) 기본음으로
    const go=function(){
      try{
        if(_fileSrc){try{_fileSrc.stop();}catch(e){}}
        const src=ctx.createBufferSource(),gain=ctx.createGain();
        src.buffer=buf;
        gain.gain.value=snd.v||0.75;   // 음원이 기본음보다 커서 조금 줄인다
        src.connect(gain);gain.connect(ctx.destination);
        src.onended=function(){if(_fileSrc===src)_fileSrc=null;};
        src.start(0);_fileSrc=src;
      }catch(e){/* 오디오 재생 불가 환경은 조용히 무시 */}
    };
    if(ctx.state==='suspended')ctx.resume().then(go).catch(function(){});
    else go();
  });
}
function _beep(id){
  const snd=NOTIF_SOUNDS[id]||NOTIF_SOUNDS.mandu;
  if(snd.file){_playSoundFile(id);return;}
  if(!snd.notes.length)return;
  const ctx=_getAudioCtx();if(!ctx)return;
  const play=function(){
    try{
      const now=ctx.currentTime+0.01;
      snd.notes.forEach(function(n){
        const osc=ctx.createOscillator(),gain=ctx.createGain();
        const st=now+n.t,v=n.v||0.18;
        osc.type=n.w||'sine';
        osc.frequency.setValueAtTime(n.f,st);
        if(n.to)osc.frequency.exponentialRampToValueAtTime(n.to,st+n.d);
        gain.gain.setValueAtTime(0,st);
        gain.gain.linearRampToValueAtTime(v,st+0.01);
        gain.gain.exponentialRampToValueAtTime(0.001,st+n.d);
        osc.connect(gain);gain.connect(ctx.destination);
        osc.start(st);osc.stop(st+n.d+0.02);
      });
    }catch(e){/* 오디오 재생 불가 환경은 조용히 무시 */}
  };
  if(ctx.state==='suspended')ctx.resume().then(play).catch(function(){});
  else play();
}
function _vibrate(){if(navigator.vibrate){try{navigator.vibrate([120,60,120]);}catch(e){}}}
let _lastSoundAt=0;
function playNotificationSound(roomId){
  // 짧은 시간에 여러 번 불려도(메시지 여러 개 동시 도착 등) 한 번만
  const t0=Date.now();if(t0-_lastSoundAt<700)return;_lastSoundAt=t0;
  _vibrate();
  let id=soundForRoom(roomId);
  // '말하면 바로 보내기'를 쓰는 중이면 목소리 알림음이 내 마이크에 잡혀 메시지로 보내질 수 있다 → 그동안만 짧은 기본음
  if(NOTIF_SOUNDS[id].voice&&typeof voiceAutoIsOn==='function'&&voiceAutoIsOn())id='mandu';
  _beep(id);
}
// 목록에서 고르면 바로 미리 들려주고 저장
function _soundSheet(title,current,withDefault,onPick){
  const items=[];
  if(withDefault)items.push({icon:current?'radio_button_unchecked':'check_circle',label:_L('기본 알림음 따르기','Use default sound')+' ('+_soundName(mySoundPrefs.default)+')',fn:function(){onPick(null);}});
  NOTIF_SOUND_ORDER.forEach(function(id){
    items.push({icon:id===current?'check_circle':(id==='vibrate'?'vibration':(NOTIF_SOUNDS[id].voice?'record_voice_over':'music_note')),label:_soundName(id),fn:function(){onPick(id);}});
  });
  _modSheet(title,items);
}
function openSoundPicker(){
  _soundSheet(_L('기본 알림음','Default sound'),mySoundPrefs.default,false,function(id){
    mySoundPrefs.default=id;_cacheSoundPrefs();_updateSoundSub();
    if(id==='vibrate')_vibrate();
    _beep(id);
    showToast(_L('알림음: ','Sound: ')+_soundName(id));
    if(currentUser)db.collection('users').doc(currentUser.uid).set({soundPrefs:{default:id}},{merge:true}).catch(function(e){console.warn('알림음 저장 실패:',e);});
  });
}
function openRoomSoundPicker(){
  if(!currentRoomId)return;
  const roomId=currentRoomId;
  _soundSheet(_L('이 방 알림음','Sound for this chat'),mySoundPrefs.rooms[roomId]||null,true,function(id){
    if(id)mySoundPrefs.rooms[roomId]=id;else delete mySoundPrefs.rooms[roomId];
    _cacheSoundPrefs();
    const eff=soundForRoom(roomId);
    if(eff==='vibrate')_vibrate();
    _beep(eff);
    showToast(_L('이 방 알림음: ','Chat sound: ')+(id?_soundName(id):_L('기본','Default')));
    if(!currentUser)return;
    const FV=firebase.firestore.FieldValue;
    const ref=db.collection('users').doc(currentUser.uid);
    (id?ref.set({soundPrefs:{rooms:{[roomId]:id}}},{merge:true}):ref.update({['soundPrefs.rooms.'+roomId]:FV.delete()}))
      .catch(function(e){console.warn('알림음 저장 실패:',e);});
  });
}
