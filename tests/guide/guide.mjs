// 만두 사용 안내 책자(PDF) 만들기 — pages.mjs 에 적은 쪽마다 진짜 화면을 찍고, 누를 곳에 빨간 네모·번호를 얹어 A4 로 뽑는다.
//   node guide.mjs            모두 새로 찍어서 만들기
//   node guide.mjs --keep     찍어 둔 화면은 그대로 쓰고 글·모양만 다시 만들기 (없는 화면만 찍는다)
//   node guide.mjs --only=a,b 이 화면들만 새로 찍기
import fs from 'fs';
import path from 'path';
import { BASE, OUT, browser, fontReply, stop } from './app.mjs';
import { PAGES, COVER, TOP5, MAIL, BOOK } from './pages.mjs';

const args = process.argv.slice(2), only = (args.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const keep = args.includes('--keep') || only.length > 0;
const SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

// ── 1. 화면 찍기 ──────────────────────────────────────
const figs = [COVER, ...PAGES.flatMap(p => (p.rows || []).flatMap(r => r.pair || (r.f ? [r.f] : [])))];
const keys = figs.map(f => f.key), dup = keys.find((k, i) => keys.indexOf(k) !== i);
if (dup) throw new Error('같은 화면 이름이 두 번: ' + dup);
const jsonOf = k => path.join(SHOTS, k + '.json'), pngOf = k => path.join(SHOTS, k + '.png');
const problems = [];
async function shoot(f) {
  const page = await f.go();
  try {
    await page.waitForTimeout(450);
    const marks = {};
    for (const [n, v] of Object.entries(f.m || {})) {
      const m = typeof v === 'string' ? { s: v } : v;
      let u = null;
      for (const sel of [].concat(m.s)) {
        const b = await page.locator(sel).filter({ visible: true }).first().boundingBox({ timeout: 3000 }).catch(() => null);
        if (!b) { problems.push(`${f.key}: ${n}번(${sel})을 화면에서 못 찾음`); continue; }
        u = u ? { x: Math.min(u.x, b.x), y: Math.min(u.y, b.y), r: Math.max(u.r, b.x + b.width), b: Math.max(u.b, b.y + b.height) } : { x: b.x, y: b.y, r: b.x + b.width, b: b.y + b.height };
      }
      if (u) marks[n] = { ...u, at: m.at || 'l', pad: m.pad ?? 3, dx: m.dx || 0, dy: m.dy || 0 };
    }
    await page.screenshot({ path: pngOf(f.key) });
    const vp = page.viewportSize();
    fs.writeFileSync(jsonOf(f.key), JSON.stringify({ w: vp.width, h: vp.height, marks }));
    if (page.errors && page.errors.length) problems.push(`${f.key}: 화면 오류 ${page.errors.join(' / ')}`);
  } finally { await page.context().close(); }
}
const todo = figs.filter(f => only.length ? only.includes(f.key) || !fs.existsSync(jsonOf(f.key)) : !keep || !fs.existsSync(jsonOf(f.key)));
console.log(`화면 ${figs.length}개 가운데 ${todo.length}개를 찍습니다`);
await Promise.all(Array.from({ length: 5 }, async () => {
  for (let f; (f = todo.shift());) await shoot(f).catch(e => problems.push(`${f.key}: 찍지 못함 — ${e.message.split('\n')[0]}`));
}));

// ── 2. 책자(HTML) ─────────────────────────────────────
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
// 글 속 표시: **굵게**, {mic} = 앱에서 쓰는 단추 그림
const rich = s => esc(s).replace(/점 세 개/g, '점\u00a0세\u00a0개').replace(/QR 코드/g, 'QR\u00a0코드').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\{(\w+)\}/g, '<span class="ms">$1</span>').replace(/bizmy\.net\/home/g, 'bizmy.net<wbr>/home');
// 줄 맨 앞: '1 …' 번호, '> …' 다음에 나오는 화면·일, '| …' 덧붙이는 말
const line = s => {
  const m = s.match(/^(\d|>|\|) (.*)$/s);
  if (!m) return `<p>${rich(s)}</p>`;
  if (m[1] === '|') return `<p class="aside">${rich(m[2])}</p>`;
  return `<p><span class="${m[1] === '>' ? 'go' : 'no'}">${m[1] === '>' ? '<span class="ms">arrow_forward</span>' : m[1]}</span>${rich(m[2])}</p>`;
};
const fig = (f, cls = '') => {
  if (!fs.existsSync(jsonOf(f.key))) return '<div class="figbox"></div>';
  const d = JSON.parse(fs.readFileSync(jsonOf(f.key), 'utf8'));
  return `<div class="figbox ${cls}" data-fig='${JSON.stringify({ key: f.key, ...d, y: f.y, max: f.max }).replace(/'/g, '&#39;')}'></div>`;
};
const row = r => {
  const g = `style="--g:${r.g || 1}"`;
  if (r.html) return `<div class="row free" ${g}>${r.html}</div>`;
  if (r.pair) return `<div class="row pair" ${g}>${r.pair.map(f => `<div class="half"><div class="cap">${rich(f.cap)}</div>${fig(f)}</div>`).join('')}</div>`;
  if (!r.f) return `<div class="row text${r.cols ? ' cols' : ''}" style="--g:0">${r.t.map(line).join('')}</div>`;
  if (r.wide) return `<div class="row wide" style="--g:0">${fig(r.f, 'w')}</div>`;
  return `<div class="row side" ${g}>${fig(r.f)}<div class="txt">${r.t.map(line).join('')}</div></div>`;
};
// 차례가 몇 쪽인지 먼저 세고 쪽 번호를 매긴다
const chapters = [...new Set(PAGES.map(p => p.ch))];
const tocRows = chapters.flatMap(c => [{ ch: c }, ...PAGES.filter(p => p.ch === c).map(p => ({ p }))]);
const TOC_H = 926, tocPages = [[]];
let used = 0;
tocRows.forEach((r, i) => {
  const h = r.ch ? 52 : 34.5, need = r.ch ? h + 34.5 * 2 : h;   // 장 제목만 쪽 끝에 남지 않게
  if (used + need > TOC_H) { tocPages.push([]); used = 0; }
  tocPages.at(-1).push(r); used += h;
});
const FRONT = 3;   // 표지, 그림 보는 법, 처음에 할 일
PAGES.forEach((p, i) => { p.no = FRONT + tocPages.length + i + 1; });
const noOf = id => { const p = PAGES.find(p => p.id === id); if (!p) throw new Error('없는 쪽: ' + id); return p.no; };
const link = t => t.replace(/\[\[(\w+)\]\]/g, (_, id) => `<a class="pg" href="#p${noOf(id)}">${noOf(id)}쪽</a>`);
const sheet = (no, ch, body, id) => `<section class="page" id="p${no}"><header><span class="ch">${ch}</span><span>${BOOK}</span></header>${body}
<footer>${/^차례/.test(ch) ? '<span></span>' : '<a href="#toc">차례로 가기</a>'}<span>궁금하면 메일 ${MAIL}</span><span>${no}</span></footer></section>`;
const note = n => n ? `<div class="note"><b>알아 두세요</b><div>${rich(n)}</div></div>` : '';
const contact = t => `<div class="contact"><div>${t}</div><a href="mailto:${MAIL}">${MAIL}</a></div>`;

