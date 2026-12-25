// MANDU — 대화 내보내기: 지금 연 대화방의 대화를 텍스트 파일(.txt)로 저장·공유
// index.html에서 불러오는 순서가 중요하다(CLAUDE.md 참고). 이 파일은 함수만 정의하고, 불러오는 순간 실행하는 코드는 없다.
// ══════════════════════════════════════════════════════
//  - 대화방 메뉴(⋮) > '대화 내보내기' → 기간 고르기 → 메시지를 모아 파일을 만들고 → 저장하기·공유하기.
//    (공유 창은 버튼을 누른 직후에만 열 수 있어서, 파일을 다 만든 뒤 버튼을 다시 보여 준다)
//  - 내가 볼 수 있는 메시지만: 방에 들어온 시각(joinedAt) 뒤만 부르고, 서버(firestore.rules)도 그 전 메시지는 읽지 못하게 막는다.
//    화면에서 안 보이는 것(차단한 사람의 글, 지운 메시지의 내용)은 파일에도 없다.
//  - 번역을 새로 하지 않는다(번역 글자 차감 없음): 받은 글은 내 언어 번역, 내가 쓴 글은 상대에게 간 번역.
//    저장된 번역이 없으면 '없음'으로 적는다.
//  - 인터넷에서만 읽는다(source:'server') — 끊긴 채로 일부만 든 파일이 만들어지지 않게.
//  - 맨 앞 BOM + UTF-8: 윈도 메모장·엑셀에서도 한글·중국어·아랍어가 깨지지 않는다.
//  - 파일이 '법적 증거'라는 식의 표현은 화면에도 파일에도 쓰지 않는다.
// ══════════════════════════════════════════════════════
const EXPORT_PAGE=500;
const EXPORT_MAX=10000;   // 파일 하나에 넣는 메시지 수 (메시지마다 파이어스토어 읽기 1번) — 넘으면 최근 것부터 넣고 알려 준다
let _exportBusy=false;

