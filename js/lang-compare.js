// 운영자 전용: 구글로만 번역하는 언어(서버 GOOGLE_ONLY_LANGS)를 AI 번역으로 옮겨도 되는지 원어민이 정하게 하는 화면 (감사 PF-01, B-18)
// 왜: 구글 전용 언어를 AI로 바꾸면 수업 번역비가 준다(감사 추정: 90분 강의 한 번에 언어마다 약 760원). 바꾸기 전에 그 언어를 쓰는
//     원어민 학생이 두 번역을 어느 쪽인지 모르게 1~5점으로 매겨, AI가 같거나 나은 언어만 바꾼다.
// ① 평가표 만들기: 강의 문장을 서버(/api/admin/class-compare — 수업 자막과 같은 지시문·모델·앞 2문장 문맥)로 AI·구글 번역 →
//    언어마다 A·B를 반반 무작위로 섞은 학생용 엑셀(어느 쪽인지 안 보임) + 운영자용 정답표. 정답표는 이 기기에도 3세트까지 기억한다.
// ② 점수 계산: 학생이 돌려준 파일(엑셀·CSV)과 정답표 → 언어별 평균·판단 → Render 에 넣을 GOOGLE_ONLY_LANGS 값 제안
// ③ 메신저 문장으로 빠르게 보기: 예전 비교(/api/admin/compare-langs — 메신저 지시문, 한국어로 되돌린 글)
// ⑤ 바꾼 뒤 신고 지켜보기: [언어별 신고 보기] → 운영자 화면 '번역 신고'(js/tr-reports.js — 번역 1,000번당 신고, 최근과 그 전 비교)
// 운영자만 보는 화면이라 문구는 한국어만(다른 운영자 화면처럼). 번역 글·파일 이름은 _esc 나 textContent 로 넣는다. 엑셀 만들기·읽기는 js/xlsx-lite.js
const LC_SETS_KEY='mandu_langcmp_sets';   // 이 기기에서 만든 정답표(최근 3세트): [{id, at, model, langs, n, rows:[{id, lang, a:'ai'|'google'}]}]
const LC_MIN=30;          // 언어마다 이만큼 평가가 모여야 판단한다
const LC_BATCH=10;        // 한 번에 보내는 문장 수 — 서버 CLASS_COMPARE_MAX_TEXTS 와 같게
const LC_MAX_LANGS=9;     // 서버 CLASS_COMPARE_MAX_LANGS 와 같게
const LC_MAX_LINES=100;
const LC_MAX_CHARS=1000;  // 서버 CLASS_MAX_CHARS 와 같게
const LC_NAMES={en:['영어','English'],ja:['일본어','Japanese'],zh:['중국어','Chinese'],es:['스페인어','Spanish'],fr:['프랑스어','French'],de:['독일어','German'],
  vi:['베트남어','Vietnamese'],th:['태국어','Thai'],mn:['몽골어','Mongolian'],hi:['힌디어','Hindi'],pt:['포르투갈어','Portuguese'],ar:['아랍어','Arabic'],
  id:['인도네시아어','Indonesian'],it:['이탈리아어','Italian'],da:['덴마크어','Danish'],ru:['러시아어','Russian'],uz:['우즈베크어','Uzbek'],si:['싱할라어','Sinhala'],
  ta:['타밀어','Tamil'],ne:['네팔어','Nepali'],km:['크메르어','Khmer'],my:['미얀마어','Burmese']};
