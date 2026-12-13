// MANDU — 내 사전
// index.html에서 옮김. 파일 순서가 중요하다: index.html이 불러오는 순서대로 실행된다(CLAUDE.md 참고).
// ══════════════════════════════════════════════════════
// 내 사전 (MY DICT)
// Firestore: users/{uid}/mydict/{id}
// ══════════════════════════════════════════════════════
let myDictCache = {}; // { "ko|en|안녕하세요": {trans:"Hello", id, origin}, ... } — 원문 언어를 못 알아낸 문장은 "auto|en|…"
// myDictCache 가 누구 것인지 — 로그아웃한 뒤 같은 휴대폰의 다른 계정·손님에게 쓰이지 않게
let _myDictUid=null;
function _myDictOwned(){return !!currentUser&&currentUser.uid===_myDictUid;}

// ── 로드 (로그인 직후 js/settings.js updateUIAfterLogin 이 부른다) ──
// 예전엔 부르는 곳이 없어서, 앱을 다시 켜면 내 사전이 비어 있었다(저장은 됐지만 적용·목록이 안 됨)
async function loadMyDict(){
  myDictCache={};_myDictUid=null;
  if(!currentUser||currentUser.isAnonymous)return;   // 손님(익명)은 내 사전을 쓰지 않는다(firestore.rules)
  const uid=currentUser.uid;
  _myDictUid=uid;
  try{
    const snap=await db.collection('users').doc(uid)
      .collection('mydict').get();
    if(!currentUser||currentUser.uid!==uid)return;   // 불러오는 사이 계정이 바뀌었다
    const loaded={};
    snap.forEach(function(doc){
      const d=doc.data();
      if(!d.orig||!d.trans||!d.to)return;
      loaded[(d.from||'auto')+'|'+d.to+'|'+String(d.orig).trim()]={trans:d.trans,id:doc.id,origin:d.origin||''};
    });
    myDictCache=Object.assign(loaded,myDictCache);   // 불러오는 동안 새로 저장한 것은 그대로 둔다
    updateDictCountLabel();
    refreshMyDictBubbles();   // 사전을 받기 전에 그려진 말풍선에도 적용
  }catch(e){console.log('사전 로드 실패',e);}
}

// ── 번역 전 사전 조회 ────────────────────────────────
// fromLang 은 detectLang() 결과 — 못 알아내면 null(스페인어·러시아어 등)이라 'auto' 로 찾는다.
// 그래도 없으면 원문 언어와 상관없이 같은 원문·같은 번역 언어로 저장한 항목을 쓴다
// (직접 고른 언어로 저장한 스페인어·러시아어 표현, 한자만 있는 일본어처럼 앱이 언어를 다르게 짐작한 경우).
function lookupMyDict(text, fromLang, toLang){
  if(!_myDictOwned()||!toLang)return null;
  const t=String(text||'').trim();
  const e=myDictCache[(fromLang||'auto')+'|'+toLang+'|'+t];
  if(e)return e.trans;
  const tail='|'+toLang+'|'+t;
  for(const k in myDictCache){
    if(k.length>tail.length&&k.slice(-tail.length)===tail&&k.indexOf('|')===k.length-tail.length)return myDictCache[k].trans;
  }
  return null;
}

// ── 화면에 번역을 그리기 직전에 내 사전 적용 (js/translate.js _showTranslation) ──
// 내 사전에 있는 문장이면 그 번역을 보여 준다 — 보낼 때 번역(서버가 저장한 번역)·기기에 고정해 둔 번역보다 내 사전이 이긴다.
// 돌려주는 값: {text, engine:'dict', mine:true, base:원래 번역(신고·되돌리기용, 모르면 null)}
// r.noDict: "AI로 다시 번역"처럼 사람이 직접 다른 번역을 요청한 경우는 그대로 둔다.
function _myDictOverride(orig,target,r){
  if(!r||r.noDict||!orig||!target)return r;
  const mine=lookupMyDict(orig,detectLang(orig),target);
  if(!mine)return r;
  const same=r.text===mine&&r.engine==='dict';
  return {text:mine,engine:'dict',mine:true,base:same?null:{text:r.text,engine:r.engine}};
}

