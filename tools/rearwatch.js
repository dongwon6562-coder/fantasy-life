// 57단계 도우미4: 자식을 키운 만큼 대를 이은 아이가 무엇을 갖고 시작하나.
// node tools/rearwatch.js [BOT=care|random]  (npm test에는 넣지 않음)
//  work: 한 칸은 아이 가르치기, 나머지는 일하러 가기(지치면 쉼), 고르기는 모두 첫째. care: 자식이 있으면 한 칸은 아이를 가르치고(rear_teach, 없으면 kin_time), 아이 장면은 첫 고르기. random: heirwatch와 같은 막 사는 봇.
//  이을 때마다 나이·가장 높은 기술 셋·일과 단계를 적고, 끝에 평균을 낸다.
import '../src/content.js';
import { newGame, endMonth, availableActions, slotsFor, playerAge, rngOf } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { L } from '../src/adventure/core.js';
import { jobRank } from '../src/jobs.js';
const BOT = process.env.BOT ?? 'care';
const N = Number(process.argv[2] ?? 6), YEARS = Number(process.argv[3] ?? 110);
const fams = ['farmer', 'merchant', 'fallen_knight', 'capital_artisan', 'port_folk', 'march_guard', 'farmer', 'merchant'];
const all = [];
for (let run = 0; run < N; run++) {
  const g = newGame({ name: '하린', sex: run % 2 ? 'm' : 'f', familyId: fams[run % fams.length], mode: 'once', seed: 5770 + run * 17 });
  let pid = g.player.id; const gens = [];
  for (let m = 0; m < 12 * YEARS && !g.over; m++) {
    const acts = availableActions(g).filter((x) => !x.crime); const has = (id) => acts.find((a) => a.id === id);
    const s = slotsFor(g), ch = [];
    for (let i = 0; i < s; i++) {
      const r = rngOf(g);
      let a;
      if (BOT === 'work') a = i === 0 && (has('rear_teach') || has('kin_time')) ? has('rear_teach') ?? has('kin_time') : g.player.fatigue > 60 ? has('rest') : has('work') ?? has('seek_job') ?? has('rest');
      else if (BOT === 'care' && i === 0 && (has('rear_teach') || has('kin_time'))) a = has('rear_teach') ?? has('kin_time');
      else a = g.player.fatigue > 60 ? has('rest') : has('work') && r.chance(0.5) ? has('work') : r.pick(acts);
      if (a) { const c = { id: a.id }; if (a.needsTarget) c.target = g.people.find((p) => p.known && !p.isPlayer && p.alive && !p.away)?.id; ch.push(c); }
    }
    endMonth(g, ch);
    let k = 0;
    while (g.pendingEvent && k++ < 10) {
      const n = g.pendingEvent.choices?.length ?? 1, kind = L(g).scene?.kind ?? '';
      const pick = BOT === 'work' ? 0 : BOT === 'care' && /^(rear_|kin_path|elder_retire|cr_family)/.test(kind) ? 0 : rngOf(g).int(0, Math.max(0, n - 1));
      resolveEvent(g, rngOf(g), pick);
    }
    if (g.player.id !== pid) {
      const sk = Object.entries(g.player.skills).sort((a, b) => b[1] - a[1]);
      const top = sk.slice(0, 3).map(([id, v]) => `${id}${Math.round(v)}`).join(',');
      const rec = { age: playerAge(g), top: sk[0][1], second: sk[1][1], sum: sk.reduce((t, x) => t + x[1], 0), job: L(g).job?.id ?? null, rank: L(g).job ? jobRank(g) : -1 };
      all.push(rec);
      gens.push(`${rec.age}살 ${top} 일${rec.job ?? '-'}${rec.job ? `(${rec.rank})` : ''}`);
      pid = g.player.id;
    }
  }
  console.log(fams[run % fams.length], 'year', g.date.year, '|', gens.join(' / '));
}
const avg = (arr, f) => (arr.length ? arr.reduce((t, x) => t + f(x), 0) / arr.length : 0).toFixed(1);
const adults = all.filter((x) => x.age >= 15), kids = all.filter((x) => x.age >= 6 && x.age < 15);
console.log(`[${BOT}] 이음 ${all.length}번 | 어른 상속자 ${adults.length}: 가장 높은 기술 ${avg(adults, (x) => x.top)}, 둘째 ${avg(adults, (x) => x.second)}, 기술 합 ${avg(adults, (x) => x.sum)}, 일 있음 ${adults.filter((x) => x.job).length}, 단계 1 이상 ${adults.filter((x) => x.rank >= 1).length} | 6~14살 상속자 ${kids.length}: 기술 합 ${avg(kids, (x) => x.sum)}`);
