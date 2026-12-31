// MANDU — 사용방법(도움말): 설정 맨 위 '사용방법' 메뉴 + 손님 첫 화면의 '사용방법' 링크
// 파일 순서가 중요하다: index.html이 불러오는 순서대로 실행된다(CLAUDE.md 참고). 이 파일은 함수만 정의한다.
//
// 왜: 기능이 늘면서 '내 사전'·'매장 모드'·'번역 고치기' 같은 기능이 있는 줄 모르고 지나가는 사람이 생겼다.
//     그리고 사용자가 회원·매장 사장님·손님으로 갈려서, 기능 이름이 아니라 "하고 싶은 일" 기준으로 묶었다.
// 모양: 카테고리 제목 아래 항목이 접혀 있고, 누르면 설명과 '바로 가기' 버튼이 펼쳐진다(읽고 끝나지 않고 그 자리에서 해 보게).
// 기록: 메뉴를 열거나 항목을 펼치면 서버에 알린다(js/guest-exit.js 의 _funnel → server/funnel_stats.py 의 help_*).
//       많이 펼쳐지는 항목 = 사람들이 헷갈리는 곳 → 운영자 화면 '오류·손님 가입 전환'에서 본다.
// 글: 문구는 모두 _L(한국어, 영어). 17개 언어 번역은 i18n.js 의 L_T_HELP(한국어 문구가 키 — 여기 한국어와 글자까지 같아야 번역이 붙는다).
// 항목 id 는 서버 FUNNEL_HELP_ITEMS 와 같아야 기록된다.