function openChatExport(){
  const room=currentRoomId,d=_currentRoomData;if(!currentUser||!room||!d)return;
  const last=function(days){return function(){_runExport(room,_exportDay(-days+1),null);};};
  _modSheet(_L('내보낼 기간을 골라 주세요. 날짜·시간, 보낸 사람, 원문, 번역문이 텍스트 파일로 저장돼요.','Choose a period. Date, time, sender, original text and translation are saved to a text file.'),[
    {icon:'calendar_month',label:_L('최근 7일','Last 7 days'),fn:last(7)},
    {icon:'calendar_month',label:_L('최근 30일','Last 30 days'),fn:last(30)},
    {icon:'calendar_month',label:_L('최근 1년','Last year'),fn:last(365)},
    {icon:'history',label:_L('전체 대화','Entire chat'),fn:function(){_runExport(room,null,null);}},
    {icon:'date_range',label:_L('날짜 직접 고르기','Choose dates'),fn:function(){_exportPickDates(room);}}
  ]);
}
// 오늘에서 n일 옮긴 날의 0시 (휴대폰 시간대)
function _exportDay(n){const x=new Date();return new Date(x.getFullYear(),x.getMonth(),x.getDate()+n);}
function _exportPickDates(room){
  const inp=function(day){const i=document.createElement('input');i.type='date';i.value=_exportYmd(day);i.max=_exportYmd(new Date());return i;};
  const a=inp(_exportDay(-29)),b=inp(new Date());
  _modSheet(_L('날짜 직접 고르기','Choose dates'),[{icon:'download',label:_L('파일 만들기','Create file'),fn:function(){
    const at=function(v,plus){const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(v);return m?new Date(+m[1],+m[2]-1,+m[3]+plus):null;};
    const from=at(a.value,0),to=at(b.value,1);
    if(!from||!to||from>=to){showToast(_L('날짜를 다시 확인해주세요','Please check the dates'));_exportPickDates(room);return;}
    _runExport(room,from,to);
  }}]);
  const row=document.createElement('div');row.className='export-dates';
  row.appendChild(a);row.appendChild(document.createTextNode('~'));row.appendChild(b);
  document.querySelector('#mod-sheet .mod-sheet-title').after(row);
}
function _exportYmd(x){return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');}
function _exportTime(x){return _exportYmd(x)+' '+String(x.getHours()).padStart(2,'0')+':'+String(x.getMinutes()).padStart(2,'0');}

// from 이상 to 미만의 메시지를 모아 파일을 만들고 저장·공유 버튼을 보여 준다
async function _runExport(room,from,to){
  if(_exportBusy||room!==currentRoomId)return;
  _exportBusy=true;
  showToast(_L('대화를 모으는 중이에요…','Collecting messages…'));
  try{
    const data=_currentRoomData||{},lang=/** @type {any} */(document.getElementById('my-lang')).value,title=_roomTitle(room,data,{orig:true});   // 파일은 남에게 보낼 수 있으므로 나만 보는 이름은 쓰지 않는다 (js/peer-nick.js)
    const got=await _exportFetch(room,data,from,to);
    if(room!==currentRoomId)return;
    if(!got.list.length){showToast(_L('이 기간에는 메시지가 없어요','No messages in this period'));return;}
    const old=await _exportOldTranslations(got.list,lang);
    if(room!==currentRoomId)return;
    const out=_exportText(got.list,{data:data,lang:lang,title:title,from:from,to:to,more:got.more,old:old});
    _exportReady(out,title,got);
  }catch(e){
    console.warn('대화 내보내기 실패:',e);
    showToast(_L('대화를 가져오지 못했어요. 인터넷 연결을 확인하고 다시 시도해주세요','Could not get the messages. Check your connection and try again.'));
  }finally{_exportBusy=false;}
}
// 최근 것부터 나눠 읽어 시간 순서로 돌려준다. more: EXPORT_MAX 를 넘어 앞부분을 넣지 못했다
async function _exportFetch(room,data,from,to){
  const joined=((data&&data.joinedAt)||{})[currentUser.uid],joinedMs=joined&&joined.toMillis?joined.toMillis():0;
  let q=/** @type {any} */(db.collection('rooms').doc(room).collection('messages'));
  if(joinedMs&&(!from||joinedMs>from.getTime()))q=q.where('createdAt','>=',joined);   // 들어오기 전 메시지는 부르지 않는다(보안 규칙도 막는다)
  else if(from)q=q.where('createdAt','>=',from);
  if(to)q=q.where('createdAt','<',to);
  q=q.orderBy('createdAt','desc');
  const list=[];let last=null,more=false;
  for(;;){
    const snap=await (last?q.startAfter(last):q).limit(EXPORT_PAGE).get({source:'server'});
    snap.docs.forEach(function(x){list.push(Object.assign(x.data(),{_id:x.id}));});
    if(snap.docs.length<EXPORT_PAGE)break;
    last=snap.docs[snap.docs.length-1];
    if(list.length>=EXPORT_MAX){more=!(await q.startAfter(last).limit(1).get({source:'server'})).empty;break;}
  }
  return {list:list.reverse(),more:more};
}
// 읽을 때 번역한 예전 메시지: 이 기기에 저장된 번역 → 없으면 내 계정 백업(trcache)에서 한꺼번에. {원문: 번역}
async function _exportOldTranslations(list,lang){
  const out=new Map(),need={};
  if(!lang)return out;
  list.forEach(function(d){
    if(!d.text||d.deleted||(d.translations||{})[lang]||(d.type!=='system'&&_speakerUid(d)===currentUser.uid))return;
    const c=getCachedTranslation(d.text,lang);
    if(c)out.set(d.text,c.text);
    else if(!isSkippable(d.text)&&detectLang(d.text)!==lang)need[_trHash(lang+'|'+d.text)]=d.text;
  });
  const ids=Object.keys(need),jobs=[];
  const col=db.collection('users').doc(currentUser.uid).collection('trcache');
  for(let i=0;i<ids.length;i+=30)jobs.push(ids.slice(i,i+30));
  for(let i=0;i<jobs.length;i+=8)await Promise.all(jobs.slice(i,i+8).map(function(part){
    return col.where(firebase.firestore.FieldPath.documentId(),'in',part).get().then(function(s){
      s.forEach(function(x){const v=x.data();if(v.t&&v.l===lang)out.set(need[x.id],v.t);});
    });
  }));
  return out;
}

// ── 파일 내용 ──
// 사람이 쓴 글이 여러 줄이면 다음 줄부터 들여 쓴다 — 글 속에 '[날짜] 이름'을 적어 다른 사람 말처럼 보이게 하지 못하게
function _exportLines(s){return String(s||'').replace(/\r\n?|[\u2028\u2029\u0085\v\f]/g,'\n').replace(/[\u0000-\u0008\u000e-\u001f\u007f]/g,'').split('\n').join('\n    ');}
function _exportName(s){return String(s||'').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();}
function _exportText(list,o){
  const me=currentUser.uid,rows=[];let n=0,blocked=0;
  const trLabel=function(l){return _L('번역','Translation')+'('+(LANG_NAMES[l]||l)+'): ';};
  list.forEach(function(d){
    const at=d.createdAt&&d.createdAt.toDate?'['+_exportTime(d.createdAt.toDate())+'] ':'';
    if(d.type==='system'){
      const s=typeof d.keepDays==='number'?keepNoteText(d.keepDays):(o.old.get(d.text)||d.text);
      rows.push(at+'— '+_exportLines(s));return;
    }
    const who=_speakerUid(d),mine=who===me;
    if(!mine&&isBlocked(who)){blocked++;return;}
    n++;
    const marks=[];
    if(d.auto)marks.push(_L('자동 메시지','Auto message'));
    if(d.spokenBy)marks.push(_L('가게 화면에서 말함',"Said on the shop's screen"));
    if(d.edited&&!d.deleted)marks.push(_msgEditedLabel());
    const out=[at+_exportName(_memberLabel(o.data,who,d.displayName,{orig:true}))+(marks.length?' ('+marks.join(', ')+')':'')];
    if(d.deleted)out.push(_msgDeletedLabel());
    else{
      if(d.sticker)out.push('['+_stickerLabel()+']');
      if(d.imageUrl)out.push('['+_L('사진','Photo')+'] '+_exportName(_safeUrl(d.imageUrl)));
      if(d.fileUrl)out.push('['+_L('파일','File')+'] '+_exportName(d.fileName)+' '+_exportName(_safeUrl(d.fileUrl)));
      if(d.text&&!(d.sticker&&/^\[.*\]$/.test(d.text))){
        out.push(_L('원문','Original')+': '+_exportLines(d.text));
        const tr=d.translations||{};
        if(mine)Object.keys(tr).sort().forEach(function(l){if(tr[l]&&tr[l]!==d.text)out.push(trLabel(l)+_exportLines(tr[l]));});
        else if(o.lang){
          const t0=tr[o.lang]||o.old.get(d.text);   // 화면과 같은 번역(내 사전에서 고친 것 포함)
          if(t0&&t0!==d.text)out.push(trLabel(o.lang)+_exportLines(_myDictOverride(d.text,o.lang,{text:t0,engine:'google'}).text));
          else if(!t0&&!isSkippable(d.text)&&detectLang(d.text)!==o.lang)out.push(trLabel(o.lang)+_L('없음','none'));
        }
      }
    }
    rows.push(out.join('\n'));
  });
  const first=list[0].createdAt.toDate(),end=list[list.length-1].createdAt.toDate();
  const off=-new Date().getTimezoneOffset(),p2=function(x){return String(x).padStart(2,'0');};
  const zone='UTC'+(off<0?'-':'+')+p2(Math.floor(Math.abs(off)/60))+':'+p2(Math.abs(off)%60);
  const names=(o.data.members||[]).map(function(u){return _exportName(_memberLabel(o.data,u,'',{orig:true}));});
  const head=['MANDU · '+_L('대화 내보내기','Export chat'),
    _L('대화방','Chat')+': '+_exportName(o.title),
    _L('참여자','Members')+': '+names.join(', '),
    _L('기간','Period')+': '+_exportYmd(o.from&&!o.more?o.from:first)+' ~ '+_exportYmd(o.to?new Date(o.to.getTime()-1):o.from?new Date():end),
    _L('메시지 수','Messages')+': '+n,
    _L('저장한 시각','Saved at')+': '+_exportTime(new Date())+' ('+zone+')',
    _L('저장한 사람의 화면에서 볼 수 있는 메시지만 들어 있어요.','Contains only messages visible to the person who saved it.')];
  if(blocked)head.push(_L('차단한 사용자의 메시지 {n}개는 넣지 않았어요.','{n} messages from blocked users are not included.',{n:blocked}));
  if(o.more)head.push(_exportMoreNote(first));
  return {text:'\ufeff'+(head.join('\n')+'\n\n----------------------------------------\n\n'+rows.join('\n\n')+'\n').replace(/\n/g,'\r\n'),n:n,first:first,end:end};
}
function _exportMoreNote(first){
  return _L('메시지가 많아서 {a}부터 저장했어요. 그 전 대화는 날짜를 골라 따로 저장해주세요.','There are many messages, so this file starts from {a}. Save earlier messages separately by choosing dates.',{a:_exportTime(first)});
}

// ── 저장·공유 ──
function _exportReady(out,title,got){
  const safe=_exportName(title).replace(/[\\/:*?"<>|.]/g,' ').replace(/\s+/g,' ').trim();
  const name='MANDU_'+Array.from(safe||'chat').slice(0,40).join('')+'_'+_exportYmd(out.first)+'_'+_exportYmd(out.end)+'.txt';
  const blob=new Blob([out.text],{type:'text/plain;charset=utf-8'});
  let file=null;
  try{const f=new File([out.text],name,{type:'text/plain'});if(navigator.canShare&&navigator.canShare({files:[f]}))file=f;}catch(e){}
  const ios=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const inapp=!!(/** @type {any} */(window)).MANDU_INAPP;
  const items=[];
  // 아이폰(홈 화면에 추가한 앱)은 바로 내려받기가 잘 안 되므로 공유 창의 '파일에 저장'을 쓴다. 카카오톡 등 앱 안 브라우저도 내려받기가 막혀 있다
  if(!inapp&&!(ios&&file))items.push({icon:'download',label:_L('파일로 저장하기','Save file'),fn:function(){
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(a.href);},30000);
    showToast(_L('저장했어요. 다운로드 폴더에서 볼 수 있어요','Saved. Look in your Downloads folder.'));
  }});
  if(file)items.push({icon:'share',label:ios?_L('저장하거나 공유하기','Save or share'):_L('공유하기','Share'),fn:function(){
    navigator.share({files:[file]}).catch(function(e){
      if(e&&e.name==='AbortError')return;   // 공유 창을 그냥 닫은 것
      showToast(_L('공유하지 못했어요','Could not share'));_exportReady(out,title,got);
    });
  }});
  if(inapp&&!file)items.push({icon:'content_copy',label:_L('대화 내용 복사하기','Copy the chat'),fn:function(){_copyText(out.text.slice(1),_L('복사했어요','Copied'));}});
  _modSheet(_L('파일을 만들었어요 · 메시지 {n}개','File ready · {n} messages',{n:out.n})+'\n'+name+(got.more?'\n'+_exportMoreNote(out.first):''),items);
}
