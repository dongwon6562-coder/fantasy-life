// 55단계 헤드: 폰(390폭)에서 '이번 달' 화면이 얼마나 긴지 나이마다 잰다. 달만 넘기며(사건은 무작위 고름, 할 일은 화면이 처음 채운 대로)
// 정한 달마다 이번 달 화면 높이(px, 화면 몇 장인지)·카드 수·'지금 내 형편' 카드 수를 찍는다.
// node tools/heightwatch.cjs [집안 id] [달 목록, 기본 120,240,360,480] [종족]   (npm run build 뒤, npm test에는 넣지 않음)
// 55단계 앞 기준(main e38eda4): 상인·엘프·드워프 10살 약 3200px(3.8장), 20살 3600~4300, 40살 4500~4590px(5.4장).
const { chromium } = require('playwright');
const fam = process.argv[2] || 'merchant';
const TS = (process.argv[3] || '120,240,360,480').split(',').map(Number);
const race = process.argv[4] || '';
let seed = 17;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript(() => localStorage.setItem('fantasy-life:prefs', JSON.stringify({ monthCard: false, guideSeen: { all: 1 } })));
  await p.goto('file://' + process.cwd() + '/dist/play.html');
  if (race) { await p.click(`[data-race="${race}"]`); await p.waitForTimeout(150); }
  await p.click(`[data-family="${fam}"]`); await p.fill('#pname', '하린'); await p.click('#begin');
  const step = async () => {
    for (let k = 0; k < 12; k++) {
      const has = await p.evaluate((r) => { const cs = document.querySelectorAll('[data-choice]'); if (cs.length) { cs[Math.floor(r * cs.length)].click(); return 1; } const x = document.querySelector('#ev-close'); if (x) { x.click(); return 1; } return 0; }, rnd());
      if (!has) break;
    }
    await p.evaluate(() => document.querySelector('#go')?.click());
  };
  let done = 0;
  for (const T of TS) {
    while (done < T) { await step(); done++; }
    for (let k = 0; k < 12; k++) { const has = await p.evaluate(() => { const c = document.querySelector('[data-choice]'); if (c) { c.click(); return 1; } const x = document.querySelector('#ev-close'); if (x) { x.click(); return 1; } return 0; }); if (!has) break; }
    await p.waitForTimeout(300);
    const r = await p.evaluate(() => {
      const main = document.querySelector('.main');
      const cards = main ? main.querySelectorAll(':scope > section, :scope > details, :scope > div.card, :scope > .card').length : 0;
      const sub = document.querySelector('.month-sub');
      let after = 0; for (let n = sub?.nextElementSibling; n; n = n.nextElementSibling) after++;
      const age = (document.querySelector('header.scene')?.innerText.match(/(\d+)\s*살/) || [])[1] ?? '?';
      return { h: document.documentElement.scrollHeight, cards, after, age, open: main ? main.querySelectorAll('details[open]').length : 0 };
    });
    console.log(`${fam}${race ? `(${race})` : ''} ${T}달 ${r.age}살 | 이번 달 ${r.h}px = 화면 ${(r.h / 844).toFixed(1)}장 | 카드 ${r.cards} | 지금 내 형편 ${r.after} | 펼친 접기 ${r.open}`);
  }
  await b.close();
})();
