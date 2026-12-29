// 작은 엑셀(.xlsx) 만들기·읽기 — 운영자 번역 평가표(js/lang-compare.js, 감사 PF-01·B-18)가 쓴다
// 왜 엑셀: CSV 는 엑셀에서 칸이 좁고 긴 글이 잘려 보여 학생이 채우기 어렵다. 엑셀 파일에는 칸 너비·줄바꿈·노란 점수 칸·1~5 고르기를 담을 수 있다.
// 돌려받는 파일은 학생이 엑셀·구글 시트·Numbers 로 저장한 .xlsx 나 .csv — 둘 다 읽는다(_tableRows).
// 바깥 라이브러리 없이: 만들 때는 압축하지 않은 zip(엑셀이 그대로 연다), 읽을 때는 브라우저의 압축 풀기(DecompressionStream)

// ── 만들기 ──
// sh: {name 시트 이름, note 맨 위 안내(첫 줄, 모든 칸을 합침), head 머리줄, rows 내용, widths 칸 너비(글자 수), pick 점수 칸(0부터 센 칸 번호 — 노란색·1~5 고르기)}
/** @param {{name:string, note?:string, head:string[], rows:(string|number)[][], widths:number[], pick?:number[]}} sh */
function _xlsxBlob(sh){
  const top=sh.note?1:0, headRow=top+1, last=headRow+sh.rows.length, nCol=sh.widths.length, pick=sh.pick||[];
  const cell=function(r,c,v,s){
    const ref=_xlColName(c)+r;
    if(v===''||v==null)return '<c r="'+ref+'" s="'+s+'"/>';
    if(typeof v==='number')return '<c r="'+ref+'" s="'+s+'"><v>'+v+'</v></c>';
    return '<c r="'+ref+'" s="'+s+'" t="inlineStr"><is><t xml:space="preserve">'+_xlEsc(v)+'</t></is></c>';
  };
  let rows='';
  if(top){
    // 합친 칸은 엑셀이 높이를 저절로 맞추지 않는다 → 글 길이로 줄 수를 어림한다(한글 등은 두 칸 너비)
    const width=sh.widths.reduce(function(a,b){return a+b;},0);
    const lines=String(sh.note).split('\n').reduce(function(n,p){
      let w=0;for(const ch of p)w+=ch.charCodeAt(0)>0x2e7f?2:1;
      return n+Math.max(1,Math.ceil(w*1.1/width));
    },0);
    rows+='<row r="1" ht="'+(lines*15+8)+'" customHeight="1">'+cell(1,0,sh.note,4)+'</row>';
  }
  rows+='<row r="'+headRow+'">'+sh.head.map(function(v,c){return cell(headRow,c,v,2);}).join('')+'</row>';
  sh.rows.forEach(function(row,i){
    const r=headRow+1+i;let x='';
    for(let c=0;c<nCol;c++)x+=cell(r,c,row[c]==null?'':row[c],pick.indexOf(c)>=0?3:1);
    rows+='<row r="'+r+'">'+x+'</row>';
  });
  const end=_xlColName(nCol-1);
  const sheet='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="'+headRow+'" topLeftCell="A'+(headRow+1)+'" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+
    '<sheetFormatPr defaultRowHeight="15"/>'+
    '<cols>'+sh.widths.map(function(w,c){return '<col min="'+(c+1)+'" max="'+(c+1)+'" width="'+w+'" customWidth="1"/>';}).join('')+'</cols>'+
    '<sheetData>'+rows+'</sheetData>'+
    (top?'<mergeCells count="1"><mergeCell ref="A1:'+end+'1"/></mergeCells>':'')+
    (pick.length&&sh.rows.length?'<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="1-5" error="1, 2, 3, 4, 5" sqref="'+
      pick.map(function(c){return _xlColName(c)+(headRow+1)+':'+_xlColName(c)+last;}).join(' ')+'"><formula1>"1,2,3,4,5"</formula1></dataValidation></dataValidations>':'')+
    '<pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/></worksheet>';
  const NS='http://schemas.openxmlformats.org/',REL=NS+'officeDocument/2006/relationships/';
  const files={
    '[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="'+NS+'package/2006/content-types">'+
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'+
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="'+NS+'package/2006/relationships">'+
      '<Relationship Id="rId1" Type="'+REL+'officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="'+NS+'spreadsheetml/2006/main" xmlns:r="'+NS+'officeDocument/2006/relationships">'+
      '<sheets><sheet name="'+_xlEsc(String(sh.name).replace(/[\\/?*[\]:]/g,' ').slice(0,31)||'Sheet1')+'" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="'+NS+'package/2006/relationships">'+
      '<Relationship Id="rId1" Type="'+REL+'worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+REL+'styles" Target="styles.xml"/></Relationships>',
    // 0 기본 · 1 줄바꿈·위 정렬 · 2 머리줄(굵게·회색) · 3 점수 칸(노란색·가운데) · 4 안내(굵게·줄바꿈)
    'xl/styles.xml':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="'+NS+'spreadsheetml/2006/main">'+
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'+
      '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+
      '<fill><patternFill patternType="solid"><fgColor rgb="FFE8EAED"/><bgColor indexed="64"/></patternFill></fill>'+
      '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill></fills>'+
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'+
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
      '<cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'+
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'+
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>'+
      '<xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>'+
      '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>'+
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
    'xl/worksheets/sheet1.xml':sheet
  };
  const enc=new TextEncoder();
  return _zipStore(Object.keys(files).map(function(k){return {name:k,data:enc.encode(files[k])};}));
}
function _xlColName(c){let s='';c++;while(c>0){const m=(c-1)%26;s=String.fromCharCode(65+m)+s;c=Math.floor((c-1)/26);}return s;}
// 엑셀 글자 칸에 넣을 수 없는 제어 문자는 빼고, XML 특수 문자는 바꾼다 (inlineStr 은 '=' 로 시작해도 수식이 되지 않는다)
function _xlEsc(v){return String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
/** @type {Uint32Array|null} */
let _xlCrcT=null;
/** @param {Uint8Array} d */
function _xlCrc(d){
  if(!_xlCrcT){_xlCrcT=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;_xlCrcT[n]=c>>>0;}}
  let c=0xFFFFFFFF;for(let i=0;i<d.length;i++)c=_xlCrcT[(c^d[i])&255]^(c>>>8);
  return (c^0xFFFFFFFF)>>>0;
}
// 압축하지 않은 zip — 파일 이름은 UTF-8, 날짜는 1980-01-01(엑셀은 보지 않는다)
/** @param {{name:string,data:Uint8Array}[]} files */
function _zipStore(files){
  const enc=new TextEncoder(),/** @type {Uint8Array[]} */parts=[],/** @type {Uint8Array[]} */central=[];let off=0;
  files.forEach(function(f){
    const name=enc.encode(f.name),d=f.data,crc=_xlCrc(d);
    const lh=new DataView(new ArrayBuffer(30));
    lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(6,0x0800,true);lh.setUint16(12,0x21,true);
    lh.setUint32(14,crc,true);lh.setUint32(18,d.length,true);lh.setUint32(22,d.length,true);lh.setUint16(26,name.length,true);
    parts.push(new Uint8Array(lh.buffer),name,d);
    const ch=new DataView(new ArrayBuffer(46));
    ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint16(8,0x0800,true);ch.setUint16(14,0x21,true);
    ch.setUint32(16,crc,true);ch.setUint32(20,d.length,true);ch.setUint32(24,d.length,true);ch.setUint16(28,name.length,true);ch.setUint32(42,off,true);
    central.push(new Uint8Array(ch.buffer),name);
    off+=30+name.length+d.length;
  });
  const size=central.reduce(function(s,p){return s+p.length;},0),end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,size,true);end.setUint32(16,off,true);
  return new Blob(parts.concat(central,[new Uint8Array(end.buffer)]),{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}

// ── 읽기 ──
// 파일 → 표(줄마다 칸 글자). isHead(줄): 머리줄인지 — CSV 는 구분 기호(, ; 탭)를 모르므로 머리줄이 제대로 나뉘는 것을 고른다
// 엑셀이 지역 글꼴(예: 한국 윈도의 CP949)로 저장한 CSV 는 글이 깨져 보이지만, 필요한 ID·점수는 영문·숫자라 그대로 읽힌다
/** @param {Blob} file @param {function(string[]):boolean} isHead @returns {Promise<string[][]>} */
async function _tableRows(file,isHead){
  const buf=await file.arrayBuffer(),u=new Uint8Array(buf);
  if(u[0]===0x50&&u[1]===0x4b)return await _xlsxRows(buf);
  const text=u[0]===0xef&&u[1]===0xbb&&u[2]===0xbf?new TextDecoder('utf-8').decode(u.subarray(3))
    :u[0]===0xff&&u[1]===0xfe?new TextDecoder('utf-16le').decode(u.subarray(2))
    :u[0]===0xfe&&u[1]===0xff?new TextDecoder('utf-16be').decode(u.subarray(2))
    :new TextDecoder('utf-8').decode(u);
  for(const d of [',',';','\t']){const rows=_csvRows(text,d);if(rows.some(isHead))return rows;}
  return _csvRows(text,',');
}
// CSV 한 덩어리 → 표 (따옴표 안의 구분 기호·줄바꿈·"" 를 지킨다)
/** @param {string} text @param {string} d */
function _csvRows(text,d){
  /** @type {string[][]} */const rows=[];/** @type {string[]} */let row=[];let f='',q=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(q){if(ch==='"'){if(text[i+1]==='"'){f+='"';i++;}else q=false;}else f+=ch;}
    else if(ch==='"')q=true;
    else if(ch===d){row.push(f);f='';}
    else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(f);rows.push(row);row=[];f='';}
    else f+=ch;
  }
  if(f||row.length){row.push(f);rows.push(row);}
  return rows;
}
// .xlsx 의 첫 시트 → 표. 엑셀·구글 시트·Numbers 가 쓰는 공유 글자(sharedStrings)·칸 안 글자(inlineStr)·숫자를 읽는다
/** @param {ArrayBuffer} buf @returns {Promise<string[][]>} */
async function _xlsxRows(buf){
  const z=await _unzip(buf),dec=new TextDecoder();
  /** @param {string} n */
  const xml=function(n){return z[n]?new DOMParser().parseFromString(dec.decode(z[n]),'application/xml'):null;};
  const all=function(/** @type {Document|Element} */el,/** @type {string} */tag){return Array.from(el.getElementsByTagNameNS('*',tag));};
  let path='xl/worksheets/sheet1.xml';
  const wb=xml('xl/workbook.xml'),rel=xml('xl/_rels/workbook.xml.rels');
  const first=wb&&all(wb,'sheet')[0];
  if(first&&rel){
    const id=first.getAttributeNS(REL_NS_XL,'id')||first.getAttribute('r:id');
    all(rel,'Relationship').forEach(function(r){
      if(r.getAttribute('Id')!==id)return;
      const t=r.getAttribute('Target')||'';path=t.charAt(0)==='/'?t.slice(1):'xl/'+t;
    });
  }
  const sheet=xml(path);if(!sheet)throw new Error('NO_SHEET');
  /** @param {Element} el */
  const text=function(el){return all(el,'t').filter(function(t){return !t.parentNode||/** @type {Element} */(t.parentNode).localName!=='rPh';}).map(function(t){return t.textContent;}).join('');};
  const ssDoc=xml('xl/sharedStrings.xml'),ss=ssDoc?all(ssDoc,'si').map(text):[];
  /** @type {string[][]} */const rows=[];
  all(sheet,'row').forEach(function(rw){
    const ri=(parseInt(rw.getAttribute('r')||'',10)||rows.length+1)-1;/** @type {string[]} */const row=[];let next=0;
    all(rw,'c').forEach(function(c){
      const ref=c.getAttribute('r')||'',m=/^([A-Z]+)/.exec(ref);
      let col=next;if(m){col=0;for(const ch of m[1])col=col*26+ch.charCodeAt(0)-64;col--;}
      next=col+1;
      const t=c.getAttribute('t');let v='';
      if(t==='inlineStr'){const is=all(c,'is')[0];v=is?text(is):'';}
      else{const ve=all(c,'v')[0];v=ve?ve.textContent||'':'';if(t==='s')v=ss[+v]||'';}
      row[col]=v;
    });
    rows[ri]=row;
  });
  return Array.from(rows,function(r){return Array.from(r||[],function(x){return x==null?'':String(x);});});
}
const REL_NS_XL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
// zip → {이름: 내용} — 엑셀 읽기에 필요한 파일만 푼다
/** @param {ArrayBuffer} buf @returns {Promise<Object<string,Uint8Array>>} */
async function _unzip(buf){
  const u=new Uint8Array(buf),dv=new DataView(buf),dec=new TextDecoder();
  let e=-1;
  for(let i=u.length-22;i>=Math.max(0,u.length-22-65535);i--)if(dv.getUint32(i,true)===0x06054b50){e=i;break;}
  if(e<0)throw new Error('NOT_ZIP');
  const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);
  /** @type {Object<string,Uint8Array>} */const out={};
  for(let k=0;k<n;k++){
    if(dv.getUint32(p,true)!==0x02014b50)throw new Error('NOT_ZIP');
    const method=dv.getUint16(p+10,true),size=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),at=dv.getUint32(p+42,true);
    const name=dec.decode(u.subarray(p+46,p+46+nl));
    p+=46+nl+xl+cl;
    if(!/^xl\/(worksheets\/[^/]+|sharedStrings|workbook)\.xml$|^xl\/_rels\/workbook\.xml\.rels$/.test(name))continue;
    const start=at+30+dv.getUint16(at+26,true)+dv.getUint16(at+28,true),raw=u.subarray(start,start+size);
    if(method===0)out[name]=raw;
    else if(method===8){
      if(typeof DecompressionStream==='undefined')throw new Error('NO_INFLATE');
      out[name]=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    }
  }
  return out;
}
