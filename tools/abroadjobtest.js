import '../src/content.js';
// 60단계 도우미4 점검: 그 나라 일자리. 나라마다 고유한 일이 그 고장 일자리에 뜨는지, 이방인이 일을 얻는 길(견습·소개장·말 익히기) 모든 고르기,
// 말·소개장 조건, 일하며 말이 느는지, 그 일터에서만 있는 일 모든 갈래, 일 없이 살면 자리 소개가 오는지, abroadJobInfo, 대 잇기. 운에 기대지 않게 장면을 직접 부른다.
import { newGame, endMonth, me, rngOf } from '../src/game.js';
import { L, SCENES, SCENE_STRICT } from '../src/adventure/core.js';
import { resolveEvent } from '../src/events.js';
import { ACTIONS } from '../src/actions.js';
import { WORK, jobsAt } from '../src/jobs.js';
import { abroadJobState, abroadJobInfo, abroadJobs } from '../src/abroadjob/index.js';
import { envoyState, tongueLvl } from '../src/envoy/index.js';
import { makeRng } from '../src/rng.js';
import { run } from '../src/hooks.js';
import { realmState, realmOf } from '../src/realms/index.js';

SCENE_STRICT.on = true;
const t0 = Date.now();
let bad = 0;
const fail = (...a) => { bad++; console.log('FAIL', ...a); };
const JOSA_BAD = /([가-힣])(이가|을를|은는|과와|으로로|의의)(?![가-힣])|undefined|NaN|\[object|\/[가-힣]|말를|말가 /;
const checkText = (where, t) => { if (typeof t !== 'string' || !t.trim()) fail('empty', where); else if (JOSA_BAD.test(t)) fail('bad text', where, t.slice(0, 120)); };
function adultAt(seed, place) {
  const g = newGame({ name: '하린', sex: seed % 2 ? 'm' : 'f', familyId: 'farmer', mode: 'free', seed });
  me(g).ageMonths = 25 * 12;
  L(g).place = place; L(g).home = 'inn'; L(g).job = null;
  realmState(g).cur = realmOf(place); // 국경 넘는 장면이 다시 뜨지 않게 (이미 그 나라에 들어와 산다)
  g.player.money = 100;
  return g;
}
function every(g, kind, s, check) {
  const def = SCENES[kind];
  if (def.need && !def.need(g, s)) { fail('need false', kind, JSON.stringify(s)); return; }
  checkText(`${kind} title`, def.title(g, s)); checkText(`${kind} text`, def.text(g, s));
  const ch = def.choices(g, s);
  if (!ch.length || ch.length > 8) fail('choices', kind, ch.length);
  for (const c of ch) {
    checkText(`${kind} label`, c.label);
    const g2 = structuredClone(g);
    const out = def.resolve(g2, makeRng({ s: 7 }), { ...structuredClone(s), choices: ch }, c.key);
    checkText(`${kind}:${c.key}`, out);
    check?.(g2, c.key, out);
  }
  return ch;
}

// 1) 나라마다 고유한 일이 그 고장 일자리에 있다
for (const [pl, realm] of [['silverleaf', 'elf'], ['hammer', 'dwarf'], ['solaris', 'holy'], ['eisen', 'valhart'], ['barka', 'free'], ['saltmare', 'sea'], ['fur', 'beast'], ['serenia', 'serenia']]) {
  const g = adultAt(6001, pl);
  const ids = abroadJobs(realm);
  if (ids.length < 1 || (realm !== 'serenia' && ids.length < 2)) fail('realm jobs', realm, ids);
  const here = jobsAt(g, pl).map((d) => d.id);
  for (const id of ids) if (!here.includes(id)) fail('job not at place', pl, id);
  if (!ids.some((id) => WORK[id].open && !WORK[id].req)) fail('no open job', realm);
}

// 2) 이방인이 일을 얻는 길: 은잎 마을, 엘프 말을 모르는 레오니아 사람
{
  const g = adultAt(6002, 'silverleaf');
  if (tongueLvl(g, 'elf') !== 0) fail('tongue start', tongueLvl(g, 'elf'));
  if (!WORK.elf_bowyer.req(g)) fail('bowyer should be gated');
  const ch = every(g, 'fw_offer', { kind: 'fw_offer' }, (g2, key) => {
    if (key === 'no') { if (L(g2).job) fail('no took job'); return; }
    if (!L(g2).job) fail('no job after', key);
    if (key.startsWith('letter') && (!abroadJobState(g2).letter.elf || L(g2).job?.id !== 'elf_bowyer')) fail('letter', L(g2).job?.id);
    if (key.startsWith('tongue') && tongueLvl(g2, 'elf') < 8) fail('tongue learn', tongueLvl(g2, 'elf'));
  });
  const keys = ch.map((c) => c.key.split(':')[0]);
  for (const k of ['take', 'letter', 'tongue', 'no']) if (!keys.includes(k)) fail('offer missing', k, keys);
  // 돈이 모자라면 소개장을 받지 못한다
  const gp = structuredClone(g); gp.player.money = 0; gp.player.familyMoney = 0;
  const out = SCENES.fw_offer.resolve(gp, makeRng({ s: 1 }), { kind: 'fw_offer' }, 'letter:elf_bowyer');
  checkText('letter poor', out);
  if (L(gp).job || abroadJobState(gp).letter.elf) fail('letter without money');
  // 말을 인사말만큼 익히면 소개장 없이 들어간다
  envoyState(g).tongues.elvish = 12;
  if (WORK.elf_bowyer.req(g)) fail('tongue 12 still gated', WORK.elf_bowyer.req(g));
  const ch2 = SCENES.fw_offer.choices(g, {});
  if (!ch2.some((c) => c.key === 'take:elf_bowyer') || ch2.some((c) => c.key.startsWith('letter'))) fail('offer after tongue', JSON.stringify(ch2));
  // 성도는 말이 같아 소개장이나 솜씨로 연다
  const h = adultAt(6003, 'solaris');
  const hc = every(h, 'fw_offer', { kind: 'fw_offer' });
  if (hc.some((c) => c.key.startsWith('tongue'))) fail('holy offers tongue path');
}

// 3) 일하기: 말이 서툴면 덜 받고, 일하며 말이 는다
{
  const g = adultAt(6004, 'hammer');
  SCENES.fw_offer.resolve(g, makeRng({ s: 2 }), { kind: 'fw_offer' }, 'take:shaft_shorer');
  if (L(g).job?.id !== 'shaft_shorer') fail('take shorer');
  const work = ACTIONS.find((a) => a.id === 'work');
  const before = tongueLvl(g, 'dwarf');
  let money = g.player.money;
  for (let i = 0; i < 8; i++) { const t = work.run(g, rngOf(g)); checkText('work', t); g.player.fatigue = 0; }
  if (tongueLvl(g, 'dwarf') <= before) fail('work tongue', before, tongueLvl(g, 'dwarf'));
  if (g.player.money <= money) fail('work wage');
  const t = work.run(g, rngOf(g));
  if (!/말|낱말|손짓/.test(t)) fail('stranger tail', t);
  // 말이 늘면 꼬리가 사라진다
  envoyState(g).tongues.dwarvish = 60; money = g.player.money;
  const t2 = work.run(g, rngOf(g));
  checkText('work fluent', t2);
  if (/깎였다|손짓/.test(t2)) fail('fluent still stranger', t2);
}

// 4) 그 일터에서만 있는 일: 모든 일·갈래·고르기
{
  let n = 0;
  for (const id of Object.keys(WORK).filter((k) => WORK[k].abroad)) {
    const pl = WORK[id].places[0];
    for (let v = 0; v < 3; v++) {
      const g = adultAt(6005, pl);
      L(g).job = { id, place: pl, months: 0, merit: 0 };
      const s = { kind: 'fw_shift', job: id, v };
      if (!SCENES.fw_shift.need(g, s)) { if (v === 0) fail('no shift for', id); break; }
      every(g, 'fw_shift', s, (g2) => { if ((L(g2).job?.merit ?? 0) < 1) fail('shift merit', id); });
      n++;
    }
  }
  console.log(`일터 장면 갈래 ${n}개`);
}

// 5) 일 없이 그 나라에 살면 몇 달 안에 자리 소개가 온다 (주사위는 ownRng라 씨앗마다 같다)
{
  for (const pl of ['silverleaf', 'solaris', 'hammer']) {
    const g = adultAt(6006, pl);
    let got = 0;
    for (let m = 0; m < 12 && !got; m++) {
      endMonth(g, [{ id: 'rest' }, { id: 'rest' }]);
      let k = 0;
      while (g.pendingEvent && k++ < 8) {
        if (L(g).scene?.kind === 'fw_offer') { got++; const ch = g.pendingEvent.choices; resolveEvent(g, rngOf(g), 0); if (!ch.length) fail('empty offer'); break; }
        resolveEvent(g, rngOf(g), g.pendingEvent.choices.length - 1);
      }
      L(g).place = pl; L(g).travel = null;
    }
    if (!got) fail('offer never came', pl);
    else if (!L(g).job) fail('first choice took no job', pl);
  }
}

// 6) 화면 묶음, 대 잇기
{
  const g = adultAt(6007, 'silverleaf');
  abroadJobState(g).letter.elf = true;
  const info = abroadJobInfo(g);
  if (info.realm !== 'elf' || !info.tongue || !info.letter || !info.foreigner || info.jobs.length < 2) fail('abroadJobInfo', JSON.stringify(info));
  for (const j of info.jobs) checkText('info job', j.name);
  run('heir', g, rngOf(g), null);
  if (abroadJobState(g).letter.elf) fail('heir keeps letter');
}

console.log(bad ? `abroadjobtest: ${bad} problems` : `abroadjobtest OK (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
process.exit(bad ? 1 : 0);
