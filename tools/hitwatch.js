import '../src/content.js';
// 56단계 도우미3: 같은 사건이 같은 사람을 해마다 치나, 모은 돈을 큰 곳에 쓰나. careerwatch와 같은 '성실한 일꾼'(사건은 마지막 고름).
// node tools/hitwatch.js [판 수] [끝 나이]   (SPEND=1 이면 돈이 400 넘을 때 spendInfo에서 여기서 바로 되는 큰 쓸 곳을 가끔 고르고, 그 장면에선 첫 고르기. OLD=1 이면 56단계 새 곳(장원·큰 기부)은 고르지 않음)   npm test에는 넣지 않음
import { newGame, endMonth, availableActions, slotsFor, playerAge, rngOf } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { L } from '../src/adventure/core.js';
import { spendInfo } from '../src/spend/index.js';

const N = +(process.argv[2] ?? 8);
const END = +(process.argv[3] ?? 50);
const fams = ['farmer', 'merchant', 'fallen_knight', 'capital_artisan', 'port_folk', 'slum_orphan', 'march_guard', 'sexton'];
const lost = {}, again = {}, spent = {}, rows = [];
let couldSpend = 0, months25 = 0, manorGot = 0, rich = 0, bigOld = 0, bigNew = 0;
for (let run = 0; run < N; run++) {
  const fam = fams[run % fams.length];
  let g;
  try { g = newGame({ name: '하린', sex: run % 2 ? 'm' : 'f', familyId: fam, mode: 'once', seed: 5600 + run * 31 }); } catch { continue; }
  const lastHit = {};
  let losses = 0;
  for (let m = 0; m < 12 * 80 && !g.over && playerAge(g) < END; m++) {
    const age = playerAge(g);
    const acts = availableActions(g).filter((x) => !x.crime);
    const has = (id) => acts.find((a) => a.id === id);
    const choices = [], n = slotsFor(g);
    if (age >= 25 && g.player.money >= 400) { months25++; if (spendInfo(g).some((x) => x.open && x.can)) couldSpend++; }
    // 800닢 넘게 든 달에 300닢 넘는 큰 곳이 그 자리에서 열렸나 (56단계 새 곳을 빼고 / 넣고)
    if (age >= 25 && g.player.money >= 800) { rich++; const big3 = spendInfo(g).filter((x) => x.open && x.can && x.cost >= 300); if (big3.some((x) => !['manor', 'endow'].includes(x.id))) bigOld++; if (big3.length) bigNew++; }
    const pickBig = process.env.SPEND && age >= 25 && g.player.money >= 400 && rngOf(g).chance(0.15);
    const big = pickBig ? (() => { const o = spendInfo(g).find((x) => x.open && x.can && x.cost >= 100 && !(process.env.OLD && ['manor', 'endow'].includes(x.id))); return o ? has(o.act) : null; })() : null;
    for (let i = 0; i < n; i++) {
      let id;
      if (age < 16) id = (has('help_family') ?? has('play') ?? acts[0])?.id;
      else if (big && i === 0) id = big.id;
      else if (g.player.fatigue > 60 || i === n - 1) id = 'rest';
      else if (has('work')) id = 'work';
      else if (has('seek_job') && i === 0) id = 'seek_job';
      else id = (has('help_family') ?? has('rest'))?.id;
      if (!id || !has(id)) id = has('rest') ? 'rest' : acts[0]?.id;
      if (id) choices.push({ id });
    }
    endMonth(g, choices);
    let k = 0;
    while (g.pendingEvent && k++ < 10) {
      const pe = g.pendingEvent, cs = pe.choices ?? [];
      const kind = pe.id === 'life_scene' ? g.life?.scene?.kind ?? pe.id : pe.id;
      let pick = Math.max(0, cs.length - 1);
      const spendScene = process.env.SPEND && /^(farm_land|open_shop|inn_open|estate_invest|spend_manor|spend_endow|works_fund|buy_title)$/.test(kind);
      if (spendScene) pick = 0;
      const m0 = g.player.money;
      if (kind === 'seek_job') { const i = cs.findIndex((c) => c.key !== 'none' && c.key !== 'quit' && !/조건:/.test(c.label)); if (i >= 0) pick = i; }
      const job0 = L(g).job;
      resolveEvent(g, rngOf(g), pick);
      if (spendScene && m0 > g.player.money) spent[kind] = (spent[kind] ?? 0) + (m0 - g.player.money);
      if (job0 && !L(g).job && !g.over) {
        losses++; lost[kind] = (lost[kind] ?? 0) + 1;
        const now = g.date.year * 12 + g.date.month;
        if (lastHit[kind] != null && now - lastHit[kind] <= 36) again[kind] = (again[kind] ?? 0) + 1;
        lastHit[kind] = now;
      }
    }
  }
  manorGot += (g.spend?.manor?.got ?? 0);
  rows.push({ fam, money: g.player.money, losses });
}
const avg = (k) => rows.reduce((s, r) => s + r[k], 0) / Math.max(1, rows.length);
const out = { richMonths: rich, bigOldPct: Math.round((bigOld / Math.max(1, rich)) * 1000) / 10, bigNewPct: Math.round((bigNew / Math.max(1, rich)) * 1000) / 10, canSpendPct: Math.round((couldSpend / Math.max(1, months25)) * 1000) / 10, lives: rows.length, avgMoney: Math.round(avg('money')), avgLoss: Math.round(avg('losses') * 10) / 10, lostBy: lost, againIn3y: again, againTotal: Object.values(again).reduce((a, b) => a + b, 0), spent };
if (process.env.JSON) console.log(JSON.stringify(out));
else {
  for (const r of rows) console.log(`${r.fam.padEnd(16)} 끝 돈 ${r.money} · 사건으로 일을 잃음 ${r.losses}번`);
  console.log(`\n평균 끝 돈 ${out.avgMoney} · 사건으로 일을 잃음 평균 ${out.avgLoss}번`);
  console.log('일을 잃게 한 사건:', JSON.stringify(Object.entries(lost).sort((a, b) => b[1] - a[1])));
  console.log(`같은 사건에 세 해 안에 또 잃음 ${out.againTotal}번:`, JSON.stringify(again));
  console.log(`25살 넘어 400닢 넘게 든 달 가운데 그 자리에서 바로 쓸 큰 곳이 있던 달 ${out.canSpendPct}%`);
  console.log(`800닢 넘게 든 달 ${rich}달 가운데 300닢 넘는 큰 곳이 그 자리에서 열린 달: 예전 곳만 ${out.bigOldPct}% → 새 곳까지 ${out.bigNewPct}%`);
  if (process.env.SPEND) console.log('큰 쓸 곳에 쓴 돈:', JSON.stringify(spent), '· 끝날 때 세 든 장원 소작료', manorGot);
}
