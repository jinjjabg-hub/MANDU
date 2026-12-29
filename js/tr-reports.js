// MANDU — 운영자 화면 '번역 신고'(설정의 관리자 줄 openTrReports, 번역 평가 화면 js/lang-compare.js ⑤에서도 연다)
// '번역이 이상해요' 신고를 언어·엔진(구글·AI·사전)별로 세고, 같은 기간에 번역한 수로 나눈 '번역 1,000번당 신고'를
// 최근 N일과 그 전 N일로 나란히 보여 준다. 서버 POST /api/admin/translation-reports (mandu-server server/report_stats.py)
// 왜: 구글로만 번역하던 언어를 AI로 바꾼 뒤(js/lang-compare.js) 그 언어의 신고가 늘었는지 숫자로 보려고.
//     많이 쓰는 언어일수록 신고도 많아서, 번역 수로 나눠야 언어끼리·엔진끼리·기간끼리 비교할 수 있다.
// 판단(언어마다 한 줄): 두 기간의 신고(비율에 넣는 것)가 합쳐 TRR_MIN건 이상이고 두 기간 모두 번역 수가 있을 때만 —
//   1,000번당 신고가 TRR_UP배 이상이면 '늘었어요', TRR_DOWN배 이하면 '줄었어요', 그 사이면 '비슷해요'.
// 번역 수는 서버가 이 기능을 넣은 날부터 센다(countFrom) — 그 전 신고는 신고 수에만 넣고 비율에서는 뺀다(서버가 rn 으로 준다).
// 서버는 숫자만 준다(신고 글·신고한 사람·방 없음). 운영자만 보는 화면이라 문구는 한국어만. 언어 코드는 _esc 로 넣는다.
const TRR_DAYS=[7,14,30];
const TRR_MIN=5;                 // 두 기간 신고가 합쳐 이만큼은 돼야 판단한다(적으면 우연일 수 있다)
const TRR_UP=1.5,TRR_DOWN=0.67;  // 1,000번당 신고가 이만큼 달라지면 '늘었어요'·'줄었어요'
const TRR_NAMES={ko:['한국어'],'zh-TW':['중국어 번체'],tr:['터키어']};   // 수업 언어 이름(LC_NAMES, js/lang-compare.js)에 없는 메신저 언어
const TRR_ENG={ai:'AI',google:'구글'};
let _trrDays=14;

/** @param {string} l */
function _trrName(l){
  if(l==='?')return '알 수 없는 언어';
  const n=TRR_NAMES[l]||LC_NAMES[l];
  return n?n[0]+'('+l+')':l;
}
/** '20261229' → '12/29' @param {string} s */
function _trrDay(s){return s?Number(s.slice(4,6))+'/'+Number(s.slice(6,8)):'';}
/** @param {any} x */
function _trrNum(x){return Number(x||0).toLocaleString();}
/** 비율에 쓰는 번역 수·신고 수(구글+AI) @param {any} p */
function _trrVol(p){return (p.vol.google||0)+(p.vol.ai||0);}
/** @param {any} p */
function _trrRn(p){return (p.rn.google||0)+(p.rn.ai||0);}
/** @param {string} k */
function _trrWhy(k){const m=TR_REPORT_REASONS.find(function(x){return x[0]===k;});return m?m[1]:'기타';}

/** @param {number} [days] */
async function openTrReports(days){
  closeTrReports();
  if(days)_trrDays=days;
  const ov=document.createElement('div');ov.id='trrep-admin';
  ov.style.cssText='position:fixed;inset:0;z-index:9000;background:var(--background);display:flex;flex-direction:column;';
  ov.innerHTML='<div style="display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid var(--outline-variant);">'+
    '<button type="button" class="back-btn" onclick="closeTrReports()" aria-label="닫기"><span class="ms">arrow_back</span></button>'+
    '<div style="font-size:17px;font-weight:800;flex:1;">번역 신고 — 언어·엔진별</div></div>'+
    '<div id="trrep-body" style="flex:1;overflow:auto;padding:12px 16px 40px;font-size:13px;line-height:1.6;"></div>';
  document.body.appendChild(ov);
  await _trrLoad();
}
function closeTrReports(){const e=document.getElementById('trrep-admin');if(e)e.remove();}
/** @param {number} n */
function _trrPick(n){_trrDays=n;_trrLoad();}

