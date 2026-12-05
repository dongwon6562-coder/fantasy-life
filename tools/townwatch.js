import '../src/content.js';
// 58단계 도우미3: 마을이 형편 따라 늘고 주나. neighborwatch와 같은 삶(일·쉬기, 대 잇기)으로 여러 판을 돌려
// 판이 살아 있는 동안만 10년마다 사람 수(평균·가장 적음·가장 많음), 흉년 달과 보통 달의 들어옴·떠남, 돌아옴, 가게·집을 잰다.
// node tools/townwatch.js [판] [해]  (JSON=1, SEED=)   npm test에는 넣지 않음
import { newGame, endMonth, availableActions, slotsFor, rngOf } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { living } from '../src/npc.js';
import { heirsOf, becomeHeir } from '../src/heir.js';
const RUNS = +(process.argv[2] ?? 6), YEARS = +(process.argv[3] ?? 80), DEC = Math.ceil(YEARS / 10);
const dec = Array.from({ length: DEC }, () => ({ sum: 0, n: 0, min: 99, max: 0 }));
const per = { hard: { m: 0, in: 0, out: 0 }, ok: { m: 0, in: 0, out: 0 } };
let back = 0, opened = 0, closed = 0, ended = 0, minAll = 99, below35 = 0, months = 0;
for (let run = 0; run < RUNS; run++) {
  const g = newGame({ name: '이웃', sex: run % 2 ? 'm' : 'f', familyId: ['farmer', 'merchant', 'fallen_knight'][run % 3], mode: 'free', seed: (+(process.env.SEED ?? 58000)) + run * 17 });
  const seen = new Set(g.people.map((p) => p.id)); let awayN = g.people.filter((p) => p.away).length;
  for (let m = 0; m < 12 * YEARS; m++) {
    if (g.over) { const h = heirsOf(g)[0]; if (!h) { ended++; break; } becomeHeir(g, rngOf(g), h); if (g.over) { ended++; break; } }
    const acts = availableActions(g), ch = [];
    for (let i = 0; i < slotsFor(g); i++) ch.push({ id: (i % 2 ? acts.find((x) => x.id === 'rest') : acts.find((x) => x.id === 'work'))?.id ?? acts[0].id });
    const hard = !!(g.world?.famine || g.world?.plague);
    const before = new Set(living(g).map((p) => p.id));
    endMonth(g, ch);
    let k = 0; while (g.pendingEvent && k++ < 6) resolveEvent(g, rngOf(g), g.pendingEvent.choices.length - 1);
    const now = living(g).filter((p) => !p.isPlayer);
    const ins = now.filter((p) => !seen.has(p.id) && p.ageMonths >= 12).length;
    for (const p of g.people) seen.add(p.id);
    const outs = [...before].filter((id) => { const p = g.people.find((x) => x.id === id); return p && p.alive && p.away; }).length;
    const b = per[hard ? 'hard' : 'ok']; b.m++; b.in += ins; b.out += outs;
    const pop = now.length, d = Math.floor(m / 120);
    months++; if (pop < 35) below35++; minAll = Math.min(minAll, pop);
    if (m % 12 === 11) { dec[d].sum += pop; dec[d].n++; dec[d].min = Math.min(dec[d].min, pop); dec[d].max = Math.max(dec[d].max, pop); }
    void awayN;
  }
  back += g.townflow?.n?.back ?? 0; opened += g.townflow?.n?.opened ?? 0; closed += g.townflow?.n?.closed ?? 0;
}
const r = (v) => Math.round(v * 10) / 10;
const out = {
  runs: RUNS, ended, minPop: minAll, below35Pct: r((below35 / Math.max(1, months)) * 100),
  decAvg: dec.map((x) => (x.n ? r(x.sum / x.n) : null)), decMin: dec.map((x) => (x.n ? x.min : null)), decMax: dec.map((x) => (x.n ? x.max : null)),
  inPer100: { hard: r((per.hard.in / Math.max(1, per.hard.m)) * 100), ok: r((per.ok.in / Math.max(1, per.ok.m)) * 100) },
  outPer100: { hard: r((per.hard.out / Math.max(1, per.hard.m)) * 100), ok: r((per.ok.out / Math.max(1, per.ok.m)) * 100) },
  hardMonths: per.hard.m, back, opened, closed,
};
if (process.env.JSON) console.log(JSON.stringify(out));
else {
  console.log(`${RUNS}판 × ${YEARS}년 (이을 사람 없이 끝난 판 ${ended})`);
  console.log('10년마다 사람 수 평균', out.decAvg.join(' '));
  console.log('            가장 적음', out.decMin.join(' '));
  console.log('            가장 많음', out.decMax.join(' '));
  console.log(`가장 적었던 달 ${minAll}명 · 35명 아래였던 달 ${out.below35Pct}%`);
  console.log(`백 달마다 들어옴: 흉년·돌림병 ${out.inPer100.hard} / 보통 ${out.inPer100.ok} · 떠남: 흉년·돌림병 ${out.outPer100.hard} / 보통 ${out.outPer100.ok} (흉년·돌림병 달 ${per.hard.m})`);
  console.log(`돌아옴 ${back} · 가게 엶 ${opened} · 닫음 ${closed}`);
}