const html = [];
{
  html.push(`<section class="page cover" id="p1"><div class="c1">각자 자기 나라 말로 쓰는 메신저</div><h1>만두 MANDU<br>사용 안내</h1><div class="c2">그림을 보고 그대로 따라 하세요</div><div class="c3">회원용</div>
<img class="mascot" src="${BASE}/home/mandu.webp"><div class="phone"><div class="scr" data-src="${BASE}/tests/guide/out/shots/${COVER.key}.png"></div></div><div class="c4">mandu.bizmy.net</div></section>`);
  html.push(sheet(2, '먼저 읽어 주세요', `<h1>그림 보는 법</h1><div class="how">
<div><span class="box"></span></div><p><b>빨간 네모</b>가 누를 곳입니다.</p>
<div><span class="no">1</span></div><p><b>빨간 숫자</b>는 누르는 순서입니다. 옆에 있는 글의 숫자와 짝이 맞습니다.</p>
<div><span class="go"><span class="ms">arrow_forward</span></span></div><p><b>보라 화살표</b>는 누른 다음에 할 일이나 나오는 화면입니다.</p></div>
${note('그림 속 이름·얼굴·대화는 설명하려고 만든 **보기**입니다. 휴대폰 회사와 버전에 따라 화면이 조금 다를 수 있습니다.')}
<div class="gap"></div>${contact('막히면 혼자 고민하지 말고 메일로 물어보세요.<br>3영업일 안에 답해 드립니다.')}`));
  html.push(sheet(3, '먼저 읽어 주세요', `<h1>처음에 할 일 다섯 가지</h1><div class="sub">이 다섯 가지만 한 번 해 두면 다음부터는 그림 하나만 누르면 됩니다.</div><div class="top5">
${TOP5.map((x, i) => `<div><span class="no">${i + 1}</span><p>${rich(x[0])}</p><span>${link(x[1].map(id => `[[${id}]]`).join('<br>'))}</span></div>`).join('')}</div>${note('어려우면 가족이나 옆에 있는 분에게 이 장을 보여 주고 부탁하세요.')}`));
  tocPages.forEach((rows, i) => html.push(sheet(FRONT + 1 + i, `차례 ${i + 1}/${tocPages.length}`, `${i ? '' : '<h1 id="toc">차례</h1>'}<div class="toc">${rows.map(r => r.ch ? `<h2>${r.ch}</h2>` : `<a href="#p${r.p.no}"><span>${rich(r.p.title)}</span><b>${r.p.no}</b></a>`).join('')}</div>`)));
}
PAGES.forEach(p => {
  let body;
  if (p.faq) body = `<h1>${p.title}</h1>${p.sub ? `<div class="sub">${rich(p.sub)}</div>` : ''}<div class="faq">${p.faq.map(([q, a]) => `<div><h3>${rich(q)}</h3><p>${link(rich(a))}</p></div>`).join('')}</div>${p.end ? contact(p.end) : ''}`;
  else body = `<h1>${rich(p.title)}</h1>${p.sub ? `<div class="sub">${rich(p.sub)}</div>` : ''}<div class="body">${p.rows.map(row).join('')}</div>${note(p.note)}`;
  html.push(sheet(p.no, p.ch, link(body)));
});

