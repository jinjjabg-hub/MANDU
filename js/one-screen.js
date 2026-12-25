// ── 한 화면으로 대화 ──
// 왜: 손님과 같은 자리에 있으면 각자 폰을 들고 주고받을 필요가 없다. 그런데 대화방에는 내가 한 말이 내 언어로만 보여서,
//     가게 기기(태블릿·폰) 하나를 같이 보면 손님은 가게가 무슨 말을 했는지 알 수 없었다.
// 무엇: QR로 들어온 손님 방 위쪽 [한 화면으로 대화] → 방의 대화가 '말한 그대로 + 번역' 두 언어로 함께 나오는 큰 화면.
//     아래 단추 2개(왼쪽 손님 언어 · 오른쪽 가게 언어) 중 말할 사람 것을 누르고 말한다. 말이 끝나면
//     방에 글로 저장 → 서버가 번역을 붙임(보낼 때 번역 그대로) → 번역이 화면에 뜨면 상대 언어 마이크가 자동으로 켜진다.
//     같은 사람이 이어서 말할 때는 자기 단추를 다시 누른다. 음성이 안 되면 ⌨ 로 글자를 쓴다.
//     (번역이 뜰 때까지 마이크를 꺼 두는 이유: 바로 켜면 이어서 한 말을 상대 언어로 잘못 듣고, 상대도 읽기 전이라 답할 수 없다)
// 누가: 매장 손님 방의 주인·직원 기기에서만(oneScreenCan). 손님 폰에는 단추가 없다.
// 저장: 보통 메시지에 one:true, 손님이 한 말이면 spokenBy: 손님 uid (보낸 uid 는 가게 계정 그대로 — 보안 규칙 firestore.rules oneScreenOk).
//     그래서 손님 폰에는 '내가 한 말'로, 가게 쪽에는 '손님이 한 말'로 보인다(js/translate.js _speakerUid).
//     같은 자리에서 한 말이라 푸시·알림음은 내지 않는다: /api/notify 를 부르지 않고, 방에 oneMsgAt 을 함께 적어 다른 직원 폰의 목록 소리도 막는다.
// 끝: [끝내기]·뒤로가기 → 방에 oneEndedAt 을 적는다 → 손님 폰에 '가입하고 대화 저장' 안내가 한 번 뜬다(_oneAskSave → js/guest-exit.js).
// 글자 차감: 보통 메시지와 똑같다. 두 언어를 같이 보여 줘도 더 차감하지 않는다(번역은 상대 언어로 1번).
// 기록: 연 횟수·남긴 글 수·오류 수만 모아서 /api/funnel/event(talk_one_*)로 → 운영자 화면 '마주보기 통역' 표. 말한 내용은 안 보낸다.
const ONE_PENDING_MS=60*1000;   // 보낸 지 이만큼 지나도 번역이 안 오면 '…' 을 지운다 (js/send-translate.js 와 같게)