// ── 화면에 떠 있는 말풍선에 내 사전을 다시 적용 (불러오기·저장·삭제 직후) ──
// orig·to 를 주면 그 문장만 — 지운 문장은 원래 번역으로 돌아간다.
function refreshMyDictBubbles(orig,to){
  const box=document.getElementById('messages');if(!box)return;
  box.querySelectorAll('.msg-wrap').forEach(function(/** @type {any} */w){
    const tr=w._tr;
    if(!tr||!tr.bubble||!tr.line)return;
    if(orig?(String(tr.orig).trim()!==orig||tr.target!==to):tr.noDict)return;
    const base=tr.base||{text:tr.translated,engine:tr.engine};
    const server=tr.server;
    _showTranslation(w,tr.bubble,tr.line,tr.orig,{text:base.text,engine:base.engine},tr.target,tr.ctx);
    if(server)w._tr.server=true;
  });
}

// ── 저장하거나 바꾸기 (번역 고치기 제안 js/community.js) ──
// 같은 원문·언어가 이미 있으면 새 번역으로 바꾼다. extra: {origin:'suggest', reason} 처럼 함께 저장할 칸
// 화면에는 부르는 즉시 적용되고(첫 await 전에 myDictCache 를 바꾼다) 저장은 뒤에서 한다 —
// 연결이 느리면 Firestore 저장 완료가 늦게 오기 때문. 저장에 실패하면 되돌리고 false.
async function upsertMyDictEntry(orig,trans,from,to,extra){
  if(!currentUser||currentUser.isAnonymous)return false;
  orig=String(orig||'').trim();trans=String(trans||'').trim();from=from||'auto';
  if(!orig||!trans||!to)return false;
  if(!_myDictOwned()){myDictCache={};_myDictUid=currentUser.uid;}
  const key=from+'|'+to+'|'+orig;
  const col=db.collection('users').doc(currentUser.uid).collection('mydict');
  const data=Object.assign({orig:orig,trans:trans,from:from,to:to,createdAt:firebase.firestore.FieldValue.serverTimestamp()},extra||{});
  const prev=myDictCache[key];
  const entry={trans:trans,id:(prev&&prev.id)||'',origin:data.origin||''};
  myDictCache[key]=entry;
  updateDictCountLabel();
  try{
    if(entry.id)await col.doc(entry.id).set(data);
    else entry.id=(await col.add(data)).id;
    return true;
  }catch(e){
    console.log('사전 저장 실패',e);
    if(myDictCache[key]===entry){if(prev)myDictCache[key]=prev;else delete myDictCache[key];}
    updateDictCountLabel();
    return false;
  }
}

// ── 레이블 업데이트 ──────────────────────────────────
function updateDictCountLabel(){
  const n=Object.keys(myDictCache).length;
  const el=document.getElementById('dict-count-lbl');
  if(el)el.textContent=n>0?t('dict_count_label').replace('{n}',n):t('settings_row_dict_sub_default');
}

// ── 시트 열기/닫기 ──────────────────────────────────
function showDictSheet(){
  renderDictList();
  document.getElementById('dict-backdrop').classList.add('open');
  document.getElementById('dict-sheet').classList.add('open');
  document.getElementById('dict-input').value='';
  document.getElementById('dict-preview').textContent='';
}
function closeDictSheet(){
  document.getElementById('dict-backdrop').classList.remove('open');
  document.getElementById('dict-sheet').classList.remove('open');
}

// ── 미리보기 (디바운스) ─────────────────────────────
let _dictTimer=null;
function dictPreviewDebounced(){
  clearTimeout(_dictTimer);
  _dictTimer=setTimeout(dictPreview,600);
}
async function dictPreview(){
  const text=document.getElementById('dict-input').value.trim();
  const to=document.getElementById('dict-to').value;
  const el=document.getElementById('dict-preview');
  if(!text){el.textContent='';return;}
  el.textContent=_L('번역 중...','Translating...');
  const result=await translate(text,to,{source:'dict_preview'});
  el.textContent=result?('→ '+result):_L('번역 실패','Translation failed');
}

