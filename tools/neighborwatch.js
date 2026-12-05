import '../src/content.js';
// 이웃의 삶이 스스로 굴러가는지 (58단계 헤드): 플레이어는 일·쉬기만 하고 여러 판을 YEARS년(대 잇기 포함) 돌려
// 플레이어 식구가 아닌 마을 어른들이 10년 동안 겪는 '삶의 바뀜'을 센다: 일 바꿈, 재산 층(가난·보통·넉넉·부자) 바뀜,
// 혼인·아이·떠남·죽음, 이사 옴. 그리고 사람마다 남은 기록(note) 수, 인구, 부자 수, 플레이어 집안 이음 때 돈·일·집.
// npm test에는 넣지 않는다. 직접 실행: node tools/neighborwatch.js [판 수] [햇수]
import { newGame, endMonth, availableActions, slotsFor, rngOf, playerAge } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { living } from '../src/npc.js';
import { heirsOf, becomeHeir } from '../src/heir.js';
import { L } from '../src/adventure/core.js';

const RUNS = +(process.argv[2] ?? 6), YEARS = +(process.argv[3] ?? 80);
const DEC = Math.ceil(YEARS / 10);
const z = () => Array(DEC).fill(0);
const tier = (w) => (w < 0 ? 0 : w < 150 ? 1 : w < 600 ? 2 : 3);
const T = { pop: z(), adults: z(), jobCh: z(), tierUp: z(), tierDown: z(), rich: z(), newcomers: z(), weds: z(), births: z(), deaths: z(), away: z(), stuck: z(), notes: z() };
const heirs = [];
for (let run = 0; run < RUNS; run++) {
  const g = newGame({ name: '이웃', sex: run % 2 ? 'm' : 'f', familyId: ['farmer', 'merchant', 'fallen_knight'][run % 3], mode: 'free', seed: 58000 + run * 17 });
  const last = new Map(); // id -> { job, tier, spouse, kids, away, alive, notes }
  const snap = (p) => ({ job: p.job, tier: tier(p.wealth ?? 0), spouse: p.spouseId, kids: p.childIds?.length ?? 0, away: !!p.away, alive: p.alive, notes: p.history?.length ?? 0 });
  const mine = () => new Set([g.player.id, ...(g.player.familyIds ?? [])]);
  for (const p of g.people) last.set(p.id, snap(p));
  const decStart = new Map(); // 10년 시작 때 어른 id -> 바뀐 일 수
  let gen = L(g).gen ?? 1;
  for (let m = 0; m < 12 * YEARS; m++) {
    if (g.over) { const h = heirsOf(g)[0]; if (!h) break; becomeHeir(g, rngOf(g), h); if (g.over) break; }
    if ((L(g).gen ?? 1) !== gen) { gen = L(g).gen; heirs.push(`${playerAge(g)}살 돈${g.player.money} 일${L(g).job?.id ?? '-'} 집${L(g).home}`); }
    const d = Math.floor(m / 120);
    if (m % 120 === 0) { decStart.clear(); for (const p of living(g)) if (!p.isPlayer && p.job !== 'child') decStart.set(p.id, 0); }
    const acts = availableActions(g);
    const choices = [];
    for (let i = 0; i < slotsFor(g); i++) choices.push({ id: (i % 2 ? acts.find((x) => x.id === 'rest') : acts.find((x) => x.id === 'work')) ?.id ?? acts[0].id });
    endMonth(g, choices);
    let guard = 0;
    while (g.pendingEvent && guard++ < 6) resolveEvent(g, rngOf(g), g.pendingEvent.choices.length - 1);
    const fam = mine();
    for (const p of g.people) {
      if (p.isPlayer) continue;
      const a = last.get(p.id), b = snap(p);
      if (!a) { if (p.ageMonths >= 15 * 12) T.newcomers[d]++; else if (p.ageMonths < 12) T.births[d]++; last.set(p.id, b); continue; }
      if (fam.has(p.id)) { last.set(p.id, b); continue; }
      if (a.alive && !b.alive) T.deaths[d]++;
      if (b.alive && p.job !== 'child') {
        let ch = 0;
        if (a.job !== b.job && a.job !== 'child') { T.jobCh[d]++; ch++; }
        if (b.tier > a.tier) { T.tierUp[d]++; ch++; }
        if (b.tier < a.tier) { T.tierDown[d]++; ch++; }
        if (b.spouse && !a.spouse) { T.weds[d]++; ch++; }
        if (b.away && !a.away) { T.away[d]++; ch++; }
        if (b.kids > a.kids) ch++;
        if (decStart.has(p.id)) decStart.set(p.id, decStart.get(p.id) + ch);
        T.notes[d] += Math.max(0, b.notes - a.notes);
      }
      last.set(p.id, b);
    }
    if (m % 120 === 119 || m === 12 * YEARS - 1) {
      const lv = living(g).filter((p) => !p.isPlayer);
      const ad = lv.filter((p) => p.job !== 'child');
      T.pop[d] += lv.length; T.adults[d] += ad.length;
      T.rich[d] += ad.filter((p) => (p.wealth ?? 0) >= 600).length;
      // 10년 내내 아무 일도 없던 어른 (그 10년을 산 사람 가운데)
      const alive10 = [...decStart].filter(([id]) => g.people.find((p) => p.id === id)?.alive);
      T.stuck[d] += alive10.length ? alive10.filter(([, n]) => n === 0).length / alive10.length : 0;
    }
  }
}
const f = (a, pct) => a.map((v) => (pct ? Math.round((v / RUNS) * 100) + '%' : +(v / RUNS).toFixed(1))).join(' ');
console.log(`${RUNS}판 × ${YEARS}년, 10년 단위 한 판 평균 (플레이어 식구 빼고)`);
console.log('사는 사람(끝)      ', f(T.pop));
console.log('어른(끝)           ', f(T.adults));
console.log('넉넉한 어른(≥600)  ', f(T.rich));
console.log('이사 온 어른       ', f(T.newcomers));
console.log('태어남             ', f(T.births));
console.log('죽음               ', f(T.deaths));
console.log('일 바꿈            ', f(T.jobCh));
console.log('재산 층 오름       ', f(T.tierUp));
console.log('재산 층 내림       ', f(T.tierDown));
console.log('혼인               ', f(T.weds));
console.log('떠남               ', f(T.away));
console.log('남긴 기록          ', f(T.notes));
console.log('10년 내내 그대로   ', f(T.stuck, true));
console.log('이음:', heirs.join(' / ') || '-');