async function _trrLoad(){
  const body=document.getElementById('trrep-body');if(!body)return;
  const days=_trrDays;
  body.innerHTML='<div class="discover-spinner"></div><div style="text-align:center;color:var(--outline);">신고를 세는 중… (서버가 자고 있으면 1분쯤 걸려요)</div>';
  const res=await serverSend('/api/admin/translation-reports',{days:days},true);
  let d=null;try{d=res&&await res.json();}catch(e){}
  if(!body.isConnected||days!==_trrDays)return;   // 그 사이 닫았거나 다른 기간을 골랐다
  if(!res||!res.ok||!d||!d.ok){body.textContent=_trrErr(res);return;}
  _trrPaint(body,d);
}
/** @param {Response|null} res */
function _trrErr(res){
  if(!res)return '서버에 연결하지 못했어요. 인터넷을 확인하고 다시 열어 주세요';
  if(res.status===403)return '관리자만 볼 수 있어요';
  if(res.status===404||res.status===405)return '서버가 아직 이 기능이 없는 버전이에요. 서버 배포가 끝난 뒤 다시 열어 주세요';
  return '서버 오류('+res.status+')예요. 잠시 뒤 다시 열어 주세요';
}

/** 언어 하나의 판단 → [글, 글자 색] @param {any} r */
function _trrVerdict(r){
  const a=r.recent,b=r.previous,va=_trrVol(a),vb=_trrVol(b);
  if(!va||!vb)return ['두 기간 모두 번역 수가 있어야 비교할 수 있어요',''];
  if(_trrRn(a)+_trrRn(b)<TRR_MIN)return ['신고가 '+TRR_MIN+'건보다 적어 아직 판단하기 일러요',''];
  const ra=_trrRn(a)/va,rb=_trrRn(b)/vb;
  if(!rb)return ['늘었어요 (그 전 기간에는 신고 0건)','color:#c62828;'];
  const x=ra/rb;
  if(x>=TRR_UP)return ['늘었어요 — 1,000번당 신고가 '+x.toFixed(1)+'배','color:#c62828;'];
  if(x<=TRR_DOWN)return ['줄었어요 — 1,000번당 신고가 '+x.toFixed(1)+'배','color:#2e7d32;'];
  return ['비슷해요 ('+x.toFixed(1)+'배)',''];
}
/** 한 기간: 신고 수 + 엔진별 '신고 · 번역 → 1,000번당' @param {any} p @param {string} title */
function _trrPeriod(p,title){
  let s='<div style="margin-top:4px;"><b>'+title+'</b> 신고 '+_trrNum(p.n)+'건</div>';
  ['ai','google'].forEach(function(e){
    const n=p.eng[e]||0,vol=p.vol[e]||0,rn=p.rn[e]||0;
    if(!n&&!vol)return;
    let line=TRR_ENG[e]+': 신고 '+_trrNum(n)+'건 · 번역 '+_trrNum(vol)+'번';
    if(vol>0)line+=' → 1,000번당 <b>'+(rn*1000/vol).toFixed(1)+'건</b>'+(rn<n?' (번역 수를 세기 전 신고 '+_trrNum(n-rn)+'건 빼고)':'');
    else line+=' → 번역 수를 세기 전이라 비율 없음';
    s+='<div style="padding-left:12px;">· '+line+'</div>';
  });
  if(p.eng.dict)s+='<div style="padding-left:12px;">· 사전: 신고 '+_trrNum(p.eng.dict)+'건 (사전 번역 수는 세지 않아요)</div>';
  return s;
}
/** @param {any} r @param {string} recentTitle @param {string} prevTitle */
function _trrLang(r,recentTitle,prevTitle){
  const v=_trrVerdict(r),why=r.recent.why||{};
  const whys=Object.keys(why).sort(function(a,b){return why[b]-why[a];}).map(function(k){return _trrWhy(k)+' '+_trrNum(why[k]);});
  if(r.recent.fix)whys.push('더 나은 번역을 함께 보낸 신고 '+_trrNum(r.recent.fix)+'건');
  return '<div class="trr-lang" style="padding:10px 0;border-bottom:1px solid var(--outline-variant);">'+
    '<div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px;"><b style="font-size:14px;">'+_esc(_trrName(r.lang))+'</b>'+
    (r.googleOnly?'<span style="font-size:12px;color:var(--outline);">지금 구글로만 번역</span>':'')+'</div>'+
    '<div style="font-weight:800;'+v[1]+'">판단: '+v[0]+'</div>'+
    _trrPeriod(r.recent,recentTitle)+_trrPeriod(r.previous,prevTitle)+
    (whys.length?'<div style="font-size:12px;color:var(--outline);">최근 신고 이유: '+whys.join(' · ')+'</div>':'')+'</div>';
}

