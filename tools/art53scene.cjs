// 53단계 페이블: 풍경 예전·지금, 그리고 나이별 표정을 폰 폭(390, 배율 2)으로 찍는다.
//   node tools/art53scene.cjs <out-dir>     예전 코드는 dist/_old53/src (손대기 전 src 복사). 없으면 지금 것만.
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const { chromium } = require('playwright');
const out = process.argv[2] || 'dist/art53';
fs.mkdirSync(out, { recursive: true });
const hasOld = fs.existsSync('dist/_old53/src/art/scene.js');
fs.writeFileSync('dist/_art53s_entry.js', `
import '../src/content.js';
import { sceneImage } from '../src/art/scene.js';
import { portrait } from '../src/art/portrait.js';
${hasOld ? "import { sceneImage as oldScene } from './_old53/src/art/scene.js';" : 'const oldScene = null;'}
window.A = { sceneImage, oldScene, portrait };`);
execSync('npx --yes esbuild@0.24.0 dist/_art53s_entry.js --bundle --format=iife --outfile=dist/_art53s_bundle.js --log-level=warning', { stdio: 'inherit' });

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2 });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const fresh = async () => { await page.setContent('<html><body style="margin:0;background:#1b1611;color:#d8c9a8;font:11px sans-serif"><div id="app" style="display:none"></div><div id="g"></div></body></html>'); await page.addScriptTag({ content: fs.readFileSync('dist/_art53s_bundle.js', 'utf8') }); };
  const shoot = async (name) => { await new Promise((r) => setTimeout(r, 500)); const h = await page.evaluate(() => document.body.scrollHeight); await page.setViewportSize({ width: 390, height: h }); await page.screenshot({ path: `${out}/${name}.png` }); await page.setViewportSize({ width: 390, height: 800 }); };
  await fresh();
  const t = await page.evaluate(() => {
    const g = document.getElementById('g'); const t = { old: 0, now: 0 };
    for (const [place, month] of [['ern', 5], ['ern', 10], ['harpen', 1], ['ern', 7]]) {
      for (const [tag, fn] of [['예전', window.A.oldScene], ['지금', window.A.sceneImage]]) {
        if (!fn) continue;
        const t0 = performance.now(); const url = fn({ year: 512, month, place }); t[tag === '예전' ? 'old' : 'now'] += performance.now() - t0;
        g.insertAdjacentHTML('beforeend', `<figure style="margin:6px 8px"><img style="width:374px;display:block;border-radius:6px" src="${url}"><figcaption>${place} ${month}월 · ${tag}</figcaption></figure>`);
      }
    }
    return t;
  });
  await shoot('scene');
  console.log('풍경 ms 예전', Math.round(t.old), '지금', Math.round(t.now));
  await fresh();
  await page.evaluate(() => {
    globalThis.FL_DATA_URLS = true;
    const g = document.getElementById('g');
    const MOODS = ['', 'joy', 'grief', 'anger', 'fear', 'weary'];
    for (const [age, sex, job] of [[6, 'f', 'child'], [10, 'm', 'child'], [15, 'f', 'farmer'], [34, 'm', 'smith'], [72, 'f', 'weaver'], [80, 'm', 'farmer']]) {
      const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:3px;padding:4px 4px 0';
      for (const m of MOODS) {
        const svg = window.A.portrait(null, { id: 40 + age, name: '리제', lastName: '뮐러', sex, ageMonths: age * 12, job, alive: true, traits: [] }, { size: 96, bust: true, mood: m });
        row.innerHTML += `<figure style="margin:0;width:61px;text-align:center"><img style="width:61px;height:78px;display:block" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'))}"><figcaption>${age} ${m || '보통'}</figcaption></figure>`;
      }
      g.appendChild(row);
    }
  });
  await shoot('ages');
  console.log('errs', JSON.stringify(errs.slice(0, 3)));
  await b.close();
})();