// 회원용 카테고리. go: '바로 가기' 버튼이 하는 일(없으면 버튼 없음), hide: true 를 돌려주면 그 항목을 숨긴다
function _helpCats(){
  const inApp=document.documentElement.classList.contains('is-app')||(typeof isStandaloneMode==='function'&&isStandaloneMode())||!!window.MANDU_INAPP;
  return [
    {icon:'rocket_launch',title:_L('시작하기','Get started'),items:[
      {id:'lang',title:_L('내 언어 고르기','Choose my language'),body:_L('한 번만 고르면, 상대의 말은 내 언어로 보이고 내가 쓴 말은 상대의 언어로 전달돼요.','Choose once: what they write shows in your language, and what you write reaches them in theirs.'),go:showProfile},
      {id:'id',title:_L('만두 ID 만들기','Create your MANDU ID'),body:_L('친구가 나를 찾는 이름표예요. 영문 소문자·숫자·밑줄 3~20자로 정하고, 프로필에서 확인해요.','It is the name friends use to find you. Use 3–20 lowercase letters, numbers or underscores, and check it in your profile.'),go:showProfile}
    ]},
    {icon:'forum',title:_L('대화 시작하기','Start a chat'),items:[
      {id:'link',title:_L('내 링크·QR 보내기','Send my link or QR'),body:_L('링크나 QR을 카카오톡·문자로 보내세요. 상대는 앱 설치나 가입 없이 이름만 적으면 바로 대화해요.','Send your link or QR by KakaoTalk or SMS. They do not need to install the app or sign up — just enter a name and chat.'),go:showQR},
      {id:'friend',title:_L('ID로 친구 찾기','Find friends by ID'),body:_L('친구 탭에서 만두 ID를 검색해 대화를 시작해요. 상대가 ID 검색을 허용해 둬야 찾을 수 있어요.','Search a MANDU ID in the Friends tab to start chatting. They must have allowed ID search.'),go:function(){switchTab('friends');}},
      {id:'group',title:_L('그룹 대화 만들기','Create a group chat'),body:_L('+ 버튼으로 방을 만들고 초대 링크를 보내세요. 여러 나라 사람이 한 방에서 각자의 언어로 대화해요.','Create a room with the + button and send the invite link. People from different countries chat in one room, each in their own language.'),go:showCreate}
    ]},
    {icon:'translate',title:_L('번역 잘 쓰기','Using translation well'),items:[
      {id:'fix',title:_L('번역이 이상할 때','When a translation looks off'),body:_L("말풍선을 길게 누르면 메뉴가 나와요. '{fix}'를 고르고 더 나은 번역을 알려 주면 내 사전에 저장돼요.",'Long-press a message bubble to open the menu. Choose "{fix}" and suggest a better translation — it is saved to your dictionary.',{fix:_L('번역이 이상해요','Report a bad translation')})},
      {id:'dict',title:_L('내 사전','My dictionary'),body:_L('자주 쓰는 말의 번역을 정해 두면, 앞으로 그 말은 내가 정한 번역으로 보여요.','Set the translation of words you use often, and from then on they show with the translation you chose.'),go:showDictSheet},
      // 사진 속 글자 번역은 단추를 숨겨 두어(js/translate.js renderMsg) 안내도 숨김. 단추를 다시 켜면 아래 줄의 주석도 푼다
      // {id:'photo',title:_L('사진 속 글자 번역','Translate text in photo'),body:_L("대화방의 사진 아래 '{photo}' 버튼을 누르면 메뉴판·안내문 같은 사진 속 글자를 번역해 줘요.",'Tap "{photo}" under a photo in the chat to translate text in the image, such as menus or notices.',{photo:_L('사진 속 글자 번역','Translate text in photo')})}
    ]},
    {icon:'storefront',title:_L('매장 사장님','For shop owners'),items:[
      {id:'store',title:_L('매장 모드','Shop mode'),body:_L('인사말·자리 비움 안내·자주 쓰는 말을 정해 두면 손님이 들어올 때 자동으로 안내해요. 번역한 손님 수와 남은 한도도 볼 수 있어요.','Set a greeting, an away message and frequent phrases, and customers are guided automatically when they join. You can also see how many customers were translated and your remaining limit.'),go:showStoreSettings},
      {id:'tableqr',title:_L('테이블 QR 인쇄','Print table QR'),body:_L('가게 이름과 QR이 들어간 안내판(A6)을 이미지로 저장하거나 인쇄해 테이블에 두세요. 손님은 QR만 찍으면 돼요.','Save or print a sign (A6) with your shop name and QR and put it on the table. Customers just scan the QR.'),go:showStoreSettings}
    ]},
    {icon:'data_usage',title:_L('요금·한도','Plans & limits'),items:[
      {id:'usage',title:_L('사용량 보기','Check usage'),body:_L('번역은 글자 수로 세요. 설정 화면에서 이번 달 쓴 양과 남은 양을 확인해요.','Translation is counted in characters. See what you used this month and what is left on the Settings screen.'),
        go:function(){switchTab('settings');setTimeout(function(){const e=document.getElementById('usage-bar');if(e&&e.scrollIntoView)e.scrollIntoView({block:'center',behavior:'smooth'});},250);}},
      {id:'referral',title:_L('추천인 보너스','Referral bonus'),body:_L('친구가 가입하고 7일 안에 내 만두 ID를 추천인으로 입력하면, 친구가 보너스 글자를 받아요. 내 추천 링크를 복사해 보내세요.','If a friend signs up and enters your MANDU ID as their referrer within 7 days, they get bonus characters. Copy your referral link and send it.'),go:copyReferralLink}
    ]},
    {icon:'help',title:_L('문제 해결','Troubleshooting'),items:[
      {id:'push',title:_L('알림이 안 와요','Not getting notifications'),body:_L('휴대폰 설정에서 만두 알림이 켜져 있는지 확인하세요. 대화방별로 알림을 꺼 둔 곳은 없는지도 살펴보세요.','Check in your phone settings that MANDU notifications are on, and that you have not muted any rooms.')},
      {id:'install',title:_L('홈 화면에 앱 추가','Add to Home screen'),body:_L('브라우저로 쓰고 있다면 홈 화면에 추가해 앱처럼 바로 열 수 있어요.','If you use MANDU in a browser, add it to your Home screen to open it like an app.'),go:handleInstallClick,hide:inApp},
      {id:'ttl',title:_L('손님 대화가 사라져요','Guest chat disappeared'),body:_L("가입하지 않은 손님과의 대화방은 정한 기간 동안 대화가 없으면 자동으로 삭제돼요. 손님이 그 대화방에서 Google로 가입하면 삭제되지 않아요. 기간은 '{ttl}'에서 바꿀 수 있어요.",'Chats with guests who have not signed up are deleted automatically after the set time without messages. If the guest signs up with Google in that chat, it is not deleted. You can change the time in "{ttl}".',{ttl:_L('게스트 대화방 자동 삭제','Auto-delete guest chats')}),go:openGuestTtlPicker},
      {id:'contact',title:_L('문의하기','Contact us'),body:_L('해결되지 않으면 메일로 알려 주세요. 3영업일 이내에 답해 드려요.','If it is still not solved, email us. We reply within 3 business days.'),
        go:function(){window.location.href='mailto:jinjjabg@gmail.com?subject='+encodeURIComponent('[MANDU] '+_L('문의하기','Contact us'));}}
    ]}
  ];
}
// 손님용: 첫 화면(이름 적기 전)에서 보는 짧은 도움말. '바로 가기' 없음
function _helpGuestCats(){
  return [{icon:'waving_hand',title:_L('처음 오셨나요?','New here?'),items:[
    {id:'g_translate',title:_L('번역은 어떻게 되나요','How does translation work?'),body:_L('내가 쓴 말은 상대의 언어로, 상대의 말은 내 언어로 자동 번역돼요.','What you write is translated into their language automatically, and what they write into yours.')},
    {id:'g_keep',title:_L('대화는 얼마나 보관되나요','How long is the chat kept?'),body:_L('가입하지 않으면 대화방은 일정 기간 뒤 삭제되고, 휴대폰이나 브라우저를 바꾸면 이어서 볼 수 없어요. 대화방에서 Google로 가입하면 이 대화를 계속 볼 수 있어요.',"Without an account, the chat is deleted after a while and can't be opened on another phone or browser. Sign up with Google inside the chat and you can keep viewing it.")},
    {id:'g_signup',title:_L('가입하면 뭐가 좋아요?','What do I get by signing up?'),body:_L('대화가 저장되고, 답장 알림을 받고, 앱에서 이어서 볼 수 있어요.','Your chats are saved, you get reply notifications, and you can continue in the app.')}
  ]}];
}

