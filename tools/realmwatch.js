import '../src/content.js';
// 나라마다 삶이 얼마나 다른지 (60단계 헤드): 에른에서 스무 살까지 자란 뒤 각 나라 고장으로 옮겨 YEARS년 산다.
// 같은 씨앗·같은 고르기 방식으로, 나라마다 겪은 사건·장면 갈래 수, 레오니아(에른)에서는 못 본 갈래 수,
// 그 고장에서만 보이는 할 일 수, 조용한 달, 일자리 여부, 끝 돈을 센다.
// npm test에는 넣지 않는다. 직접 실행: node tools/realmwatch.js [판 수] [햇수]
import { newGame, endMonth, availableActions, slotsFor, rngOf, playerAge } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { L } from '../src/adventure/core.js';
import { PLACES } from '../src/places.js';

const RUNS = +(process.argv[2] ?? 3), YEARS = +(process.argv[3] ?? 12);
const TARGETS = ['ern', 'eisen', 'solaris', 'serenia', 'barka', 'graubel', 'silverleaf', 'hammer', 'fur', 'saltmare'];
const kindOf = (g) => { const pe = g.pendingEvent; if (!pe) return null; return pe.id === 'life_scene' ? `장면:${g.life?.scene?.kind ?? '?'}` : pe.id; };

function grow(seed) {
  const g = newGame({ name: '나그네', sex: seed % 2 ? 'm' : 'f', familyId: 'farmer', mode: 'free', seed });
  while (playerAge(g) < 20 && !g.over) {
    const acts = availableActions(g); const ch = [];
    for (let i = 0; i < slotsFor(g); i++) ch.push({ id: (acts.find((a) => a.id === 'rest') ?? acts[0])?.id });
    endMonth(g, ch.filter((c) => c.id)); let k = 0; while (g.pendingEvent && k++ < 8) resolveEvent(g, rngOf(g), g.pendingEvent.choices.length - 1);
  }
  return g;
}
const rows = {};
for (const t of TARGETS) rows[t] = { kinds: new Set(), acts: new Set(), quiet: 0, months: 0, jobMonths: 0, money: 0, ended: 0, left: 0 };
for (let run = 0; run < RUNS; run++) {
  for (const t of TARGETS) {
    const g = grow(60000 + run * 31);
    if (g.over) continue;
    L(g).place = t; L(g).travel = null; L(g).home = 'inn'; g.player.money = Math.max(g.player.money, 60);
    const R = rows[t]; const rng = rngOf(g);
    for (let m = 0; m < YEARS * 12 && !g.over; m++) {
      const acts = availableActions(g).filter((a) => !a.needsTarget && !/travel|move|migrat|emigr|sail|exile|frontier|explore|pilgrim|journey|flee|caravan/.test(a.id));
      for (const a of acts) R.acts.add(a.id);
      const ch = [];
      for (let i = 0; i < slotsFor(g); i++) {
        const w = acts.find((a) => a.id === 'work');
        const pick = i === 0 && w ? w : acts[(rng.int(0, acts.length - 1))];
        if (pick) ch.push({ id: pick.id });
      }
      endMonth(g, ch);
      R.months++; if (L(g).job) R.jobMonths++;
      let k = 0, any = false;
      while (g.pendingEvent && k++ < 8) { const kd = kindOf(g); if (kd) { R.kinds.add(kd); any = true; } const pe = g.pendingEvent; const n = pe.choices.length; const travelish = /길 떠나기|이사/.test(pe.title ?? ''); resolveEvent(g, rngOf(g), travelish ? n - 1 : rng.int(0, Math.max(0, n - 1))); }
      if (!any) R.quiet++;
      if ((PLACES[L(g).place]?.realm ?? 'leonia') !== (PLACES[t]?.realm ?? 'leonia') || L(g).travel) { R.left++; L(g).place = t; L(g).travel = null; }
    }
    if (g.over) R.ended++;
    R.money += g.player.money;
  }
}
const base = rows.ern;
console.log(`${RUNS}판 × ${YEARS}년, 스무 살에 옮겨 감 (에른=레오니아 기준)`);
console.log('고장(나라)            갈래  에른에 없던 갈래  여기만 할 일  조용한 달  일 있는 달  다른 나라로 떠난 달  끝 돈');
for (const t of TARGETS) {
  const R = rows[t];
  const only = [...R.kinds].filter((k) => !base.kinds.has(k));
  const onlyActs = [...R.acts].filter((a) => !base.acts.has(a));
  const pct = (n) => (R.months ? Math.round((n / R.months) * 100) + '%' : '-');
  console.log(`${(t + '(' + (PLACES[t]?.realm ?? 'leonia') + ')').padEnd(20)} ${String(R.kinds.size).padStart(5)} ${String(only.length).padStart(14)} ${String(onlyActs.length).padStart(12)} ${pct(R.quiet).padStart(10)} ${pct(R.jobMonths).padStart(10)} ${pct(R.left).padStart(16)} ${String(Math.round(R.money / RUNS)).padStart(7)}`);
  if (process.env.SHOW && t !== 'ern') console.log('   없던 갈래:', only.slice(0, 14).join(' '), '\n   여기만 할 일:', onlyActs.slice(0, 14).join(' '));
}
