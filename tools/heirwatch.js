// 57단계 헤드: 대를 몇 번 잇나, 이을 때 몇 살·무엇을 물려받나. 여섯 집안을 무작위로(일 반쯤) 160년 살린다.
// node tools/heirwatch.js   (npm test에는 넣지 않음). 57단계 앞: 이음 나이 0~49살, 대개 아이로 돈 0, 어른 상속자도 돈 0~24·여관·길바닥, 자식 없이 죽어 끝난 판 셋(16살에 끝난 판 하나).
import '../src/content.js';
import { newGame, endMonth, availableActions, slotsFor, playerAge, rngOf } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { L } from '../src/adventure/core.js';
const fams = ['farmer', 'merchant', 'fallen_knight', 'capital_artisan', 'port_folk', 'march_guard'];
for (let run = 0; run < 6; run++) {
  const g = newGame({ name: '하린', sex: run % 2 ? 'm' : 'f', familyId: fams[run], mode: 'once', seed: 5700 + run * 13 });
  let pid = g.player.id, gens = [], kids = 0;
  for (let m = 0; m < 12 * 160 && !g.over; m++) {
    const acts = availableActions(g).filter((x) => !x.crime); const has = (id) => acts.find((a) => a.id === id);
    const s = slotsFor(g), ch = [];
    for (let i = 0; i < s; i++) { const r = rngOf(g); const a = g.player.fatigue > 60 ? has('rest') : has('work') && r.chance(0.5) ? has('work') : r.pick(acts); if (a) { const c = { id: a.id }; if (a.needsTarget) c.target = g.people.find((p) => p.known && !p.isPlayer && p.alive && !p.away)?.id; ch.push(c); } }
    endMonth(g, ch);
    let k = 0; while (g.pendingEvent && k++ < 10) { const n = g.pendingEvent.choices?.length ?? 1; resolveEvent(g, rngOf(g), rngOf(g).int(0, Math.max(0, n - 1))); }
    if (g.player.id !== pid) { gens.push(`${playerAge(g)}살 이음 돈${g.player.money} 일${L(g).job?.id ?? '-'} 집${L(g).home}`); pid = g.player.id; }
  }
  console.log(fams[run], 'over', !!g.over, 'year', g.date.year, '|', gens.join(' / '));
}