// 기본 강의 문장 50개 — 여러 전공·수업 안내·말하듯 끊긴 문장(주어 생략 등). 음성 인식 결과처럼 문장 부호 없이. 실제 자막으로 바꿔 넣어도 된다
const LC_LINES=['자 오늘은 지난 시간에 이어서 3장 수요와 공급을 계속하겠습니다','과제는 다음 주 금요일 밤 11시 59분까지 온라인 강의실에 올려 주세요',
  '중간고사 범위는 1장부터 5장까지이고 객관식 20문제 서술형 3문제가 나옵니다','출석은 수업 시작하고 10분 안에 QR 코드로 체크해 주세요',
  '이 부분은 시험에 꼭 나오니까 별표 쳐 두세요','질문 있는 사람은 손 들거나 채팅창에 남겨 주세요','조별 과제는 4명이 한 팀이고 발표는 15분 안으로 준비하면 됩니다',
  '지난주에 낸 퀴즈는 대부분 잘 풀었는데 3번 문제를 많이 틀렸어요','다음 시간까지 교재 120쪽부터 145쪽까지 읽어 오세요','잠깐 10분 쉬었다가 2시 정각에 다시 시작하겠습니다',
  '가격이 오르면 수요량은 줄어드는데 이것을 수요의 법칙이라고 합니다','기회비용이란 어떤 선택을 할 때 포기한 것 중에서 가장 가치가 큰 것을 말해요',
  '그래프에서 두 곡선이 만나는 점이 바로 균형 가격입니다','환율이 오르면 수출 기업에는 유리하지만 수입 물가는 올라가게 되죠','마케팅의 4P는 제품 가격 유통 촉진을 말합니다',
  '손익분기점은 총수입과 총비용이 같아지는 판매량이에요','이 회사는 작년에 영업이익이 30% 늘었지만 부채 비율도 함께 높아졌습니다',
  '경쟁사가 가격을 내리면 우리도 따라 내릴지 아니면 품질로 승부할지 정해야 해요','변수는 값을 저장하는 상자라고 생각하면 이해하기 쉬워요',
  '반복문 안에서 조건이 계속 참이면 프로그램이 끝나지 않는 무한 루프에 빠집니다','이 정렬 알고리즘의 시간 복잡도는 n log n입니다',
  '데이터베이스에서 기본 키는 각 행을 하나로 구별해 주는 값이에요','함수를 만들 때는 입력과 출력이 무엇인지 먼저 정하세요',
  '운영체제는 여러 프로그램이 CPU를 나눠 쓰도록 순서를 정해 줍니다','비밀번호를 그대로 저장하면 안 되고 반드시 해시해서 저장해야 합니다',
  '오류 메시지를 끝까지 읽어 보면 어느 줄이 잘못됐는지 알려 줘요','환자를 옮기기 전에는 반드시 이름과 생년월일을 두 번 확인합니다','혈압은 수축기와 이완기 두 숫자로 기록해요',
  '손 씻기는 비누로 30초 이상 손가락 사이까지 꼼꼼하게 해야 합니다','약을 줄 때는 정확한 환자 정확한 약 정확한 용량을 꼭 지켜야 해요',
  '체온이 38도 이상이면 담당 간호사에게 바로 알려 주세요','당뇨 환자는 식사 시간과 혈당 수치를 함께 기록하는 것이 중요합니다','힘은 질량에 가속도를 곱한 값으로 구할 수 있습니다',
  '실험할 때는 보안경을 쓰고 장갑을 끼는 것을 잊지 마세요','이 재료는 열에 강하지만 충격에는 쉽게 깨지는 단점이 있어요','전압이 일정할 때 저항이 커지면 전류는 작아집니다',
  '설계도에서 단위는 모두 밀리미터로 통일해서 그려 주세요','측정값이 이론값과 다르게 나온 이유를 보고서에 꼭 적어 주세요','한국어에서는 윗사람에게 말할 때 높임말을 씁니다',
  '이 표현은 친구 사이에서는 괜찮지만 교수님께 쓰면 조금 어색해요','조선 시대에는 신분에 따라 입는 옷과 사는 집이 달랐습니다','이 시에서 바다는 자유를 상징한다고 볼 수 있어요',
  '발표할 때는 결론을 먼저 말하고 이유를 두세 가지 덧붙이면 좋습니다','보고서에 다른 사람의 글을 쓸 때는 반드시 출처를 밝혀야 해요','아 이거 아까 말한 거랑 같은 원리예요',
  '그러니까 결국 핵심은 비용을 얼마나 줄일 수 있느냐는 거죠','이해 안 되면 수업 끝나고 연구실로 찾아오세요','여기까지 혹시 헷갈리는 거 있어요',
  '예를 들어서 여러분이 카페를 차린다고 생각해 봅시다','오늘 배운 내용은 다음 주 실습에서 직접 해 볼 거예요'];
const LC_BTN='min-height:44px;padding:10px 16px;border:none;border-radius:12px;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit;';
const LC_MAIN=LC_BTN+'background:var(--primary);color:#fff;';
const LC_SUB=LC_BTN+'background:var(--surface-container);color:var(--on-surface);';
/** @type {{model?:string, googleOnlyNow?:string[], classLangs?:string[]}|null} */
let _lcInfo=null;
/** @param {string} l */
function _lcName(l){return (LC_NAMES[l]||[l])[0]+'('+l+')';}
/** @param {string} id @returns {any} */
function _lcEl(id){return document.getElementById(id);}

async function openLangCompare(){
  closeLangCompare();
  const ov=document.createElement('div');ov.id='langcmp-admin';
  ov.style.cssText='position:fixed;inset:0;z-index:9000;background:var(--background);display:flex;flex-direction:column;';
  ov.innerHTML='<div style="display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid var(--outline-variant);">'+
    '<button type="button" class="back-btn" onclick="closeLangCompare()" aria-label="닫기"><span class="ms">arrow_back</span></button>'+
    '<div style="font-size:17px;font-weight:800;flex:1;">구글 전용 언어 → AI 번역 평가</div></div>'+
    '<div id="langcmp-body" style="flex:1;overflow:auto;padding:12px 16px 40px;font-size:13px;line-height:1.6;"><div class="discover-spinner"></div>'+
    '<div style="text-align:center;color:var(--outline);">서버에서 지금 값을 받는 중… (서버가 자고 있으면 1분쯤 걸려요)</div></div>';
  document.body.appendChild(ov);
  const r=await _lcPost({});
  const body=_lcEl('langcmp-body');if(!body||!ov.isConnected)return;
  if(!r.ok){body.textContent=_lcErr(r);return;}
  _lcInfo=r.data||{};
  _lcPaint(body);
}
function closeLangCompare(){const e=document.getElementById('langcmp-admin');if(e)e.remove();}

