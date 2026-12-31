// MANDU — 앱 초기화(Firebase 설정), 공통 상태 변수, 주소(URL) 값 읽기, 온보딩, 테마, 아이콘 스타일, 내 링크·QR
// index.html에서 옮김. 파일 순서가 중요하다: index.html이 불러오는 순서대로 실행된다(CLAUDE.md 참고).
const BASE_URL='https://mandu.bizmy.net/';
// 서버(mandu-server, Render) 주소 — 서버를 옮기면 여기 한 곳만 바꾼다. 모든 js/ 파일이 이 값을 쓴다.
const SERVER_URL='https://mandu-server.onrender.com';
const LANG_FLAGS={ko:'🇰🇷',en:'🇺🇸',ja:'🇯🇵',zh:'🇨🇳',es:'🇪🇸',fr:'🇫🇷',de:'🇩🇪',vi:'🇻🇳',th:'🇹🇭',mn:'🇲🇳',hi:'🇮🇳',pt:'🇧🇷',ar:'🇸🇦',id:'🇮🇩',it:'🇮🇹',da:'🇩🇰',ru:'🇷🇺','zh-TW':'🇹🇼',tr:'🇹🇷',uz:'🇺🇿',si:'🇱🇰',ta:'🇱🇰',ne:'🇳🇵',km:'🇰🇭',my:'🇲🇲'};

// 모든 js/ 파일을 다 불러온 뒤에 실행할 일.
// 파일을 나눠 불러오므로, 로그인 상태 처리처럼 '나중에' 실행되는 코드를 불러오는 도중에 등록하면
// 뒤쪽 파일을 불러오기 전에 실행돼 "함수가 없다" 오류가 날 수 있다. 그런 등록은 이걸로 감싼다(js/ready.js가 실행시킴).
let _allLoaded=false;
const _whenAllLoadedQueue=[];
function whenAllLoaded(fn){if(_allLoaded)fn();else _whenAllLoadedQueue.push(fn);}

firebase.initializeApp({
  apiKey:"AIzaSyAmebb0FQ4MxywQlMGgm8zrL2Ta97eskbo",
  authDomain:"mandutok.firebaseapp.com",
  projectId:"mandutok",
  storageBucket:"mandutok.firebasestorage.app",
  messagingSenderId:"1035686595939",
  appId:"1:1035686595939:web:bea62dd7797325cff41756"
});

const auth=firebase.auth();
const db=firebase.firestore();
const provider=new firebase.auth.GoogleAuthProvider();
let messaging=null;
try{if(firebase.messaging.isSupported())messaging=firebase.messaging();}catch(e){}

let currentUser=null,currentRoomId=null,currentRoomMembers=[];
let unsubMsg=null,unsubRoom=null,lastMyMsgWrap=null;
let heartbeatInterval=null,selectedUsers=[],usersMap={},myContactUids=new Set();
// 친구 관리: friends/{내 uid} = {added:{uid:ms}, hidden:{uid:ms}, fav:{uid:ms}} — 본인만 읽고 쓴다
let myFriendData={added:{},hidden:{},fav:{}},_roomContactUids=new Set(),_profileUnsubs={},_usersLoadedFor=null,_unsubFriends=null;
let currentTab='chats',isGuest=false,guestMsgCount=0,hostUID=null;
let currentManduid=null; // ← 새로 추가
let _pendingNewUser=null; // ← 최초 로그인 언어선택 대기용

