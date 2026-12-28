// MANDU — 대화방: 열기·뒤로가기, 방 정보 실시간 받기, 메시지 받기, 입력창이 가려지는지 확인
// index.html에서 옮김. 파일 순서가 중요하다: index.html이 불러오는 순서대로 실행된다(CLAUDE.md 참고).
function handleBack(){
  if(oneScreenIsOn()){closeOneScreen();return;}   // 한 화면으로 대화 중이면 그 화면만 닫는다 (js/one-screen.js)
  // 손님은 바로 첫 화면으로 보내지 않고 '대화 끝' 화면(가입·앱 받기)을 먼저 보여 준다 (js/guest-exit.js)
  if(isGuest){showGuestExit();}else{currentTab='chats';showMain();}
}

// 방을 열면 그 방의 알림을 알림창에서 지운다 (안드로이드는 알림 개수가 아이콘 숫자가 되므로 함께 줄어든다)
function _clearRoomNotifications(roomId){
  try{
    if(!('serviceWorker' in navigator)||!navigator.serviceWorker.getRegistrations)return;
    navigator.serviceWorker.getRegistrations().then(function(regs){
      regs.forEach(function(reg){
        if(!reg.getNotifications)return;
        // 태그로만 찾으면 놓치는 경우가 있어 전부 받아 방 번호(data.roomId)로도 확인한다. roomId 가 없으면 전부 지운다
        reg.getNotifications().then(function(ns){
          ns.forEach(function(n){
            const rid=(n.data&&n.data.roomId)||'';
            if(!roomId||n.tag==='room-'+roomId||rid===roomId)n.close();
          });
        }).catch(function(){});
      });
    }).catch(function(){});
  }catch(e){}
}

