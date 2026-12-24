// MANDU — 손님 대화 끝 화면(가입·앱 받기로 이어 주기) + 버튼 누른 횟수 기록
// 파일 순서가 중요하다: index.html이 불러오는 순서대로 실행된다(CLAUDE.md 참고). 이 파일은 함수만 정의한다.
//
// 왜: 손님이 대화방에서 뒤로가기를 누르면 바로 이름 적는 첫 화면으로 돌아가, 가입·앱 설치를 권할 기회가 없었다.
//     손님은 알림을 못 받고 대화방은 일정 기간 뒤 지워지므로, 나가는 순간이 "이 대화를 남기려면 가입"을 알리기 가장 좋은 때다.
// 순서: Google 가입이 먼저 — 지금 손님 계정에 Google을 붙이면 대화가 그대로 남는다(_linkGuestGoogle).
//       앱부터 받으면 앱에서 새 계정으로 시작해 지금 대화가 이어지지 않는다. 그래서 앱 받기는 가입한 뒤 다시 권한다.
// 기록: 버튼마다 서버 /api/funnel/event 로 알린다(mandu-server server/funnel_stats.py) → 운영자 화면 '손님 → 가입 전환'.

// 버튼 누른 기록 보내기 — 응답을 기다리지 않고, 실패해도 화면에는 영향 없다. n: 모아 보낼 때 횟수(js/one-screen.js)
function _funnel(ev,n){
  try{
    if(!currentUser)return;
    currentUser.getIdToken().then(function(tok){
      return fetch(SERVER_URL+'/api/funnel/event',{method:'POST',keepalive:true,
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+tok},body:JSON.stringify({ev:ev,n:Math.min(n||1,50)})});
    }).catch(function(){});
  }catch(e){}
}
// 플레이스토어 앱은 안드로이드만 있다. 이미 앱(TWA·설치된 웹앱) 안이면 받기 버튼을 숨긴다
function _guestExitCanGetApp(){
  return /android/i.test(navigator.userAgent)&&!window.MANDU_INAPP&&!(typeof isStandaloneMode==='function'&&isStandaloneMode());
}
function _openPlayStore(){
  window.open('https://play.google.com/store/apps/details?id=com.tm.mandu','_blank','noopener');
}
function _guestExitClose(){const e=document.getElementById('guest-exit');if(e)e.remove();}
function _guestExitShell(){
  _guestExitClose();
  const ov=document.createElement('div');ov.id='guest-exit';ov.className='guest-exit';
  const card=document.createElement('div');card.className='guest-exit-card';
  ov.appendChild(card);document.body.appendChild(ov);
  return card;
}
function _gxEl(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
function _gxBtn(cls,icon,label,sub,fn){
  const b=_gxEl('button',cls);
  if(icon){const i=_gxEl('span','ms',icon);b.appendChild(i);}
  const t=_gxEl('span','guest-exit-btn-txt');t.appendChild(_gxEl('span','',label));
  if(sub)t.appendChild(_gxEl('span','guest-exit-btn-sub',sub));
  b.appendChild(t);b.onclick=fn;return b;
}

// 손님이 대화방에서 뒤로가기를 누르면 (js/chat.js handleBack) · 가게 기기에서 한 화면으로 대화를 끝내면 (js/one-screen.js)
function showGuestExit(){
  const card=_guestExitShell();
  const hn=document.getElementById('guest-host-name');
  const rd=_currentRoomData||{},inRoom=(rd.memberNames||{})[rd.storeUid];   // 다시 들어온 손님은 첫 화면을 거치지 않아 이름 칸이 비어 있다 → 방에 적힌 가게 이름
  const host=(hn&&hn.textContent&&hn.textContent!=='—')?hn.textContent:(inRoom?_senderName(rd.storeUid):'');
  card.appendChild(_gxEl('div','guest-exit-title',host?_L('{name}님과의 대화','Your chat with {name}',{name:host}):_L('대화를 마칠까요?','Leaving the chat?')));
  const warn=_gxEl('div','guest-exit-warn');
  [['schedule',_L('가입하지 않으면 이 대화는 시간이 지나면 사라져요','Without an account, this chat will disappear after a while')],
   ['phonelink_off',_L('휴대폰이나 브라우저를 바꾸면 이 대화를 이어서 볼 수 없어요',"You can't continue this chat on another phone or browser")],
   ['notifications_off',_L('답장이 와도 알림을 받을 수 없어요',"You won't be notified when they reply")]].forEach(function(x){
    const row=_gxEl('div','guest-exit-warn-row');row.appendChild(_gxEl('span','ms',x[0]));row.appendChild(_gxEl('span','',x[1]));warn.appendChild(row);
  });
  card.appendChild(warn);
  card.appendChild(_gxBtn('guest-exit-btn primary','account_circle',_L('Google로 가입하고 대화 저장','Sign up with Google and keep this chat'),'',function(){
    _funnel('exit_google');
    if(window.MANDU_INAPP)_guestExitClose();   // 앱 안 브라우저면 다른 화면(브라우저 열기·로그인)으로 가므로 먼저 닫는다
    _linkGuestGoogle();
  }));
  card.appendChild(_gxBtn('guest-exit-btn','login',_L('카카오·이메일로 가입','Sign up with Kakao or email'),_L('지금 대화는 옮겨지지 않아요',"This chat won't be moved"),function(){
    _funnel('exit_other');_guestExitClose();_guestSignupFrom();showLoginFromGuest();
  }));
  if(_guestExitCanGetApp())card.appendChild(_gxBtn('guest-exit-btn','download',_L('만두 앱 받기','Get the MANDU app'),'',function(){
    _funnel('exit_app');_openPlayStore();
  }));
  const ref=document.getElementById('guest-ref-hint');
  const hint=_gxEl('div','guest-ref-hint');hint.innerHTML=_guestRefText(ref?ref.dataset.id:'');hint.style.display='block';
  card.appendChild(hint);
  const links=_gxEl('div','guest-exit-links');
  const stay=_gxEl('span','',_L('대화로 돌아가기','Back to chat'));
  stay.onclick=function(){_funnel('exit_stay');_guestExitClose();};
  const leave=_gxEl('span','',_L('그냥 나가기','Leave without saving'));
  leave.onclick=function(){_funnel('exit_leave');_guestExitClose();show('guest-screen');};
  links.appendChild(stay);links.appendChild(_gxEl('span','guest-exit-dot','·'));links.appendChild(leave);
  card.appendChild(links);
  _funnel('exit_shown');
}

// 손님 → Google 가입이 끝났을 때 (js/account.js _linkGuestGoogle). 끝 화면·가입 띠 어디서 가입했든 이 화면으로 앱 받기를 권한다
function _guestSignedUp(){
  _funnel('signup_google');
  const card=_guestExitShell();
  card.appendChild(_gxEl('div','guest-exit-ok',''));
  card.firstChild.appendChild(_gxEl('span','ms','check_circle'));
  card.appendChild(_gxEl('div','guest-exit-title',_L('가입 완료!',"You're signed up!")));
  card.appendChild(_gxEl('div','guest-exit-desc',_L('이 대화는 내 계정에 저장됐어요','This chat is now saved to your account')));
  if(_guestExitCanGetApp()){
    card.appendChild(_gxEl('div','guest-exit-desc',_L('앱에서 Google로 로그인하면 이 대화를 이어서 볼 수 있어요','Sign in with Google in the app to continue this chat')));
    card.appendChild(_gxBtn('guest-exit-btn primary','download',_L('만두 앱에서 이어서 보기','Continue in the MANDU app'),'',function(){
      _funnel('done_app');_openPlayStore();
    }));
  }
  card.appendChild(_gxBtn('guest-exit-btn'+(_guestExitCanGetApp()?'':' primary'),'',_L('계속하기','Continue'),'',_guestExitClose));
}

// 끝 화면·가입 띠에서 카카오·이메일 로그인 화면으로 갔다는 표시 → 로그인을 마치면 _funnelAfterLogin 이 한 번 센다
function _guestSignupFrom(){try{sessionStorage.setItem('mandu_funnel_guest','1');}catch(e){}}
function _funnelAfterLogin(){
  try{
    if(sessionStorage.getItem('mandu_funnel_guest')!=='1')return;
    sessionStorage.removeItem('mandu_funnel_guest');
  }catch(e){return;}
  _funnel('signup_other');
}
