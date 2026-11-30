// 54단계 도우미3: humanplay 로그(log.md)에서 이번 달 화면의 세상 줄이 얼마나 되풀이되나 잰다. npm test에는 넣지 않는다.
// node tools/hplines.cjs <humanplay 폴더>... [TOP=N]   (JSON=1 이면 숫자만)
// 재는 줄: '…의 장면' 아래(풍경·계절·고장·소식), 정세 접힌 줄, '하늘과 땅' 카드. 숫자는 #로 지운다.
// 갈래: world(정세·전쟁·흉년·빵값), scene(풍경·계절·고장), news(들려온 소식). 되풀이 = 한 판에서 이미 나온 줄과 똑같은 비율, 두 해 안 = 24달 안에 또 뜬 비율.
const fs = require('fs');
const dirs = process.argv.slice(2);
const norm = (t) => t.replace(/[0-9]+(\.[0-9]+)?/g, '#').replace(/\s+/g, ' ').trim();
const WORLD = /정세|전쟁|흉년|빵값|내전|위독|마왕군|창궐|일촉즉발|평년의|변고/;
const NEWS = /소문|소식|들려|전해|왔다는|했다고|한다고|라더라|다더라/;
const kindOf = (s) => (WORLD.test(s) ? 'world' : NEWS.test(s) ? 'news' : 'scene');
const K = ['world', 'scene', 'news'];
const tot = Object.fromEntries(K.map((k) => [k, { n: 0, rep: 0, near: 0 }]));
const TOP = {};
let months = 0;
for (const d of dirs) {
  const raw = fs.readFileSync(`${d}/log.md`, 'utf8');
  const seen = new Map();
  for (const blk of raw.split(/\n## (?=\d+달)/).slice(1)) {
    const m = +blk.match(/^(\d+)달/)[1];
    if (process.env.MAXM && m > +process.env.MAXM) break;
    months++;
    const L = blk.split('\n').map((x) => x.trim()).filter(Boolean);
    const out = [];
    const sc = L.findIndex((x) => /의 장면/.test(x));
    if (sc >= 0) for (let i = sc + 2; i < L.length && !/^지난달 한눈에|^정세|정세$|^지금 내 형편|^할 일$|^이번 달 할 일/.test(L[i]); i++) out.push(L[i]);
    const ws = L.findIndex((x) => /정세$/.test(x));
    if (ws >= 0 && L[ws + 1]) out.push(L[ws + 1]);
    const nt = L.findIndex((x) => /^하늘과 땅/.test(x));
    if (nt >= 0) for (let i = nt + 1; i < Math.min(L.length, nt + 5); i++) if (/흉년|빵값|겨울 준비/.test(L[i])) out.push(L[i]);
    for (const t of out) {
      if (t.length < 8 || /^먼 소식|^그 밖의|^→/.test(t) || (process.env.EXCL && new RegExp(process.env.EXCL).test(t))) continue;
      const s = norm(t), k = kindOf(s);
      tot[k].n++;
      if (seen.has(s)) { tot[k].rep++; if (m - seen.get(s) <= 24) tot[k].near++; TOP[s] = (TOP[s] ?? 0) + 1; }
      seen.set(s, m);
    }
  }
}
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const res = { months, ...Object.fromEntries(K.map((k) => [k, { lines: tot[k].n, repeat: pct(tot[k].rep, tot[k].n), repeat24: pct(tot[k].near, tot[k].n) }])) };
const all = K.reduce((a, k) => [a[0] + tot[k].rep, a[1] + tot[k].n], [0, 0]);
res.all = pct(all[0], all[1]);
if (process.env.JSON) console.log(JSON.stringify(res));
else {
  console.log(`판 ${dirs.length} · ${months}달`);
  for (const k of K) console.log(`${k}: ${tot[k].n}줄 · 되풀이 ${res[k].repeat}% · 두 해 안 ${res[k].repeat24}%`);
  console.log(`모두 되풀이 ${res.all}%`);
  console.log('\n가장 많이 되풀이된 줄');
  for (const [t, c] of Object.entries(TOP).filter(([t]) => !process.env.KIND || kindOf(t) === process.env.KIND).sort((a, b) => b[1] - a[1]).slice(0, +(process.env.TOP ?? 25))) console.log(c + 1, t.slice(0, 110));
}
