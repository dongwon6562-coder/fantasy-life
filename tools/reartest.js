import '../src/content.js';
// 57단계 도우미4 점검: 자식 키우기(부모 쪽). 아이 가르치기·도제와 학원·혼처·늙어 일 넘기기·대를 이으면 가르친 것이 첫 기술로.
import { newGame, endMonth, me, rngOf } from '../src/game.js';
import { L, SCENES, SCENE_STRICT } from '../src/adventure/core.js';
import { resolveEvent } from '../src/events.js';
import { WORK, takeJob, jobRank } from '../src/jobs.js';
import { makePerson, byId } from '../src/npc.js';
import { becomeHeir } from '../src/heir.js';
import { rearState, rearInfo } from '../src/rear/index.js';
import { kinState } from '../src/kin/index.js';
import { makeRng } from '../src/rng.js';

SCENE_STRICT.on = true;
const t0 = Date.now();
let bad = 0;
const fail = (...a) => { bad++; console.log('FAIL', ...a); };
const JOSA_BAD = /([가-힣])(이가|을를|은는|과와|으로로|에게에게)\b|undefined|NaN|\[object/;
const checkText = (where, t) => { if (typeof t !== 'string' || !t.trim()) fail('empty', where); else if (JOSA_BAD.test(t)) fail('bad text', where, t.slice(0, 90)); };
// 서른다섯 어른과 그 집에 사는 아이 하나
function family(seed, kidAge, { place = 'harfen', sex = 'm' } = {}) {
  const g = newGame({ name: '하린', sex: seed % 2 ? 'm' : 'f', familyId: 'farmer', mode: 'once', seed });
  me(g).ageMonths = 35 * 12;
  L(g).place = place; L(g).home = 'own';
  const rng = makeRng({ s: seed });
  const k = makePerson(rng, { sex, ageMonths: kidAge * 12 + 2, lastName: g.player.lastName, fatherId: me(g).id });
  k.place = place; k.known = true;
  g.people.push(k); me(g).childIds.push(k.id); g.player.familyIds.push(k.id);
  return { g, k };
}
// 죽음 장면 없이 바로 잇기 (heir.js가 남기는 앞 사람 기록을 흉내)
const inherit = (g, k, seed) => { L(g).ancestors.push({ name: g.player.name, lastName: g.player.lastName, id: me(g).id, age: 50, cause: '병', summary: '' }); return becomeHeir(g, makeRng({ s: seed }), k); };
const sceneRun = (g, kind, s, key, seed = 1) => {
  const def = SCENES[kind];
  checkText(`${kind} title`, def.title(g, s)); checkText(`${kind} text`, def.text(g, s));
  const ch = def.choices(g, s); s.choices = ch;
  if (!ch.length || ch.length > 8) fail('choices count', kind, ch.length);
  for (const c of ch) checkText(`${kind} label`, c.label);
  const out = def.resolve(g, makeRng({ s: seed }), s, key ?? ch[0].key);
  checkText(`${kind} resolve ${key}`, out);
  return { ch, out };
};

// 1) 아이 가르치기: 고르기, 내 솜씨만큼 쌓이고 넘지 않는다
{
  const { g, k } = family(5701, 9);
  g.player.skills.sword = 60; g.player.skills.cooking = 40;
  takeJob(g, 'cook');
  const act = (await import('../src/actions.js')).ACTIONS.find((a) => a.id === 'rear_teach');
  if (!act?.available(g)) fail('rear_teach not available');
  const msg = act.run(g, rngOf(g)); checkText('rear_teach run', msg);
  const s = { kind: 'rear_teach', id: k.id };
  const { ch } = sceneRun(g, 'rear_teach', s, 'sk:sword');
  for (const want of ['job', 'sk:sword', 'sk:letters', 'play']) if (!ch.some((c) => c.key === want)) fail('teach lacks', want);
  for (let i = 0; i < 60; i++) sceneRun(g, 'rear_teach', { kind: 'rear_teach', id: k.id }, 'sk:sword', i);
  const v = rearState(g).kids[k.id].t.sword;
  if (!(v > 30 && v <= 60 * 0.85 + 8 + 0.01)) fail('taught sword', v);
  for (let i = 0; i < 6; i++) sceneRun(g, 'rear_teach', { kind: 'rear_teach', id: k.id }, 'job', i);
  if (!(rearState(g).kids[k.id].t.cooking > 5) || !(rearState(g).kids[k.id].job?.n > 3)) fail('taught job', JSON.stringify(rearState(g).kids[k.id]));
  sceneRun(g, 'rear_teach', { kind: 'rear_teach', id: k.id }, 'play');
  const info = rearInfo(g);
  if (info.kids[0]?.taught[0]?.skill !== 'sword') fail('rearInfo', JSON.stringify(info.kids[0]));
  console.log(`가르치기: 검 ${v.toFixed(1)}, 요리 ${rearState(g).kids[k.id].t.cooking.toFixed(1)}`);

  // 6) 대를 이으면: 가르친 것이 첫 기술이 된다
  k.ageMonths = 17 * 12;
  inherit(g, k, 9);
  if (!(g.player.skills.sword >= v * 0.85 - 0.01)) fail('heir sword', g.player.skills.sword, v);
  if (!(rearState(g).lastHeir?.skills?.sword > 0)) fail('lastHeir');
  if (Object.keys(rearState(g).kids).length) fail('rear kids not reset');
  console.log(`이은 아이 첫 검술 ${Math.round(g.player.skills.sword)} (가르친 것 ${Math.round(v)})`);
}

// 2) 도제와 학원: 열둘에 스스로 묻고, 맡기면 몇 해 뒤 그 일을 잡는다
{
  const { g, k } = family(5702, 12);
  g.player.money = 200;
  let asked = false;
  for (let m = 0; m < 14 && !asked; m++) {
    endMonth(g, [{ id: 'rest' }]);
    let n = 0; while (g.pendingEvent && n++ < 8) { const kind = L(g).scene?.kind; if (kind === 'rear_appr') asked = true; resolveEvent(g, rngOf(g), kind === 'rear_appr' ? 0 : g.pendingEvent.choices.length - 1); }
  }
  if (!asked) fail('rear_appr never asked');
  const rr = rearState(g).kids[k.id];
  if (asked && !rr?.appr) fail('appr not set', JSON.stringify(rr));
  const aid = rr?.appr?.id;
  // 59단계: 흐름이 바뀌어 마지막 고르기가 '의절'인 장면이 걸려 아이가 자식 명단에서 빠지던 것. 의절·내쫓기는 고르지 않는다
  const safeLast = (ch) => { let i = ch.length - 1; while (i > 0 && /의절|내쫓|끊는다|돌아오지 말/.test(String(ch[i]?.label ?? ch[i]))) i--; return i; };
  // 62단계: 네 해 사이 아이가 병으로 죽은 판이 나왔다. 도제살이를 마치는 것만 보려고 앓지 않게 붙잡아 둔다
  for (let m = 0; m < 50 && rr?.appr; m++) { k.alive = true; k.health = 100; k.sick = null; endMonth(g, [{ id: 'rest' }]); let n = 0; while (g.pendingEvent && n++ < 8) resolveEvent(g, rngOf(g), safeLast(g.pendingEvent.choices)); }
  if (rr?.appr) fail('appr never finished');
  if (aid && k.alive && k.job !== WORK[aid].npcJob) fail('appr job', k.job, aid);
  console.log(`도제: ${WORK[aid]?.name ?? '없음'} → ${k.job}, 기술 ${Math.round(k.skill)}`);
  // 학원과 돈 모자람, 모든 고르기 글
  const f2 = family(5703, 13);
  f2.g.player.money = 5; f2.g.player.familyMoney = 0;
  const s2 = { kind: 'rear_appr', id: f2.k.id };
  const ch2 = SCENES.rear_appr.choices(f2.g, s2); s2.choices = ch2;
  for (const c of ch2) { const g3 = structuredClone(f2.g); const out = SCENES.rear_appr.resolve(g3, makeRng({ s: 2 }), { ...s2 }, c.key); checkText(`appr poor ${c.key}`, out); if (rearState(g3).kids[f2.k.id]?.appr || rearState(g3).kids[f2.k.id]?.school) fail('poor appr went through', c.key); }
  f2.g.player.money = 300;
  const g4 = structuredClone(f2.g);
  sceneRun(g4, 'rear_appr', { kind: 'rear_appr', id: f2.k.id }, 'school');
  if (!rearState(g4).kids[f2.k.id]?.school) fail('school not set');
}

// 3) 혼처: 이웃·넉넉한 집·마음에 둔 사람·자식 뜻·아직
{
  const { g, k } = family(5704, 20);
  me(g).ageMonths = 46 * 12;
  let s = null;
  for (let m = 0; m < 30 && !s; m++) {
    endMonth(g, [{ id: 'rest' }]);
    let n = 0; while (g.pendingEvent && n++ < 8) { if (L(g).scene?.kind === 'rear_match') { s = { ...L(g).scene }; break; } resolveEvent(g, rngOf(g), g.pendingEvent.choices.length - 1); }
  }
  if (!s) { fail('rear_match never asked'); }
  else {
    const ch = SCENES.rear_match.choices(g, s); s.choices = ch;
    checkText('match text', SCENES.rear_match.text(g, s));
    for (const c of ch) {
      checkText('match label', c.label);
      const g2 = structuredClone(g); const out = SCENES.rear_match.resolve(g2, makeRng({ s: 4 }), structuredClone(s), c.key);
      checkText(`match ${c.key}`, out);
      const kid = byId(g2, k.id);
      if (['near', 'rich', 'love'].includes(c.key) && !kid.spouseId) fail('match no spouse', c.key);
      if (c.key === 'later' && kid.spouseId) fail('match later married');
      if (kid.spouseId && byId(g2, kid.spouseId)?.lastName !== kid.lastName) fail('spouse lastName');
    }
    console.log(`혼처: 고르기 ${ch.map((c) => c.key).join(',')}`);
  }
}

// 4) 늙어 일을 넘기기: 물려주면 자식이 그 일을 잡고, 대를 이으면 단계가 이어진다
{
  const { g, k } = family(5705, 22, { place: 'ern' });
  me(g).ageMonths = 58 * 12;
  takeJob(g, 'hunter'); L(g).job.months = 100; L(g).job.merit = 40; g.player.skills.hunting = 70;
  const s = { kind: 'elder_retire', ask: true };
  const ch = SCENES.elder_retire.choices(g, s); s.choices = ch;
  const kk = ch.find((c) => c.key === `kid:${k.id}`);
  if (!kk) fail('elder_retire lacks kid', JSON.stringify(ch));
  else {
    const out = SCENES.elder_retire.resolve(g, makeRng({ s: 5 }), s, kk.key);
    checkText('handover', out);
    if (rearState(g).handed?.kid !== k.id || k.job !== WORK.hunter.npcJob) fail('handover', JSON.stringify(rearState(g).handed), k.job);
    for (let m = 0; m < 12; m++) g.date.month < 12 ? g.date.month++ : (g.date.month = 1, g.date.year++);
    inherit(g, k, 6);
    if (L(g).job?.id !== 'hunter' || !(L(g).job.months >= 60) || jobRank(g) < 1) fail('heir job continues', JSON.stringify(L(g).job));
    console.log(`넘겨받은 일: ${L(g).job?.id} ${L(g).job?.months}달, 단계 ${jobRank(g)}`);
  }
}

// 5) 넘기지 않았어도 앞 사람의 일을 배웠으면: 집안 일로 묻고 단계가 이어진다
{
  const { g, k } = family(5706, 13, { place: 'harfen' });
  takeJob(g, 'smith'); L(g).job.months = 90;
  for (let i = 0; i < 10; i++) sceneRun(g, 'rear_teach', { kind: 'rear_teach', id: k.id }, 'job', i);
  run(g);
  k.ageMonths = 16 * 12;
  inherit(g, k, 7);
  const past = L(g).jobPast?.smith;
  if (!(past?.months >= 20)) fail('lineJob jobPast', JSON.stringify(L(g).jobPast));
  if (g.career?.famJob !== 'smith') fail('career famJob', g.career?.famJob);
  if (!((g.player.skills.smithing ?? 0) > 5)) fail('heir smithing', g.player.skills.smithing);
  console.log(`배운 집안 일: 대장간 ${past?.months}달부터, 대장일 ${Math.round(g.player.skills.smithing)}`);
}
// 달 끝 훅이 적는 것과 같게: 지금 내 일
function run(g) { const j = L(g).job; rearState(g).lineJob = j ? { id: j.id, months: j.months, merit: j.merit } : null; }

// 7) 가르친 적 없는 아이는 그대로 (kin 쪽 결과를 건드리지 않는다)
{
  const { g, k } = family(5707, 16);
  const before = { ...g.player.skills };
  void before; void kinState;
  inherit(g, k, 8);
  if (rearState(g).lastHeir?.skills && Object.keys(rearState(g).lastHeir.skills).length) fail('untaught heir got rear skills');
}

console.log(bad ? `reartest: ${bad} problems` : `reartest OK (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
process.exit(bad ? 1 : 0);
