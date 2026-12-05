// 57단계 도우미3: 대를 넘어 달라진 세상이 보이나. heirwatch와 같은 무작위 삶(일 반쯤)을 여러 판 160년 살린다.
// node tools/genwatch.js [판 수] [해]   (JSON=1, SHOW=1 이면 글을 찍는다)   npm test에는 넣지 않음
// 잰다: 대를 이은 횟수, '달라진 것' 장면이 뜬 대·줄 수, 흔적이 적힌 수와 다음 대에 돌아온 장면(갈래별), 새 기술이 내 일에 닿은 줄
import '../src/content.js';
import { newGame, endMonth, availableActions, slotsFor, rngOf } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { L } from '../src/adventure/core.js';
const N = +(process.argv[2] ?? 12), YEARS = +(process.argv[3] ?? 160);
const fams = ['farmer', 'merchant', 'fallen_knight', 'capital_artisan', 'port_folk', 'march_guard'];
const tot = { heirs: 0, world: 0, lines: 0, marks: 0, back: {}, touched: 0, samples: [] };
for (let run = 0; run < N; run++) {
  const g = newGame({ name: '하린', sex: run % 2 ? 'm' : 'f', familyId: fams[run % fams.length], mode: 'once', seed: (+(process.env.SEED ?? 5700)) + run * 13 });
  let pid = g.player.id;
  for (let m = 0; m < 12 * YEARS && !g.over; m++) {
    const acts = availableActions(g).filter((x) => !x.crime); const has = (id) => acts.find((a) => a.id === id);
    const s = slotsFor(g), ch = [];
    for (let i = 0; i < s; i++) { const r = rngOf(g); const a = g.player.fatigue > 60 ? has('rest') : has('work') && r.chance(0.5) ? has('work') : r.pick(acts); if (a) { const c = { id: a.id }; if (a.needsTarget) c.target = g.people.find((p) => p.known && !p.isPlayer && p.alive && !p.away)?.id; ch.push(c); } }
    endMonth(g, ch);
    let k = 0;
    while (g.pendingEvent && k++ < 10) {
      const pe = g.pendingEvent, kind = pe.id === 'life_scene' ? g.life?.scene?.kind : pe.id;
      if (kind === 'gen_world') { tot.world++; tot.lines += (pe.text.split('\n').length - 1); if (tot.samples.length < 6) tot.samples.push(pe.text); }
      if (kind === 'gen_mark') { const mk = g.life.scene?.data?.m?.kind ?? g.life.scene?.m?.kind ?? '?'; tot.back[mk] = (tot.back[mk] ?? 0) + 1; if (tot.samples.length < 10) tot.samples.push(pe.text); }
      const n = pe.choices?.length ?? 1; resolveEvent(g, rngOf(g), rngOf(g).int(0, Math.max(0, n - 1)));
    }
    if (g.player.id !== pid) { tot.heirs++; pid = g.player.id; }
  }
  tot.marks += (g.aftergen?.marks ?? []).length + Object.values(tot.back).reduce((a, b) => a + b, 0) * 0;
  tot.touched += (g.aftergen?.touched ?? []).length;
}
const backN = Object.values(tot.back).reduce((a, b) => a + b, 0);
const out = { lives: N, heirs: tot.heirs, worldScenes: tot.world, linesPer: tot.world ? Math.round((tot.lines / tot.world) * 10) / 10 : 0, marksLeft: tot.marks, marksBack: backN, backBy: tot.back, touched: tot.touched };
if (process.env.JSON) console.log(JSON.stringify(out));
else {
  console.log(`판 ${N} · ${YEARS}해 · 대를 이음 ${tot.heirs}번`);
  console.log(`'달라진 것' 장면 ${tot.world}번 (한 장면에 ${out.linesPer}줄)`);
  console.log(`흔적이 다음 대에 돌아온 장면 ${backN}번 ${JSON.stringify(tot.back)} · 끝날 때 남은 흔적 ${tot.marks}`);
  console.log(`새 기술이 내 일에 닿았다고 적은 줄 ${tot.touched}`);
  if (process.env.SHOW) for (const t of tot.samples) console.log('\n---\n' + t);
}
