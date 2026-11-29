import './lsshim.js';
import '../src/content.js';
// 53단계 도우미3: '되풀이와 먼 소식', '넓지만 얕다(세상 쪽)'를 재는 자. npm test에는 넣지 않는다.
// 직접 실행: node tools/newswatch.js [판 수] [해 수]   (JSON=1 이면 숫자만 한 줄로)
// 재는 것
//  - 되풀이: 이번 달 화면에 뜨는 글(풍경 lead·들려온 소식 news/heard·지난달 한 일 결과)이 한 삶 안에서 이미 나온 글과 똑같은 비율(글 종류마다, 숫자는 지움)
//  - 먼 소식: 들려온 소식 가운데 내 고장·이웃·내 나라·내 사람과 닿지 않는 것의 비율, 한 달 펼쳐 보이는 소식 수
//  - 갈래: 한 삶에서 장면이 셋 넘게 뜬 갈래(앞머리) 수, 한 번이라도 뜬 갈래 수, 판 모두에서 거의 안 뜬 갈래
import { newGame, endMonth, availableActions, slotsFor, playerAge, rngOf } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { L } from '../src/adventure/core.js';
import { PLACES } from '../src/places.js';
import { heirsOf, becomeHeir } from '../src/heir.js';
import * as TD from '../src/ui/today.js';
const { TODAY_SOURCES } = TD;
// 53단계 앞(todayLines가 없던 판)과 견주려고 옛 방식도 둔다
const todayLines = TD.todayLines ?? ((g) => ({ lead: TODAY_SOURCES.lead.flatMap((fn) => arr(safe(() => fn(g)))).slice(0, 3), heard: TODAY_SOURCES.heard.flatMap((fn) => arr(safe(() => fn(g)))).slice(0, 4), near: g.news ?? [], farBig: [], farFold: [] }));
import { newsNear } from '../src/rumor/near.js';
import fs from 'node:fs';
import path from 'node:path';

// 장면·사건 id → 갈래(src 아래 폴더, 뿌리 파일이면 파일 이름). 글에서 defineScene('id' / id: 'id'를 찾아 잇는다
const OWNER = {}, SC = {}, ALL = new Set();
(function scan(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) { scan(p); continue; }
    if (!f.endsWith('.js')) continue;
    const rel = path.relative('src', p).split(path.sep), br = rel.length > 1 ? rel[0] : rel[0].replace(/\.js$/, '');
    if (['ui', 'art', 'audio'].includes(br)) continue;
    const t = fs.readFileSync(p, 'utf8');
    for (const m of t.matchAll(/defineScene\('([a-z0-9_]+)'/g)) { SC[m[1]] = br; ALL.add(br); }
    for (const m of t.matchAll(/\bid: '([a-z0-9_]+)'/g)) OWNER[m[1]] ??= br;
  }
})('src');
Object.assign(OWNER, SC); // 장면을 정의한 곳이 먼저