// 단추 글자는 화면 언어가 아니라 그 단추를 누를 사람의 언어로 — 번역 언어 25개 전부(자동 검사가 빠진 언어를 찾는다).
// [눌러서 말하기, 듣는 중, 처음 안내, 글자 입력칸] — 마주보기 통역(talk/index.html S)과 같은 문구
const ONE_T={
  ko:['눌러서 말하기','듣는 중… 말씀하세요','버튼을 누르고 말하면 상대방 언어로 번역돼요','글자로 입력'],
  en:['Tap to speak','Listening… go ahead',"Tap the button and speak — it will be translated into the other person's language",'Type here'],
  ja:['押して話す','聞いています…どうぞ','ボタンを押して話すと、相手の言語に翻訳されます','文字で入力'],
  zh:['按下说话','正在听…请说','按下按钮说话，会翻译成对方的语言','打字输入'],
  'zh-TW':['按下說話','正在聽…請說','按下按鈕說話，會翻譯成對方的語言','打字輸入'],
  es:['Toca para hablar','Escuchando… habla','Toca el botón y habla: se traducirá al idioma de la otra persona','Escribe aquí'],
  fr:['Appuyez pour parler',"J'écoute… parlez","Appuyez sur le bouton et parlez : ce sera traduit dans la langue de l'autre personne",'Écrivez ici'],
  de:['Tippen und sprechen','Ich höre zu… bitte sprechen','Tippen Sie auf den Knopf und sprechen Sie – es wird in die Sprache Ihres Gegenübers übersetzt','Hier tippen'],
  vi:['Nhấn để nói','Đang nghe… mời bạn nói','Nhấn nút và nói, câu nói sẽ được dịch sang ngôn ngữ của người kia','Nhập chữ tại đây'],
  th:['แตะเพื่อพูด','กำลังฟัง… พูดได้เลย','แตะปุ่มแล้วพูด ระบบจะแปลเป็นภาษาของอีกฝ่าย','พิมพ์ที่นี่'],
  mn:['Дарж ярина уу','Сонсож байна… ярина уу','Товчийг дараад ярихад нөгөө хүний хэл рүү орчуулагдана','Энд бичнэ үү'],
  hi:['बोलने के लिए दबाएँ','सुन रहे हैं… बोलिए','बटन दबाकर बोलें, सामने वाले की भाषा में अनुवाद होगा','यहाँ टाइप करें'],
  pt:['Toque para falar','Ouvindo… pode falar','Toque no botão e fale — será traduzido para o idioma da outra pessoa','Digite aqui'],
  ar:['اضغط للتحدث','أستمع… تفضل بالكلام','اضغط الزر وتكلم، وستتم الترجمة إلى لغة الشخص الآخر','اكتب هنا'],
  id:['Ketuk untuk bicara','Mendengarkan… silakan bicara','Ketuk tombol lalu bicara, akan diterjemahkan ke bahasa lawan bicara','Ketik di sini'],
  it:['Tocca per parlare','Ascolto… parla pure',"Tocca il pulsante e parla: verrà tradotto nella lingua dell'altra persona",'Scrivi qui'],
  da:['Tryk for at tale','Lytter… tal nu','Tryk på knappen og tal – det bliver oversat til den andens sprog','Skriv her'],
  ru:['Нажмите и говорите','Слушаю… говорите','Нажмите кнопку и говорите — перевод будет на язык собеседника','Введите текст'],
  tr:['Konuşmak için dokunun','Dinliyorum… konuşun','Düğmeye dokunup konuşun, karşı tarafın diline çevrilecek','Buraya yazın'],
  uz:['Gapirish uchun bosing','Tinglayapman… gapiring','Tugmani bosib gapiring, gapingiz suhbatdosh tiliga tarjima qilinadi','Shu yerga yozing'],
  si:['කතා කිරීමට ඔබන්න','අහගෙන ඉන්නවා… කතා කරන්න','බොත්තම ඔබා කතා කරන්න, අනෙක් පුද්ගලයාගේ භාෂාවට පරිවර්තනය වේ','මෙහි ටයිප් කරන්න'],
  ta:['பேச அழுத்தவும்','கேட்கிறேன்… பேசுங்கள்','பொத்தானை அழுத்திப் பேசுங்கள், மற்றவரின் மொழியில் மொழிபெயர்க்கப்படும்','இங்கே தட்டச்சு செய்யவும்'],
  ne:['बोल्न थिच्नुहोस्','सुन्दैछु… बोल्नुहोस्','बटन थिचेर बोल्नुहोस्, अर्को व्यक्तिको भाषामा अनुवाद हुन्छ','यहाँ टाइप गर्नुहोस्'],
  km:['ចុចដើម្បីនិយាយ','កំពុងស្តាប់… សូមនិយាយ','ចុចប៊ូតុង ហើយនិយាយ — សម្ដីរបស់អ្នកនឹងត្រូវបកប្រែទៅជាភាសារបស់ភាគីម្ខាងទៀត','វាយអក្សរនៅទីនេះ'],
  my:['နှိပ်ပြီး ပြောပါ','နားထောင်နေပါတယ်… ပြောပါ','ခလုတ်ကိုနှိပ်ပြီး ပြောပါ — တစ်ဖက်လူ၏ ဘာသာစကားသို့ ဘာသာပြန်ပေးပါမယ်','ဒီမှာ စာရိုက်ပါ']
};