function closeHelp(){const e=document.getElementById('help-screen');if(e)e.remove();}
function _hEl(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}

function openHelp(){
  closeHelp();
  // 손님(로그인 전·익명)은 짧은 손님용 도움말, 회원은 전체
  const guest=!currentUser||currentUser.isAnonymous;
  const cats=guest?_helpGuestCats():_helpCats();
  const ov=_hEl('div','help-screen');ov.id='help-screen';
  const hd=_hEl('div','help-hd');
  const back=_hEl('button','back-btn');back.appendChild(_hEl('span','ms','arrow_back'));back.onclick=closeHelp;
  hd.appendChild(back);hd.appendChild(_hEl('div','help-title',_L('사용방법','How to use')));
  const body=_hEl('div','help-body');
  cats.forEach(function(cat){
    const items=cat.items.filter(function(it){return !it.hide;});
    if(!items.length)return;
    const ch=_hEl('div','help-cat');ch.appendChild(_hEl('span','ms',cat.icon));ch.appendChild(_hEl('span','',cat.title));
    body.appendChild(ch);
    items.forEach(function(it){
      const box=_hEl('div','help-item');
      const h=_hEl('button','help-item-hd');h.appendChild(_hEl('span','help-item-title',it.title));h.appendChild(_hEl('span','ms help-chev','expand_more'));
      const b=_hEl('div','help-item-body');b.appendChild(_hEl('div','',it.body));
      if(it.go){
        const go=_hEl('button','help-go');go.appendChild(_hEl('span','',_L('바로 가기','Go')));go.appendChild(_hEl('span','ms','arrow_forward'));
        go.onclick=function(){closeHelp();try{it.go();}catch(e){}};
        b.appendChild(go);
      }
      h.onclick=function(){
        const open=!box.classList.contains('open');
        box.classList.toggle('open',open);
        if(open)_funnel('help_'+it.id);   // 펼친 횟수 기록 (손님 첫 화면은 아직 로그인 전이라 기록 안 됨)
      };
      box.appendChild(h);box.appendChild(b);body.appendChild(box);
    });
  });
  ov.appendChild(hd);ov.appendChild(body);document.body.appendChild(ov);
  _funnel('help_open');
}
