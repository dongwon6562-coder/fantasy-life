import '../src/content.js';
// 56단계 도우미2: 집 매물·집 사다리(셋방→작은 집→집→넓은 집), 집들이, 늙은 부모 모시기, 살림 합치기와 배우자 벌이, 가업 잇기, 물려줄 것 미리 보기.
// 1) 장면 글과 선택지(깨짐·조사), 사고 난 뒤 상태, 값이 고장마다 다름
// 2) 여관에 오래 살면 방값이 세어지고, 돈이 모이면 집 매물이 저절로 뜬다
// 3) 사는 집은 손보며 살아 불 한 번에 사라지지 않는다 (불은 네 해에 한 번 넘게 안 남)
// 4) 혼인하면 배우자 돈 일부가 들어오고, 달마다 벌이가 든다
// 5) 대를 이으면 하던 일의 반을 잇는 장면, 옛 저장
import { newGame, endMonth, availableActions, slotsFor, playerAge, rngOf, me } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { run as runHooks } from '../src/hooks.js';
import { L, SCENES } from '../src/adventure/core.js';
import { PLACES } from '../src/places.js';
import { E } from '../src/estate/core.js';
import { WORK, takeJob } from '../src/jobs.js';
import { makePerson } from '../src/npc.js';
import { H, recOf, hearthInfo, heirloom, buyOptions, spouseWage } from '../src/house/index.js';
import { kindWord } from '../src/house/core.js';
import { HS, carried, chestPlace, chestBurn } from '../src/house/hearth.js';
import { EVENTS } from '../src/events/core.js';
import { resolveEvent as resolveEv } from '../src/events.js';

