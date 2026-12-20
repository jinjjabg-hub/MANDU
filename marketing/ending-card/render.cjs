// 마지막 카드 HTML → 사진(PNG) 1장 + 통통 튀는 영상(MP4)
// 쓰는 법: node marketing/ending-card/render.cjs   (ffmpeg 필요)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const dir = __dirname, html = 'file://' + path.join(dir, 'ending-card.html');
const LOOP = 2400, FPS = 30;   // 애니메이션 한 바퀴 2.4초
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  await page.goto(html, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const at = (ms) => page.evaluate((t) => document.getAnimations().forEach(a => { a.pause(); a.currentTime = t; }), ms);
  // 사진: 주인공 만두가 공중에 떠 있는 순간
  await at(1440); await page.screenshot({ path: path.join(dir, 'ending-card.png') });
  // 영상: 한 바퀴를 프레임별로 찍어 3번 반복
  const fdir = path.join(dir, '.frames'); fs.rmSync(fdir, { recursive: true, force: true }); fs.mkdirSync(fdir);
  const n = LOOP / 1000 * FPS;
  for (let i = 0; i < n; i++) { await at(i * 1000 / FPS); await page.screenshot({ path: path.join(fdir, String(i).padStart(3, '0') + '.png') }); }
  await browser.close();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-stream_loop', '2', '-framerate', String(FPS), '-i', path.join(fdir, '%03d.png'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', path.join(dir, 'ending-card.mp4')]);
  fs.rmSync(fdir, { recursive: true, force: true });
  console.log('완료: ending-card.png, ending-card.mp4');
})();