// 서버에 묻기 — 잠든 서버는 깨워서(serverSend). 답: {ok, status, data}
/** @param {object} body */
async function _lcPost(body){
  const res=await serverSend('/api/admin/class-compare',body,true);
  if(!res)return {ok:false,status:0,data:null};
  let d=null;try{d=await res.json();}catch(e){}
  return {ok:res.ok,status:res.status,data:d};
}
/** @param {{status:number,data:any}} r */
function _lcErr(r){
  const code=r.data&&r.data.detail&&r.data.detail.code;
  if(r.status===403)return '관리자만 쓸 수 있어요';
  if(r.status===429)return '오늘은 서버 전체 번역 한도에 닿았어요. 내일 다시 해 주세요';
  if(code==='NO_AI')return 'AI 번역 키(ANTHROPIC_API_KEY)가 서버에 없어요';
  if(r.status===404)return '서버가 아직 이 기능이 없는 버전이에요. 서버 배포가 끝난 뒤 다시 열어 주세요';
  if(!r.status)return '서버에 연결하지 못했어요. 인터넷을 확인하고 다시 해 주세요';
  return '서버 오류('+r.status+')예요. 잠시 뒤 다시 해 주세요';
}

/** @param {HTMLElement} body */
function _lcPaint(body){
  const d=_lcInfo||{},now=d.googleOnlyNow||[],langs=d.classLangs||[];
  const box='padding:10px 12px;border-radius:12px;background:var(--surface-container);margin:8px 0;';
  const h='font-weight:800;font-size:15px;margin:22px 0 6px;';
  body.innerHTML='<div style="'+box+'"><b>왜:</b> 구글로만 번역하는 언어를 AI로 바꾸면 수업 번역비가 줄어요(90분 강의 한 번에 언어마다 약 760원, 추정). '+
    '바꾸기 전에 그 언어를 쓰는 원어민 학생이 어느 쪽인지 모르게 점수를 매겨 확인해요.<br>'+
    '<b>순서:</b> ① 평가표 만들기 → ② 언어별 파일을 그 언어를 쓰는 학생에게 보내기(언어마다 1명 이상) → ③ 점수를 적어 돌려받은 파일을 ‘점수 계산’에 올리기 → '+
    '④ ‘AI로 바꿔도 돼요’인 언어만 Render 의 GOOGLE_ONLY_LANGS 에서 빼기 → ⑤ 2주 동안 그 언어의 ‘번역이 이상해요’ 신고가 늘지 않는지 보기 <button type="button" class="txt-btn" id="lc-reports" onclick="openTrReports(14)">언어별 신고 보기</button><br>'+
    '<span style="color:var(--outline);">지금 구글로만 번역하는 언어: '+_esc(now.map(_lcName).join(', ')||'없음')+' · AI 모델: '+_esc(d.model||'')+'</span></div>'+
    '<div style="'+h+'">① 평가표 만들기</div>'+
    '<div>평가할 언어 (최대 '+LC_MAX_LANGS+'개 — 처음에는 지금 구글로만 번역하는 언어)</div>'+
    '<div id="lc-langs" style="display:flex;flex-wrap:wrap;gap:0 14px;margin:4px 0 10px;">'+langs.map(function(l){
      return '<label style="display:inline-flex;align-items:center;gap:6px;min-height:40px;"><input type="checkbox" value="'+_esc(l)+'"'+(now.indexOf(l)>=0?' checked':'')+'>'+_esc(_lcName(l))+'</label>';
    }).join('')+'</div>'+
    '<div>강의 문장 — 한 줄에 한 문장, 30~'+LC_MAX_LINES+'개. 실제 수업 자막(교수님이 동의한 것)으로 바꾸면 더 정확해요</div>'+
    '<textarea id="lc-lines" rows="10" style="width:100%;box-sizing:border-box;margin:6px 0;font:inherit;padding:8px;border-radius:10px;border:1px solid var(--outline-variant);background:var(--surface);color:var(--on-surface);"></textarea>'+
    '<div id="lc-cost" style="color:var(--outline);font-size:12px;margin-bottom:8px;"></div>'+
    '<button type="button" id="lc-make" style="'+LC_MAIN+'">평가표 만들기</button>'+
    '<div id="lc-made" style="margin-top:10px;"></div>'+
    '<div style="'+h+'">② 점수 계산</div>'+
    '<div>학생이 점수를 적어 돌려준 파일(엑셀·CSV)을 모두 고르세요. 정답표는 이 기기에서 만든 최근 3세트를 기억해요 — 다른 기기에서 만들었으면 정답표 파일도 함께 고르세요.</div>'+
    '<input type="file" id="lc-files" multiple accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" style="margin:10px 0;max-width:100%;">'+
    '<div id="lc-result"></div>'+
    '<div style="'+h+'">③ 메신저 문장으로 빠르게 보기</div>'+
    '<div style="color:var(--outline);">예전 비교예요. 메신저 번역 방식으로 문장 8개를 번역하고, 한국어로 되돌린 글도 보여 줘요. 원어민 평가를 대신하지는 못해요.</div>'+
    '<button type="button" id="lc-quick" style="'+LC_SUB+'margin-top:8px;">빠르게 보기</button><div id="lc-quick-out"></div>';
  const ta=_lcEl('lc-lines');ta.value=LC_LINES.join('\n');
  ta.oninput=_lcCost;_lcEl('lc-langs').onchange=_lcCost;_lcCost();
  _lcEl('lc-make').onclick=_lcMake;
  _lcEl('lc-files').onchange=function(){const f=_lcEl('lc-files').files;if(f&&f.length)_lcScore(Array.from(f));};
  _lcEl('lc-quick').onclick=_lcQuick;
}
function _lcPicked(){return Array.from(document.querySelectorAll('#lc-langs input:checked')).map(function(x){return /** @type {HTMLInputElement} */(x).value;});}
// 한 줄에 한 문장 — 빈 줄·같은 문장은 한 번만
function _lcLines(){
  /** @type {string[]} */const out=[];
  String(_lcEl('lc-lines').value||'').split(/\r?\n/).forEach(function(s){s=s.trim();if(s&&out.indexOf(s)<0)out.push(s);});
  return out;
}
// 예상 번역비(추정): 구글은 100만 자당 $20, 1달러 1,400원(서버 원가 계산과 같게). AI(하이쿠)는 문장마다 1원이 안 된다
function _lcCost(){
  const el=_lcEl('lc-cost');if(!el)return;
  const lines=_lcLines(),k=_lcPicked().length,chars=lines.reduce(function(s,t){return s+t.length;},0)*k;
  el.textContent='문장 '+lines.length+'개 × 언어 '+k+'개 · 예상 번역비 약 '+Math.max(1,Math.round(chars*20/1e6*1400+lines.length*0.5))+'원 (구글 '+chars.toLocaleString()+'자 + AI, 추정 — 빈 번역을 다시 받으면 조금 늘어요)';
}