// side: 지금 듣는 쪽('guest' 손님 · 'host' 가게 · '' 안 들음) · lang: 쪽마다 언어 · stop: 듣던 것을 끝내는 함수
// wait: 번역이 화면에 뜨면 이어서 들을 {id: 메시지, next: 쪽} · typing: 글자로 쓰는 쪽 · heard: 이 화면에서 마이크가 한 번이라도 됐는지
// stick: 맨 아래를 보고 있는지(새 글·키보드로 화면이 바뀌어도 맨 아래를 지킨다)
const _one={on:false,room:'',cust:'',lang:{guest:'',host:''},side:'',rec:null,stop:null,retry:null,silent:0,heard:false,wait:null,typing:'',
  sent:0,snap:null,snapRoom:'',els:{},stick:true,tick:null,stat:{},lock:null,asked:{}};

function oneScreenIsOn(){return _one.on;}
// 이 방에서 쓸 수 있는지: 매장 손님 방이고, 내가 가게 쪽(주인·직원)일 때만 — firestore.rules oneScreenOk 와 같은 기준
function oneScreenCan(data){
  const me=currentUser&&!currentUser.isAnonymous?currentUser.uid:'';
  return !!(me&&data&&data.storeUid&&data.customerUid&&data.customerUid!==me&&(data.storeUid===me||(data.staff||[]).indexOf(me)>=0));
}
// 방의 마지막 글이 한 화면 대화에서 남긴 것인지 (방 목록의 소리·미리보기 이름 — js/chat.js)
function oneScreenLast(r){return !!(r&&r.oneMsgAt)&&_tsMs(r.oneMsgAt)===_tsMs(r.lastMessageTime);}

// 방을 열 때·방 정보가 바뀔 때마다 (js/chat.js openRoom). data 없음 = 방금 열어서 아직 모름
function oneScreenOnRoom(data){
  const can=oneScreenCan(data);
  const btn=document.getElementById('one-screen-btn');if(btn)btn.style.display=can?'':'none';
  const bar=document.querySelector('.lang-bar');if(bar)bar.classList.toggle('has-one',can);
  if(!data)return;
  if(_one.on&&!can)closeOneScreen();
  else if(_one.on&&_oneSetLangs(data)){   // 대화 중에 손님이 폰에서 언어를 바꿨다
    _onePaintCtl();_onePaint();
    if(_one.side==='guest')_oneListen('guest','auto');   // 손님 차례였으면 새 언어로 다시 듣는다
  }
  _oneAskSave(data);
}

// ── 언어 ──
function _oneLangOption(lang){
  const sel=/** @type {HTMLSelectElement} */(document.getElementById('my-lang'));
  return Array.prototype.find.call(sel.options,function(o){return o.value===lang;});
}
// 가게 = 이 기기의 내 언어, 손님 = 손님 폰이 방에 적어 둔 언어. 바뀌었으면 true
function _oneSetLangs(data){
  const sel=/** @type {HTMLSelectElement} */(document.getElementById('my-lang'));
  const host=_myStoredLang()||sel.value,g=(data.memberLangs||{})[data.customerUid],guest=_oneLangOption(g)?g:'';
  const changed=host!==_one.lang.host||guest!==_one.lang.guest;
  _one.lang={guest:guest,host:host};
  return changed;
}
function _oneLangName(side){const o=_oneLangOption(_one.lang[side]);return o?o.textContent:'';}
function _oneText(side,i){return (ONE_T[_one.lang[side]]||ONE_T.en)[i];}
function _oneOther(side){return side==='guest'?'host':'guest';}

