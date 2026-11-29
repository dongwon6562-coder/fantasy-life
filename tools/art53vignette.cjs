// 53단계 페이블: 사건 삽화 예전·지금을 폰 폭(390, 배율 2)으로 나란히 찍는다.
//   node tools/art53vignette.cjs <out-dir> ['plate:variant,plate,...']
//   예전 코드는 dist/_old53/src (손대기 전 src 복사). 없으면 지금 것만.
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const { chromium } = require('playwright');
const out = process.argv[2] || 'dist/art53';
const LIST = (process.argv[3] || 'birth,wedding,funeral,festival,bedside,tavern:hall,road,trade').split(',');
fs.mkdirSync(out, { recursive: true });
const hasOld = fs.existsSync('dist/_old53/src/art/vignette.js');
fs.writeFileSync('dist/_art53v_entry.js', `
import '../src/content.js';
import { vignetteImage } from '../src/art/vignette.js';
${hasOld ? "import { vignetteImage as oldImage } from './_old53/src/art/vignette.js';" : 'const oldImage = null;'}
window.A = { vignetteImage, oldImage };`);
execSync('npx --yes esbuild@0.24.0 dist/_art53v_entry.js --bundle --format=iife --outfile=dist/_art53v_bundle.js --log-level=warning', { stdio: 'inherit' });

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2 });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.setContent('<html><body style="margin:0;background:#1b1611;color:#d8c9a8;font:11px sans-serif"><div id="app" style="display:none"></div><div id="g"></div></body></html>');
  await page.addScriptTag({ content: fs.readFileSync('dist/_art53v_bundle.js', 'utf8') });
  const times = await page.evaluate((LIST) => {
    const g = document.getElementById('g'); const t = { old: 0, now: 0 };
    for (const item of LIST) {
      const [plate, variant] = item.split(':');
      const spec = { plate, variant: variant || undefined, year: 512, month: 5, place: 'ern', seed: 3 };
      for (const [tag, fn] of [['예전', window.A.oldImage], ['지금', window.A.vignetteImage]]) {
        if (!fn) continue;
        const t0 = performance.now(); const url = fn(spec); t[tag === '예전' ? 'old' : 'now'] += performance.now() - t0;
        g.insertAdjacentHTML('beforeend', `<figure style="margin:6px 8px"><img style="width:374px;display:block;border-radius:6px" src="${url}"><figcaption>${item} · ${tag}</figcaption></figure>`);
      }
    }
    return t;
  }, LIST);
  await new Promise((r) => setTimeout(r, 400));
  const h = await page.evaluate(() => document.body.scrollHeight);
  await page.setViewportSize({ width: 390, height: h });
  await page.screenshot({ path: `${out}/vignette.png` });
  console.log('ms 예전', Math.round(times.old), '지금', Math.round(times.now), 'errs', JSON.stringify(errs.slice(0, 3)));
  await b.close();
})();