const F = n => `${BASE}/tests/guide/node_modules/pretendard/dist/web/static/woff2/Pretendard-${n}.woff2`;
const CSS = `
${[['Regular', 400], ['Medium', 500], ['SemiBold', 600], ['Bold', 700], ['ExtraBold', 800], ['Black', 900]].map(([n, w]) => `@font-face{font-family:P;font-weight:${w};src:url(${F(n)})}`).join('')}
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:P,sans-serif;color:#1b1628;font-size:30px;line-height:1.42;letter-spacing:-.02em;word-break:keep-all;overflow-wrap:anywhere;width:794px}
b{font-weight:800}a{color:inherit;text-decoration:none}
.ms{font-family:'Material Symbols Outlined';font-weight:500;font-size:1.12em;line-height:1;letter-spacing:0;display:inline-block;vertical-align:-.2em;white-space:nowrap;font-feature-settings:'liga'}
.page{width:794px;height:1122px;padding:34px 38px 30px;display:flex;flex-direction:column;position:relative;overflow:hidden;break-after:page}
.page:last-child{break-after:auto}
header{display:flex;justify-content:space-between;align-items:flex-end;font-size:20px;color:#6b6580;border-bottom:2.5px solid #cdb6ff;padding-bottom:9px;margin-bottom:20px;flex:none}
header .ch{font-size:21.5px;font-weight:800;color:#6b38d4}
footer{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;font-size:19px;color:#6b6580;padding-top:14px;flex:none;margin-top:auto}
footer a{text-decoration:underline;text-underline-offset:5px;justify-self:start}footer span:last-child{justify-self:end;font-weight:600}
h1{font-size:49px;font-weight:900;line-height:1.2;letter-spacing:-.045em;color:#1c0f45;flex:none}
.sub{font-size:26.5px;color:#5d5672;margin-top:8px;line-height:1.35;flex:none}
.body{flex:1 1 0;min-height:0;display:flex;flex-direction:column;margin-top:20px}
.row{flex:var(--g) 1 0;display:grid;padding:14px 0;min-height:0}
.row:first-child{padding-top:0}.row:last-child{padding-bottom:0}
.row+.row{border-top:1.5px solid #ddd6ea}.row+.row.text{border-top:0}
.row.side{min-height:min-content;grid-template-columns:372px minmax(0,1fr);gap:32px;align-items:center}
.row.text,.row.wide,.row.free{flex:none}
.row.text{gap:0;padding:12px 0 4px}.row.text.cols{grid-template-columns:1fr 1fr;column-gap:26px}
.row.pair{grid-template-columns:1fr 1fr;gap:26px}.half{display:flex;flex-direction:column;min-height:0}.half .figbox{flex:1 1 0}
.cap{font-weight:800;font-size:25px;color:#6b38d4;text-align:center;margin-bottom:10px;flex:none}
.figbox{position:relative;height:100%;min-height:0}
.shot{position:absolute;left:0;right:0;overflow:hidden;border:2.5px solid #2a2140;background:#fff}
.shot img{position:absolute;left:0;width:100%;display:block}
.shot.t{border-radius:22px 22px 0 0}.shot.b{border-radius:0 0 22px 22px}.shot.t.b{border-radius:22px}
.shot:not(.t){border-top:0}.shot:not(.b){border-bottom:0}
.shot:not(.t)::before,.shot:not(.b)::after{content:'';position:absolute;left:-3px;right:-3px;height:24px;z-index:2}
.shot:not(.t)::before{top:0;background:linear-gradient(#fff,#fff0)}.shot:not(.b)::after{bottom:0;background:linear-gradient(#fff0,#fff)}
.mk{position:absolute;border:4px solid #e3142c;border-radius:12px;box-shadow:0 0 0 2px #fff,inset 0 0 0 2px #fff;z-index:3}
.no,.go{display:inline-flex;align-items:center;justify-content:center;width:42px;height:42px;border-radius:50%;background:#e3142c;color:#fff;font-weight:800;font-size:27px;line-height:1;letter-spacing:0;flex:none}
.go{background:#6b38d4}.go .ms{font-size:27px;vertical-align:0}
.figbox .no{position:absolute;z-index:4;box-shadow:0 0 0 3px #fff,0 2px 7px #0005}
.txt p,.text p{margin:0 0 17px}.txt p:last-child{margin-bottom:0}
p .no,p .go{width:40px;height:40px;font-size:25px;margin:-8px 9px -8px 0;vertical-align:2px}
p b{color:#1c0f45}
.aside{border-left:4px solid #cdb6ff;padding-left:15px;color:#4a4360}
.note{display:grid;grid-template-columns:auto 1fr;gap:18px;background:#fff4cf;border-radius:16px;padding:17px 22px;font-size:24.5px;line-height:1.42;flex:none;margin-top:18px}
.note>b{color:#7a5200;white-space:nowrap}
.pg{font-weight:800;color:#6b38d4;white-space:nowrap}
.contact{background:#1f1147;color:#fff;border-radius:22px;padding:26px 30px;font-size:29px;flex:none;margin-top:20px}.contact a{display:block;font-size:46px;font-weight:800;color:#ffd54a;letter-spacing:-.02em;margin-top:6px;line-height:1.25}
.how{display:grid;grid-template-columns:130px 1fr;gap:34px 26px;align-items:center;margin:30px 0 26px}.how>div{display:flex;justify-content:center}.how .box{width:118px;height:60px;border:5px solid #e3142c;border-radius:14px}.how .no,.how .go{width:50px;height:50px;font-size:30px;box-shadow:0 2px 7px #0004}
.top5{margin-top:14px;flex:1 1 0;display:flex;flex-direction:column}.top5>div{flex:1 1 0;display:grid;grid-template-columns:60px 1fr auto;gap:18px;align-items:center;border-bottom:1.5px solid #ddd6ea}.top5 .no{width:56px;height:56px;font-size:34px}.top5 .pg{line-height:1.5}
.toc h2{font-size:23px;font-weight:800;color:#6b38d4;height:52px;padding-top:17px;line-height:32px}.toc a{display:flex;justify-content:space-between;align-items:flex-end;height:34.5px;border-bottom:1.5px solid #cfc7de;font-size:22px;line-height:32px}.toc a b{font-weight:800}
h1+.toc{margin-top:2px}
.faq{margin-top:12px;flex:none}.faq>div{border-bottom:1.5px solid #ddd6ea;padding:15px 0 16px}.faq h3{font-size:29px;font-weight:800;color:#6b38d4;margin-bottom:4px}.faq p{font-size:27.5px}.gap{height:20px}
.cover{background:#1b0f3f;color:#fff;padding:84px 58px}.cover h1{font-size:88px;color:#fff;line-height:1.16;margin:20px 0 26px}.c1{font-size:31px;font-weight:800;color:#ffd54a}.c2{font-size:33px;color:#e6defc}.c3{align-self:flex-start;background:#ffd54a;color:#1b0f3f;font-weight:800;font-size:29px;border-radius:14px;padding:9px 24px;margin-top:28px}
.c4{position:absolute;left:58px;bottom:58px;font-size:27px;font-weight:700;color:#cdb6ff}
.mascot{position:absolute;left:50px;bottom:128px;width:262px}
.phone{position:absolute;right:52px;bottom:0;width:372px;height:630px;border-radius:46px 46px 0 0;background:#0c0620;padding:13px 13px 0;box-shadow:0 0 0 2px #5a42a0}.phone .scr{border-radius:34px 34px 0 0;height:100%;background:#fff top/100% auto no-repeat}
`;
fs.writeFileSync(path.join(OUT, 'guide.html'), `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>만두 MANDU 사용 안내</title>
<link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" rel="stylesheet"><style>${CSS}</style></head><body>${html.join('\n')}</body></html>`);