const N = +(process.argv[2] ?? 6), YEARS = +(process.argv[3] ?? 60);
const fams = ['farmer', 'merchant', 'fallen_knight', 'slum_orphan', 'fisher', 'tower_blood'];
const norm = (t) => String(t).replace(/[0-9]+/g, '#').replace(/\s+/g, ' ').trim();
const safe = (fn) => { try { return fn() ?? null; } catch { return null; } };
const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []).map((x) => (typeof x === 'string' ? x : x?.text)).filter(Boolean);
const pick = (kind, g) => TODAY_SOURCES[kind].flatMap((fn) => arr(safe(() => fn(g))));
const KINDS = ['lead', 'news', 'heard', 'result'];
const tot = Object.fromEntries(KINDS.map((k) => [k, { n: 0, rep: 0, near: 0 }]));
const TOP = Object.fromEntries(KINDS.map((k) => [k, {}]));
let farN = 0, newsN = 0, months = 0, shownSum = 0, actN = 0, nearN = 0, farShown = 0, foldN = 0;
const deepPer = [], seenPer = [], branchLives = {}, touchPer = [], knockPer = [];
const prefixOf = (k) => OWNER[k] ?? '?';
for (let run = 0; run < N; run++) {
  let g;
  const fam = fams[run % fams.length];
  try { g = newGame({ name: '점검', sex: run % 2 ? 'm' : 'f', familyId: fam, mode: 'free', seed: 53000 + run * 37 }); } catch { g = newGame({ name: '점검', sex: 'f', familyId: 'farmer', mode: 'free', seed: 53000 + run * 37 }); }
  const seen = Object.fromEntries(KINDS.map((k) => [k, new Set()]));
  const last = Object.fromEntries(KINDS.map((k) => [k, {}]));
  const scenes = {}, touched = new Set();
  let favs = null;
  for (let m = 0; m < 12 * YEARS; m++) {
    if (g.over) { const h = heirsOf(g)[0]; if (!h) break; becomeHeir(g, rngOf(g), h); if (g.over) break; }
    const rng = rngOf(g), acts = availableActions(g), choices = [];
    for (let i = 0; i < slotsFor(g); i++) {
      const pool = acts.filter((x) => x.id !== 'travel' && !/move|emigr|leave_home/.test(x.id));
      // 사람처럼(FAV=1): 어른은 즐겨 하는 넷을 정해 두고 열에 일곱은 그걸 한다
      if (process.env.FAV && playerAge(g) >= 18 && !favs) favs = pool.slice().sort(() => rng.next() - 0.5).slice(0, 4).map((x) => x.id);
      const mine = favs ? pool.filter((x) => favs.includes(x.id)) : [];
      let a = mine.length && rng.chance(0.7) ? rng.pick(mine) : rng.pick(pool.length ? pool : acts);
      if (!a || g.player.fatigue > 70) a = acts.find((x) => x.id === 'rest') ?? acts[0];
      const c = { id: a.id };
      if (a.needsTarget) c.target = g.people.find((p) => p.known && !p.isPlayer && p.alive && !p.away)?.id;
      choices.push(c);
    }
    if (playerAge(g) >= 18 && rng.chance(0.01)) { const t = acts.find((x) => x.id === 'travel'); if (t) choices[0] = { id: 'travel', target: rng.pick(Object.keys(PLACES[L(g).place]?.links ?? { harfen: 1 })) }; }
    endMonth(g, choices); months++;
    for (const r of g.lastResults ?? []) if (r.id && !r.skip) touched.add(r.id.split('_')[0]);
    let guard = 0;
    while (g.pendingEvent && guard++ < 8) {
      const e = g.pendingEvent, id = e.id === 'life_scene' ? (L(g).scene?.kind ?? '?') : e.id;
      scenes[prefixOf(id)] = (scenes[prefixOf(id)] ?? 0) + 1;
      resolveEvent(g, rngOf(g), rngOf(g).int(0, e.choices.length - 1));
    }
    const T = todayLines(g);
    const got = {
      lead: L(g).travel ? [] : T.lead.map((x) => (typeof x === 'string' ? x : x.text)),
      news: [...T.near, ...T.farBig].map((n) => n.text), // 펼쳐 보이는 소식 (먼 소식은 접힘)
      heard: T.heard.map((x) => (typeof x === 'string' ? x : x.text)),
      result: (g.lastResults ?? []).map((r) => r.text),
    };
    for (const k of KINDS) for (const t of got[k]) { const s = norm(t); tot[k].n++; if (last[k][s] != null && months - last[k][s] <= 24) tot[k].near++; last[k][s] = months; if (seen[k].has(s)) { tot[k].rep++; TOP[k][s] = (TOP[k][s] ?? 0) + 1; } else seen[k].add(s); }
    for (const n of g.news ?? []) { newsN++; if (!newsNear(g, n)) farN++; }
    shownSum += got.news.length + got.heard.length;
    farShown += (T.farBig ?? []).length; foldN += (T.farFold ?? []).length;
    nearN += (T.near ?? []).length; actN += (T.near ?? []).filter((n) => n.act).length;
  }
  delete scenes['?'];
  const deep = Object.entries(scenes).filter(([, v]) => v >= 3).length;
  deepPer.push(deep); seenPer.push(Object.keys(scenes).length); touchPer.push(touched.size); knockPer.push(g.knock?.log?.length ?? 0);
  for (const k of Object.keys(scenes)) branchLives[k] = (branchLives[k] ?? 0) + 1;
}
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const rep = Object.fromEntries(KINDS.map((k) => [k, pct(tot[k].rep, tot[k].n)]));
const rep24 = Object.fromEntries(KINDS.map((k) => [k, pct(tot[k].near, tot[k].n)]));
const perMonth = Object.fromEntries(KINDS.map((k) => [k, Math.round((tot[k].n / Math.max(1, months)) * 10) / 10]));
const allRep = pct(KINDS.reduce((s, k) => s + tot[k].rep, 0), KINDS.reduce((s, k) => s + tot[k].n, 0));
const avg = (a) => Math.round((a.reduce((s, x) => s + x, 0) / Math.max(1, a.length)) * 10) / 10;
const rare = [...ALL].filter((k) => (branchLives[k] ?? 0) <= Math.max(1, Math.floor(N / 4))).sort();
const out = { farShown: pct(farShown, Math.max(1, nearN + farShown)), foldPerMonth: Math.round((foldN / Math.max(1, months)) * 100) / 100, touched: avg(touchPer), knocks: avg(knockPer), actOnNear: pct(actN, nearN), lives: N, years: YEARS, repeat: rep, repeat24: rep24, perMonth, repeatAll: allRep, farNews: pct(farN, newsN), shownPerMonth: Math.round((shownSum / Math.max(1, months)) * 10) / 10, deepBranches: avg(deepPer), seenBranches: avg(seenPer), rareBranches: rare.length };
if (process.env.TOP) for (const k of KINDS) { console.log(`\n## ${k}`); for (const [t, c] of Object.entries(TOP[k]).sort((a, b) => b[1] - a[1]).slice(0, +process.env.TOP)) console.log(c, t.slice(0, 110)); }
if (process.env.LIVES) console.log(JSON.stringify(branchLives));
if (process.env.JSON) console.log(JSON.stringify(out));
else {
  console.log(`판 ${N} × ${YEARS}년`);
  console.log(`되풀이(이미 나온 글과 똑같은 비율 %): ${KINDS.map((k) => `${k} ${rep[k]}`).join(' · ')} · 모두 ${allRep}`);
  console.log(`두 해 안에 똑같은 글이 또 뜬 비율 %: ${KINDS.map((k) => `${k} ${rep24[k]}`).join(' · ')}`);
  console.log(`한 달 줄 수: ${KINDS.map((k) => `${k} ${perMonth[k]}`).join(' · ')}`);
  console.log(`먼 소식 비율 ${out.farNews}% · 한 달 펼쳐 보이는 소식 ${out.shownPerMonth}줄`);
  console.log(`펼쳐 보이는 소식 가운데 먼 것 ${out.farShown}% · 한 달에 '먼 소식'으로 접힌 것 ${out.foldPerMonth}가지`);
  console.log(`가까운 소식 가운데 할 일이 붙은 것 ${out.actOnNear}%`);
  console.log(`한 삶에서 손댄 할 일 갈래(앞머리) ${out.touched} · 문 두드림 ${out.knocks}번`);
  console.log(`한 삶에서 깊이(장면 셋 넘게) 겪은 갈래 ${out.deepBranches} · 한 번이라도 뜬 갈래 ${out.seenBranches}`);
  console.log(`장면 있는 갈래 ${ALL.size} 가운데 판 넷에 하나 꼴도 안 뜬 갈래 ${rare.length}: ${rare.join(' ')}`);
}