// ── 열기·닫기 ──
function openOneScreen(){
  const data=_currentRoomData;
  if(_one.on||!currentRoomId||!oneScreenCan(data))return;
  _oneSetLangs(data);
  if(!_one.lang.guest){showToast(_L('손님이 이 대화방을 한 번 열어야 쓸 수 있어요','The customer has to open this chat once first'));return;}
  if(_one.lang.guest===_one.lang.host){showToast(_L('손님과 쓰는 언어가 같아요','You and the customer use the same language'));return;}
  voiceStopAll();cancelMsgEdit();closeEmojiPicker(true);closeAttachMenu();
  document.getElementById('msg-input').blur();
  Object.assign(_one,{on:true,room:currentRoomId,cust:data.customerUid,side:'',wait:null,typing:'',sent:0,heard:false,els:{},stick:true});
  const el=_oneBuild();document.body.appendChild(el);el.focus({preventScroll:true});
  _onePaintCtl();_onePaint();
  syncMyRoomLang(_one.room,data,true);   // 서버가 이 기기 언어로 번역하게
  fetch(SERVER_URL+'/api/ping',{cache:'no-store'}).catch(function(){});   // 잠든 서버를 미리 깨운다 — 첫 번역이 늦지 않게
  history.pushState({manduScreen:'chat-screen'},'');   // 휴대폰 뒤로가기 = 이 화면만 닫기 (js/chat.js handleBack)
  _oneKeepAwake();
  _oneCount('talk_one_open');
}
function closeOneScreen(){
  if(!_one.on)return;
  _one.on=false;_one.wait=null;_oneMicOff();clearTimeout(_one.tick);
  const el=document.getElementById('one-screen');if(el)el.remove();
  _one.els={};
  if(_one.lock){_one.lock.release().catch(function(){});_one.lock=null;}
  _oneFlush();
  if(!_one.sent||!currentUser)return;
  // 손님 폰에 '가입하고 대화 저장' 안내를 띄우는 신호 (아래 _oneAskSave)
  db.collection('rooms').doc(_one.room).set({oneEndedAt:firebase.firestore.FieldValue.serverTimestamp()},{merge:true}).catch(function(){});
  if(_one.room.indexOf('guest_')===0)showToast(_L('손님 폰에 대화 저장 안내를 보냈어요','The customer will see how to save this chat'));
}
function _oneBuild(){
  const el=_gxEl('div','one-screen');el.id='one-screen';el.tabIndex=-1;
  el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label',_L('한 화면으로 대화','Talk on one screen'));
  const hd=_gxEl('div','one-hd'),end=_oneBtn('one-end','close',_L('끝내기','Finish'),closeOneScreen);
  hd.appendChild(end);hd.appendChild(_gxEl('div','one-langs'));el.appendChild(hd);
  // 대화 목록 + 말하는 동안 들리는 글
  const log=_gxEl('div','one-log'),list=_gxEl('div','one-list');list.setAttribute('aria-live','polite');
  const live=_gxEl('div','one-live');live.appendChild(_gxEl('div','one-bubble'));
  log.appendChild(_gxEl('div','one-hint'));log.appendChild(list);log.appendChild(live);el.appendChild(log);
  log.onscroll=function(){_one.stick=log.scrollHeight-log.scrollTop-log.clientHeight<140;};
  if(window.ResizeObserver)new ResizeObserver(function(){if(_one.stick)_oneToEnd();}).observe(log);   // 키보드·안내 글이 떠서 좁아져도 마지막 글이 보이게
  const note=_gxEl('div','one-note');note.setAttribute('role','status');el.appendChild(note);
  // 글자로 쓰기 (⌨)
  const form=_gxEl('form','one-type'),inp=document.createElement('input');
  inp.className='one-type-in';inp.maxLength=MAX_CHARS_PER_MSG;inp.autocomplete='off';inp.setAttribute('enterkeyhint','send');
  const send=_oneBtn('send-btn','send','',null);send.type='submit';send.setAttribute('aria-label',_L('보내기','Send'));
  form.onsubmit=function(e){e.preventDefault();_oneTypeSend();};
  form.appendChild(inp);form.appendChild(send);el.appendChild(form);
  // 말하기 단추 2개 — 말풍선과 같은 쪽(손님 왼쪽 · 가게 오른쪽)
  const ctl=_gxEl('div','one-ctl');
  ['guest','host'].forEach(function(s){
    const box=_gxEl('div','one-side '+s),mic=_oneBtn('one-mic','mic',null,function(){oneMic(s);});
    mic.appendChild(_gxEl('span','one-mic-lang'));mic.appendChild(_gxEl('span','one-mic-lbl'));
    const kbd=_oneBtn('one-kbd','keyboard','',function(){oneType(s);});kbd.setAttribute('aria-label',_L('글자로 쓰기','Type instead'));kbd.title=_L('글자로 쓰기','Type instead');
    box.appendChild(mic);box.appendChild(kbd);ctl.appendChild(box);
  });
  el.appendChild(ctl);
  return el;
}
function _oneBtn(cls,icon,label,fn){
  const b=document.createElement('button');b.type='button';b.className=cls;b.onclick=fn;
  b.appendChild(_gxEl('span','ms',icon));if(label)b.appendChild(_gxEl('span','',label));
  return b;
}
// 테이블에 놓고 쓰는 동안 화면이 꺼지지 않게 — 지원하는 기기만
function _oneKeepAwake(){
  if(!navigator.wakeLock)return;
  navigator.wakeLock.request('screen').then(function(l){if(_one.on)_one.lock=l;else l.release();}).catch(function(){});
}