// ── ① 평가표 만들기 ──
async function _lcMake(){
  const btn=_lcEl('lc-make'),out=_lcEl('lc-made'),langs=_lcPicked(),lines=_lcLines();
  const say=function(/** @type {string} */t){out.textContent=t;};
  if(!langs.length)return say('평가할 언어를 하나 이상 고르세요');
  if(langs.length>LC_MAX_LANGS)return say('언어는 한 번에 '+LC_MAX_LANGS+'개까지예요');
  if(!lines.length)return say('강의 문장을 한 줄에 하나씩 넣어 주세요');
  if(lines.length>LC_MAX_LINES)return say('문장은 한 번에 '+LC_MAX_LINES+'개까지예요 (지금 '+lines.length+'개)');
  const long=lines.findIndex(function(t){return t.length>LC_MAX_CHARS;});
  if(long>=0)return say((long+1)+'번째 문장이 '+LC_MAX_CHARS+'자보다 길어요');
  btn.disabled=true;
  /** @type {Object<number,Object<string,{g:string,a:string}>>} */const got={};
  const has=function(/** @type {number} */i,/** @type {string} */l){const c=got[i]&&got[i][l];return !!(c&&c.g&&c.a);};
  /** @param {string[]} texts @param {number[]} idx @param {any[]} rows */
  const fill=function(texts,idx,rows){
    (rows||[]).forEach(function(x){
      const j=texts.indexOf(String(x.text||'').trim());if(j<0||langs.indexOf(x.lang)<0)return;
      const i=idx[j],c=(got[i]=got[i]||{})[x.lang]||(got[i][x.lang]={g:'',a:''});
      c.g=c.g||String(x.google||'');c.a=c.a||String(x.ai||'');
    });
  };
  const fail=function(/** @type {any} */r){btn.disabled=false;say(_lcErr(r)+' — 평가표를 만들지 못했어요');};
  for(let b=0;b<lines.length;b+=LC_BATCH){
    say('번역하는 중… '+b+' / '+lines.length+' 문장');
    const texts=lines.slice(b,b+LC_BATCH),r=await _lcPost({texts:texts,langs:langs,context:lines.slice(Math.max(0,b-2),b)});
    if(!out.isConnected)return;
    if(!r.ok)return fail(r);
    fill(texts,texts.map(function(_,j){return b+j;}),r.data&&r.data.rows);
  }
  // AI·구글 중 빈 칸이 있는 문장은 한 번 더(그 문장만, 앞 2문장을 문맥으로) — 그래도 비면 평가표에서 뺀다
  const again=lines.map(function(_,i){return i;}).filter(function(i){return langs.some(function(l){return !has(i,l);});}).slice(0,20);
  for(let k=0;k<again.length;k++){
    const i=again[k],miss=langs.filter(function(l){return !has(i,l);});
    say('비어 있는 번역을 다시 받는 중… '+(k+1)+' / '+again.length);
    const r=await _lcPost({texts:[lines[i]],langs:miss,context:lines.slice(Math.max(0,i-2),i)});
    if(!out.isConnected)return;
    if(r.ok)fill([lines[i]],[i],r.data&&r.data.rows);else if(r.status===429)break;
  }
  btn.disabled=false;
  _lcBuild(lines,langs,got,out);
}
/** @param {number} n */
function _lcRand(n){const a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]%n;}
/** @template T @param {T[]} arr @returns {T[]} */
function _lcShuffle(arr){for(let i=arr.length-1;i>0;i--){const j=_lcRand(i+1),t=arr[i];arr[i]=arr[j];arr[j]=t;}return arr;}
/** @param {string[]} lines @param {string[]} langs @param {Object<number,Object<string,{g:string,a:string}>>} got @param {HTMLElement} out */
function _lcBuild(lines,langs,got,out){
  const ABC='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let id='';for(let k=0;k<4;k++)id+=ABC[_lcRand(ABC.length)];
  const set={id:id,at:Date.now(),model:(_lcInfo&&_lcInfo.model)||'',langs:langs,n:lines.length,/** @type {{id:string,lang:string,a:string}[]} */rows:[]};
  /** @type {(string|number)[][]} */const keyRows=[];
  /** @type {{lang:string,blob:Blob,name:string,n:number,miss:number}[]} */const files=[];
  langs.forEach(function(l){
    const ok=lines.map(function(_,i){return i;}).filter(function(i){const c=got[i]&&got[i][l];return !!(c&&c.g&&c.a);});
    // 어느 쪽이 A인지 반반 무작위 — 늘 AI가 A면 학생이 눈치챌 수 있고, 처음 본 번역에 점수를 더 주는 버릇도 반반으로 상쇄된다
    const half=Math.floor(ok.length/2)+(ok.length%2?_lcRand(2):0);
    const aiFirst=_lcShuffle(ok.map(function(_,k){return k<half;}));
    /** @type {(string|number)[][]} */const rows=[];
    ok.forEach(function(i,k){
      const c=got[i][l],rid=id+'-'+l+'-'+String(i+1).padStart(2,'0'),f=aiFirst[k];
      set.rows.push({id:rid,lang:l,a:f?'ai':'google'});
      rows.push([rid,lines[i],f?c.a:c.g,f?c.g:c.a,'','','']);
      keyRows.push([rid,l,f?'AI':'Google',f?'Google':'AI',lines[i],c.g,c.a]);
    });
    const en=(LC_NAMES[l]||[l,l])[1],ko=(LC_NAMES[l]||[l])[0];
    files.push({lang:l,n:rows.length,miss:lines.length-rows.length,name:'MANDU-rating-'+id+'-'+l+'-'+en+'.xlsx',blob:_xlsxBlob({name:'Rate '+en,widths:[14,38,42,42,11,11,24],pick:[4,5],
      note:'Thank you for helping MANDU Class! Each row has a sentence from a university lecture in Korean and two '+en+' translations, A and B. '+
        'They come from two different translators, in random order.\nPlease rate EACH translation from 1 to 5 in the yellow cells: '+
        '5 = perfect and natural · 4 = good, small issues · 3 = understandable but awkward · 2 = an important meaning is wrong or missing · 1 = wrong or unusable.\n'+
        'Ask yourself: would a student understand the lecture correctly from this? A and B can get the same score. Do not change the ID column. Save this file and send it back.\n'+
        '도와주셔서 고맙습니다! 줄마다 한국어 강의 문장과 '+ko+' 번역 A·B가 있어요(서로 다른 번역기, 순서는 무작위). 노란 칸에 번역마다 1~5점을 적어 주세요. '+
        '5 완벽하고 자연스러움 · 4 작은 문제만 · 3 뜻은 통하지만 어색함 · 2 중요한 뜻이 틀리거나 빠짐 · 1 틀렸거나 쓸 수 없음. ID 칸은 고치지 말고 저장해서 돌려보내 주세요.',
      head:['ID','한국어 원문 (Korean)','번역 A (Translation A)','번역 B (Translation B)','A 점수 (Score A, 1-5)','B 점수 (Score B, 1-5)','메모 (Comment, optional)'],rows:rows})});
  });
  const keyName='MANDU-answer-key-'+id+'-DO-NOT-SHARE.xlsx';   // 파일 이름은 영문 — 휴대폰·브라우저에 따라 한글 이름이 'download' 로 바뀐다
  const keyBlob=_xlsxBlob({name:'KEY '+id,widths:[14,7,8,8,38,42,42],head:['ID','Lang','A','B','Korean','Google','AI'],rows:keyRows,
    note:'정답표 — 학생에게 주지 마세요. 세트 '+id+' · '+new Date(set.at).toLocaleString()+' · AI 모델 '+set.model+'\n점수 계산 때 학생 파일과 함께 올리면 돼요(만든 기기에는 기억돼 있어요).'});
  if(!set.rows.length){out.textContent='번역을 하나도 받지 못해 평가표를 만들지 못했어요. 잠시 뒤 다시 해 주세요';return;}
  try{localStorage.setItem(LC_SETS_KEY,JSON.stringify([set].concat(_lcSets()).slice(0,3)));}catch(e){}
  out.innerHTML='<div style="font-weight:700;">평가표를 만들었어요 · 세트 '+_esc(id)+' · 문장 '+lines.length+'개</div>'+
    '<div style="color:var(--outline);">언어별 파일을 그 언어를 쓰는 학생에게 보내 주세요(파일 안에 영어·한국어 안내가 있어요, 50문장이면 30분쯤). 정답표는 운영자만 보관해요.</div>'+
    '<div id="lc-files-out"></div>';
  const list=_lcEl('lc-files-out');
  files.forEach(function(f){list.appendChild(_lcFileRow(_lcName(f.lang)+' 평가표 (학생용) · '+f.n+'문장'+(f.miss?' · 번역이 비어 '+f.miss+'문장 뺌':''),f.blob,f.name));});
  list.appendChild(_lcFileRow('정답표 (운영자용 — 학생에게 주지 마세요)',keyBlob,keyName));
  if(lines.length<LC_MIN)list.insertAdjacentHTML('beforeend','<div style="color:#e65100;margin-top:6px;">문장이 '+LC_MIN+'개보다 적어요. 언어마다 평가가 '+LC_MIN+'개 이상 모여야 판단해요(학생 여러 명에게 받으면 돼요).</div>');
}
// 파일 한 줄: 이름 + [받기] (+ 휴대폰이면 [공유] — 카카오톡 등으로 바로 보내기)
/** @param {string} label @param {Blob} blob @param {string} name */
function _lcFileRow(label,blob,name){
  const row=document.createElement('div');
  row.style.cssText='display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid var(--outline-variant);';
  const t=document.createElement('div');t.style.cssText='flex:1;min-width:160px;';t.textContent=label;row.appendChild(t);
  const save=document.createElement('button');save.type='button';save.style.cssText=LC_SUB;save.textContent='받기';
  save.onclick=function(){_lcDownload(blob,name);};row.appendChild(save);
  /** @type {File|null} */let file=null;
  try{const f=new File([blob],name,{type:blob.type});if(navigator.canShare&&navigator.canShare({files:[f]}))file=f;}catch(e){}
  if(file){
    const share=document.createElement('button');share.type='button';share.style.cssText=LC_SUB;share.textContent='공유';
    const fl=file;share.onclick=function(){navigator.share({files:[fl]}).catch(function(){});};row.appendChild(share);
  }
  return row;
}
/** @param {Blob} blob @param {string} name */
function _lcDownload(blob,name){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(a.href);},30000);
}
/** @returns {{id:string,at:number,model:string,langs:string[],n:number,rows:{id:string,lang:string,a:string}[]}[]} */
function _lcSets(){try{const v=JSON.parse(localStorage.getItem(LC_SETS_KEY)||'[]');return Array.isArray(v)?v:[];}catch(e){return [];}}