// URL 파라미터 파싱 — ?u=만두ID 방식 추가
const urlParams=new URLSearchParams(window.location.search);
hostUID=urlParams.get('host'); // 기존 호환
let guestManduidParam=urlParams.get('u'); // 새 방식 (카카오 로그인에서 돌아올 때 복원하므로 let)
// 추천인 기억: 추천 링크(?ref=ID)나 손님 링크·QR(?u=ID)로 처음 들어온 사람의 ID — 가입하면 자동으로 추천인 기록.
// 가장 먼저 소개한 사람을 7일 동안 기억한다(먼저 들어온 링크 우선).
(function(){
  const r=(urlParams.get('ref')||urlParams.get('u')||'').toLowerCase().replace(/^@/,'');
  if(!/^[a-z0-9_]{3,20}$/.test(r))return;
  try{
    const old=JSON.parse(localStorage.getItem('mandu_ref')||'null');
    if(old&&old.id&&Date.now()-old.at<7*864e5)return;
    localStorage.setItem('mandu_ref',JSON.stringify({id:r,at:Date.now()}));
  }catch(e){}
})();
let forceDM=urlParams.get('dm')==='1'; // 개인 QR·링크·비즈홈 링크: 직원 등록과 상관없이 1:1 개인톡방으로 연다
// 매장 QR(테이블 인쇄물): 직원 등록과 상관없이 매장 대화방으로 연다. 둘 다 없는 예전 링크(?u=ID)는 직원 등록 여부로 정한다.
let forceStore=!forceDM&&urlParams.get('store')==='1';
const joinCode=(urlParams.get('join')||'').replace(/[^A-Za-z0-9_-]/g,'').slice(0,40)||null; // 그룹 초대 링크·QR
isGuest=!!(hostUID||guestManduidParam||joinCode);

// ── 온보딩 ────────────────────────────────────────────────
// 온보딩(소개 3장)은 없앴다 — 가입 단계를 줄이려고. 소개 한 줄은 로그인 화면에 있다(index.html .login-intro).

// ── 테마 ──────────────────────────────────────────────────
function initTheme(){
  const t=localStorage.getItem('mandu_theme')||'light';
  document.documentElement.setAttribute('data-theme',t);
  ['dark-toggle','profile-dark-toggle'].forEach(id=>{
    const el=document.getElementById(id);
    if(el)el.className='toggle '+(t==='dark'?'on':'');
  });
}
function toggleTheme(){
  const t=localStorage.getItem('mandu_theme')||'light';
  const nt=t==='dark'?'light':'dark';
  localStorage.setItem('mandu_theme',nt);
  document.documentElement.setAttribute('data-theme',nt);
  ['dark-toggle','profile-dark-toggle'].forEach(id=>{
    const el=document.getElementById(id);
    if(el)el.className='toggle '+(nt==='dark'?'on':'');
  });
}
initTheme();

// ── 아이콘 스타일 ─────────────────────────────────────────
// 기기별 저장(다크 모드와 같은 방식). 기본 = 선(line)
const ICON_STYLES=['line','duotone','glass','clay','color','paper','doodle','chrome','block'];
const ICON_STYLE_NAMES={ko:{line:'선',duotone:'듀오톤',glass:'글래스',clay:'클레이 3D',color:'컬러',paper:'페이퍼',doodle:'손그림',chrome:'크롬',block:'3D 블록'},
  en:{line:'Line',duotone:'Duotone',glass:'Glass',clay:'Clay 3D',color:'Color',paper:'Paper',doodle:'Doodle',chrome:'Chrome',block:'3D Block'}};