// ── 그리기 ──
// 단추·제목: 각 쪽은 그 사람의 언어로
function _onePaintCtl(){
  const el=document.getElementById('one-screen');if(!el)return;
  el.querySelector('.one-langs').textContent=_oneLangName('guest')+' ⇄ '+_oneLangName('host');
  ['guest','host'].forEach(function(s){
    const box=/** @type {HTMLElement} */(el.querySelector('.one-side.'+s)),mic=box.querySelector('.one-mic'),on=_one.side===s;
    box.lang=_one.lang[s];
    mic.classList.toggle('on',on);mic.setAttribute('aria-pressed',String(on));
    box.querySelector('.one-mic-lang').textContent=_oneLangName(s);
    box.querySelector('.one-mic-lbl').textContent=_oneText(s,on?1:0);
    box.querySelector('.one-kbd').classList.toggle('on',_one.typing===s);
  });
  el.classList.toggle('typing',!!_one.typing);
  if(_one.typing)/** @type {HTMLInputElement} */(el.querySelector('.one-type-in')).placeholder=_oneText(_one.typing,3);
}
function _oneNote(text){const e=document.querySelector('#one-screen .one-note');if(e)e.textContent=text;}
function _oneToEnd(){const e=document.querySelector('#one-screen .one-log');if(e)e.scrollTop=e.scrollHeight;}
// 말하는 동안 들리는 글을 흐린 말풍선으로 (text 없으면 지움)
function _oneLive(side,text){
  const e=document.querySelector('#one-screen .one-live');if(!e)return;
  e.className='one-live one-msg '+side+(text?' show':'');
  const b=/** @type {HTMLElement} */(e.firstChild);b.textContent=text;b.dir='auto';
  if(text)_oneToEnd();
}

