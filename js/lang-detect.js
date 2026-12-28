// MANDU — 글자를 보고 어느 나라 말인지 짐작하기(번역을 건너뛸지 정할 때 쓴다)
// js/chat.js에서 나눔(감사 CQ-01). 파일 순서가 중요하다: index.html이 불러오는 순서대로 실행된다(CLAUDE.md 참고).
// 번역 생략 여부 판단용. 확실하지 않으면 null → 서버(구글 자동 감지)로 넘김.
// 예전엔 나머지를 전부 'en'으로 봐서, 영어 설정 사용자가 받은 스페인어·몽골어 등이 번역되지 않았음.
const EN_STOPWORDS=/\b(the|is|are|was|you|your|and|to|of|in|it|this|that|what|for|with|have|has|do|does|can|will|would|we|my|me|not|be|please|thanks|thank|hello|hi|ok|okay|yes|how|when|where|why|let|see|good|meet|time)\b/i;
// 글자 수가 가장 많은 문자 체계로 언어를 정한다.
// (크메르·미얀마 문자도 센다 — 안 세면 캄보디아어 메시지에 'OK' 같은 영어 낱말 하나만 섞여도 영어로 보고 번역을 건너뛴다)
// (예전엔 한글이 한 글자만 섞여도 'ko'로 봐서, 영어 문장 속에 한국어 이름·인용이 있으면 번역을 건너뛰었다)
const _LANG_SCRIPTS=[['ko',/[\uAC00-\uD7A3\u3131-\u318E]/g],['kana',/[\u3040-\u30FF]/g],['han',/[\u4E00-\u9FFF]/g],
  ['th',/[\u0E00-\u0E7F]/g],['ar',/[\u0600-\u06FF]/g],['hi',/[\u0900-\u097F]/g],['si',/[\u0D80-\u0DFF]/g],['ta',/[\u0B80-\u0BFF]/g],['km',/[\u1780-\u17FF\u19E0-\u19FF]/g],['my',/[\u1000-\u109F]/g],['cyr',/[\u0400-\u04FF]/g],['latin',/[A-Za-z\u00C0-\u024F\u1E00-\u1EFF]/g]];
function _dominantScript(text){
  let best=null,bestN=0;const n={};
  _LANG_SCRIPTS.forEach(function(sc){n[sc[0]]=(text.match(sc[1])||[]).length;});
  // 일본어는 가나+한자를 함께 센다 (한자가 많아도 가나가 있으면 일본어)
  // 한글·가나·한자 한 글자는 라틴 문자 2~3개만큼의 뜻을 담으므로 2.5배로 센다 ('오늘 meeting 몇 시에 해?' → 한국어)
  const cjk=(n.kana+n.han)*2.5;
  const cand=[['ko',n.ko*2.5],[n.kana>0?'ja':'zh',cjk],['th',n.th],['ar',n.ar],['hi',n.hi],['si',n.si],['ta',n.ta],['km',n.km],['my',n.my],['cyr',n.cyr],['latin',n.latin]];
  cand.forEach(function(c){if(c[1]>bestN){best=c[0];bestN=c[1];}});
  return best;
}
// 데바나가리 문자는 힌디어·네팔어가 같이 쓴다. 글자만 보고 'hi'로 정하면 네팔어 메시지가 힌디어 사용자에게 번역되지 않는다.
// 자주 쓰는 낱말로 가린다(네팔어 छ·हो·मेरो… / 힌디어 है·का·में…). 못 가리면 null → 서버(구글 감지)에 맡긴다.
const _NE_WORDS={'छ':1,'छु':1,'छौ':1,'छौं':1,'छन्':1,'छैन':1,'छैनन्':1,'हो':1,'होइन':1,'मेरो':1,'तिम्रो':1,'तिमी':1,'तपाईं':1,'तपाई':1,'तपाईंको':1,'हजुर':1,
  'यो':1,'त्यो':1,'पनि':1,'भयो':1,'हुन्छ':1,'थियो':1,'गर्नुहोस्':1,'गर्छु':1,'गर्छ':1,'कहाँ':1,'किन':1,'कति':1,'राम्रो':1,'हामी':1,'म':1};
const _HI_WORDS={'है':1,'हैं':1,'था':1,'थी':1,'थे':1,'का':1,'की':1,'में':1,'नहीं':1,'भी':1,'यह':1,'वह':1,'क्या':1,'हूँ':1,'हूं':1,'आप':1,'मैं':1,
  'मेरा':1,'मेरी':1,'तुम':1,'हम':1,'और':1,'क्यों':1,'कितना':1,'अच्छा':1,'रहा':1,'रही':1};
function _devanagariLang(text){
  let ne=0,hi=0;
  String(text||'').split(/[\s.,!?;:'"()।॥]+/).forEach(function(w){if(_NE_WORDS[w])ne++;if(_HI_WORDS[w])hi++;});
  return ne>hi?'ne':hi>ne?'hi':null;
}
function detectLang(text){
  const dom=_dominantScript(text||'');
  // 키릴 문자: 몽골어에만 있는 ө·ү가 있으면 몽골어. 없으면 러시아어·몽골어를 가릴 수 없어 서버(구글 감지)에 맡긴다
  if(dom==='cyr')return /[\u04E8\u04E9\u04AE\u04AF]/.test(text)?'mn':null;
  if(dom==='hi')return _devanagariLang(text);
  if(dom&&dom!=='latin')return dom;
  // 라틴 문자 문장: 섞인 다른 문자(인용된 한글 등)는 빼고 판단
  text=String(text||'').replace(/[^\x00-\x7F\u00C0-\u024F\u1E00-\u1EFF]/g,'');
  if(/[\u0103\u1EAF\u1EB1\u1EB3\u1EB5\u1EB7\u01A1\u1EDB\u1EDD\u1EDF\u1EE1\u1EE3\u01B0\u1EE9\u1EEB\u1EED\u1EEF\u1EF1\u0111\u1EA3\u1EA9\u1EAB\u1EAD\u1EBB\u1EBD\u1EB9\u1EC1\u1EC3\u1EC5\u1EC7\u1EC9\u0129\u1ECB\u1ECF\u1ECD\u1ED1\u1ED3\u1ED5\u1ED7\u1ED9\u1EE7\u0169\u1EE5\u1EF3\u1EF7\u1EF9\u1EF5]/i.test(text))return 'vi';
  if(/^[\x00-\x7F]*$/.test(text)&&EN_STOPWORDS.test(text))return 'en';
  return null;
}