// ── ② 점수 계산 ──
// 머리줄: 학생 평가표(ID · Score A · Score B) 또는 정답표(ID · Lang · A · B)
/** @param {string[]} row */
function _lcHead(row){
  const c=(row||[]).map(function(x){return String(x==null?'':x).trim();});
  const at=function(/** @type {RegExp} */re){return c.findIndex(function(x){return re.test(x);});};
  const id=at(/^id$/i);if(id<0)return null;
  const sa=at(/score\s*a\b/i),sb=at(/score\s*b\b/i);
  if(sa>=0&&sb>=0)return {kind:'sheet',id:id,sa:sa,sb:sb};
  const lang=c.indexOf('Lang'),a=c.indexOf('A'),b=c.indexOf('B');
  if(lang>=0&&a>=0&&b>=0)return {kind:'key',id:id,lang:lang,a:a,b:b};
  return null;
}
/** @param {any} v */
function _lcRid(v){const m=/^([A-Z2-9]{4})-([a-z]{2})-(\d{2,3})$/i.exec(String(v==null?'':v).trim());return m?m[1].toUpperCase()+'-'+m[2].toLowerCase()+'-'+m[3]:'';}
// 점수 칸: 1~5 (5.0·5점·전각 숫자도) — 그 밖은 빈 칸으로 본다
/** @param {any} v */
function _lcScoreOf(v){
  const s=String(v==null?'':v).trim().replace(/[０-９]/g,function(ch){return String.fromCharCode(ch.charCodeAt(0)-0xfee0);}).replace(',','.');
  const n=parseFloat(s);return n>=1&&n<=5?n:0;
}
/** @param {File[]} files */
async function _lcScore(files){
  const out=_lcEl('lc-result');out.textContent='파일을 읽는 중…';
  /** @type {Object<string,{lang:string,a:string}>} */const key={};
  _lcSets().forEach(function(s){(s.rows||[]).forEach(function(r){key[r.id]={lang:r.lang,a:r.a};});});
  /** @type {{name:string,rows:string[][],h:any}[]} */const sheets=[];/** @type {string[]} */const notes=[];/** @type {Object<string,number>} */const seen={};
  for(const f of files){
    if(seen[f.name+'|'+f.size]){notes.push(f.name+': 같은 파일을 두 번 골라 한 번만 셌어요');continue;}
    seen[f.name+'|'+f.size]=1;
    let rows;
    try{rows=await _tableRows(f,function(r){return !!_lcHead(r);});}
    catch(e){notes.push(f.name+': 읽지 못했어요'+(e&&e.message==='NO_INFLATE'?' — 이 브라우저는 엑셀 파일을 못 풀어요. CSV 로 저장해서 올려 주세요':''));continue;}
    const hi=rows.findIndex(function(r){return !!_lcHead(r);});
    if(hi<0){notes.push(f.name+': 평가표나 정답표가 아니에요(ID·Score A·Score B 머리줄이 없어요)');continue;}
    const h=_lcHead(rows[hi]);
    if(h&&h.kind==='key'){
      rows.slice(hi+1).forEach(function(r){const id=_lcRid(r[h.id]),a=String(r[h.a]||'').trim().toLowerCase();if(id&&(a==='ai'||a==='google'))key[id]={lang:String(r[h.lang]||'').trim().toLowerCase(),a:a};});
      continue;
    }
    sheets.push({name:f.name,rows:rows.slice(hi+1),h:h});
  }
  /** @type {Object<string,{n:number,g:number,a:number,ge:number,g2:number,a2:number,files:Object<string,number>}>} */const agg={};
  let unknown=0,blank=0;/** @type {Object<string,number>} */const unknownSets={};
  sheets.forEach(function(sh){
    sh.rows.forEach(function(r){
      const id=_lcRid(r[sh.h.id]);if(!id)return;
      const k=key[id];if(!k){unknown++;unknownSets[id.slice(0,4)]=1;return;}
      const sa=_lcScoreOf(r[sh.h.sa]),sb=_lcScoreOf(r[sh.h.sb]);
      if(!sa||!sb){blank++;return;}
      const ai=k.a==='ai'?sa:sb,g=k.a==='ai'?sb:sa;
      const x=agg[k.lang]||(agg[k.lang]={n:0,g:0,a:0,ge:0,g2:0,a2:0,files:{}});
      x.n++;x.g+=g;x.a+=ai;if(ai>=g)x.ge++;if(g<=2)x.g2++;if(ai<=2)x.a2++;x.files[sh.name]=1;
    });
  });
  if(unknown)notes.push('정답표가 없는 줄 '+unknown+'개(세트 '+Object.keys(unknownSets).join(', ')+') — 그 세트의 정답표 파일을 함께 골라 주세요');
  if(blank)notes.push('점수가 비었거나 1~5가 아닌 줄 '+blank+'개는 뺐어요');
  _lcShowScore(out,agg,notes);
}
/** @param {HTMLElement} out @param {Object<string,{n:number,g:number,a:number,ge:number,g2:number,a2:number,files:Object<string,number>}>} agg @param {string[]} notes */
function _lcShowScore(out,agg,notes){
  const langs=Object.keys(agg).sort(),f2=function(/** @type {number} */v){return v.toFixed(2);};
  /** @type {string[]} */const sw=[];/** @type {(string|number)[][]} */const table=[];
  let html='';
  // 언어마다 한 덩어리(넓은 표는 휴대폰에서 '판단'이 오른쪽으로 잘려 보이지 않았다): 언어·판단 → 평균 → 나머지 숫자
  langs.forEach(function(l){
    const x=agg[l],g=x.g/x.n,a=x.a/x.n;
    // 판단: 평가가 30개 이상이고 AI 평균이 구글 평균과 같거나 높을 때만 바꾼다(감사 B-18 '같거나 나은 언어만')
    const verdict=x.n<LC_MIN?'평가가 더 필요해요 ('+LC_MIN+'개 이상)':x.a>=x.g?'AI로 바꿔도 돼요':'구글 유지'+(g-a<0.2?' (차이가 작아요 — 평가를 더 모으면 바뀔 수 있어요)':'');
    if(x.n>=LC_MIN&&x.a>=x.g)sw.push(l);
    const nf=Object.keys(x.files).length,pct=Math.round(x.ge/x.n*100);
    table.push([_lcName(l),x.n,nf,+f2(g),+f2(a),+f2(a-g),pct+'%',x.g2,x.a2,verdict]);
    html+='<div style="padding:10px 0;border-bottom:1px solid var(--outline-variant);">'+
      '<div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px;"><b style="font-size:14px;">'+_esc(_lcName(l))+'</b>'+
      '<span style="font-weight:800;'+(verdict==='AI로 바꿔도 돼요'?'color:#2e7d32;':'')+'">'+_esc(verdict)+'</span></div>'+
      '<div>구글 평균 <b>'+f2(g)+'</b> · AI 평균 <b>'+f2(a)+'</b> (차이 '+(a-g>=0?'+':'')+f2(a-g)+')</div>'+
      '<div style="font-size:12px;color:var(--outline);">평가 '+x.n+'개(파일 '+nf+') · AI가 같거나 나음 '+pct+'% · 2점 이하 구글 '+x.g2+' / AI '+x.a2+'</div></div>';
  });
  out.innerHTML=(langs.length?'<div style="margin-top:6px;border-top:1px solid var(--outline-variant);">'+html+'</div>'
    :'<div>읽은 점수가 없어요.</div>')+'<div id="lc-notes" style="color:#e65100;margin-top:6px;"></div><div id="lc-next" style="margin-top:10px;"></div>';
  const nt=_lcEl('lc-notes');notes.forEach(function(n){const d=document.createElement('div');d.textContent='· '+n;nt.appendChild(d);});
  if(!langs.length)return;
  const next=_lcEl('lc-next'),now=_lcInfo&&_lcInfo.googleOnlyNow;
  const p=function(/** @type {string} */t,/** @type {string} */css){const d=document.createElement('div');d.textContent=t;if(css)d.style.cssText=css;next.appendChild(d);return d;};
  if(!sw.length)p('바꿀 언어가 없어요. Render 의 GOOGLE_ONLY_LANGS 는 그대로 두세요.','font-weight:700;');
  else if(!now)p('서버에서 지금 값을 받지 못해 바꿀 값을 만들지 못했어요. 화면을 닫았다 다시 열어 주세요.','');
  else{
    const keep=now.filter(function(l){return sw.indexOf(l)<0;}),val=keep.length?keep.join(','):'none';
    p('AI로 바꿔도 되는 언어: '+sw.map(_lcName).join(', '),'font-weight:700;');
    p('Render → mandu-server → Environment 에서 GOOGLE_ONLY_LANGS 를 아래 값으로 바꾸고 저장하세요(서버가 저절로 다시 시작해요).'+(keep.length?'':' none 은 "구글로만 번역하는 언어 없음"이에요(칸을 지우면 기본값 7개로 돌아가요).'),'');
    p(val,'font-family:monospace;font-size:15px;font-weight:700;padding:8px 10px;margin:6px 0;border-radius:8px;background:var(--surface-container);word-break:break-all;');
    const cp=document.createElement('button');cp.type='button';cp.style.cssText=LC_SUB;cp.textContent='값 복사';
    cp.onclick=function(){_copyText(val,'복사했어요');};next.appendChild(cp);
    p('주의: 이 값은 메신저 번역에도 함께 적용돼요. 바꾼 뒤 2주 동안 그 언어의 ‘번역이 이상해요’ 신고가 늘지 않는지 보고, 그 언어 수업의 원가(번역 차감 시뮬레이션 → 만두 클래스 수업별 원가)에서 구글 글자가 0에 가까워졌는지 확인하세요.','color:var(--outline);margin-top:8px;');
    const rp=document.createElement('button');rp.type='button';rp.style.cssText=LC_SUB;rp.textContent='언어별 신고 보기';
    rp.onclick=function(){openTrReports(14);};next.appendChild(rp);   // 운영자 화면 '번역 신고'(js/tr-reports.js)
  }
  next.appendChild(_lcFileRow('결과표',_xlsxBlob({name:'Result',widths:[16,8,6,9,9,8,10,10,10,40],
    head:['언어','평가 수','파일','구글 평균','AI 평균','차이','AI가 같거나 나음','구글 2점 이하','AI 2점 이하','판단'],rows:table,
    note:'만두 클래스 번역 평가 결과 · '+new Date().toLocaleString()+' · 판단 기준: 평가 '+LC_MIN+'개 이상이고 AI 평균이 구글 평균과 같거나 높으면 AI로 바꿔도 돼요'}),
    'MANDU-rating-result-'+new Date().toISOString().slice(0,10)+'.xlsx'));
}