// 대화방이 받는 메시지(js/chat.js loadMessages)를 그대로 쓴다 — 따로 읽지 않는다
function oneScreenOnMessages(room,snap){
  _one.snapRoom=room;_one.snap=snap;
  if(!_one.on||_one.room!==room)return;
  _onePaint();_oneTurnIfReady();
}
// 바뀐 말풍선만 새로 만들어 순서대로 놓는다. 안내 글·매장 자동 메시지는 뺀다
function _onePaint(){
  const log=document.querySelector('#one-screen .one-log');if(!log)return;
  const list=log.querySelector('.one-list');
  const docs=_one.snap&&_one.snapRoom===_one.room?_one.snap.docs:[],seen={};
  let at=list.firstChild,added=false,pending=false;
  docs.forEach(function(doc){
    const d=doc.data();
    if(d.type==='system'||d.auto||isBlocked(_speakerUid(d)))return;
    const wait=_oneWaiting(d),sig=JSON.stringify([_msgBodySig(d),_one.lang,wait]);
    if(wait)pending=true;
    let m=_one.els[doc.id];
    if(!m||m.sig!==sig){
      const el=_oneBubble(d,wait);
      if(m){if(at===m.el)at=el;m.el.replaceWith(el);}else added=true;
      m=_one.els[doc.id]={el:el,sig:sig};
    }
    seen[doc.id]=1;
    if(at===m.el)at=at.nextSibling;else list.insertBefore(m.el,at);
  });
  Object.keys(_one.els).forEach(function(id){if(!seen[id]){_one.els[id].el.remove();delete _one.els[id];}});
  const hint=log.querySelector('.one-hint');hint.textContent='';
  if(!list.firstChild)['guest','host'].forEach(function(s){const e=_gxEl('div','',_oneText(s,2));e.lang=_one.lang[s];hint.appendChild(e);});
  if(added)_one.stick=true;
  if(_one.stick)_oneToEnd();
  clearTimeout(_one.tick);
  if(pending)_one.tick=setTimeout(_onePaint,ONE_PENDING_MS);   // 번역이 끝내 안 오면 '…' 을 지운다
}
// 아직 번역을 기다리는 글인지
function _oneWaiting(d){
  if(d.trMode!=='send'||d.trDone||d.untranslated||d.deleted||!d.text||(!d.one&&isSkippable(d.text)))return false;
  const at=_tsMs(d.createdAt);
  return !at||Date.now()-at<ONE_PENDING_MS;
}
// 말풍선 하나: 말한 그대로 + 상대 언어 번역. 사람이 쓴 글은 모두 textContent 로만 넣는다
function _oneBubble(d,wait){
  const who=_speakerUid(d),w=_gxEl('div','one-msg '+(who===_one.cust?'guest':'host')),b=_gxEl('div','one-bubble');
  w.appendChild(_gxEl('div','one-who',_memberLabel(_currentRoomData,who,d.displayName,{orig:true})));w.appendChild(b);
  const line=function(cls,text,lang){const e=_gxEl('div',cls,text);e.dir='auto';if(lang)e.lang=lang;b.appendChild(e);};
  if(d.deleted){line('one-sub',_msgDeletedLabel());return w;}
  const src=stickerUrl(d.sticker)||_safeUrl(d.imageUrl);
  if(src){
    const im=document.createElement('img');im.className='one-img';im.alt='';im.src=src;
    im.onload=function(){if(_one.stick)_oneToEnd();};b.appendChild(im);
  }
  if(d.fileUrl)line('one-orig',String(d.fileName||_L('파일','File')));
  if(d.text)line('one-orig',d.text,detectLang(d.text));
  const tr=d.translations||{},now=[_one.lang.guest,_one.lang.host].filter(function(l){return tr[l];});
  (now.length?now:Object.keys(tr)).forEach(function(l){   // 손님이 중간에 언어를 바꿨으면 그전 언어 번역이라도 보인다
    if(tr[l]&&tr[l]!==d.text)line('one-tr',_myDictOverride(d.text,l,{text:tr[l],engine:(d.trEngine||{})[l]||'google'}).text,l);
  });
  if(d.untranslated)line('one-sub',_untranslatedNote(d));
  else if(wait)line('one-tr one-wait','…');
  return w;
}