// ── 대화방 입력창이 가려지는지 손님 휴대폰에서 스스로 확인 ──
// 왜: 일부 안드로이드(15 이상, 앱이 위아래 줄 밑까지 그려지는 edge-to-edge)에서 입력창이 아래 버튼 밑에 숨었다.
// style.css 가 env(safe-area-inset-*)로 띄우지만, 가려지는 높이를 알려 주지 않는 휴대폰도 있다.
//  1) 화면이 휴대폰 전체 높이만큼인데(=위아래 줄 밑까지 그려짐) 가려지는 높이가 0이면 → 위 28px·아래 48px 를 직접 띄운다(body.e2e-fix)
//  2) 그래도 입력창이 화면 밖으로 밀려 있으면 → 운영자 화면 '최근 7일 오류'에 휴대폰 종류·화면 크기를 남긴다(개인정보 없음)
function _safeInsets(){
  const d=document.createElement('div');
  d.style.cssText='position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);';
  document.body.appendChild(d);const cs=getComputedStyle(d);
  const r={t:parseFloat(cs.paddingTop)||0,b:parseFloat(cs.paddingBottom)||0};d.remove();return r;
}
function _deviceTag(){
  const ua=navigator.userAgent||'';
  const pick=function(re){const m=ua.match(re);return m?m[0]:'';};
  return [pick(/Android [\d.]+/),pick(/; ?(SM-[A-Z0-9]+|Pixel [^;)]+|[A-Z]{2,}[-_ ]?[A-Z0-9]{3,})(?=[;)])/).replace(/^; ?/,''),pick(/SamsungBrowser\/\d+/)||pick(/Chrome\/\d+/),
    (window.matchMedia&&matchMedia('(display-mode: standalone)').matches)?'app':'web'].filter(Boolean).join(' ');
}
let _e2eReported=false;
function _checkEdgeToEdge(){
  try{
    if(!/Android/i.test(navigator.userAgent||''))return;
    const ins=_safeInsets();
    const full=window.innerHeight>=screen.height-2;   // 휴대폰 화면 전체 높이 이상 = 위아래 줄 밑까지 그려지는 중(예전엔 '정확히 같을 때'만 잡아서 놓쳤다)
    const fix=full&&ins.t<1&&ins.b<1;
    document.body.classList.toggle('e2e-fix',fix);
    // 실제로 눈에 보이는 맨 아래(휴대폰 화면 높이와 보이는 화면 높이 중 작은 쪽)보다 아래 버튼·입력창이 내려가 있으면 그만큼 더 띄운다
    document.body.style.removeProperty('--extra-b');
    const cs=document.getElementById('chat-screen');
    const inChat=cs&&cs.style.display!=='none'&&cs.offsetParent!==null;
    const bar=inChat?cs.querySelector('.chat-input-area'):document.querySelector('.bottom-nav');
    if(!bar||!(/** @type {HTMLElement} */(bar)).offsetParent)return;
    const vh=Math.min((window.visualViewport&&window.visualViewport.height)||window.innerHeight,window.innerHeight>=screen.height-2?screen.height:Infinity);
    const over=Math.round(bar.getBoundingClientRect().bottom-vh);
    if(over>2)document.body.style.setProperty('--extra-b',over+'px');
    if((over>2||fix)&&!_e2eReported){
      _e2eReported=true;
      _reportError('js','[입력창] '+(over>2?'화면 밖 '+over+'px':'가려짐 높이 모름→직접 띄움')+' ih='+window.innerHeight+' sh='+screen.height+' inset='+ins.t+'/'+ins.b+' '+_deviceTag(),'');
    }
  }catch(e){}
}
whenAllLoaded(function(){
  let tm=null;const later=function(){clearTimeout(tm);tm=setTimeout(_checkEdgeToEdge,300);};
  window.addEventListener('resize',later);
  if(window.visualViewport)window.visualViewport.addEventListener('resize',later);
  later();
  setTimeout(_checkEdgeToEdge,1500);setTimeout(_checkEdgeToEdge,4000);   // 로그인·화면 그려진 뒤 한 번 더(아래 메뉴 줄이 늦게 나타나는 경우)
});
function openRoom(roomId,name,photo,isGroup){
  wakeServerIfIdle();   // 오래 쉰 서버를 미리 깨운다 (js/server-wake.js)
  closeOneScreen();   // 다른 방 알림을 눌러 옮겨 왔을 때 (js/one-screen.js)
  _clearRoomNotifications(roomId);
  setTimeout(_checkEdgeToEdge,800);   // 입력창이 가려지는지 확인(위)
  // 알림 허용은 처음 대화방에 들어갈 때 묻는다(가입 직후에 묻지 않음 — js/account.js initFCM)
  try{if(currentUser&&!currentUser.isAnonymous&&!isGuest&&window.Notification&&Notification.permission==='default')initFCM(true);}catch(e){}
  const known=_listedRoom(roomId);   // 대화 목록에서 이미 받고 있는 방 정보(없으면 null)
  currentRoomId=roomId;lastMyMsgWrap=null;_currentRoomData=known;currentRoomMembers=(known&&known.members)||[];   // 앞에 본 방의 멤버가 남아 있지 않게
  if(myHiddenRooms[roomId]){delete myHiddenRooms[roomId];_writeHidden(roomId,false).catch(function(){});} // 삭제했던 방을 다시 열면 목록에 복귀
  _updateChatBell();
  _chatRawName=name;_chatIsGroup=!!isGroup;
  _renderChatHeader(null);
  updateRoomLangNote(null);oneScreenOnRoom(null);
  const icon=document.getElementById('chat-icon');
  icon.textContent='';
  const safePhoto=_safeUrl(photo);
  if(safePhoto){const pi=document.createElement('img');pi.src=safePhoto;pi.alt='';pi.style.cssText='width:100%;height:100%;object-fit:cover;';icon.appendChild(pi);}
  else icon.innerHTML=isGroup?'<span class="ms">group</span>':'<span class="ms">person</span>';
  show('chat-screen');
  const lang=localStorage.getItem('mandu_lang_'+(currentUser?currentUser.uid:''));
  if(lang)document.getElementById('my-lang').value=lang;
  markRead(roomId);
  loadMessages();
  if(unsubRoom)unsubRoom();
  unsubRoom=_watchOpenRoom(roomId,function(data){
    currentRoomMembers=data.members||[];_currentRoomData=data;
    _syncMyMemberName(roomId,data);
    if(data.type==='group'){_chatIsGroup=true;if(_myRoomName(roomId))_chatRawName=_myRoomName(roomId);else if(data.name&&!(data.customerUid===currentUser.uid&&data.storeUid))_chatRawName=data.name;}
    _renderChatHeader(data);
    updateReadReceipt(data.readBy||{});
    syncMyRoomLang(roomId,data);updateRoomLangNote(data); // 내 언어 적기 + "이 방은 N개 언어로 번역됩니다"
    roomKeepOnRoom(roomId,data);   // 상대가 보관 기간을 제안했으면 보여 준다 (js/room-keep.js)
    oneScreenOnRoom(data);   // [한 화면으로 대화] 단추 · 손님 폰의 대화 저장 안내 (js/one-screen.js)
  });
}
// 열어 둔 방의 정보(멤버·읽음·언어)를 실시간으로 받는다 → 그만 받을 때 부를 함수를 돌려준다.
// 대화 목록 구독(loadRooms)이 내 방을 모두 받고 있으므로 거기서 그 방만 골라 쓴다. 예전엔 같은 방을 따로 또 구독해서 방 문서가
// 바뀔 때마다(메시지 하나에 몇 번씩) 보고 있는 사람마다 한 번씩 더 읽었다(감사 PF-01). 방을 열 때 다시 읽지 않아 대화도 더 빨리 뜬다.
// 목록에 없는 방(손님, 알림을 눌러 목록보다 먼저 연 방)만 따로 구독하고, 목록이 오면 그때부터 목록에서 받는다.
let _openRoomFeed=null;   // 열어 둔 방 {id, fn 받을 함수, stop 따로 구독하고 있으면 그만두는 함수}
function _listedRoom(roomId){return _unsubRooms&&currentUser&&_roomsFor===currentUser.uid?_cachedRoomData(roomId):null;}
function _watchOpenRoom(roomId,fn){
  const feed=_openRoomFeed={id:roomId,fn:fn,stop:null};
  if(_listedRoom(roomId))setTimeout(function(){const data=_openRoomFeed===feed&&_listedRoom(roomId);if(data)fn(data);},0);
  else _watchRoomDoc(feed);
  return function(){if(feed.stop)feed.stop();feed.stop=null;if(_openRoomFeed===feed)_openRoomFeed=null;};
}
function _watchRoomDoc(feed){
  feed.stop=db.collection('rooms').doc(feed.id).onSnapshot(function(snap){const data=snap.data();if(data)feed.fn(data);},
    function(err){console.error('room listener 실패:',err);});
}
// 대화 목록이 새로 왔을 때(loadRooms)
function _feedOpenRoom(snap){
  const f=_openRoomFeed,doc=f&&snap.docs.find(function(d){return d.id===f.id;});if(!doc)return;
  const moved=!!f.stop;if(moved){f.stop();f.stop=null;}
  if(!moved&&!snap.docChanges().some(function(c){return c.doc.id===f.id;}))return;
  try{f.fn(doc.data());}catch(e){setTimeout(function(){throw e;},0);}   // 여기서 난 오류로 대화 목록까지 멈추지 않게(오류 알림은 그대로 간다)
}

