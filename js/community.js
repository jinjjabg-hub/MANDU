// MANDU — 번역 커뮤니티 1단계: 번역 고치기 제안 (더 나은 번역 → 내 사전 + 서버 신고)
// index.html에서 불러오는 순서가 중요하다(CLAUDE.md 참고). 이 파일은 함수·상수만 정의하고, 불러오는 순간 실행하는 코드는 없다.
// ══════════════════════════════════════════════════════
//  - "번역이 이상해요"에서 이유를 고르면(js/translate.js askTranslationReport) 제안 시트가 열린다:
//    원문·지금 번역 + 고친 번역 입력칸(최대 300자, 처음엔 지금 번역이 들어 있어 고치기 쉽다)
//  - [보내기]: 내 사전에 저장(origin:'suggest' — 같은 문장이 있으면 새 번역으로 바꿈, js/mydict.js) → 말풍선을 바로 바꾼다
//    → 서버 신고(/api/translate/report)에 suggestion·roomKind 를 함께 보낸다. 지금 번역과 같으면 사전 저장 없이 신고만.
//  - [건너뛰기]: 예전과 똑같이 신고만 보낸다
//  - 손님(익명 로그인)은 내 사전에 쓸 수 없어(firestore.rules) 예전처럼 신고만 한다
// 숨김 스위치: 새 화면은 처음엔 관리자(서버 /api/referral/me 의 isAdmin, js/referral.js _refMe)에게만 보인다.
//   공개할 때는 그 단계의 스위치만 true 로 바꾼다 — suggest: 번역 고치기 제안, feed: 커뮤니티 피드, shared: 공용 번역
// ══════════════════════════════════════════════════════
const COMMUNITY_PUBLIC={suggest:false,feed:false,shared:false};
const SUGGEST_MAX=300;   // 서버(mandu-server server/translate.py TRANSLATION_SUGGESTION_MAX)와 같게

/** @param {'suggest'|'feed'|'shared'} step */
function communityOn(step){return !!COMMUNITY_PUBLIC[step]||!!(_refMe&&_refMe.isAdmin);}
function communityCanSuggest(){return !!currentUser&&!currentUser.isAnonymous&&communityOn('suggest');}

// 지금 방의 종류 — 같은 문장도 가게·수업·일상에서 자연스러운 말이 달라 함께 보낸다
function _communityRoomKind(){
  const d=_currentRoomData||{};
  if(d.storeUid||d.isGuestRoom||String(currentRoomId||'').indexOf('guest_')===0)return 'store';
  if(d.roomType==='lecture')return 'lecture';
  if(d.type==='group')return 'group';
  return 'direct';
}

// 제안 시트 — 바깥을 눌러도 닫지 않는다(쓰던 글이 사라지지 않게). [건너뛰기]·[보내기]로만 닫힌다
function openSuggestSheet(w,reason){
  const tr=w&&w._tr;if(!tr)return;
  closeModSheet();
  const bd=document.createElement('div');bd.id='mod-sheet-bd';bd.className='mod-sheet-bd';
  const sh=document.createElement('div');sh.id='mod-sheet';sh.className='mod-sheet sg-sheet';
  const title=_L('더 자연스러운 번역을 알려 주세요','Suggest a more natural translation');
  const h=document.createElement('div');h.className='mod-sheet-title';h.textContent=title;sh.appendChild(h);
  // 원문·지금 번역은 사람이 쓴 글이라 textContent 로만 넣는다
  [[_L('원문','Original'),tr.orig],[_L('지금 번역','Current translation'),tr.translated]].forEach(function(x){
    const box=document.createElement('div');box.className='sg-quote';
    const lb=document.createElement('div');lb.className='sg-label';lb.textContent=x[0];
    const tx=document.createElement('div');tx.className='sg-text';tx.textContent=String(x[1]||'');
    box.appendChild(lb);box.appendChild(tx);sh.appendChild(box);
  });
  const ta=document.createElement('textarea');ta.className='sg-input';ta.maxLength=SUGGEST_MAX;ta.rows=3;
  ta.value=String(tr.translated||'').slice(0,SUGGEST_MAX);ta.setAttribute('aria-label',title);
  const cnt=document.createElement('div');cnt.className='sg-count';
  const hint=document.createElement('div');hint.className='sg-hint';
  hint.textContent=_L('보내면 내 사전에 저장돼서, 이 문장은 앞으로 고친 번역으로 보여요','It will be saved to My Dictionary, and this sentence will show your version from now on');
  const row=document.createElement('div');row.className='sg-btns';
  const skip=document.createElement('button');skip.className='sg-btn';skip.textContent=_L('건너뛰기','Skip');
  const send=document.createElement('button');send.className='sg-btn sg-send';send.textContent=_L('보내기','Send');
  const sync=function(){cnt.textContent=ta.value.length+'/'+SUGGEST_MAX;send.disabled=!ta.value.trim();};
  ta.oninput=sync;sync();
  skip.onclick=function(){closeModSheet();submitTranslationReport(w,reason);};
  send.onclick=function(){const v=ta.value;closeModSheet();submitTranslationSuggestion(w,reason,v);};
  row.appendChild(skip);row.appendChild(send);
  sh.appendChild(ta);sh.appendChild(cnt);sh.appendChild(hint);sh.appendChild(row);
  document.body.appendChild(bd);document.body.appendChild(sh);
}

// [보내기] — 고친 번역을 내 사전에 저장해 바로 보여 주고, 서버 신고에 함께 보낸다
function submitTranslationSuggestion(w,reason,value){
  const tr=w&&w._tr;if(!tr||!currentUser)return;
  const suggestion=String(value||'').trim().slice(0,SUGGEST_MAX);
  const roomKind=_communityRoomKind();
  // 지금 번역과 같으면 고친 것이 없다 → 내 사전에 저장하지 않고 신고만 (건너뛰기와 같다)
  if(!suggestion||suggestion===String(tr.translated||'').trim()){submitTranslationReport(w,reason,{roomKind:roomKind});return;}
  const body=Object.assign(_trReportBody(w,reason),{suggestion:suggestion,roomKind:roomKind});
  const orig=String(tr.orig||'').trim(),target=tr.target;
  // 내 사전 열쇠의 원문 언어는 화면이 찾을 때와 같은 detectLang 으로 정한다(못 알아내면 'auto', js/mydict.js)
  const saving=upsertMyDictEntry(orig,suggestion,detectLang(orig)||'auto',target,{origin:'suggest',reason:reason});
  refreshMyDictBubbles(orig,target);   // 이 말풍선과 같은 문장의 말풍선을 바로 고친 번역으로
  showToast(_L('고마워요. 이 문장은 이제 고친 번역으로 보여요','Thanks! This sentence now shows your version'));
  saving.then(function(ok){
    if(ok)return;
    refreshMyDictBubbles(orig,target);   // 저장하지 못했다 → 원래 번역으로 되돌린다
    showToast(_L('저장하지 못했어요. 다시 시도해주세요','Could not save. Please try again.'));
  });
  // 고친 번역은 이미 내 사전에 있으니 기다리게 하지 않는다. 서버가 잠들어 있으면 깨는 데 1분쯤 걸려 뒤에서 몇 번 다시 보낸다
  _postTranslationReport(body,[2000,4000,8000,15000,30000]);
}