// ── 3. 그림 자르기·표시 얹기 → PDF ────────────────────
const ctx = await browser.newContext({ viewport: { width: 794, height: 1122 } });
await ctx.route(u => u.host.startsWith('fonts.'), fontReply);
const page = await ctx.newPage();
await page.goto(`${BASE}/tests/guide/out/guide.html`, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
problems.push(...await page.evaluate(async base => {
  const bad = [];
  {   // 표지 휴대폰: 쪽 아래로 이어지는 그림은 인쇄할 때 다음 쪽으로 밀려나서, <img> 가 아니라 배경으로 넣는다
    const scr = document.querySelector('.phone .scr'), im = new Image(); im.src = scr.dataset.src; await im.decode();
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0);
    scr.style.backgroundImage = `url(${c.toDataURL('image/jpeg', .9)})`;
  }
  for (const box of document.querySelectorAll('[data-fig]')) {
    const f = JSON.parse(box.dataset.fig), W = box.clientWidth, k = W / f.w, ms = Object.entries(f.marks);
    const wide = box.classList.contains('w');
    let y0, y1;
    if (wide) { [y0, y1] = f.y; box.style.height = (y1 - y0) * k + 'px'; } else {
      const room = Math.min(box.clientHeight / k, f.max || 1e9, f.h);   // 이 자리에 들어가는 화면 높이
      if (f.y) { y0 = f.y[0]; y1 = Math.min(f.h, f.y[1] || 1e9, y0 + room); } else {
        const a = Math.min(...ms.map(([, m]) => m.y)), b = Math.max(...ms.map(([, m]) => m.b)), mid = ms.length ? (a + b) / 2 : room / 2;
        y0 = Math.max(0, Math.min(f.h - room, mid - room / 2)); y1 = y0 + room;
      }
      if (y0 < 12) y0 = 0; if (f.h - y1 < 12) y1 = f.h;
    }
    const h = (y1 - y0) * k, top = wide ? 0 : Math.max(0, (box.clientHeight - h) / 2);
    const img = new Image(); img.src = `${base}/tests/guide/out/shots/${f.key}.png`; await img.decode();
    const s = img.naturalWidth / f.w, out = Math.min(3, 2.7 * k) / s, c = document.createElement('canvas');   // 필요한 곳만 잘라 넣어 파일을 작게
    c.width = img.naturalWidth * out; c.height = (y1 - y0) * s * out;
    c.getContext('2d').drawImage(img, 0, y0 * s, img.naturalWidth, (y1 - y0) * s, 0, 0, c.width, c.height);
    const el = document.createElement('div'); el.className = 'shot' + (y0 === 0 ? ' t' : '') + (y1 === f.h ? ' b' : ''); el.style.cssText = `top:${top}px;height:${h}px`;
    const im = document.createElement('img'); im.src = c.toDataURL('image/jpeg', .9); im.alt = ''; im.style.height = h + 'px'; el.appendChild(im); await im.decode(); box.appendChild(el);
    for (const [n, m] of ms) {
      if (m.y < y0 - 2 || m.b > y1 + 2) bad.push(`${f.key}: ${n}번 표시가 그림 밖으로 잘림 (${Math.round(m.y)}~${Math.round(m.b)} / 보이는 곳 ${Math.round(y0)}~${Math.round(y1)})`);
      const L = Math.max(3, m.x * k - m.pad), R = Math.min(W - 3, m.r * k + m.pad), T = Math.max(top + 3, top + (m.y - y0) * k - m.pad), B = Math.min(top + h - 3, top + (m.b - y0) * k + m.pad);
      const e = document.createElement('div'); e.className = 'mk'; e.style.cssText = `left:${L}px;top:${T}px;width:${R - L}px;height:${B - T}px`; box.appendChild(e);
      const no = document.createElement('span'); no.className = 'no'; no.textContent = n;
      const cx = { l: Math.max(L - 9, -14), r: Math.min(R + 9, W + 12), t: (L + R) / 2, b: (L + R) / 2 }[m.at] + m.dx, cy = { l: (T + B) / 2, r: (T + B) / 2, t: T - 13, b: B + 13 }[m.at] + m.dy;
      no.style.left = cx - 21 + 'px'; no.style.top = cy - 21 + 'px'; box.appendChild(no);
    }
  }
  for (const p of document.querySelectorAll('.page:not(.cover)')) {
    const foot = p.querySelector('footer').getBoundingClientRect(), pr = p.getBoundingClientRect(), t = p.id + ' ' + (p.querySelector('h1') || {}).textContent;
    if (foot.bottom > pr.bottom - 20) bad.push(`${t}: 글이 쪽 아래로 넘침`);
    p.querySelectorAll('.row').forEach((r, i) => { if (r.scrollHeight > r.clientHeight + 2) bad.push(`${t}: ${i + 1}번째 줄의 글이 자리보다 김 (${r.scrollHeight} > ${r.clientHeight})`); });
    const body = p.querySelector('.body'); if (body && body.scrollHeight > body.clientHeight + 2) bad.push(`${t}: 내용이 자리보다 김 (${body.scrollHeight} > ${body.clientHeight})`);
  }
  return bad;
}, BASE));
const pdf = path.join(OUT, 'mandu-guide.pdf');
await page.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true, outline: true, tagged: true });
console.log(`${html.length}쪽 · ${(fs.statSync(pdf).size / 1e6).toFixed(1)}MB · ${pdf}`);
if (problems.length) { console.log('고칠 곳 ' + problems.length + '개'); problems.forEach(p => console.log(' - ' + p)); process.exitCode = 1; }
await stop();
