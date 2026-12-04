import '../src/content.js';
// 56단계 헤드: 성실하게 한 일만 하는 사람이 얼마나 모으고 오르나. 16살까지는 무난히 자라고, 어른이 되면 이곳 일자리 가운데
// 조건 없는 첫 일을 얻어 한 달에 세 칸 일하고 한 칸 쉰다(지치면 더 쉼). 사건은 마지막 고름(대개 '그냥 돌아간다'·거절)을 고른다.
// 나이마다 내 돈·집안 돈·일 단계·잠자리를 찍는다.  node tools/careerwatch.js [판 수] [끝 나이]   (npm test에는 넣지 않음)
import { newGame, endMonth, availableActions, slotsFor, playerAge, rngOf } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { L } from '../src/adventure/core.js';
import { jobTitle } from '../src/jobs.js';
import { enslaved } from '../src/bondage/index.js';
import { isJailed } from '../src/crime.js';

const N = +(process.argv[2] ?? 8);
const END = +(process.argv[3] ?? 50);
const fams = ['farmer', 'merchant', 'fallen_knight', 'capital_artisan', 'port_folk', 'slum_orphan', 'march_guard', 'sexton'];
const SHOW = [20, 25, 30, 40, 50];
const rows = [];
for (let run = 0; run < N; run++) {
  const fam = fams[run % fams.length];
  let g;
  try { g = newGame({ name: '하린', sex: run % 2 ? 'm' : 'f', familyId: fam, mode: 'once', seed: 5600 + run * 31 }); } catch { continue; }
  const out = [];
  let shown = new Set(), seeks = 0, workM = 0, jobless = 0, bound = 0;
  for (let m = 0; m < 12 * 80 && !g.over && playerAge(g) < END; m++) {
    const age = playerAge(g);
    const acts = availableActions(g).filter((x) => !x.crime);
    const has = (id) => acts.find((a) => a.id === id);
    const choices = [];
    const n = slotsFor(g);
    for (let i = 0; i < n; i++) {
      let id;
      if (age < 16) id = (has('help_family') ?? has('play') ?? acts[0])?.id;
      else if (g.player.fatigue > 60 || i === n - 1) id = 'rest';
      else if (has('work')) { id = 'work'; workM += 0.25; }
      else if (has('seek_job') && i === 0) { id = 'seek_job'; seeks++; }
      else id = (has('help_family') ?? has('rest'))?.id;
      if (!id || !has(id)) id = has('rest') ? 'rest' : acts[0]?.id;
      if (id) choices.push({ id });
    }
    // 56단계: 노예살이·옥살이·길 위 달은 따로 센다 (일이 끊긴 게 일 갈래 탓이 아니다)
    if (age >= 16 && !L(g).job) { if (enslaved(g) || isJailed(g) || L(g).travel) bound++; else jobless++; }
    endMonth(g, choices);
    let k = 0;
    while (g.pendingEvent && k++ < 10) {
      const pe = g.pendingEvent, cs = pe.choices ?? [];
      let pick = Math.max(0, cs.length - 1);
      if ((pe.id === 'life_scene' ? g.life?.scene?.kind : pe.id) === 'seek_job') { const i = cs.findIndex((c) => c.key !== 'none' && c.key !== 'quit' && !/조건:/.test(c.label)); if (i >= 0) pick = i; }
      resolveEvent(g, rngOf(g), pick);
    }
    const a2 = playerAge(g);
    if (SHOW.includes(a2) && !shown.has(a2)) {
      shown.add(a2);
      out.push(`${a2}살 돈 ${g.player.money}·집안 ${g.player.familyMoney} ${jobTitle(g) ?? '일 없음'} ${L(g).home}`);
    }
  }
  rows.push({ fam, money: g.player.money, seeks, workM, jobless, bound });
  console.log(`${fam.padEnd(16)} ${out.join(' | ')} | 일자리 찾기 ${seeks}번, 일한 달 ${workM.toFixed(0)}, 어른 일 없는 달 ${jobless}(노예·옥·길 ${bound})`);
}
const avg = (k) => rows.reduce((s, r) => s + r[k], 0) / Math.max(1, rows.length);
console.log(`\n평균 끝 돈 ${avg('money').toFixed(0)} | 일자리 찾기 ${avg('seeks').toFixed(1)} | 어른 일 없는 달 ${avg('jobless').toFixed(0)} (노예·옥·길 따로 ${avg('bound').toFixed(0)})`);
