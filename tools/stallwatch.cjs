// 55단계 도우미3: humanplay 로그(log.md)에서 '멈춘 채 오래 남는 줄'을 잰다. npm test에는 넣지 않는다.
// node tools/stallwatch.cjs <humanplay 폴더>...   (TOP=N, MAXM=달 한도)
// - 줄마다(숫자는 #) 몇 달 이어서 그대로 떴나(가장 긴 연속), 모두 몇 번 떴나
// - 화면 뼈대(판의 열에 아홉 넘게 뜨는 줄)와 여덟 글자 아래 줄은 뺀다
// - 세상 쪽 멈춘 일 줄(풀리지 않은 일·개척단·예언·마물 현상금)은 따로 센다
const fs = require('fs');
const dirs = process.argv.slice(2);
const norm = (t) => t.replace(/[0-9]+(\.[0-9]+)?/g, '#').replace(/\s+/g, ' ').trim();
const WATCH = { mystery: /아직 단서가 없다/, frontier: /^개척 개척단: /, omen: /^예언과 징조 .*속 사람/, bounty: /^마물 .*현상금/ };
const out = { months: 0, watch: Object.fromEntries(Object.keys(WATCH).map((k) => [k, { n: 0, run: 0 }])), top: [] };
const all = [];
for (const d of dirs) {
  const raw = fs.readFileSync(`${d}/log.md`, 'utf8');
  const blocks = raw.split(/\n## (?=\d+달)/).slice(1).filter((b) => !process.env.MAXM || +b.match(/^(\d+)달/)[1] <= +process.env.MAXM);
  const count = new Map(), streak = new Map(), best = new Map();
  for (const blk of blocks) {
    out.months++;
    const lines = new Set(blk.split('\n').slice(1).map((x) => norm(x)).filter((x) => x.length >= 8));
    for (const s of lines) { count.set(s, (count.get(s) ?? 0) + 1); streak.set(s, (streak.get(s) ?? 0) + 1); best.set(s, Math.max(best.get(s) ?? 0, streak.get(s))); }
    for (const s of [...streak.keys()]) if (!lines.has(s)) streak.delete(s);
    for (const [k, re] of Object.entries(WATCH)) if ([...lines].some((s) => re.test(s))) out.watch[k].n++;
  }
  for (const [k, re] of Object.entries(WATCH)) for (const [s, b] of best) if (re.test(s)) out.watch[k].run = Math.max(out.watch[k].run, b);
  for (const [s, b] of best) if (count.get(s) < blocks.length * 0.9 && b >= 12) all.push([b, count.get(s), s, d.split('/').pop()]);
}
out.top = all.sort((a, b) => b[0] - a[0]).slice(0, +(process.env.TOP ?? 20));
if (process.env.JSON) console.log(JSON.stringify(out));
else {
  console.log(`판 ${dirs.length} · ${out.months}달`);
  for (const [k, v] of Object.entries(out.watch)) console.log(`${k}: 뜬 달 ${v.n} · 가장 길게 그대로 ${v.run}달`);
  console.log('\n가장 오래 그대로 이어진 줄 (연속 달 · 모두 · 줄)');
  for (const [b, c, s, d] of out.top) console.log(b, c, d, s.slice(0, 100));
}
