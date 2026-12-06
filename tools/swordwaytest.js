import '../src/content.js';
// 61단계 도우미4 점검: 검과 모험가의 길. 마을 퇴역병·도시 도장(첫 배움에 문하, 스승 목록, 승급 한도, 높이 넘으면 덜 늚),
// 도시로 떠나기, 혼자 형 수련, 떠돌이 검객 모든 고르기, 길드 연락소(등록·첫 의뢰 모든 고르기·등급마다 의뢰·심사 붙고 떨어짐), swordwayInfo, 대 잇기.
// 운에 기대지 않게 행동·장면을 직접 부른다.
import { newGame, me, rngOf } from '../src/game.js';
import { L, SCENES, SCENE_STRICT } from '../src/adventure/core.js';
import { ACTIONS } from '../src/actions.js';
import { mastersHere, myMaster, rankOf, swordState } from '../src/duel/schools.js';
import { fac, FACTIONS } from '../src/factions.js';
import { PLACES } from '../src/places.js';
import { realmOf } from '../src/realms/index.js';
import { swordwayState, swordwayInfo, isCity } from '../src/swordway/index.js';
import { makeRng } from '../src/rng.js';
import { run } from '../src/hooks.js';

SCENE_STRICT.on = true;
const t0 = Date.now();
let bad = 0;
const fail = (...a) => { bad++; console.log('FAIL', ...a); };
const JOSA_BAD = /([가-힣])(이가|을를|은는|과와|으로로|의의)(?![가-힣])|undefined|NaN|\[object|\/[가-힣]/;
const checkText = (where, t) => { if (typeof t !== 'string' || !t.trim()) fail('empty', where); else if (JOSA_BAD.test(t)) fail('bad text', where, t.slice(0, 120)); };
const act = (id) => ACTIONS.find((a) => a.id === id);
function at(seed, place, age = 16) {
  const g = newGame({ name: '하린', sex: seed % 2 ? 'm' : 'f', familyId: 'farmer', mode: 'free', seed });
  me(g).ageMonths = age * 12;
  L(g).place = place; L(g).travel = null;
  g.player.money = 200; g.player.fatigue = 0;
  return g;
}
function every(g, kind, s, check) {
  const def = SCENES[kind];
  if (def.need && !def.need(g, s)) { fail('need false', kind); return []; }
  checkText(`${kind} title`, def.title(g, s)); checkText(`${kind} text`, def.text(g, s));
  const ch = def.choices(g, s);
  if (!ch.length || ch.length > 8) fail('choices', kind, ch.length);
  for (const c of ch) {
    checkText(`${kind} label`, c.label);
    const g2 = structuredClone(g);
    const out = def.resolve(g2, makeRng({ s: 3 }), { ...structuredClone(s), choices: ch }, c.key);
    checkText(`${kind}:${c.key}`, out);
    check?.(g2, c.key, out);
  }
  return ch;
}

// 1) 마을 퇴역병: 첫 배움에 문하가 되고, 스승 목록에 들고, 숙련까지만 인정한다
{
  const g = at(6101, 'ern', 12);
  if (!act('sword_veteran').available(g)) fail('veteran not in ern');
  if (act('sword_hall').available(g)) fail('hall in village');
  if (mastersHere(g).some((m) => m.way)) fail('vet listed before first lesson');
  const out = act('sword_veteran').run(g, rngOf(g));
  checkText('vet first', out);
  if (rankOf(g) !== 0 || !/문하/.test(out)) fail('vet enroll', rankOf(g), out.slice(0, 80));
  const m = myMaster(g);
  if (!m || m.way !== 'vet' || m.maxRank !== 1) fail('vet master', JSON.stringify(m));
  if (!act('sword_school_train').available(g)) fail('school train with vet');
  for (let i = 0; i < 6; i++) { checkText('vet', act('sword_veteran').run(g, rngOf(g))); g.player.fatigue = 0; }
  // 숙련 승급은 되고 상급은 안 된다
  g.player.skills.sword = 31; g.duelQueued = null;
  if (!act('sword_rank_test').available(g)) fail('vet rank1 test');
  swordState(g).rank = 1; g.player.skills.sword = 56;
  if (act('sword_rank_test').available(g)) fail('vet allows rank2');
  // 스승 높이를 넘으면 덜 는다
  g.player.skills.sword = 20; let a = g.player.skills.sword; act('sword_veteran').run(g, rngOf(g)); const low = g.player.skills.sword - a;
  g.player.skills.sword = 44; a = 44; act('sword_veteran').run(g, rngOf(g)); const high = g.player.skills.sword - a;
  if (!(high < low * 0.4)) fail('vet cap taper', low, high);
  // 혼자 형 수련 (열다섯부터)
  me(g).ageMonths = 16 * 12; g.player.fatigue = 0;
  if (!act('sword_drill').available(g)) fail('drill');
  checkText('drill', act('sword_drill').run(g, rngOf(g)));
  // 도시로 떠나기
  g.player.skills.sword = 41; L(g).job = { id: 'farmer', place: 'ern', months: 3, merit: 0 };
  if (!act('sword_hall_travel').available(g)) fail('seek hall');
  const t = act('sword_hall_travel').run(g, rngOf(g));
  checkText('seek hall', t);
  const to = L(g).travel?.to;
  if (!to || !isCity(to) || realmOf(to) !== realmOf('ern') || L(g).job) fail('seek hall travel', JSON.stringify(L(g).travel), L(g).job?.id);
}

// 2) 도시 도장: 하르펜, 상급까지 인정
{
  const g = at(6102, 'harfen', 15);
  if (!act('sword_hall').available(g) || act('sword_veteran').available(g)) fail('hall in harfen');
  checkText('hall first', act('sword_hall').run(g, rngOf(g)));
  const m = myMaster(g);
  if (rankOf(g) !== 0) fail('hall enroll');
  if (m?.way === 'hall') {
    swordState(g).rank = 1; g.player.skills.sword = 56; g.duelQueued = null;
    if (!act('sword_rank_test').available(g)) fail('hall rank2 test');
    swordState(g).rank = 2; g.player.skills.sword = 81; g.player.stats.wil = 80;
    if (act('sword_rank_test').available(g) && myMaster(g)?.way === 'hall') fail('hall allows rank3');
  }
  // 돈이 없으면 배우지 못한다
  const gp = at(6103, 'harfen', 15); gp.player.money = 0; gp.player.familyMoney = 0; L(gp).home = 'inn';
  const s0 = gp.player.skills.sword; checkText('hall poor', act('sword_hall').run(gp, rngOf(gp)));
  if (gp.player.skills.sword !== s0) fail('hall without money');
  // 다른 나라 도시: 받아 주는 유파로
  for (const pl of ['eisen', 'silverleaf', 'hammer', 'saltmare']) {
    const h = at(6104, pl, 16);
    const id = isCity(pl) ? 'sword_hall' : 'sword_veteran';
    if (!act(id).available(h)) { fail('teacher abroad', pl); continue; }
    checkText(`teacher ${pl}`, act(id).run(h, rngOf(h)));
    if (rankOf(h) !== 0 || !myMaster(h)) fail('enroll abroad', pl);
  }
}

// 3) 떠돌이 검객
{
  const g = at(6105, 'ern', 20); g.player.skills.sword = 30;
  for (let v = 0; v < 4; v++) every(g, 'sw_wander', { kind: 'sw_wander', v }, (g2, key) => { if (key === 'learn' && g2.player.skills.sword <= 30) fail('wander learn'); if (key === 'spar' && !g2.duelQueued) fail('wander spar duel'); });
}

// 4) 길드 연락소: 등록·첫 의뢰·등급마다 의뢰·심사
{
  const g = at(6106, 'ern', 16);
  if (!act('guild_post').available(g)) fail('guild post in ern');
  if (act('guild_post').available(at(6107, 'harfen', 16))) fail('guild post where seat');
  checkText('guild post', act('guild_post').run(g, rngOf(g)));
  if (!fac(g, 'guild')?.member) fail('not member');
  const first = act('guild_errand').run(g, rngOf(g));
  checkText('errand first', first);
  if (!L(g).queue.some((x) => x.kind === 'gd_first')) fail('gd_first not queued');
  every(g, 'gd_first', { kind: 'gd_first' }, (g2) => { if (fac(g2, 'guild').merit < 4) fail('first merit'); });
  swordwayState(g).gd.first = true; L(g).queue.length = 0;
  for (let r = 0; r < 7; r++) {
    fac(g, 'guild').rank = r;
    for (const sw of [5, 95]) { g.player.skills.sword = sw; g.player.fatigue = 0; checkText(`errand r${r} sw${sw}`, act('guild_errand').run(g, makeRng({ s: r * 7 + sw }))); }
  }
  // 심사: 실력 모자라면 떨어지고, 넉 달 뒤 다시
  const f = fac(g, 'guild'); f.rank = 1; f.merit = FACTIONS.guild.merit[2]; g.player.injuries = [];
  g.player.skills.sword = 0; g.player.stats.str = 5; g.player.stats.agi = 5;
  swordwayState(g).gd.reviewAt = -99;
  if (!act('guild_review').available(g)) fail('review available');
  checkText('review fail', act('guild_review').run(g, rngOf(g)));
  if (f.rank !== 1) fail('review passed weak');
  if (act('guild_review').available(g)) fail('review again same month');
  swordwayState(g).gd.reviewAt = -99; g.player.skills.sword = 60; g.player.stats.str = 50; g.player.stats.agi = 50;
  const ok = act('guild_review').run(g, rngOf(g));
  checkText('review ok', ok);
  if (f.rank !== 2) fail('review not promoted', f.rank, ok);
  if (!act('guild_drill').available(g)) fail('guild drill');
  checkText('guild drill', act('guild_drill').run(g, rngOf(g)));
}

// 5) 화면 묶음, 대 잇기
{
  const g = at(6108, 'ern', 18);
  act('sword_veteran').run(g, rngOf(g)); act('guild_post').run(g, rngOf(g));
  const info = swordwayInfo(g);
  if (!info.teacher || info.teacher.kind !== 'vet' || !info.school || !info.guild?.rank || !info.guild.next || !info.guild.post) fail('swordwayInfo', JSON.stringify(info));
  for (const x of [info.teacher?.name, info.teacher?.who, info.school]) checkText('info', x);
  run('heir', g, rngOf(g), null);
  if (swordwayState(g).n.vet !== 0 || swordwayState(g).gd.first) fail('heir reset');
  if (mastersHere(g).some((m) => m.way)) fail('heir keeps vet as master');
}
void PLACES;

console.log(bad ? `swordwaytest: ${bad} problems` : `swordwaytest OK (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
process.exit(bad ? 1 : 0);