/** @param {HTMLElement} body @param {any} d */
function _trrPaint(body,d){
  const rec=d.recent||{},prev=d.previous||{},rows=d.langs||[],now=d.googleOnlyNow||[];
  const box='padding:10px 12px;border-radius:12px;background:var(--surface-container);margin:8px 0;';
  const note=function(/** @type {string} */t){return '<div style="color:var(--outline);margin-top:4px;">'+t+'</div>';};
  const days=Number(d.days)||0;
  const recentTitle='최근 '+days+'일('+_trrDay(rec.from)+'~'+_trrDay(rec.to)+')',prevTitle='그 전 '+days+'일('+_trrDay(prev.from)+'~'+_trrDay(prev.to)+')';
  let html='<div style="'+box+'"><b>왜:</b> 많이 쓰는 언어일수록 신고도 많아요. 그래서 신고 수를 그 언어 번역 수로 나눈 ‘번역 1,000번당 신고’로 비교해요.<br>'+
    '<b>보는 법:</b> 기간은 바꾼 날에 맞춰 고르세요(예: 7일 전에 바꿨으면 7일). 그러면 ‘최근’은 바꾼 뒤, ‘그 전’은 바꾸기 전이에요. '+
    '‘1,000번당 신고’가 '+TRR_UP+'배 이상이 되면 ‘늘었어요’로 보여요. '+
    '그러면 신고 내용을 살펴보고 Render 의 GOOGLE_ONLY_LANGS 에 그 언어를 다시 넣을지 정하세요. 두 기간 신고가 합쳐 '+TRR_MIN+'건이 안 되면 우연일 수 있어 판단하지 않아요.<br>'+
    '<span style="color:var(--outline);">지금 구글로만 번역하는 언어: '+_esc(now.map(_trrName).join(', ')||'없음')+'</span></div>'+
    '<div role="group" aria-label="기간" style="display:flex;gap:8px;margin:10px 0;">'+TRR_DAYS.map(function(n){
      return '<button type="button" class="discover-chip'+(n===days?' on':'')+'" style="min-height:44px;padding:6px 16px;" onclick="_trrPick('+n+')">'+n+'일</button>';
    }).join('')+'</div>'+
    '<div style="font-weight:700;">'+recentTitle+' 신고 '+_trrNum(d.total&&d.total.recent)+'건</div>'+
    '<div style="font-weight:700;">'+prevTitle+' 신고 '+_trrNum(d.total&&d.total.previous)+'건</div>';
  if(!d.countFrom)html+=note('번역 수는 이번 서버 업데이트부터 세요. 아직 기록이 없어 ‘1,000번당 신고’는 나중에 보여요.');
  else if(d.countFrom>prev.from)html+=note('번역 수는 '+_trrDay(d.countFrom)+'부터 셌어요. 그 전 신고는 ‘1,000번당 신고’ 계산에서 빼요.');
  if(d.truncated)html+=note('신고가 많아 일부만 셌어요(최대 5,000건). 기간을 줄여 보세요.');
  const busy=rows.filter(function(/** @type {any} */r){return r.recent.n+r.previous.n>0;});
  const quiet=rows.filter(function(/** @type {any} */r){return r.recent.n+r.previous.n===0;});
  html+='<div style="margin-top:6px;border-top:1px solid var(--outline-variant);">';
  if(!busy.length)html+='<div style="padding:12px 0;">이 기간에 들어온 신고가 없어요.</div>';
  busy.forEach(function(/** @type {any} */r){html+=_trrLang(r,recentTitle,prevTitle);});
  html+='</div>';
  if(quiet.length)html+='<div style="margin-top:12px;color:var(--outline);">신고가 없는 언어(최근 '+days+'일 번역 수): '+
    quiet.map(function(/** @type {any} */r){return _esc(_trrName(r.lang))+' '+_trrNum(_trrVol(r.recent))+'번';}).join(' · ')+'</div>';
  html+='<div style="margin-top:14px;color:var(--outline);font-size:12px;">숫자만 보여요. 신고 내용(원문·번역·더 나은 번역)은 Firebase 콘솔 → Firestore → translation_reports 에서 볼 수 있어요. '+
    '번역 수: 보낼 때 번역은 메시지 1개·언어 1개에 1번, 지난 메시지는 읽은 사람마다 1번 세요. 사전 번역은 세지 않아요.</div>';
  body.innerHTML=html;
}