const ICON_STYLE_TITLE={ko:'아이콘 스타일',en:'Icon style',ja:'アイコンスタイル',zh:'图标样式',es:'Estilo de iconos',fr:'Style des icônes',de:'Symbolstil',vi:'Kiểu biểu tượng',th:'รูปแบบไอคอน',mn:'Дүрс тэмдгийн загвар',hi:'आइकन शैली',pt:'Estilo dos ícones',ar:'نمط الأيقونات',id:'Gaya ikon',it:'Stile icone',da:'Ikonstil',ru:'Стиль значков'};
const ICON_TILE_COLORS=['#8b5cf6','#ec4899','#3b82f6','#22c55e','#f97316','#14b8a6','#eab308','#6366f1'];
const ICON_BLOCK_COLORS=['#f08a4b','#8e6bd8','#ef6b6b','#f2c14e','#4fb8c4','#6cbf73','#e86f9c','#4f93d2'];
function _iconStyle(){let v='line';try{v=localStorage.getItem('mandu_icon_style')||'line';}catch(e){}return ICON_STYLES.indexOf(v)>=0?v:'line';}
function _iconStyleName(k){const L=(typeof _uiLang!=='undefined'&&_uiLang==='ko')?'ko':'en';return ICON_STYLE_NAMES[L][k];}
function _paintIconTiles(){
  // 컬러 스타일용: 설정 아이콘마다 순서대로 다른 색 지정
  const pal=_iconStyle()==='block'?ICON_BLOCK_COLORS:ICON_TILE_COLORS;
  document.querySelectorAll('#main-screen .settings-icon-wrap').forEach(function(el,i){el.style.setProperty('--tile',pal[i%pal.length]);el.setAttribute('data-alt',String(i%2));});
}
function _updateIconStyleRow(){
  const lang=(typeof _uiLang!=='undefined')?_uiLang:'ko';
  const lb=document.getElementById('icon-style-label');if(lb)lb.textContent=ICON_STYLE_TITLE[lang]||ICON_STYLE_TITLE.en;
  const sb=document.getElementById('icon-style-sub');if(sb)sb.textContent=_iconStyleName(_iconStyle());
}
function applyIconStyle(k){
  if(ICON_STYLES.indexOf(k)<0)k='line';
  try{localStorage.setItem('mandu_icon_style',k);}catch(e){}
  if(k==='line')document.documentElement.removeAttribute('data-icons');
  else document.documentElement.setAttribute('data-icons',k);
  _paintIconTiles();_updateIconStyleRow();
}
function openIconStylePicker(){
  closeModSheet();
  const cur=_iconStyle();
  const lang=(typeof _uiLang!=='undefined')?_uiLang:'ko';
  const bd=document.createElement('div');bd.id='mod-sheet-bd';bd.className='mod-sheet-bd';bd.onclick=closeModSheet;
  const sh=document.createElement('div');sh.id='mod-sheet';sh.className='mod-sheet ist-sheet';
  const h=document.createElement('div');h.className='mod-sheet-title';h.textContent=ICON_STYLE_TITLE[lang]||ICON_STYLE_TITLE.en;sh.appendChild(h);
  ICON_STYLES.forEach(function(k){
    const b=document.createElement('button');b.className='ist-pick ist-'+k;
    const pal=k==='block'?ICON_BLOCK_COLORS:ICON_TILE_COLORS;
    let tiles='';['forum','group','settings'].forEach(function(ic,i){tiles+='<div class="ist-tile" data-alt="'+(i%2)+'" style="--tile:'+pal[i]+'"><span class="ms">'+ic+'</span></div>';});
    b.innerHTML='<div class="ist-tiles">'+tiles+'</div><span class="ist-name"></span><span class="ms ist-check">'+(k===cur?'check_circle':'')+'</span>';
    b.querySelector('.ist-name').textContent=_iconStyleName(k);
    b.onclick=function(){closeModSheet();applyIconStyle(k);};
    sh.appendChild(b);
  });
  const c=document.createElement('button');c.className='mod-sheet-btn cancel';c.textContent=_L('취소','Cancel');c.onclick=closeModSheet;sh.appendChild(c);
  document.body.appendChild(bd);document.body.appendChild(sh);
}
try{applyIconStyle(_iconStyle());}catch(e){}

function showToast(msg){
  const el=document.getElementById('toast');
  el.textContent=msg;
  el.classList.add('show');
  setTimeout(()=>el.classList.remove('show'),2200);
}
// ── 여러 화면이 같이 쓰는 도우미 ──
// 서버에 보내기. needAuth: 로그인한 사람으로. 돌려주는 값 {ok, status, data}
async function _serverPost(path,body,needAuth){
  for(let attempt=0;attempt<3;attempt++){
    try{
      const headers={'Content-Type':'application/json'};
      if(needAuth)headers.Authorization='Bearer '+await currentUser.getIdToken();
      const res=await fetch(SERVER_URL+path,{method:'POST',headers:headers,body:JSON.stringify(body)});
      if(res.ok)return {ok:true,data:await res.json()};
      if(res.status<500){let d=null;try{d=await res.json();}catch(e){}return {ok:false,status:res.status,data:d};}
    }catch(e){}
    if(attempt<2)await new Promise(function(r){setTimeout(r,2500+attempt*2500);}); // 서버가 잠들어 있으면 깨어날 때까지
  }
  return {ok:false,status:0};
}

