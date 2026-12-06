import '../src/content.js';
// 힘을 키우는 길 (61단계 헤드): 검사·마법사·모험가 길만 파는 삶을 여럿 살며
// 오름(서클·검 25/50/75·유파 등급·초식·길드 등급) 나이, 가장 긴 '오름 없는 해', 그 길 장면·사건이 10년에 몇 갈래 뜨는지, 몇 살까지 사는지 센다.
// 사건은 안전하게(마지막 고르기) 고른다. npm test에는 넣지 않는다. 직접 실행: node tools/pathwatch.js [삶 수] [해]
import { newGame, endMonth, availableActions, slotsFor, playerAge, rngOf, circleOf } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { L } from '../src/adventure/core.js';
import { guildRank } from '../src/factions.js';

const N = +(process.argv[2] ?? 12), YEARS = +(process.argv[3] ?? 50);
const PATHS = {
  sword: { act: /sword|duel|train_body|fencing|knight|sw_/, kind: /sword|duel|sw_|knight|order|arena|contest/ },
  magic: { act: /magic|spell|^sp_|circle|meditate|tower|mana|mg_|mage/, kind: /magic|spell|sp_|mana|tower|mg_|mage|circle|seal|arcane/ },
  adventure: { act: /guild|quest|dungeon|delve|dv_|explore|bounty|party|ruin|hunt/, kind: /guild|quest|dungeon|delve|dv_|explore|bounty|party|ruin|beast|monster/ },
};
const fams = ['farmer', 'fallen_knight', 'merchant', 'march_guard', 'tower_blood', 'capital_artisan'];
const kindOf = (g) => { const pe = g.pendingEvent; if (!pe) return null; return pe.id === 'life_scene' ? (g.life?.scene?.kind ?? '?') : pe.id; };
for (const [name, P] of Object.entries(PATHS)) {
  const S = { lives: 0, died: 0, endAge: [], awakened: 0, circleAge: {}, maxCircle: [], swordAge: {}, rankAge: {}, schoolAge: {}, plateau: [], kindsPerDec: [], firstRankAge: [] };
  for (let run = 0; run < N; run++) {
    const g = newGame({ name: '길', sex: run % 2 ? 'm' : 'f', familyId: fams[run % fams.length], mode: 'free', seed: 61000 + run * 29 });
    S.lives++;
    let lastUp = 15, longest = 0, circ = 0, sw = 0, rank = null, srank = -1, forms = 0;
    const decKinds = {};
    for (let m = 0; m < 12 * YEARS && !g.over; m++) {
      const rng = rngOf(g), acts = availableActions(g).filter((a) => !a.needsTarget), ch = [];
      const fa = acts.filter((a) => P.act.test(a.id));
      for (let i = 0; i < slotsFor(g); i++) {
        let a = fa.length && rng.next() < 0.7 ? rng.pick(fa) : (acts.find((x) => x.id === 'work') ?? rng.pick(acts));
        if (g.player.fatigue > 70) a = acts.find((x) => x.id === 'rest') ?? a;
        if (a) ch.push({ id: a.id });
      }
      endMonth(g, ch);
      let k = 0;
      while (g.pendingEvent && k++ < 8) {
        const kd = kindOf(g); const age = playerAge(g);
        if (kd && P.kind.test(kd) && age >= 15) { const d = Math.floor((age - 15) / 10); (decKinds[d] ??= new Set()).add(kd); }
        resolveEvent(g, rngOf(g), g.pendingEvent.choices.length - 1);
      }
      const age = playerAge(g);
      if (age < 15) continue;
      let up = false;
      const c = circleOf(g); if (c > circ) { for (let x = circ + 1; x <= c; x++) (S.circleAge[x] ??= []).push(age); circ = c; up = true; }
      const s = g.player.skills.sword ?? 0; for (const t of [25, 50, 75]) if (sw < t && s >= t) { (S.swordAge[t] ??= []).push(age); up = true; } sw = s;
      const sr = g.sword?.rank ?? -1, fm = g.sword?.forms?.length ?? 0; if (sr > srank) { (S.schoolAge[sr] ??= []).push(age); srank = sr; up = true; } if (fm > forms) { forms = fm; up = true; }
      const r = guildRank(g); if (r && r !== rank) { (S.rankAge[r] ??= []).push(age); if (!rank) S.firstRankAge.push(age); rank = r; up = true; }
      if (up) lastUp = age; else longest = Math.max(longest, age - lastUp);
    }
    if (g.over) S.died++;
    S.endAge.push(playerAge(g));
    if (g.player.manaAwakened) S.awakened++;
    S.maxCircle.push(circ);
    S.plateau.push(longest);
    S.kindsPerDec.push(Object.values(decKinds).map((x) => x.size));
  }
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : '-'; };
  const ages = (o) => Object.entries(o).map(([k, v]) => `${k}:${v.length}명 ${med(v)}살`).join(' · ') || '-';
  const kpd = S.kindsPerDec.flat();
  console.log(`\n== ${name} (${N}삶 ${YEARS}해, 15살부터) 끝 나이 중간 ${med(S.endAge)} · 일찍 죽음 ${S.died}/${N}`);
  if (name === 'magic') console.log(`  마력 깨어남 ${S.awakened}/${N} · 서클 오른 나이 ${ages(S.circleAge)} · 최고 서클 ${S.maxCircle.join(',')}`);
  if (name === 'sword') console.log(`  검 오른 나이 ${ages(S.swordAge)} · 유파 등급(0입문) ${ages(S.schoolAge)}`);
  if (name === 'adventure') console.log(`  길드 등급 ${ages(S.rankAge)}`);
  console.log(`  가장 긴 오름 없는 해 중간 ${med(S.plateau)}해 (삶마다 ${S.plateau.join(',')})`);
  console.log(`  그 길 장면·사건 10년에 갈래 중간 ${med(kpd)} (최소 ${kpd.length ? Math.min(...kpd) : '-'})`);
}