let problems = 0;
const fail = (...a) => { problems++; console.log('FAIL', ...a); };
const ok = (c, ...a) => { if (!c) fail(...a); };
const bad = (t) => typeof t !== 'string' || /undefined|NaN|\[object|null/.test(t);
const josa = (t) => /\(으\)|을\(를\)|이\(가\)|은\(는\)|과\(와\)/.test(t);
const SHOW = process.argv.includes('-v');
const samples = [];

function adult(seed, family = 'merchant') {
  const g = newGame({ name: '하넬', sex: seed % 2 ? 'm' : 'f', familyId: family, mode: 'free', seed });
  while (playerAge(g) < 20 && !g.over) { endMonth(g, [{ id: 'rest' }]); let k = 0; while (g.pendingEvent && k++ < 8) resolveEvent(g, rngOf(g), 0); }
  return g;
}
function placeAt(g, pl, home = 'inn') { const l = L(g); l.place = pl; l.travel = null; l.home = home; l.queue = []; l.scene = null; g.pendingEvent = null; if (g.crime) g.crime.jailed = null; if (g.army) Object.assign(g.army, { service: null, campaign: null, captive: null }); if (g.explore) g.explore.exp = null; if (g.bondage) g.bondage.slave = null; if (g.exile) g.exile.banish = null; }
function direct(g, kind, data, key) {
  const def = SCENES[kind];
  const s = { kind, at: L(g).place, t: 0, ...data };
  if (def.need && !def.need(g, s)) return { skipped: true };
  const t = def.text(g, s), ch = def.choices(g, s), ti = def.title(g, s);
  if (bad(t) || bad(ti) || josa(t) || ch.some((c) => bad(c.label) || josa(c.label))) fail('scene text', kind, ti, t, ch.map((c) => c.label));
  const k = typeof key === 'function' ? key(ch) : key;
  if (!ch.some((c) => c.key === k)) return { missing: true, keys: ch.map((c) => c.key) };
  const out = def.resolve(g, rngOf(g), s, k);
  if (bad(out) || josa(out)) fail('scene out', kind, k, out);
  if (g.player.money < 0) fail('negative money', kind, k);
  samples.push(`[${ti}] ${t}\n   ${ch.map((c) => c.label).join(' / ')}\n   ${k} → ${out}`);
  return { out, s, keys: ch.map((c) => c.key) };
}
const tick = (g) => { runHooks('afterMonth', g, rngOf(g)); g.date.month = g.date.month % 12 + 1; if (g.date.month === 1) g.date.year += 1; };

// 1) 사다리: 셋방 → 작은 집 → 집 → 넓은 집
{
  const g = adult(5601);
  placeAt(g, 'harfen');
  g.player.money = 2000;
  const o = buyOptions(g);
  ok(o.map((x) => x.kind).join() === 'rent,small,house', '여관에서 고를 것', o.map((x) => x.kind));
  ok(o.find((x) => x.kind === 'small').price < o.find((x) => x.kind === 'house').price, '작은 집이 더 싸야');
  const r1 = direct(g, 'hs_offer', {}, 'small');
  ok(!r1.missing && L(g).houses.includes('harfen') && L(g).home === 'own' && recOf(g, 'harfen').kind === 'small', '작은 집 사기', r1.keys);
  ok(kindWord(g, 'harfen') === '작은 집', 'kindWord', kindWord(g, 'harfen'));
  recOf(g, 'harfen').lived = 30;
  const r2 = direct(g, 'hs_offer', { own: true }, 'up');
  ok(!r2.missing && recOf(g, 'harfen').kind === 'house', '작은 집 늘리기', r2.keys);
  const r3 = direct(g, 'hs_offer', { own: true }, 'grow');
  ok(!r3.missing && E(g).homes.harfen.level === 1, '넓은 집', r3.keys);
  ok(direct(g, 'hs_offer', { own: true }, 'no').out, '아직은');
  // 고장마다 값이 다르다
  const pricey = Object.keys(PLACES).filter((p) => PLACES[p].house && !PLACES[p].hidden).map((p) => PLACES[p].house);
  ok(new Set(pricey).size >= 4, '고장마다 집값', pricey.slice(0, 8));
  // 돈이 모자라면 산다 선택지가 없다
  const g2 = adult(5602); placeAt(g2, 'leocast'); g2.player.money = 10;
  const o2 = buyOptions(g2);
  ok(o2.every((x) => x.kind === 'rent' || (!x.can && /모자람/.test(x.why))), '모자란 까닭', JSON.stringify(o2));
  ok(!JSON.stringify(hearthInfo(g)).match(/NaN|undefined/), 'hearthInfo', JSON.stringify(hearthInfo(g)));
}

// 2) 여관살이 방값이 세어지고, 돈이 모이면 매물이 뜬다
{
  const g = adult(5603);
  placeAt(g, 'harfen'); g.player.money = 30;
  for (let i = 0; i < 24; i++) tick(g);
  ok(HS(g).paid >= 24 * PLACES.harfen.inn, '방값 세기', HS(g).paid);
  g.player.money = 500;
  let came = 0;
  for (let i = 0; i < 60 && !came; i++) { L(g).queue = L(g).queue.filter((q) => q.kind === 'hs_offer'); tick(g); if (L(g).queue.some((q) => q.kind === 'hs_offer')) came = i + 1; }
  ok(came > 0, '집 매물이 저절로 안 뜸');
  const t = SCENES.hs_offer.text(g, { kind: 'hs_offer' });
  ok(/방값|여관/.test(t), '그동안 낸 방값', t);
}

// 3) 사는 집은 손보며 산다, 불은 네 해에 한 번
{
  const g = adult(5604);
  placeAt(g, 'ern'); g.player.money = 1000;
  direct(g, 'hs_offer', {}, 'house');
  E(g).homes.ern.cond = 20;
  for (let i = 0; i < 24; i++) tick(g);
  ok(E(g).homes.ern.cond >= 40, '사는 집 손보기', E(g).homes.ern.cond);
  // 오래 살아도 집이 남는다 (일만 하는 삶 30해)
  let kept = 0;
  for (const seed of [5611, 5612, 5613, 5614, 5615, 5616]) {
    const h = adult(seed); placeAt(h, 'harfen'); h.player.money = 1000; direct(h, 'hs_offer', {}, 'house');
    for (let m = 0; m < 12 * 30 && !h.over; m++) { endMonth(h, [{ id: 'rest' }, { id: 'rest' }]); let k = 0; while (h.pendingEvent && k++ < 8) resolveEvent(h, rngOf(h), Math.max(0, (h.pendingEvent.choices?.length ?? 1) - 1)); if (L(h).place !== 'harfen') placeAt(h, 'harfen', L(h).houses.includes('harfen') ? 'own' : 'inn'); }
    if (L(h).houses.includes('harfen')) kept++;
  }
  ok(kept >= 3, '서른 해 뒤에도 집이 남은 판', kept); // 여섯 판에 셋 넘게 (불이 두 번 겹치는 판이 흐름에 따라 나온다)
  console.log(`  서른 해 사는 동안 집이 남은 판 ${kept}/6`);
}

// 4) 집들이, 늙은 부모 모시기
{
  // 62단계: 씨앗 5605는 어른이 되기 전에 죽는 판이 되어 씨앗을 옮김
  const g = adult(5607);
  placeAt(g, 'ern'); g.player.money = 1000;
  direct(g, 'hs_offer', {}, 'house');
  recOf(g, 'ern').lived = 1;
  const w = direct(g, 'hs_warm', {}, 'feast');
  ok(!w.missing && !w.skipped, '집들이', w.keys);
  const meP = me(g);
  const mom = g.people.find((p) => p.id === meP.motherId) ?? g.people.find((p) => p.id === meP.fatherId);
  if (mom) {
    mom.alive = true; mom.ageMonths = 66 * 12; mom.place = 'harfen';
    const k = direct(g, 'hs_kin', { pid: mom.id }, 'take');
    ok(!k.missing && mom.place === 'ern' && HS(g).took.includes(mom.id), '부모 모시기', k.keys);
  } else console.log('  부모가 없어 모시기 점검 건너뜀');
}

// 5) 살림 합치기와 배우자 벌이
{
  const g = adult(5606);
  placeAt(g, 'ern');
  const meP = me(g);
  const sp = makePerson(rngOf(g), { sex: meP.sex === 'm' ? 'f' : 'm', ageMonths: 24 * 12, job: 'weaver' });
  sp.place = 'ern'; sp.known = true; sp.wealth = 100; g.people.push(sp);
  meP.spouseId = sp.id; sp.spouseId = meP.id;
  const m0 = g.player.money;
  tick(g);
  ok(g.player.money - m0 >= 60 && HS(g).merged[sp.id] != null, '살림 합치기', g.player.money - m0);
  ok(spouseWage(g) > 0, '배우자 벌이', spouseWage(g));
  const m1 = g.player.money;
  for (let i = 0; i < 12; i++) { sp.wealth += 3; tick(g); }
  ok(g.player.money > m1 && HS(g).wage > 0, '달마다 벌이가 든다', g.player.money - m1, HS(g).wage);
  ok(hearthInfo(g).pooled?.spouseWage > 0, 'pooled');
}

// 6) 가업 잇기와 물려줄 것
{
  const g = adult(5607);
  placeAt(g, 'harfen');
  takeJob(g, 'smith'); L(g).job.months = 60;
  g.player.money = 300; L(g).houses.push('harfen'); L(g).home = 'own';
  tick(g);
  const hl = heirloom(g);
  ok(hl.some((x) => x.what === '집') && hl.some((x) => x.what === '일 단계' && x.share === 0.5), '물려줄 것', JSON.stringify(hl));
  ok(!JSON.stringify(hl).match(/NaN|undefined/), 'heirloom 깨짐', JSON.stringify(hl));
  L(g).job = null; // 대를 이으며 일은 비워진다(heir.js)
  runHooks('heir', g, rngOf(g), g.player);
  ok(L(g).queue.some((q) => q.kind === 'hs_trade'), '가업 장면이 안 뜸', JSON.stringify(HS(g).trade));
  const t = direct(g, 'hs_trade', {}, 'take');
  ok(!t.missing && L(g).job?.id === 'smith' && L(g).job.months === 30, '가업 잇기', L(g).job);
  // 이미 같은 일을 하는 자식이면 달이 이어진다
  const g2 = adult(5608); placeAt(g2, 'harfen'); takeJob(g2, 'smith'); L(g2).job.months = 80; tick(g2);
  L(g2).job.months = 3; runHooks('heir', g2, rngOf(g2), g2.player);
  ok(L(g2).job.months === 40 && !L(g2).queue.some((q) => q.kind === 'hs_trade'), '같은 일 이어짐', L(g2).job.months);
}

// 7) 집 궤짝: 길 강도에게는 지닌 돈만, 궤짝이 있는 집이 불타면 궤짝이 상한다
{
  const robbed = (g) => {
    const e = EVENTS.find((x) => x.id === 'adult_highway_robbery');
    const i = e.choices.findIndex((c) => /내준다/.test(c.label));
    g.pendingEvent = { id: e.id, title: e.title, text: e.text(g, {}), choices: e.choices.map((c) => c.label), choiceIdx: e.choices.map((_, k) => k), ctx: {} };
    const m0 = g.player.money; const out = resolveEv(g, rngOf(g), i); return { lost: m0 - g.player.money, out };
  };
  const g = adult(5610); placeAt(g, 'harfen'); g.player.money = 1000;
  const a = robbed(g);
  ok(a.lost > 0, '집 없으면 주머니째', a.lost);
  const h = adult(5610); placeAt(h, 'harfen'); h.player.money = 1000; direct(h, 'hs_offer', {}, 'house');
  ok(chestPlace(h) === 'harfen', '궤짝 자리');
  const m = h.player.money, c = carried(h);
  ok(c < m && c >= 30, '지닌 돈', c, m);
  L(h).travel = { to: 'verden', left: 2, from: 'harfen' };
  const b = robbed(h);
  ok(b.lost > 0 && b.lost <= c && b.lost < a.lost, '집이 있으면 지닌 돈만', b.lost, c, a.lost);
  ok(HS(h).chestSaved > 0 && hearthInfo(h).chest?.saved > 0, '궤짝이 지킨 돈', JSON.stringify(hearthInfo(h).chest));
  L(h).travel = null;
  const m2 = h.player.money, n = chestBurn(h, 'harfen', rngOf(h), true);
  ok(n > 0 && h.player.money === m2 - n && n <= m2 - carried(h, m2), '불타면 궤짝이 상함', n);
  console.log(`  강도: 집 없으면 은화 ${a.lost}닢, 집 있으면 ${b.lost}닢 잃음 · 궤짝이 탄 불 ${n}닢`);
}

// 8) 옛 저장
{
  const g = adult(5609);
  delete g.house.hearth;
  runHooks('migrate', g);
  ok(HS(g).paid === 0 && typeof HS(g).merged === 'object', '옛 저장');
  g.house.homes.ern = { kind: 'small', name: '돌담 집', built: 500, by: 'x', rooms: [], gens: 1, lived: 0, marks: [] };
  runHooks('migrate', g);
  ok(g.house.homes.ern.kind === 'small', '작은 집 저장 유지');
}

if (SHOW) console.log(samples.join('\n'));
console.log(problems ? `hearthtest 실패 ${problems}` : 'hearthtest 통과');
process.exit(problems ? 1 : 0);