// ── 저장 ────────────────────────────────────────────
async function addDictEntry(){
  const orig=document.getElementById('dict-input').value.trim();
  const from=document.getElementById('dict-from').value;
  const to=document.getElementById('dict-to').value;
  const previewEl=document.getElementById('dict-preview');
  if(!orig){showToast(_L('표현을 입력해주세요','Please enter a phrase'));return;}
  if(from===to){showToast(_L('출발 언어와 도착 언어가 같아요','The two languages are the same'));return;}
  if(!currentUser)return;

  previewEl.textContent=_L('번역 중...','Translating...');
  const trans=await translate(orig,to,{source:'dict_save'});
  if(!trans){showToast(_L('번역 실패. 다시 시도해요','Translation failed. Please try again'));previewEl.textContent='';return;}

  const key=from+'|'+to+'|'+orig;
  if(myDictCache[key]){showToast(_L('이미 등록된 표현이에요','This phrase is already saved'));return;}

  try{
    const ref=await db.collection('users').doc(currentUser.uid)
      .collection('mydict').add({
        orig,trans,from,to,
        createdAt:firebase.firestore.FieldValue.serverTimestamp()
      });
    if(!_myDictOwned()){myDictCache={};_myDictUid=currentUser.uid;}
    myDictCache[key]={trans,id:ref.id,origin:''};
    document.getElementById('dict-input').value='';
    previewEl.textContent='';
    showToast(_L('저장됐어요','Saved'));
    renderDictList();
    updateDictCountLabel();
  }catch(e){showToast(_L('저장 실패','Could not save'));}
}

// ── 삭제 ────────────────────────────────────────────
async function deleteDictEntry(key){
  if(!currentUser||!myDictCache[key])return;
  const id=myDictCache[key].id;
  try{
    await db.collection('users').doc(currentUser.uid)
      .collection('mydict').doc(id).delete();
    delete myDictCache[key];
    showToast(_L('삭제됐어요','Deleted'));
    renderDictList();
    updateDictCountLabel();
    const parts=key.split('|');
    refreshMyDictBubbles(parts.slice(2).join('|'),parts[1]);   // 떠 있는 말풍선은 원래 번역으로
  }catch(e){showToast(_L('삭제 실패','Could not delete'));}
}

// ── 목록 렌더 ────────────────────────────────────────
const LANG_NAMES={ko:'한국어',en:'English',ja:'日本語',zh:'中文',es:'Español',fr:'Français',de:'Deutsch',vi:'Tiếng Việt',th:'ภาษาไทย',mn:'Монгол',hi:'हिन्दी',pt:'Português',ar:'العربية',id:'Indonesia',it:'Italiano',da:'Dansk',ru:'Русский','zh-TW':'繁體中文',tr:'Türkçe',uz:'Oʻzbekcha',si:'සිංහල',ta:'தமிழ்',ne:'नेपाली',km:'ខ្មែរ',my:'မြန်မာ'};
function renderDictList(){
  const list=document.getElementById('dict-list');
  const keys=Object.keys(myDictCache);
  if(keys.length===0){
    list.innerHTML='<div class="dict-empty">'+_L('아직 등록된 표현이 없어요','No saved phrases yet')+'<br>'+_L('자주 쓰는 말을 저장해보세요','Save phrases you use often')+'</div>';
    return;
  }
  list.innerHTML='<div style="padding:6px 16px 2px;font-size:11px;font-weight:700;color:var(--outline);letter-spacing:1px;">'+_L('{n}개 등록됨','{n} saved',{n:keys.length})+'</div>';
  keys.forEach(function(key){
    const parts=key.split('|');
    const from=parts[0],to=parts[1],orig=parts.slice(2).join('|');   // 원문에 | 가 있어도 잘리지 않게
    const trans=myDictCache[key].trans;
    const mark=myDictCache[key].origin==='suggest'?'✏️ ':'';   // 번역 고치기(js/community.js)로 저장한 것
    const item=document.createElement('div');
    item.className='dict-item';
    item.innerHTML=
      '<div class="dict-pair">'+
        '<div class="dict-orig">'+mark+_esc(orig)+'</div>'+
        '<div class="dict-trans">'+_esc(from==='auto'?'🌐':(LANG_NAMES[from]||from))+' → '+_esc(LANG_NAMES[to]||to)+' · '+_esc(trans)+'</div>'+
      '</div>'+
      '<button class="dict-del">'+
        '<span class="ms" style="font-size:18px !important;">delete</span>'+
      '</button>';
    item.querySelector('.dict-del').onclick=function(){deleteDictEntry(key);};
    list.appendChild(item);
  });
}

