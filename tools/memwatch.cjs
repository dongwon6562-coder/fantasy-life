// 54단계 헤드: 오래 하면 메모리가 얼마나 느는지 재기. 폰 폭으로 달만 넘기며(사건은 첫 고름) 정한 달마다
// GC 뒤 JS 힙·렌더러 RSS·살아 있는 blob 그림·캔버스 수·저장 크기를 찍는다.
// node tools/memwatch.cjs [달 목록, 기본 60,200,360] [집안 id]   (npm run build 뒤, npm test에는 넣지 않음)
// 54단계 기준(상인): JS 힙 360달 22→34MB, 렌더러 RSS 450→940MB(늘어나는 폭이 줄며 멈춰 감), blob 70개 4MB, 캔버스 300개 3MPx.
// 주의: playwright 요소 손잡이($, $$)를 버리지 않으면 그 화면 전체가 붙들려 이 숫자가 몇 GB로 뛴다(humanplay가 그랬다).
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const TS = (process.argv[2] || '60,200,360').split(',').map(Number);
const fam = process.argv[3] || 'merchant';
const rendererMB = () => {
  const rows = execSync('ps -eo pid,ppid,rss,args').toString().trim().split('\n').slice(1).map((l) => l.trim().split(/\s+/));
  const mine = new Set([String(process.pid)]);
  for (let grew = true; grew;) { grew = false; for (const x of rows) if (mine.has(x[1]) && !mine.has(x[0])) { mine.add(x[0]); grew = true; } }
  let s = 0; for (const x of rows) if (mine.has(x[0]) && x.join(' ').includes('--type=renderer')) s += +x[2];
  return Math.round(s / 1024);
};
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript(() => {
    localStorage.setItem('fantasy-life:prefs', JSON.stringify({ monthCard: false, guideSeen: { all: 1 } }));
    const live = new Map(); window.__blobs = live; const c = URL.createObjectURL.bind(URL), r = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (bl) => { const u = c(bl); live.set(u, bl.size ?? 0); return u; };
    URL.revokeObjectURL = (u) => { live.delete(u); r(u); };
  });
  await p.goto('file://' + process.cwd() + '/dist/play.html');
  await p.click(`[data-family="${fam}"]`); await p.fill('#pname', '하린'); await p.click('#begin');
  const cdp = await p.context().newCDPSession(p); await cdp.send('Performance.enable'); await cdp.send('HeapProfiler.enable');
  const step = async () => {
    for (let k = 0; k < 10; k++) { const has = await p.evaluate(() => { const c = document.querySelector('[data-choice]'); if (c) { c.click(); document.querySelector('#ev-close')?.click(); return 1; } const x = document.querySelector('#ev-close'); if (x) { x.click(); return 1; } return 0; }); if (!has) break; }
    await p.evaluate(() => document.querySelector('#go')?.click());
  };
  let done = 0;
  for (const T of TS) {
    while (done < T) { await step(); done++; }
    await cdp.send('HeapProfiler.collectGarbage');
    const m = (await cdp.send('Performance.getMetrics')).metrics, v = (n) => m.find((x) => x.name === n)?.value ?? 0;
    const proto = await cdp.send('Runtime.evaluate', { expression: 'HTMLCanvasElement.prototype' });
    const q = await cdp.send('Runtime.queryObjects', { prototypeObjectId: proto.result.objectId });
    const cv = (await cdp.send('Runtime.callFunctionOn', { objectId: q.objects.objectId, functionDeclaration: 'function(){ let px=0; for (const c of this) px += c.width*c.height; return [this.length, +(px/1e6).toFixed(1)]; }', returnByValue: true })).result.value;
    await cdp.send('Runtime.releaseObject', { objectId: q.objects.objectId });
    const page = await p.evaluate(() => { let n = 0, s = 0; for (const x of window.__blobs.values()) { n++; s += x; } let sv = 0; for (const k in localStorage) sv += (localStorage.getItem(k) || '').length; return { n, mb: +(s / 1e6).toFixed(1), save: Math.round(sv / 1024) }; });
    console.log(`${T}달 | JS 힙 ${(v('JSHeapUsedSize') / 1e6).toFixed(1)}MB | 렌더러 ${rendererMB()}MB | DOM ${v('Nodes')} | 리스너 ${v('JSEventListeners')} | blob ${page.n}개 ${page.mb}MB | 캔버스 ${cv[0]}개 ${cv[1]}MPx | 저장 ${page.save}KB`);
  }
  await b.close();
})();