// ── 말하기 ──
// 말하기 단추: 듣는 중에 다시 누르면 말 끝, 상대 단추를 누르면 여기까지 보내고 바로 그 사람 차례
function oneMic(side){
  if(!_one.on)return;
  const was=_one.side;
  if(_one.stop){_one.stop(was===side?'':side);return;}
  _oneMicOff();
  if(was!==side)_oneListen(side,'tap');   // 다시 듣기 사이의 짧은 틈에 같은 단추를 눌렀으면 끄기만
}
// 한 번 듣기 — 말이 끊기면 끝난다. how: 'tap' 사람이 누름 · 'auto' 상대 말이 끝나 자동으로 · 'again' 말이 없어 다시
function _oneListen(side,how){
  if(!_one.on)return;
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  _oneMicOff();_one.wait=null;_one.typing='';_oneNote('');
  if(!SR){oneType(side);_oneNote(t('voice_input_unsupported'));return;}
  if(document.visibilityState==='hidden'){_onePaintCtl();return;}
  if(how!=='again')_one.silent=0;
  const r=new SR(),lang=_one.lang[side];
  let text='',err='',next='',ending=false;
  r.lang=VOICE_LANG_TAGS[lang]||lang;r.interimResults=true;r.continuous=false;r.maxAlternatives=1;
  r.onresult=function(e){if(_one.rec!==r)return;text=_voiceMerge(e.results);_one.heard=true;_oneLive(side,text);};
  r.onerror=function(e){err=e.error;};
  r.onend=function(){
    if(_one.rec!==r)return;   // 이미 끝냈거나 새로 시작함
    _oneMicOff();
    text=text.trim();
    if(text)_oneSay(side,text,lang,next?'':_oneOther(side));
    if(next)_oneListen(next,'tap');
    else if(!text&&!ending)_oneNothing(side,how,err);
  };
  _one.rec=r;_one.side=side;
  _one.stop=function(n){
    next=n;ending=true;
    _one.side='';_onePaintCtl();   // 눌렀다는 표시: 빨간 단추가 바로 꺼진다(다음 사람 단추는 정말 듣기 시작할 때 빨개진다)
    try{r.stop();}catch(e){}
    setTimeout(function(){if(_one.rec===r)r.onend();},1500);   // 일부 폰은 stop() 뒤에 끝났다고 알려 주지 않는다 → 들은 데까지 보낸다
  };
  _onePaintCtl();
  try{r.start();}catch(e){_oneMicOff();_oneCount('talk_one_err');_oneNote(t('voice_input_error'));}
}
// 아무 말도 못 들었을 때: 몇 번 더 듣고, 마이크를 못 쓰면 글자로 쓰게 한다
function _oneNothing(side,how,err){
  const denied=err==='not-allowed'||err==='service-not-allowed'||err==='audio-capture';
  if(denied&&how!=='tap'&&_one.heard)return;   // 아이폰은 손으로 누르지 않고 켜면 막기도 한다 → 단추를 누르면 된다
  if(denied||err==='language-not-supported'||err==='network'){
    _oneCount('talk_one_err');
    if(err!=='network')oneType(side);
    _oneNote(denied?_L('마이크를 쓸 수 없어요. 휴대폰 설정에서 마이크를 허용해 주세요','Can\'t use the microphone. Allow it in your phone settings.'):t('voice_input_error'));
    return;
  }
  if(++_one.silent>=VOICE_AUTO_SILENT_MAX){_oneNote(_L('말이 없어서 듣기를 멈췄어요','Stopped listening (no speech)'));return;}
  _one.side=side;_onePaintCtl();
  _one.retry=setTimeout(function(){_oneListen(side,'again');},150);
}
function _oneMicOff(){
  clearTimeout(_one.retry);
  const r=_one.rec;_one.rec=null;_one.stop=null;_one.side='';
  if(r){try{r.abort();}catch(e){}}
  _oneLive('','');_onePaintCtl();
}

// ── 글자로 쓰기 (⌨ — 다시 누르면 닫힌다) ──
function oneType(side){
  if(!_one.on)return;
  _one.wait=null;_one.typing=_one.typing===side?'':side;
  _oneMicOff();_oneNote('');
  const inp=/** @type {HTMLInputElement} */(document.querySelector('#one-screen .one-type-in'));
  inp.value='';if(_one.typing)inp.focus();
}
function _oneTypeSend(){
  const inp=/** @type {HTMLInputElement} */(document.querySelector('#one-screen .one-type-in')),text=inp.value.trim();
  if(!text||!_one.typing)return;
  inp.value='';inp.focus();
  _oneSay(_one.typing,text,'','');
}

