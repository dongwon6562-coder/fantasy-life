import '../src/content.js';
// 어른 삶의 높낮이 재기 (53단계 도우미4): 여러 삶을 살며
//  - 어른 한 해에 손에 땀 쥐는 달(큰 고비 철·작은 고비·고비 맺는 달) 수, 큰 고비 수와 갈래
//  - 일·장사·단련 결과 글(도우미4 몫)과 그 밖 결과 글의 되풀이 비율
//  - 고비 장면이 깨지지 않는지 (SCENE_STRICT)
// npm test에는 넣지 않는다.  node tools/arcwatch.js [판 수] [끝 나이]   (ARC_OFF=1 이면 고비·꼬리를 끈 채 잰다)
import { newGame, endMonth, availableActions, slotsFor, playerAge, rngOf } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { HOOKS } from '../src/hooks.js';
import { SCENE_STRICT } from '../src/adventure/core.js';
import { tenseMonth, catOf, arcInfo } from '../src/arc/index.js';

if (process.env.ARC_OFF) { for (const k of ['afterMonth', 'afterActions']) HOOKS[k] = HOOKS[k].filter((f) => !/arc|tailFor|seenBefore|startCrisis/.test(f.toString())); }
SCENE_STRICT.on = !process.env.ARC_OFF;
const N = +(process.argv[2] ?? 6), END = +(process.argv[3] ?? 50);
const fams = ['farmer', 'merchant', 'fallen_knight', 'capital_artisan', 'port_folk', 'dwarf_smith', 'elf_exile', 'slum_orphan'];
const norm = (t) => String(t ?? '').replace(/\d+(\.\d+)?/g, '#').replace(/\s+/g, ' ').trim();
const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const dens = { crisis: [0, 0], calm: [0, 0] };
const band = { n: 0, over: 0, worst: {} }; // 54단계: 고비 띠 글(조용한 철·고비 철·지난 고비)이 한 삶에서 몇 번 되풀이되나
const all = { tense: [], mine: [0, 0], other: [0, 0], kinds: {}, ends: {}, smalls: 0, years: 0, zero: 0, over: 0 };
for (let run = 0; run < N; run++) {
  const fam = fams[run % fams.length];
  const g = newGame({ name: '하린', sex: run % 2 ? 'm' : 'f', familyId: fam, mode: 'once', seed: 5300 + run * 17 });
  const seen = new Set(), tense = {}, lines = {};
  let favs = null;
  for (let m = 0; m < 1200 && !g.over && playerAge(g) < END; m++) {
    const rng = rngOf(g), age = playerAge(g), adult = age >= 18 && slotsFor(g) > 0;
    const acts = availableActions(g).filter((x) => !x.crime && x.id !== 'travel');
    if (adult && !favs) favs = acts.slice(0, 6).map((a) => a.id).sort(() => rng.next() - 0.5).slice(0, 4);
    const ch = [];
    for (let i = 0; i < slotsFor(g); i++) { const mine = favs ? acts.filter((a) => favs.includes(a.id)) : []; let a = mine.length && rng.chance(0.7) ? rng.pick(mine) : rng.pick(acts); if (!a || g.player.fatigue > 70) a = acts.find((x) => x.id === 'rest') ?? acts[0]; const c = { id: a.id }; if (a.needsTarget) c.target = g.people.find((p) => p.known && !p.isPlayer && p.alive && !p.away)?.id; ch.push(c); }
    const res = endMonth(g, ch) ?? [];
    if (adult) {
      for (const r of res) { const k = `${r.name}|${norm(r.text)}`; const b = catOf(r.id) ? all.mine : all.other; b[0]++; if (seen.has(k)) b[1]++; else seen.add(k); }
      tense[age] = (tense[age] ?? 0) + (tenseMonth(g) ? 1 : 0);
      const bl = arcInfo(g)?.line; if (bl) { const k2 = norm(bl); lines[k2] = (lines[k2] ?? 0) + 1; band.n++; }
    }
    let k = 0, chEv = 0;
    const ph = g.arc?.phase === 'crisis' || tenseMonth(g) ? 'crisis' : 'calm';
    while (g.pendingEvent && k++ < 8) { if ((g.pendingEvent.choices?.length ?? 1) > 1) chEv++; resolveEvent(g, rngOf(g), rngOf(g).int(0, Math.max(0, (g.pendingEvent.choices?.length ?? 1) - 1))); }
    if (adult) { dens[ph][0]++; dens[ph][1] += chEv; }
  }
  const ys = Object.entries(tense).filter(([y]) => +y < playerAge(g));
  const tv = ys.map(([, v]) => v);
  all.tense.push(...tv); all.years += tv.length; all.zero += tv.filter((v) => v === 0).length; all.over += tv.filter((v) => v > 5).length;
  for (const p of g.arc?.past ?? []) { all.kinds[p.kind] = (all.kinds[p.kind] ?? 0) + 1; all.ends[`${p.kind}: ${p.end}`] = (all.ends[`${p.kind}: ${p.end}`] ?? 0) + 1; }
  all.smalls += g.arc?.smalls ?? 0;
  for (const [t, c] of Object.entries(lines)) if (c > 3) { band.over += c - 3; band.worst[t] = Math.max(band.worst[t] ?? 0, c); }
  console.log(`${fam.padEnd(16)} 끝 ${playerAge(g)}살 | 손에 땀 달/해 ${avg(tv).toFixed(1)} | 큰 고비 ${(g.arc?.past ?? []).length}(최근 12) | 작은 고비 ${g.arc?.smalls ?? 0}`);
}
console.log(`\n손에 땀 쥐는 달/해 평균 ${avg(all.tense).toFixed(2)} (하나도 없는 해 ${all.zero}/${all.years}, 여섯 달 넘는 해 ${all.over})`);
console.log(`결과 글 되풀이: 일·장사·단련 ${(all.mine[1] / Math.max(1, all.mine[0]) * 100).toFixed(0)}% (${all.mine[0]}줄), 그 밖 ${(all.other[1] / Math.max(1, all.other[0]) * 100).toFixed(0)}% (${all.other[0]}줄)`);
console.log(`고를 사건 수/달: 고비 철 ${(dens.crisis[1] / Math.max(1, dens.crisis[0])).toFixed(2)} (${dens.crisis[0]}달), 조용한 철 ${(dens.calm[1] / Math.max(1, dens.calm[0])).toFixed(2)} (${dens.calm[0]}달)`);
console.log(`고비 띠 글: ${band.n}달, 세 번 넘게 되풀이한 몫 ${(band.over / Math.max(1, band.n) * 100).toFixed(0)}%, 한 삶 가장 많이 ${Math.max(0, ...Object.values(band.worst))}번`);
for (const [t, c] of Object.entries(band.worst).sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(String(c).padStart(4), t.slice(0, 60));
console.log('큰 고비 갈래', JSON.stringify(all.kinds), '작은 고비', all.smalls);
console.log('끝 모양'); for (const [k, v] of Object.entries(all.ends).sort((a, b) => b[1] - a[1])) console.log(String(v).padStart(4), k);
