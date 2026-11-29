import '../src/content.js';
// 단점 다섯 재기 (53단계 헤드): 여러 삶을 태어나서부터 끝 나이까지 살며
//  (1) 어른 한 달에 보이는 할 일 수, 한 삶에서 사건으로 겪은 갈래(장면 앞머리) 수
//  (2) '그때 그 일'처럼 예전 일이 돌아온 사건 수 (g.echo가 있으면 그 수, 없으면 글로 어림)
//  (3) 어른 한 해에 고를 것이 있는 사건이 뜬 달 수, 가장 길게 조용했던 달 수
//  (4) 어른 한 일 결과 글·소식 글의 되풀이 비율, 소식 가운데 나와 먼 것(rel<40)의 비율
// 을 센다. npm test에는 넣지 않는다.  node tools/flawwatch.js [판 수] [끝 나이]
import { newGame, endMonth, availableActions, slotsFor, playerAge, rngOf } from '../src/game.js';
import { resolveEvent } from '../src/events.js';

const N = +(process.argv[2] ?? 6);
const END = +(process.argv[3] ?? 50);
const fams = ['farmer', 'merchant', 'fallen_knight', 'capital_artisan', 'port_folk', 'dwarf_smith', 'elf_exile', 'slum_orphan'];
const norm = (t) => String(t ?? '').replace(/\d+(\.\d+)?/g, '#').replace(/\s+/g, ' ').trim();
const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const rows = [];
for (let run = 0; run < N; run++) {
  const fam = fams[run % fams.length];
  let g;
  try { g = newGame({ name: '하린', sex: run % 2 ? 'm' : 'f', familyId: fam, mode: 'once', seed: 5300 + run * 17 }); } catch { g = newGame({ name: '하린', sex: 'f', familyId: 'farmer', mode: 'once', seed: 5300 + run * 17 }); }
  const st = { acts: [], resSeen: new Set(), resN: 0, resDup: 0, newsSeen: new Set(), newsN: 0, newsDup: 0, far: 0, kinds: new Set(), echo: 0, evMonths: {}, quiet: 0, maxQuiet: 0 };
  let favs = null;
  for (let m = 0; m < 12 * 100 && !g.over && playerAge(g) < END; m++) {
    const rng = rngOf(g), age = playerAge(g), adult = age >= 18 && slotsFor(g) > 0;
    const acts = availableActions(g).filter((x) => !x.crime && x.id !== 'travel');
    if (adult) st.acts.push(acts.length);
    // 사람처럼: 어른은 즐겨 하는 서넛을 정해 두고 주로 그걸 한다
    if (adult && !favs) favs = rng.shuffle ? rng.shuffle(acts.map((a) => a.id)).slice(0, 4) : acts.slice(0, 4).map((a) => a.id);
    const choices = [];
    for (let i = 0; i < slotsFor(g); i++) {
      const mine = favs ? acts.filter((a) => favs.includes(a.id)) : [];
      let a = mine.length && rng.chance(0.7) ? rng.pick(mine) : rng.pick(acts);
      if (!a || g.player.fatigue > 70) a = acts.find((x) => x.id === 'rest') ?? acts[0];
      const c = { id: a.id };
      if (a.needsTarget) c.target = g.people.find((p) => p.known && !p.isPlayer && p.alive && !p.away)?.id;
      choices.push(c);
    }
    const res = endMonth(g, choices) ?? [];
    if (adult) {
      for (const r of res) { const k = `${r.name}|${norm(r.text)}`; st.resN++; if (st.resSeen.has(k)) st.resDup++; else st.resSeen.add(k); }
      for (const n of g.news ?? []) { const k = norm(n.text); st.newsN++; if (st.newsSeen.has(k)) st.newsDup++; else st.newsSeen.add(k); if ((n.rel ?? 0) < 40) st.far++; }
    }
    let k = 0, choiceEv = false;
    while (g.pendingEvent && k++ < 8) {
      const pe = g.pendingEvent, n = pe.choices?.length ?? 1;
      const kind = (pe.id === 'life_scene' ? g.life?.scene?.kind : pe.id) ?? '';
      st.kinds.add(String(kind).split('_')[0]);
      if (n > 1) choiceEv = true;
      if (/그때|그 일을 잊지|예전에 .{0,12}(살려|도와|빌려)|갚으러/.test(`${pe.title} ${pe.text}`)) st.echo++;
      resolveEvent(g, rngOf(g), rngOf(g).int(0, Math.max(0, n - 1)));
    }
    if (adult) {
      const y = age; st.evMonths[y] = (st.evMonths[y] ?? 0) + (choiceEv ? 1 : 0);
      st.quiet = choiceEv ? 0 : st.quiet + 1; st.maxQuiet = Math.max(st.maxQuiet, st.quiet);
    }
  }
  if (g.echo && typeof g.echo === 'object') st.echo = Math.max(st.echo, g.echo.returned ?? g.echo.tally?.returned ?? 0);
  const ev = Object.values(st.evMonths);
  const row = { fam, age: playerAge(g), acts: avg(st.acts), resDup: st.resN ? st.resDup / st.resN : 0, newsDup: st.newsN ? st.newsDup / st.newsN : 0, far: st.newsN ? st.far / st.newsN : 0, kinds: st.kinds.size, echo: st.echo, evPerYear: avg(ev), maxQuiet: st.maxQuiet };
  rows.push(row);
  console.log(`${fam.padEnd(16)} 끝 ${String(row.age).padStart(2)}살 | 할 일 ${row.acts.toFixed(1)} | 결과 글 되풀이 ${(row.resDup * 100).toFixed(0)}% | 소식 되풀이 ${(row.newsDup * 100).toFixed(0)}% 먼 소식 ${(row.far * 100).toFixed(0)}% | 겪은 갈래 ${row.kinds} | 돌아온 일 ${row.echo} | 고를 사건 달/해 ${row.evPerYear.toFixed(1)} | 가장 긴 조용 ${row.maxQuiet}달`);
}
const A = (k) => avg(rows.map((r) => r[k]));
console.log(`\n평균 | 할 일 ${A('acts').toFixed(1)} | 결과 글 되풀이 ${(A('resDup') * 100).toFixed(0)}% | 소식 되풀이 ${(A('newsDup') * 100).toFixed(0)}% | 먼 소식 ${(A('far') * 100).toFixed(0)}% | 겪은 갈래 ${A('kinds').toFixed(1)} | 돌아온 일 ${A('echo').toFixed(1)} | 고를 사건 달/해 ${A('evPerYear').toFixed(1)} | 가장 긴 조용 ${A('maxQuiet').toFixed(0)}달`);
