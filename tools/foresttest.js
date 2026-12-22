import '../src/content.js';
// 52단계 숲지기와 나무꾼 (도우미4). 씨앗 운에 기대지 않게 장면은 직접 띄우고, 선택지를 하나씩 다 눌러 본다.
import { newGame, endMonth, slotsFor, rngOf } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { L, queueScene } from '../src/adventure/core.js';
import { run } from '../src/hooks.js';
import { ACTIONS } from '../src/actions.js';
import { forestInfo, forestLine, forestState, forestMonth, startFire } from '../src/forest/index.js';
import { WOOD_IDS } from '../src/forest/state.js';
import { makeRng } from '../src/rng.js';
import { plate52, FL_ART, SG_ART, FOREST28, SIEGE28, FILIAL28 } from '../src/art/vignettePlates28.js';

let bad = 0;
const fail = (...a) => { bad++; console.log('FAIL', ...a); };
const t0 = Date.now();
const BAD = /undefined|NaN|null|\[object|을\(를\)|이\(가\)|은\(는\)|\$\{/;
const me = (g) => g.people.find((p) => p.isPlayer);
const act = (id) => ACTIONS.find((a) => a.id === id);
const F = (g) => forestState(g);
function woodsman(seed, place = 'ern') {
  const g = newGame({ name: '점검', sex: seed % 2 ? 'm' : 'f', familyId: 'farmer', mode: 'free', seed });
  me(g).ageMonths = 24 * 12;
  Object.assign(g.player.stats, { str: 36, agi: 34, int: 30, cha: 30, wil: 30, sen: 34 });
  g.player.skills.sword = 30;
  g.life.place = place; g.life.home = 'inn'; g.player.money = 300;
  return g;
}
const month = (g, ids = ['rest']) => { g.pendingEvent = null; endMonth(g, Array.from({ length: slotsFor(g) }, (_, i) => ({ id: ids[i % ids.length] }))); };
const seen = {};
function show(g, kind, data, idx) {
  g.pendingEvent = null; L(g).queue = []; L(g).scene = null;
  queueScene(g, kind, data, { first: true });
  month(g);
  // 같은 달에 결투가 끼면 합마다 창이 떠서 여덟 번으로는 모자란다 (62단계)
  for (let k = 0; k < 30 && g.pendingEvent && L(g).scene?.kind !== kind; k++) resolveEvent(g, rngOf(g), 0);
  const pe = g.pendingEvent;
  if (!pe || L(g).scene?.kind !== kind) return null;
  seen[kind] = (seen[kind] ?? 0) + 1;
  for (const x of [pe.title, pe.text, ...pe.choices.map((c) => c.label ?? c)]) if (BAD.test(String(x))) fail('bad scene text', kind, x);
  if (pe.choices.length > 8) fail('too many choices', kind, pe.choices.length);
  if (idx >= pe.choices.length) return { n: pe.choices.length };
  const o = resolveEvent(g, rngOf(g), idx);
  if (BAD.test(String(o ?? ''))) fail('bad outcome', kind, o);
  return { n: pe.choices.length, o };
}
// 장면의 선택지를 모두 눌러 본다 (판마다 새 판)
function every(seed, place, kind, data, prep = () => {}) {
  let n = 1;
  for (let i = 0; i < n; i++) {
    const g = woodsman(seed + i, place); prep(g);
    const r = show(g, kind, typeof data === 'function' ? data(g) : data, i);
    if (!r) { fail('scene did not show', kind, i); return; }
    n = r.n;
  }
}
const runAct = (g, id) => { const a = act(id); if (!a.available(g)) return null; const o = a.run(g, rngOf(g)); if (BAD.test(String(o))) fail('bad action text', id, o); return o; };

// 1) 행동은 숲이 있는 고장에서만, 어른만, 엘프 숲은 못 벤다
{
  const g = woodsman(6000, 'barka');
  if (act('fo_fell').available(g)) fail('fell where no wood');
  g.life.place = 'ern';
  if (!act('fo_fell').available(g)) fail('fell in ern not available');
  if (act('fo_permit').available(g)) fail('permit for common wood');
  if (act('fo_keeper').available(g)) fail('keeper of common wood');
  if (act('fo_sell').available(g)) fail('sell with nothing');
  const c = woodsman(6001); me(c).ageMonths = 12 * 12;
  if (act('fo_fell').available(c)) fail('child can fell');
  const e = woodsman(6002, 'silverleaf');
  if (act('fo_fell').available(e)) fail('fell elf forest');
}

// 2) 마을 숲: 떳떳하게 베고 쌓고 판다. 숲이 조금 준다
{
  const g = woodsman(6010, 'ern'), w = F(g).woods.ern, s0 = w.size;
  for (let i = 0; i < 4; i++) runAct(g, 'fo_fell');
  const st = F(g).me.stock;
  if (st.wood < 8) fail('wood stock', st.wood);
  if (!(w.size < s0)) fail('wood did not shrink');
  if (F(g).me.job !== 'cutter') fail('job cutter', F(g).me.job);
  const m0 = g.player.money; runAct(g, 'fo_sell');
  if (!(g.player.money > m0)) fail('sell gave no money');
  if (F(g).me.stock.wood) fail('stock left after sell');
}

// 3) 영주의 숲: 허가 없이 베면 들킬 수 있고, 벌목권을 사면 떳떳하다, 걸리면 한 해 허가를 못 받는다
{
  const g = woodsman(6020, 'harfen');
  if (!act('fo_permit').available(g)) fail('permit not available in harfen');
  const m0 = g.player.money; runAct(g, 'fo_permit');
  if (!(g.player.money < m0)) fail('permit not paid');
  if (act('fo_permit').available(g)) fail('permit twice');
  for (let i = 0; i < 6; i++) { L(g).queue = []; runAct(g, 'fo_fell'); if (L(g).queue.some((x) => x.kind === 'fo_caught')) fail('caught with permit'); }
  every(6030, 'harfen', 'fo_caught', { place: 'harfen' });
  const h = woodsman(6040, 'harfen'); show(h, 'fo_caught', { place: 'harfen' }, 0);
  if (!(F(h).me.barred.harfen > 0)) fail('not barred after fine');
  if (act('fo_permit').available(h)) fail('barred person can buy permit');
  const p0 = woodsman(6042, 'harfen'); p0.player.money = 2;
  if (act('fo_permit').available(p0)) fail('permit shown with no money');
  // 막힌 숲에서는 벌목권도 안 판다
  const b = woodsman(6041, 'harfen'); F(b).woods.harfen.ban = true;
  if (act('fo_permit').available(b)) fail('permit for banned wood');
}

// 4) 숯가마: 쌓고 다음 달에 연다. 지키는 쪽이 더 많이 나온다. 안 지키면 혼자 탄다
{
  every(6050, 'ern', 'fo_kiln', (g) => { F(g).me.kilns.push({ place: 'ern', at: g.date.year * 12 + g.date.month - 1, loads: 8, state: 'ready' }); return { place: 'ern', when: g.date.year * 12 + g.date.month - 1 }; });
  const g = woodsman(6060, 'ern'); F(g).me.stock.wood = 8;
  if (!act('fo_kiln').available(g)) fail('kiln not available');
  runAct(g, 'fo_kiln');
  if (F(g).me.kilns.length !== 1 || F(g).me.stock.wood !== 0) fail('kiln not built');
  if (act('fo_kiln').available(g)) fail('second kiln same place');
  month(g); month(g);
  for (let k = 0; k < 4 && g.pendingEvent; k++) { if (L(g).scene?.kind === 'fo_kiln') { resolveEvent(g, rngOf(g), 0); break; } resolveEvent(g, rngOf(g), 0); }
  if (F(g).me.kilns.length) fail('kiln never opened');
  if (!F(g).me.stock.coal) fail('no coal from watched kiln');
  // 떠나 있으면 혼자 탄다
  const a = woodsman(6061, 'ern'); F(a).me.kilns.push({ place: 'ern', at: a.date.year * 12 + a.date.month - 3, loads: 8, state: 'burn' }); a.life.place = 'harfen';
  month(a);
  if (F(a).me.kilns.length) fail('unattended kiln stays');
}

// 5) 숲지기: 품삯, 순찰 장면 셋의 선택지 모두, 석 달 비우면 자리를 잃는다
{
  const g = woodsman(6070, 'verden');
  if (!act('fo_keeper').available(g)) fail('keeper not available in verden');
  runAct(g, 'fo_keeper');
  if (F(g).me.keeper !== 'verden') fail('not keeper');
  if (!act('fo_patrol').available(g)) fail('patrol not available');
  if (act('fo_keeper').available(g)) fail('keeper twice');
  const m0 = g.player.money; F(g).me.keptAt = g.date.year * 12 + g.date.month; month(g);
  if (!(g.player.money > m0)) fail('no wage');
  const prep = (x) => { F(x).me.keeper = 'verden'; F(x).me.keptAt = x.date.year * 12 + x.date.month; };
  for (const kind of [0, 1, 2]) {
    every(6080 + kind * 10, 'verden', 'fo_poacher', { place: 'verden', who: kind }, prep);
    every(6085 + kind * 10, 'verden', 'fo_poacher', { place: 'verden', who: kind, heard: true }, prep);
  }
  every(6120, 'verden', 'fo_feller', { place: 'verden', band: null, cold: false }, prep);
  every(6130, 'verden', 'fo_feller', { place: 'verden', band: '검은 늑대단', cold: true }, prep);
  every(6140, 'verden', 'fo_fire', { place: 'verden' }, (x) => { prep(x); startFire(x, 'verden', makeRng({ s: 5 }), 12); F(x).woods.verden.fire.until += 3; });
  // 순찰 행동 자체도 글이 깨지지 않는다
  for (let i = 0; i < 20; i++) { const x = woodsman(6150 + i, 'verden'); prep(x); runAct(x, 'fo_patrol'); }
  const q = woodsman(6170, 'verden'); prep(q); F(q).me.keptAt -= 5; q.life.place = 'ern'; month(q);
  if (F(q).me.keeper) fail('keeper kept after neglect');
}

// 6) 오래된 숲의 금기: 처음 베러 들면 그 나무 앞에 선다, 선택지 모두
{
  const g = woodsman(6200, 'wolfwood'); runAct(g, 'fo_fell');
  if (!L(g).queue.some((x) => x.kind === 'fo_taboo')) fail('taboo scene not queued');
  every(6210, 'wolfwood', 'fo_taboo', { place: 'wolfwood' });
  every(6220, 'fr_wood', 'fo_taboo', { place: 'fr_wood', heard: true });
  const c = woodsman(6230, 'wolfwood'); show(c, 'fo_taboo', { place: 'wolfwood', heard: true }, 2);
  if (F(c).me.taboo.wolfwood !== 'cut') fail('taboo cut not recorded');
  if (!c.chronicle.some((x) => /늑대 어미 나무/.test(x.text))) fail('grove cut not in chronicle');
  const p = woodsman(6231, 'wolfwood'); F(p).me.taboo.wolfwood = 'paid'; runAct(p, 'fo_fell');
  if (L(p).queue.some((x) => x.kind === 'fo_taboo')) fail('taboo again after paid');
}

// 7) 심기: 봄에만, 숲이 조금 돌아온다
{
  const g = woodsman(6300, 'ern'); g.date.month = 4; F(g).woods.ern.size = 40;
  if (!act('fo_plant').available(g)) fail('plant not available in spring');
  runAct(g, 'fo_plant');
  if (act('fo_plant').available(g)) fail('plant twice a month');
  if (!(F(g).woods.ern.size > 40)) fail('plant did not grow wood');
  g.date.month = 8; if (act('fo_plant').available(g)) fail('plant in summer');
}

// 8) 세계: 플레이어 없이 숲이 줄고 자라고 타고, 막히고 풀린다. 숲마다 크기가 갈린다
{
  const g = woodsman(6400, 'barka');
  const w = F(g).woods.ern; w.size = 25; forestMonth(g, makeRng({ s: 1 }));
  if (!w.ban) fail('no ban when small');
  w.size = 50; forestMonth(g, makeRng({ s: 2 }));
  if (w.ban) fail('ban stays when regrown');
  const s0 = F(g).woods.verden.size; startFire(g, 'verden', makeRng({ s: 3 }), 20); forestMonth(g, makeRng({ s: 4 }));
  if (!(F(g).woods.verden.size < s0 - 5)) fail('fire did not burn');
  const x = woodsman(6410, 'barka');
  for (let i = 0; i < 12 * 30; i++) forestMonth(x, makeRng({ s: 100 + i }));
  const sizes = WOOD_IDS.map((k) => F(x).woods[k].size);
  if (Math.max(...sizes) - Math.min(...sizes) < 25) fail('woods all same size', sizes.map(Math.round));
  if (sizes.some((n) => !Number.isFinite(n) || n < 0 || n > 100)) fail('bad size', sizes);
  if (F(x).woods.silverleaf.size < 80) fail('elf forest shrank');
}

// 9) 화면 묶음과 한 줄, 저장 왕복
{
  const g = woodsman(6500, 'harfen'); runAct(g, 'fo_permit'); runAct(g, 'fo_fell'); F(g).me.kilns.push({ place: 'harfen', at: g.date.year * 12 + g.date.month, loads: 6, state: 'burn' });
  const info = forestInfo(g);
  for (const k of ['forests', 'mine', 'prices']) if (!(k in info)) fail('info key', k);
  for (const k of ['id', 'place', 'placeName', 'name', 'size', 'trend', 'owner', 'rule', 'fire', 'taboo']) if (!(k in info.forests[0])) fail('forest key', k);
  for (const k of ['job', 'licence', 'kilns', 'caught', 'stock', 'log']) if (!(k in info.mine)) fail('mine key', k);
  if (info.forests[0].place !== 'harfen') fail('here first');
  if (!info.mine.licence) fail('licence missing');
  JSON.stringify(info, (k, v) => { if (typeof v === 'string' && BAD.test(v)) fail('info text', k, v); return v; });
  let lines = 0;
  for (const pl of WOOD_IDS) {
    for (const st of [{}, { ban: true }, { size: 18 }, { fire: { at: 0, until: 99999, sev: 5 } }]) {
      const x = woodsman(6600, pl); Object.assign(F(x).woods[pl], st);
      for (const m of [1, 4, 7, 10]) { x.date.month = m; const l = forestLine(x); if (l) { lines++; if (BAD.test(l)) fail('line text', pl, l); } }
    }
  }
  if (lines < 20) fail('few lines', lines);
  const r = JSON.parse(JSON.stringify(g)); delete r.forest.me.stock.coal; delete r.forest.woods.ern;
  run('migrate', r);
  if (r.forest.me.stock.coal !== 0 || !r.forest.woods.ern) fail('migrate did not fill');
  month(r);
  const old = JSON.parse(JSON.stringify(g)); delete old.forest; run('migrate', old); month(old);
  if (!old.forest?.woods?.ern) fail('old save without forest');
}

// 10) 대 잇기: 숲지기 자리와 벌목권은 끊기고, 쌓아 둔 나무는 남는다
{
  const g = woodsman(6700, 'verden'); runAct(g, 'fo_keeper'); F(g).me.stock.timber = 5; F(g).me.permit.harfen = 99999;
  run('heir', g, rngOf(g), me(g));
  if (F(g).me.keeper || Object.keys(F(g).me.permit).length) fail('heir kept post/permit');
  if (F(g).me.stock.timber !== 5) fail('heir lost stock');
}

for (const k of ['fo_kiln', 'fo_poacher', 'fo_feller', 'fo_fire', 'fo_caught', 'fo_taboo']) if (!seen[k]) fail('never saw', k);
// 11) 그림: 숲 장면마다 52단계 판이 있고, 공성·부모 모시기는 낱말로라도 판을 고른다
{
  const T = { forest: FOREST28, siege: SIEGE28, filial: FILIAL28 };
  const ok = (art) => { const [p, v] = String(art).split(':'); return !!T[p]?.[v]; };
  for (const k of Object.keys(seen)) if (!ok(plate52(k))) fail('no plate', k, plate52(k));
  for (const [k, w] of [['sg_x', '성 안 배급 줄'], ['sg_y', '투석기를 세웠다'], ['siege_z', ''], ['filial_a', '멀리서 편지'], ['fl_b', '형제가 누가 모실지'], ['fi_c', '']]) if (!ok(plate52(k, w))) fail('no plate', k);
  if (plate52('bh_board') !== null) fail('plate52 took other prefix');
  const FI = ['fi_who', 'fi_nurse', 'fi_fog', 'fi_letter', 'fi_quarrel', 'fi_missed', 'fi_wish', 'fi_words', 'fi_share', 'fi_elf'];
  for (const k of FI) if (!ok(FL_ART[k])) fail('filial scene without plate', k);
  for (const k of ['filial_visit', 'filial_care', 'filial_send']) { if (!ok(FL_ART[k])) fail('filial action without plate', k); if (!ACTIONS.some((a) => a.id === k)) fail('no action', k); }
  for (const [k, art] of Object.entries(FL_ART)) if (!ok(art)) fail('bad FL_ART', k, art);
  const SG = ['sg_gate', 'sg_ration', 'sg_hunger', 'sg_council', 'sg_spy', 'sg_sick', 'sg_night', 'sg_countermine', 'sg_wall', 'sg_sneak', 'sg_camp', 'sg_work', 'sg_envoy', 'sg_assault', 'sg_campsick', 'sg_end'];
  for (const k of SG) if (!ok(SG_ART[k]) || plate52(k) !== SG_ART[k]) fail('siege scene without plate', k);
  for (const k of ['siege_camp', 'siege_work', 'siege_wall', 'siege_sneak', 'siege_leave']) { if (!ok(SG_ART[k])) fail('siege action without plate', k); if (!ACTIONS.some((a) => a.id === k)) fail('no action', k); }
}
console.log('장면', JSON.stringify(seen));
console.log(bad ? `foresttest: ${bad} problems` : `foresttest OK (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
process.exit(bad ? 1 : 0);