// ── 방에 남기기 ──
// src: 말한 언어(글자로 썼으면 '' — 글을 보고 정한다) · next: 번역이 화면에 뜨면 이어서 들을 쪽(없으면 '')
function _oneSay(side,text,src,next){
  const FV=firebase.firestore.FieldValue,me=currentUser.uid,room=_one.room,who=side==='guest'?_one.cust:me;
  const roomRef=db.collection('rooms').doc(room);
  for(let i=0;i<text.length;i+=MAX_CHARS_PER_MSG){   // 메시지 1개 최대 500자
    const part=text.slice(i,i+MAX_CHARS_PER_MSG),ref=roomRef.collection('messages').doc();
    const msg={text:part,uid:me,displayName:String(((_currentRoomData||{}).memberNames||{})[who]||''),createdAt:FV.serverTimestamp(),trMode:'send',one:true};
    if(side==='guest')msg.spokenBy=who;
    _one.wait=next?{id:ref.id,next:next}:null;
    _one.sent++;_oneCount('talk_one_sent');
    // 메시지와 방 미리보기를 한 번에 저장. 글은 저장을 기다리지 않고 바로 화면에 보인다(인터넷이 끊겨도 순서대로 나중에 저장)
    const b=db.batch();
    b.set(ref,msg);
    b.set(roomRef,{lastMessage:part,lastMessageTime:FV.serverTimestamp(),lastMessageUid:me,oneMsgAt:FV.serverTimestamp()},{merge:true});
    b.commit().then(function(){
      requestSendTranslate(room,ref.id,part,src);
      markRead(room);
    }).catch(function(e){
      console.warn('한 화면 대화 저장 실패:',e&&e.code);
      _oneCount('talk_one_err');
      if(_one.wait&&_one.wait.id===ref.id)_one.wait=null;
      _oneNote(_L('전송에 실패했어요. 다시 시도해주세요','Could not send. Please try again.'));
    });
  }
}
// 번역이 화면에 떴으면 상대 차례 — 상대 언어로 마이크를 켠다. 번역하지 못했으면(한도 등) 켜지 않고 사람이 누르기를 기다린다
function _oneTurnIfReady(){
  const w=_one.wait;if(!w)return;
  const doc=_one.snap.docs.find(function(x){return x.id===w.id;}),d=doc&&doc.data();
  if(!d||(!d.trDone&&!d.untranslated))return;
  _one.wait=null;
  if(!d.untranslated)_oneListen(w.next,'auto');
}

// ── 사용 기록 (모아서 보낸다) ──
function _oneCount(ev){_one.stat[ev]=(_one.stat[ev]||0)+1;if(_one.stat[ev]>=50)_oneFlush();}   // 서버는 한 번에 50까지 받는다
function _oneFlush(){const st=_one.stat;_one.stat={};Object.keys(st).forEach(function(ev){_funnel(ev,st[ev]);});}

// ── 손님 폰 쪽 ──
// 한 화면 대화를 열지 않은 다른 기기(손님 폰·다른 직원 폰)에 그 글이 도착하면 (js/chat.js) — 같은 자리라 소리를 내지 않고,
// 이 폰이 듣고 있었으면 끈다(두 기기가 같은 말을 받아 적지 않게)
function oneScreenHeard(d){
  if(voiceAutoIsOn())voiceStopAll();
  if(d.spokenBy===currentUser.uid)checkGuestUpgrade();   // 폰에서 직접 보냈을 때처럼 3번째 말에 가입 띠 (js/account.js)
}
// 가게 기기에서 대화를 끝내면 '가입하고 대화 저장' 안내를 한 번 띄운다 (가입하지 않은 손님만)
function _oneAskSave(data){
  const at=_tsMs(data.oneEndedAt);
  if(!at||at<=(_one.asked[currentRoomId]||0)||!isGuest||!currentUser||!currentUser.isAnonymous||data.customerUid!==currentUser.uid)return;
  _one.asked[currentRoomId]=at;
  const key='mandu_one_seen_'+currentRoomId;
  try{if(Number(localStorage.getItem(key))>=at)return;localStorage.setItem(key,String(at));}catch(e){}
  showGuestExit();
  _funnel('talk_one_save');
}

whenAllLoaded(function(){   // 모든 js/ 파일을 불러온 뒤 등록 (CLAUDE.md "불러오는 순서")
  document.addEventListener('visibilitychange',function(){
    if(!_one.on)return;
    if(document.visibilityState==='hidden'){_one.wait=null;_oneMicOff();_oneFlush();}   // 화면이 안 보이면 듣지 않는다
    else _oneKeepAwake();   // 화면 켜 두기는 앱이 숨으면 풀린다
  });
});
