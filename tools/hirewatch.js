// 58단계 도우미4: 품꾼 셋을 둔 농장 주인을 열다섯 해 살려, 부린 사람이 이름으로 몇 번 사건에 나오는지 센다.
// node tools/hirewatch.js [판]   (npm test에는 넣지 않음)
import '../src/content.js';
import { newGame, endMonth, me, rngOf, availableActions, slotsFor } from '../src/game.js';
import { L } from '../src/adventure/core.js';
import { resolveEvent } from '../src/events.js';
import { newFarm, farmState } from '../src/farm/index.js';
import { hireState, crewPeople } from '../src/hire/index.js';
import { makeRng } from '../src/rng.js';
import { run } from '../src/hooks.js';
const N = +(process.argv[2] ?? 6);
let scenes = {}, named = 0, people = new Set(), rivals = 0, former = 0;
for (let r = 0; r < N; r++) {
  const g = newGame({ name: '하린', sex: r % 2 ? 'm' : 'f', familyId: 'farmer', mode: 'once', seed: 5850 + r * 7 });
  me(g).ageMonths = 28 * 12; L(g).place = 'ern'; L(g).home = 'own';
  farmState(g).farm = newFarm(g, makeRng({ s: r })); farmState(g).farm.hands = 3; g.player.money = 400;
  run('afterMonth', g, rngOf(g));
  for (let m = 0; m < 12 * 15 && !g.over; m++) {
    const acts = availableActions(g); const has = (id) => acts.find((a) => a.id === id);
    const ch = []; for (let i = 0; i < slotsFor(g); i++) { const a = g.player.fatigue > 60 ? has('rest') : has('farm_work') ?? has('work') ?? has('rest'); if (a) ch.push({ id: a.id }); }
    if (g.player.money < 60) g.player.money += 40; // 품삯이 밀려 다 떠나는 것만 막는다
    endMonth(g, ch);
    let k = 0;
    while (g.pendingEvent && k++ < 8) {
      const kind = L(g).scene?.kind ?? '', n = g.pendingEvent.choices?.length ?? 1;
      if (/^hi_/.test(kind)) { scenes[kind] = (scenes[kind] ?? 0) + 1; const s = L(g).scene; if (s.pid) people.add(`${r}:${s.pid}`); }
      const txt = g.pendingEvent.text ?? '';
      if (crewPeople(g).some(({ p }) => txt.includes(p.name)) || hireState(g).former.some((f) => txt.includes(String(f.pid)))) named++;
      resolveEvent(g, rngOf(g), rngOf(g).int(0, Math.max(0, n - 1)));
    }
  }
  rivals += hireState(g).rivals.length; former += hireState(g).former.length;
}
console.log(`${N}판 15해: 장면 ${JSON.stringify(scenes)}, 이름 나온 부린 사람 ${people.size}명, 부린 사람 이름이 든 사건 창 ${named}, 맞수 된 품꾼 ${rivals}, 떠난 일꾼 기록 ${former}`);