// ── ③ 메신저 문장으로 빠르게 보기 (예전 비교 — 메신저 지시문, 한국어로 되돌린 글) ──
async function _lcQuick(){
  const btn=_lcEl('lc-quick'),out=_lcEl('lc-quick-out');
  btn.disabled=true;out.innerHTML='<div class="discover-spinner"></div><div style="text-align:center;color:var(--outline);">번역 중… (30초쯤 걸릴 수 있어요)</div>';
  const r=await _serverPost('/api/admin/compare-langs',{},true);
  btn.disabled=false;if(!out.isConnected)return;
  if(!r.ok){out.textContent=r.status===403?'관리자만 볼 수 있어요':'불러오지 못했어요 (AI 번역 키가 없거나 서버 오류)';return;}
  const d=r.data,box='padding:8px 10px;border-radius:10px;background:var(--surface-container);margin:4px 0;',sub='color:var(--outline);font-size:12px;';
  let html='<div style="margin:10px 0;color:var(--outline);">각 결과 아래 회색 글은 그 번역을 구글로 다시 한국어로 되돌린 것이에요. 원문 뜻과 가까울수록 좋은 번역이에요.</div>';
  let last='';
  (d.rows||[]).forEach(function(/** @type {any} */x){
    if(x.lang!==last){last=x.lang;html+='<div style="font-weight:800;font-size:15px;margin:18px 0 6px;">'+_esc(_lcName(x.lang))+'</div>';}
    html+='<div style="margin:10px 0 14px;"><div style="font-weight:700;">'+_esc(x.text)+'</div>'+
      '<div style="'+box+'"><b>구글</b> '+_esc(x.google)+'<div style="'+sub+'">↩ '+_esc(x.googleBack)+'</div></div>'+
      '<div style="'+box+'"><b>AI</b> '+_esc(x.ai||'(실패)')+'<div style="'+sub+'">↩ '+_esc(x.aiBack)+'</div></div></div>';
  });
  out.innerHTML=html;
}