// 사람이 입력한 글을 HTML 문자열에 넣을 때 (CLAUDE.md)
function _esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
// 외부에서 온 주소는 http(s)만 허용 — javascript: 같은 위험한 주소 차단 (XSS 방지)
function _safeUrl(u){u=String(u==null?'':u).trim();return /^https?:\/\//i.test(u)?u:'';}
function _avatarInto(el,url){el.textContent='';url=_safeUrl(url);if(url){const img=document.createElement('img');img.src=url;img.alt='';el.appendChild(img);}else el.innerHTML='<span class="ms">person</span>';}

// ── 링크 생성 (핵심 변경) ─────────────────────────────────
// QR은 두 종류: 개인(친구 추가처럼 1:1, &dm=1) · 매장(손님 상담방, &store=1 — 매장 설정의 테이블 QR)
function _myLinkBase(){
  if(currentManduid) return BASE_URL+'?u='+currentManduid;
  if(currentUser) return BASE_URL+'?host='+currentUser.uid;
  return '';
}
function getMyLink(){const b=_myLinkBase();return b?b+'&dm=1':BASE_URL;}
function getMyStoreLink(){const b=_myLinkBase();return b?b+'&store=1':BASE_URL;}
function copyStoreLink(){
  if(!currentUser){showToast(t('toast_login_required'));return;}
  const link=getMyStoreLink();
  navigator.clipboard.writeText(link)
    .then(function(){showToast(_L('매장 링크를 복사했어요','Store link copied'));})
    .catch(function(){prompt(_L('매장 링크 복사','Copy store link')+':',link);});
}

function copyMyLink(){
  if(!currentUser){showToast(t('toast_login_required'));return;}
  const link=getMyLink();
  navigator.clipboard.writeText(link)
    .then(()=>showToast(t('toast_mylink_copied')))
    .catch(()=>prompt(t('copy_link_btn')+':',link));
}

function copyInviteLink(){
  navigator.clipboard.writeText(BASE_URL)
    .then(()=>showToast(t('toast_invite_copied')))
    .catch(()=>prompt(t('copy_link_btn')+':',BASE_URL));
}

// ── QR 코드 ───────────────────────────────────────────────
let qrInstances={};

function generateQR(elementId, link, size){
  const el=document.getElementById(elementId);
  if(!el)return;
  el.innerHTML=''; // 기존 QR 초기화
  try{
    qrInstances[elementId]=new QRCode(el,{
      text:link,
      width:size||200,
      height:size||200,
      colorDark:'#6b38d4',
      colorLight:'#ffffff',
      correctLevel:QRCode.CorrectLevel.M
    });
  }catch(e){console.log('QR 생성 오류:',e);}
}

function updateQRImages(){
  const link=getMyLink();
  generateQR('qr-image',link,200);
  generateQR('profile-qr',link,150);
  const idText='@'+(currentManduid||'—');
  ['qr-manduid-text','profile-manduid-display'].forEach(id=>{
    const el=document.getElementById(id);if(el)el.textContent=idText;
  });
  const linkEl=document.getElementById('qr-link-text');
  if(linkEl)linkEl.textContent=link;
}

function showQR(){
  updateQRImages();
  document.getElementById('qr-backdrop').classList.add('open');
  document.getElementById('qr-sheet').classList.add('open');
}
function closeQR(){
  document.getElementById('qr-backdrop').classList.remove('open');
  document.getElementById('qr-sheet').classList.remove('open');
}
// 화면의 QR 을 그림 파일로 저장. 둘레에 흰 여백을 두고 3배로 키운다 — 여백이 없으면 까만 바탕의 사진첩에서 열었을 때 카메라가 읽지 못한다
function saveQrImage(elementId,fileName){
  const qr=/** @type {HTMLCanvasElement|null} */(document.querySelector('#'+elementId+' canvas'));
  if(!qr)return false;
  const k=3,pad=24*k,c=document.createElement('canvas');
  c.width=qr.width*k+pad*2;c.height=qr.height*k+pad*2;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
  ctx.imageSmoothingEnabled=false;ctx.drawImage(qr,pad,pad,qr.width*k,qr.height*k);
  const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download=fileName;a.click();
  showToast(t('toast_qr_saved'));
  return true;
}
function downloadQR(){
  if(!saveQrImage('qr-image','mandu-qr-'+(currentManduid||'code')+'.png'))showToast(t('toast_qr_open_first'));
}