// 방을 열 때 최근 MSG_PAGE개만 불러온다 (전체를 매번 읽으면 Firestore 읽기·전송량이 방 크기만큼 늘어남).
// 더 보려면 상단 '이전 메시지 더 보기' → 범위를 MSG_PAGE씩 늘려 다시 구독.
const MSG_PAGE=50;
let msgLimit=MSG_PAGE;
function loadMessages(keepLimit){
  if(!keepLimit)msgLimit=MSG_PAGE;
  cancelMsgEdit();   // 말풍선을 새로 그리므로 고치던 것은 그만둔다 (js/msg-edit.js)
  lastMyMsgWrap=null;_recentCtx=[];
  const container=document.getElementById('messages');
  container.innerHTML='';
  if(unsubMsg)unsubMsg();
  let firstLoad=true;
  const bodySigs={};   // 메시지마다 공감을 뺀 내용 (js/reactions.js _msgBodySig)
  const AUTO_TRANSLATE_RECENT=20; // 방 열 때 자동번역은 최근 N개까지만 — 그 이전은 선택
  const banner=document.createElement('div');
  banner.style.cssText='text-align:center;margin:6px auto 16px;display:none;';
  container.appendChild(banner);

  const roomIdNow=currentRoomId;
  // 방에 들어온 시각(joinedAt) 뒤 메시지만 보인다 — 방 문서를 아직 못 받았으면 한 번 읽어 온다
  const roomDataP=(_currentRoomData&&_currentRoomData.members)?Promise.resolve(_currentRoomData)
    :db.collection('rooms').doc(roomIdNow).get().then(function(s){return s.data()||{};}).catch(function(){return {};});
  roomDataP.then(function(rd){
  if(currentRoomId!==roomIdNow)return;
  const joinedAt=currentUser&&((rd&&rd.joinedAt)||{})[currentUser.uid];
  let q=db.collection('rooms').doc(roomIdNow).collection('messages');
  if(joinedAt)q=q.where('createdAt','>=',joinedAt);
  if(unsubMsg)unsubMsg();
  unsubMsg=q.orderBy('createdAt','asc').limitToLast(msgLimit)
    .onSnapshot(function(snap){
      const changes=snap.docChanges().filter(function(c){return c.type==='added';});
      // 바뀐 메시지: 공감(js/reactions.js)만 바뀐 것은 칩만 다시 그리고, 아래의 번역·읽음 표시 등은 건드리지 않는다
      const nearBottom=container.scrollHeight-container.scrollTop-container.clientHeight<80;
      const mods=[],rxMods=[];
      snap.docChanges().forEach(function(c){
        if(c.type==='removed'){delete bodySigs[c.doc.id];return;}
        const sig=_msgBodySig(c.doc.data()),same=bodySigs[c.doc.id]===sig;
        bodySigs[c.doc.id]=sig;
        if(c.type!=='modified')return;
        rxMods.push(c);if(!same)mods.push(c);
      });
      // 보낸 사람이 메시지를 고치면(서버가 editCount 를 올림) 그 말풍선을 새 글로 다시 그린다 (js/msg-edit.js)
      mods.forEach(function(c){
        const md=Object.assign(c.doc.data(),{_id:c.doc.id,_live:true});if(!md.edited||md.deleted)return;
        const el=container.querySelector('[data-mid="'+c.doc.id.replace(/"/g,'')+'"]');
        if(el&&el.dataset.ec!==String(Number(md.editCount)||0))_repaintEdited(el,md);
      });
      // 내가 보낸 메시지가 서버에 저장되면 진짜 보낸 시각으로 읽음 숫자를 다시 센다
      mods.forEach(function(c){
        const md=c.doc.data();if(md.uid!==currentUser.uid||!md.createdAt||!md.createdAt.toMillis)return;
        if(typeof voiceAutoMine==='function')voiceAutoMine(md.createdAt.toMillis());   // 차례대로 듣기(js/voice-auto.js)
        const el=container.querySelector('[data-mid="'+c.doc.id.replace(/"/g,'')+'"]');
        if(el){el.dataset.ts=String(md.createdAt.toMillis());_paintReceipt(el);}
      });
      // 보낸 사람이 메시지를 지우면(서버가 deleted 로 바꿈) 그 자리를 '삭제된 메시지입니다'로 (js/msg-delete.js)
      mods.forEach(function(c){
        if(!c.doc.data().deleted)return;
        _paintDeleted(container.querySelector('[data-mid="'+c.doc.id.replace(/"/g,'')+'"]'));
      });
      // 보낼 때 번역: 서버가 메시지에 번역을 붙이면(수정됨) 그 자리에 표시
      mods.forEach(function(c){
        const md=Object.assign(c.doc.data(),{_id:c.doc.id,_live:true});if(md.trMode!=='send')return;
        const el=container.querySelector('[data-mid="'+c.doc.id.replace(/"/g,'')+'"]');
        if(!el)return;
        const mine=_speakerUid(md)===currentUser.uid;
        renderServerTranslation(el,el.querySelector('.msg-bubble'),md,document.getElementById('my-lang').value,mine);
      });
      // AI 테스터 방: 서버가 내 메시지에 '테스터가 받은 번역'을 나중에 붙이면 그 자리에 표시
      if(_isTesterRoom(currentRoomId))mods.forEach(function(c){
        const el=container.querySelector('[data-mid="'+c.doc.id.replace(/"/g,'')+'"]');
        if(el)_showTesterSeen(el,c.doc.data());
      });
      // 공감 칩 — 고친 메시지는 위에서 말풍선을 새로 만들므로 맨 나중에 그린다
      rxMods.forEach(function(c){
        _paintReactions(container.querySelector('[data-mid="'+c.doc.id.replace(/"/g,'')+'"]'),Object.assign(c.doc.data(),{_id:c.doc.id}));
      });
      if(firstLoad){
        const total=changes.length;
        if(total>=msgLimit){
          const more=document.createElement('button');
          more.innerHTML='<span class=ms-i>expand_less</span> '+_L('이전 메시지 더 보기','Load earlier messages');
          more.style.cssText='display:block;margin:6px auto 12px;padding:8px 16px;border-radius:100px;border:1px solid var(--outline);background:var(--surface);color:var(--on-surface);font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;';
          more.onclick=function(){msgLimit+=MSG_PAGE;loadMessages(true);};
          container.insertBefore(more,banner);
        }
        const pendingOldMsgs=[];
        changes.forEach(function(c,idx){
          const md=Object.assign(c.doc.data(),{_id:c.doc.id});
          const skip=(total-idx)>AUTO_TRANSLATE_RECENT;
          const result=renderMsg(md,skip);
          if(skip&&result)pendingOldMsgs.push(result);
        });
        if(pendingOldMsgs.length>0){
          banner.style.display='block';
          const btn=document.createElement('button');
          btn.textContent='🈁 '+t('translate_older_btn').replace('{n}',pendingOldMsgs.length);
          btn.style.cssText='padding:8px 16px;border-radius:100px;border:1px solid var(--primary);background:var(--surface);color:var(--primary);font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;';
          btn.onclick=function(){
            btn.disabled=true;btn.textContent=t('translating_loading');
            Promise.all(pendingOldMsgs.map(function(it){
              return translateEx(it.text,it.myLang,{context:it.ctx,source:'older',msg:it.msg}).then(function(r){
                if(r.text&&r.text!==it.text){
                  const orig=document.createElement('div');orig.className='msg-translated';
                  it.wrap.appendChild(orig);
                  _showTranslation(it.wrap,it.bubble,orig,it.text,r,it.myLang,it.ctx);
                }else if(r.failed){
                  const fl=document.createElement('div');it.wrap.appendChild(fl);
                  _trFailLine(fl,function(){_readTimeTranslate(it.wrap,it.bubble,fl,{text:it.text,_id:it.msg},it.myLang,it.ctx);});
                }
              });
            })).then(function(){banner.remove();});
          };
          banner.appendChild(btn);
        }
      }else{
        let gotOthers=false,gotTurn=false,othersMs=0;
        changes.forEach(function(c){
          const md=Object.assign(c.doc.data(),{_id:c.doc.id,_live:true});   // _live: 방을 보는 동안 온 메시지 (js/send-translate.js _trWait)
          renderMsg(md);
          if(md.uid!==currentUser.uid)gotOthers=true;
          if(md.one){if(!oneScreenIsOn())oneScreenHeard(md);return;}   // 같은 자리에서 가게 기기에 한 말 — 소리·내 차례 없음 (js/one-screen.js)
          if(md.uid!==currentUser.uid){gotTurn=true;if(md.createdAt&&md.createdAt.toMillis)othersMs=Math.max(othersMs,md.createdAt.toMillis());}
          if(md.uid&&md.uid!==currentUser.uid&&!isRoomMuted(currentRoomId)&&!oneScreenIsOn())playNotificationSound(currentRoomId);
        });
        // 방을 열어 둔 채 받은 메시지도 '읽음'으로 기록한다 (예전엔 방을 다시 열어야만 읽음이 됐다)
        if(gotOthers&&!document.hidden)markRead(currentRoomId);
        if(gotTurn&&typeof voiceAutoOnOthers==='function')voiceAutoOnOthers(othersMs);   // 말하면 바로 보내기: 상대 메시지가 오면 내 차례(js/voice-auto.js)
      }
      const wasFirst=firstLoad;
      firstLoad=false;
      outboxOnMessages(roomIdNow);   // 보내지 못한 글을 맨 아래에 [다시 보내기]와 함께 (js/outbox.js)
      oneScreenOnMessages(roomIdNow,snap);   // 한 화면으로 대화가 열려 있으면 같은 대화를 두 언어로 그린다 (js/one-screen.js)
      // '이전 메시지 더 보기'로 다시 불러온 경우엔 맨 위에 머물러 이어서 읽게 한다
      // 공감만 바뀌었으면 맨 아래를 보고 있을 때만 — 지난 대화를 읽는 중에 누가 공감을 눌러도 화면이 튀지 않게
      const rxOnly=!wasFirst&&!changes.length&&!mods.length;
      if(!(wasFirst&&msgLimit>MSG_PAGE)&&!(rxOnly&&!nearBottom))setTimeout(function(){container.scrollTop=container.scrollHeight;},300);
    },function(err){
      console.error('loadMessages 실패:',err);
      showToast(_L('메시지를 불러오지 못했어요','Couldn\'t load messages'));
    });
  });
}
