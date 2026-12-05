import '../src/content.js';
// 58단계 도우미4 점검: 사람을 부리는 삶. 품꾼이 이름 있는 이웃으로 붙는지, 고르기·내보내기, 부린 사람의 사정 장면 모든 고르기,
// 독립한 품꾼이 맞수로, 큰손의 부름과 맞수 장면, 옛 일꾼이 찾아옴, 대 잇기, hireInfo. 운에 기대지 않게 장면을 직접 부른다.
import { newGame, endMonth, me, rngOf } from '../src/game.js';
import { L, SCENES, SCENE_STRICT } from '../src/adventure/core.js';
import { resolveEvent } from '../src/events.js';
import { ACTIONS } from '../src/actions.js';
import { byId } from '../src/npc.js';
import { newFarm, farmState } from '../src/farm/index.js';
import { hireState, hireInfo, crewPeople } from '../src/hire/index.js';
import { makeRng } from '../src/rng.js';
import { run } from '../src/hooks.js';

SCENE_STRICT.on = true;
const t0 = Date.now();
let bad = 0;
const fail = (...a) => { bad++; console.log('FAIL', ...a); };
const JOSA_BAD = /([가-힣])(이가|을를|은는|과와|으로로|의의)(?![가-힣])|undefined|NaN|\[object|\/[가-힣]/;
const checkText = (where, t) => { if (typeof t !== 'string' || !t.trim()) fail('empty', where); else if (JOSA_BAD.test(t)) fail('bad text', where, t.slice(0, 100)); };
function withFarm(seed) {
  const g = newGame({ name: '하린', sex: seed % 2 ? 'm' : 'f', familyId: 'farmer', mode: 'once', seed });
  me(g).ageMonths = 30 * 12;
  L(g).place = 'ern'; L(g).home = 'own';
  farmState(g).farm = newFarm(g, makeRng({ s: seed }));
  g.player.money = 300;
  return g;
}
const tick = (g) => run('afterMonth', g, rngOf(g));
// 장면 하나를 모든 고르기로 돌려 본다 (고르기마다 복사본에서)
function every(g, kind, s, check) {
  const def = SCENES[kind];
  if (def.need && !def.need(g, s)) { fail('need false', kind, JSON.stringify(s)); return; }
  checkText(`${kind} title`, def.title(g, s)); checkText(`${kind} text ${s.ev ?? ''}`, def.text(g, s));
  const ch = def.choices(g, s);
  if (!ch.length || ch.length > 8) fail('choices', kind, ch.length);
  for (const c of ch) {
    checkText(`${kind} label`, c.label);
    for (let k = 0; k < 3; k++) {
      const g2 = structuredClone(g);
      const out = def.resolve(g2, makeRng({ s: 11 + k }), { ...structuredClone(s), choices: ch }, c.key);
      checkText(`${kind} ${s.ev ?? ''}:${c.key}`, out);
      check?.(g2, c.key, out);
    }
  }
}

// 1) 숫자만 늘어도 사람이 붙는다: 농장 장면으로 품꾼 둘
{
  const g = withFarm(5801);
  const f = farmState(g).farm;
  const def = SCENES.farm_manage;
  const s = { kind: 'farm_manage' }; s.choices = def.choices(g, s);
  const out = def.resolve(g, makeRng({ s: 1 }), s, 'hire');
  checkText('farm hire', out);
  if (!/이름은/.test(out)) fail('hire text has no name', out);
  def.resolve(g, makeRng({ s: 2 }), s, 'hire');
  const crew = crewPeople(g);
  if (f.hands !== 2 || crew.length !== 2) fail('hands/crew', f.hands, crew.length);
  for (const { p } of crew) if (!p.known || p.employer !== g.player.id || !p.history.some((h) => /품꾼/.test(h.text))) fail('crew person', p.name, p.known, p.employer);
  const fired = def.resolve(g, makeRng({ s: 3 }), s, 'fire');
  checkText('farm fire', fired);
  if (f.hands !== 1 || crewPeople(g).length !== 1 || hireState(g).former.length !== 1) fail('fire', f.hands, crewPeople(g).length);
  // 숫자가 사건으로 줄면 사람도 떠난다
  f.hands = 0; tick(g);
  if (crewPeople(g).length !== 0) fail('sync down');
  f.hands = 3; tick(g);
  if (crewPeople(g).length !== 3) fail('sync up', crewPeople(g).length);
  console.log(`품꾼: ${crewPeople(g).map(({ p, c }) => `${p.name}(${c.trait})`).join(', ')}`);
}

// 2) 일손 고르기: 마을 사람 셋 가운데
{
  const g = withFarm(5802);
  const act = ACTIONS.find((a) => a.id === 'hire_pick');
  if (!act.available(g)) fail('hire_pick not available');
  checkText('hire_pick run', act.run(g, rngOf(g)));
  const s = L(g).queue.find((x) => x.kind === 'hi_pick');
  if (!s || !s.cands?.length) fail('no cands', JSON.stringify(s));
  else {
    every(g, 'hi_pick', s, (g2, key) => { if (key !== 'none' && crewPeople(g2).length !== 1) fail('pick crew', key, crewPeople(g2).length); });
    console.log(`고르기 후보: ${s.cands.map((x) => byId(g, x.id).name).join(', ')}`);
  }
}

// 3) 부린 사람의 사정: 여섯 가지 모두, 모든 고르기
{
  const g = withFarm(5803);
  const f = farmState(g).farm;
  f.hands = 2; tick(g);
  const [a, b] = crewPeople(g);
  a.c.since -= 40; b.c.since -= 40; a.c.loyal = 60;
  for (const ev of ['lazy', 'thief', 'rise', 'wed', 'hurt', 'good']) {
    const s = { kind: 'hi_hand', ev, pid: a.p.id };
    if (ev === 'wed') s.spouse = b.p.id;
    every(g, 'hi_hand', s, (g2, key) => {
      if (ev === 'rise' && key === 'bless' && !hireState(g2).rivals.includes(a.p.id)) fail('rise no rival');
      if (ev === 'thief' && key === 'guard' && crewPeople(g2).some(({ p }) => p.id === a.p.id)) fail('thief kept');
      const ff = farmState(g2).farm; if (ff.hands !== crewPeople(g2).length) fail('hands mismatch after', ev, key, ff.hands, crewPeople(g2).length);
    });
  }
  // 달이 흐르면 스스로 일어난다
  const g3 = withFarm(5804); farmState(g3).farm.hands = 3; tick(g3);
  for (const { c } of crewPeople(g3)) { c.since -= 50; c.trait = 'lazy'; }
  let seen = 0;
  for (let m = 0; m < 40 && !seen; m++) { endMonth(g3, [{ id: 'rest' }]); let k = 0; while (g3.pendingEvent && k++ < 8) { if (/^hi_/.test(L(g3).scene?.kind ?? '')) seen++; resolveEvent(g3, rngOf(g3), 0); } }
  if (!seen) fail('hi_ scenes never fired in 40 months');
}

// 4) 큰손: 부름과 맞수
{
  const g = withFarm(5805);
  L(g).job = null;
  // 큰손의 부름은 내 일터가 없을 때만
  const gp = structuredClone(g); farmState(gp).farm = null;
  every(gp, 'hi_patron', { kind: 'hi_patron' }, (g2, key) => { if (key === 'yes' && !L(g2).job?.boss) fail('patron job'); });
  if (SCENES.hi_patron.need(g, { kind: 'hi_patron' })) fail('patron with farm');
  hireState(g).bigId = hireState(gp).bigId;
  const big = hireInfo(gp).big;
  if (!big) fail('no big neighbor');
  farmState(g).farm.hands = 2; tick(g);
  const hand = crewPeople(g)[0].p.id;
  for (const ev of ['poach', 'land', 'price']) every(g, 'hi_rival', { kind: 'hi_rival', ev, pid: big.id, old: false, hand }, (g2, key) => { if (ev === 'poach' && key === 'let' && crewPeople(g2).some(({ p }) => p.id === hand)) fail('poach kept'); });
  // 독립한 예전 품꾼이 맞수
  const g4 = structuredClone(g); hireState(g4).rivals = [hand];
  every(g4, 'hi_rival', { kind: 'hi_rival', ev: 'price', pid: hand, old: true });
  console.log(`큰손: ${big?.name} (${big?.job})`);
}

// 5) 옛 일꾼이 찾아옴, 대 잇기, hireInfo
{
  const g = withFarm(5806);
  farmState(g).farm.hands = 1; tick(g);
  const p = crewPeople(g)[0].p;
  SCENES.farm_manage.resolve(g, makeRng({ s: 4 }), { kind: 'farm_manage', choices: [] }, 'fire');
  every(g, 'hi_back', { kind: 'hi_back', pid: p.id });
  p.wealth = 100;
  every(g, 'hi_back', { kind: 'hi_back', pid: p.id });
  farmState(g).farm.hands = 2; tick(g);
  const info = hireInfo(g);
  if (info.crew.length !== 2 || !info.crew[0].name || !info.former.length || info.wages <= 0) fail('hireInfo', JSON.stringify(info));
  run('heir', g, rngOf(g), null);
  if (crewPeople(g).length !== 2) fail('heir keeps crew');
}

console.log(bad ? `hiretest: ${bad} problems` : `hiretest OK (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
process.exit(bad ? 1 : 0);
