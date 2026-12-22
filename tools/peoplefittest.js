import '../src/content.js';
// 사람의 앞뒤 (62단계 도우미2) 점검: 죽은 사람이 말하지 않고, 한 죽음에 장례·유품·유산이 한 번씩 차례대로, 이미 아는 스승을 처음 만나지 않고,
// 하지 않은 일로 갚으러 오지 않고, 약속한 친구와 같이 떠날 수 있고, 식구의 큰일이 크게 적힌다. 직접 실행: node tools/peoplefittest.js
import assert from 'node:assert';
import { newGame, endMonth, me } from '../src/game.js';
import { EVENTS, resolveEvent } from '../src/events.js';
import { byId, kill } from '../src/npc.js';
import { makeRng } from '../src/rng.js';
import { L, SCENES, SCENE_STRICT, showScene, queueScene } from '../src/adventure/core.js';
import { fixParents, fixChoices, raiserOf } from '../src/narrative/parents.js';
import { openChoices } from '../src/narrative/cast.js';
import { kinWord, nearFoe, pupilOf } from '../src/narrative/bond.js';
import { kinMoments } from '../src/narrative/moments.js';
import { misfit, rested, bigNow } from '../src/fit.js';
import { ORIGINS } from '../src/origins/data.js';
import { originsState } from '../src/origins/index.js';
import { remember } from '../src/relations.js';
import { startDuel } from '../src/duel/duel.js';
import { MEM } from '../src/echo/data.js';
import { SET_OUT } from '../src/peers/data.js';
import { crimeState } from '../src/crime.js';
import { members } from '../src/party/core.js';

SCENE_STRICT.on = true;
const rng = makeRng({ s: 62 });
const mk = (familyId, seed = 62) => newGame({ name: '하린', sex: 'f', familyId, mode: 'free', seed });
const at = (g, y) => { me(g).ageMonths = y * 12; };
const ev = (id) => EVENTS.find((e) => e.id === id);
const labels = (g, e) => fixChoices(g, e.choices.filter((c) => !c.show || c.show(g, {})).map((c) => (typeof c.label === 'function' ? c.label(g, {}) : c.label)));
const show = (g, s) => { g.pendingEvent = null; L(g).scene = null; L(g).queue = []; return showScene(g, s) && g.pendingEvent; };

// 1. 빈민가 고아: 첫 걸음·첫 말은 살아 있는 사람에게
let g = mk('slum_orphan'); at(g, 1);
const granny = byId(g, originsState(g).ties.fence);
const dead = [byId(g, me(g).fatherId), byId(g, me(g).motherId)];
assert.ok(dead.every((p) => !p.alive));
assert.equal(raiserOf(g).p.id, granny.id);
assert.ok(ev('first_steps').text(g).includes(granny.name) && !dead.some((p) => ev('first_steps').text(g).includes(p.name)));
assert.deepEqual(labels(g, ev('first_word')), ['"할멈"', '"빵"']);
assert.ok(!/할머니/.test(ev('early_broken_thing').text(g)) && !/할아버지/.test(ev('early_words').text(g)));
assert.equal(kinWord(g, granny), '할멈');
// 할멈이 키우는 동안에는 '누가 너를 거둘까'가 뜨지 않고, 할멈이 떠나면 할멈의 장례로 뜬다
at(g, 5); const taken = () => L(g).queue.concat(L(g).scene ?? []).find((s) => s.kind === 'ad_taken');
endMonth(g, []); assert.ok(!taken() && !g.adopt?.guardian);
kill(g, granny, '노환'); g.pendingEvent = null; L(g).scene = null; L(g).queue = []; endMonth(g, []);
const tk = taken(); assert.ok(tk, '할멈이 떠나면 거둘 사람을 정한다');
const pe = show(g, tk); assert.ok(pe.text.startsWith(`나를 거둬 키운 ${granny.name} 할멈의 장례가 끝났다`), pe.text);
// 떠난 뒤의 골목 장면은 할멈 없는 글로
const slum = ORIGINS.find((o) => o.id === 'slum_orphan'), sc = (id) => slum.scenes.find((x) => x.id === id);
assert.ok(!show(g, { kind: 'origin_child', sid: 'so_gang' }) && !show(g, { kind: 'origin_child', sid: 'so_way' }));
assert.ok(show(g, { kind: 'origin_child', sid: 'so_gang2' }) && show(g, { kind: 'origin_child', sid: 'so_way2' }));
for (const id of ['so_gang2', 'so_way2']) assert.ok(!/할멈/.test(sc(id).text({ t: {} }) + sc(id).choices.map((c) => c.out({ t: {} })).join('')));

// 2. 부모 바꾸기: 남의 부모는 그대로, 같은 선택지 둘이 되지 않게
g = mk('farmer'); at(g, 9);
const fa = byId(g, me(g).fatherId), mo = byId(g, me(g).motherId); fa.alive = false;
assert.equal(fixParents(g, '아이 아버지가 달려와 아이를 낚아챘다.'), '아이 아버지가 달려와 아이를 낚아챘다.');
assert.equal(fixParents(g, '아버지가 웃었다.'), '어머니가 웃었다.');
assert.deepEqual(fixChoices(g, ['어머니 성을 적는다', '아버지 성을 적는다']), ['어머니 성을 적는다', '아버지 성을 적는다']);
const c = { fa: fa.name, mo: mo.name, t: {}, flags: {} };
assert.deepEqual(openChoices({ text: (x) => `${x.fa} 이야기`, choices: [{ out: () => '' }] }, c, (k) => k !== 'father'), []);
assert.deepEqual(openChoices({ text: () => '장터', choices: [{ out: (x) => `${x.fa} 이야기` }, { out: () => '조용했다' }] }, c, (k) => k !== 'father'), [1]);

// 여럿을 부르는 말은 내 부모가 아니다, 남은 또래는 고장에 맞는 말을 한다
assert.equal(fixParents(g, '어머니들은 바늘을, 아버지들은 낫을 내민다.'), '어머니들은 바늘을, 아버지들은 낫을 내민다.');
assert.ok(!/밭/.test(SET_OUT.stay({ n: '한스', at: 'city' })) && /밭/.test(SET_OUT.stay({ n: '한스', at: 'village' })));
assert.ok(ev('broken_jar').once);
// 손을 뗀 조직에 다시 들어가면 처음 만난 듯하지 않다
{
  const h = mk('farmer', 66); at(h, 20); const go = () => SCENES.gang_offer, sid = { id: 'glove' };
  const t1 = go().text(h, sid); assert.equal(go().choices(h, sid).length, 3); go().resolve(h, rng, sid, 'join');
  crimeState(h).gang = null;
  assert.notEqual(go().text(h, sid), t1); assert.match(go().text(h, sid), /돌아올 자리/); assert.equal(go().choices(h, sid)[0].label, '다시 들어간다');
  assert.match(go().resolve(h, rng, sid, 'join'), /오래 있어라/); assert.ok(crimeState(h).gang);
}

// 3. 한 죽음에 장례 → 유품 → 유산, 한 번씩
for (const both of [false, true]) {
  g = mk('farmer', 70 + both); at(g, 24); const m = me(g);
  const f = byId(g, m.fatherId), w = byId(g, m.motherId); f.wealth = 120; w.wealth = 60;
  let sib = (f.childIds ?? []).map((id) => byId(g, id)).find((p) => p.id !== m.id);
  if (!sib) { sib = g.people.find((p) => p.alive && !p.isPlayer && ![f.id, w.id].includes(p.id)); f.childIds.push(sib.id); w.childIds.push(sib.id); sib.fatherId = f.id; sib.motherId = w.id; }
  sib.ageMonths = 20 * 12; sib.alive = true; sib.away = false;
  g.pendingEvent = null; endMonth(g, []);
  if (!both) { kill(g, w, '열병'); w.history.at(-1).y -= 5; g.siblings.estates.push(w.id); (g.flags ??= {})[`mourned_${w.id}`] = true; }
  L(g).queue = []; L(g).scene = null; g.pendingEvent = null;
  endMonth(g, []); L(g).queue = []; L(g).scene = null; g.pendingEvent = null;
  if (both) kill(g, w, '열병');
  kill(g, f, '열병');
  const got = [];
  for (let i = 0; i < 9; i++) {
    endMonth(g, []);
    for (let k = 0; g.pendingEvent && k < 10; k++) {
      const p = g.pendingEvent, s = p.id === 'life_scene' ? L(g).scene : null, kind = s?.kind ?? p.id;
      if (['rt_mourn', 'adult_inheritance', 'sib_estate'].includes(kind)) got.push([kind, s?.id ?? p.ctx?.id ?? s?.parent]);
      resolveEvent(g, rng, 0); if (g.pendingEvent === p) break;
    }
    if (g.over) break;
  }
  const of = (id) => got.filter((x) => x[1] === id).map((x) => x[0]);
  assert.deepEqual(of(f.id).filter((k) => k !== 'sib_estate'), ['rt_mourn', 'adult_inheritance'], JSON.stringify(got));
  assert.equal(got.filter((x) => x[0] === 'sib_estate').length, 1, `유산은 한 번 ${JSON.stringify(got)}`);
  assert.ok(got.findIndex((x) => x[0] === 'sib_estate') > got.findIndex((x) => x[0] === 'adult_inheritance'));
  assert.ok(['funeral', 'keepsake', 'estate'].every((k) => rested(g, f.id, k)));
}

// 4. 이미 배우는 마법사를 처음 만나지 않는다
g = mk('farmer'); at(g, 10);
const hedge = g.people.find((p) => p.job === 'hedge_mage' && p.alive) ?? Object.assign(g.people.find((p) => p.alive && !p.isPlayer && !g.player.familyIds.includes(p.id)), { job: 'hedge_mage' });
hedge.place = 'ern'; hedge.away = false;
assert.ok(ev('mage_window').cond(g));
hedge.known = true; assert.ok(/말을 해 본 적/.test(ev('mage_window').text(g)));
remember(g, hedge, '오두막에서 마법을 가르쳤다', 1, { tag: 'pupil' });
assert.ok(pupilOf(g, hedge) && !ev('mage_window').cond(g));
g.mpath = { ...(g.mpath ?? {}), teacher: hedge.id };
const take = show(g, { kind: 'mage_pf_take', path: 'magic' });
assert.ok(take && take.title === `${hedge.name}의 물음` && !/산다는 말을|귀띔/.test(take.text), take?.text);

// 5. 결투: 가까운 사람은 남에게 하는 말을 하지 않는다
at(g, 16); const dad = byId(g, me(g).fatherId);
assert.equal(nearFoe(g, dad.id), 'kin'); assert.equal(nearFoe(g, hedge.id), 'teacher');
for (let i = 0; i < 12; i++) { startDuel(g, rng, { kind: 'spar', foe: { name: dad.name, skill: 20, id: dad.id, trait: 'proud' } }); assert.ok(!/이름을 기억|물러서는 법/.test(g.duel.say), g.duel.say); }
startDuel(g, rng, { kind: 'x', lethal: true, foe: { name: '귀족 청년', skill: 20, trait: 'proud' } }); assert.match(g.duel.say, /이름을 기억|물러서는 법/);
// 대련을 잡은 달에 상대가 죽으면 결투가 뜨지 않는다
g.duelQueued = { kind: 'spar', foe: { name: dad.name, skill: 20, id: dad.id } }; assert.ok(ev('duel_start').cond(g));
dad.alive = false; assert.ok(!ev('duel_start').cond(g) && !g.duelQueued);
g.duel = null; g.pendingEvent = null;

// 6. 하지 않은 일로 갚으러 오지 않는다
assert.equal(MEM.aftermath.f('한스', '전쟁에서 오른팔을 잃고 돌아왔다', -1), null);
assert.match(MEM.aftermath.f('한스', '지붕을 고쳐 주었다', 2), /지붕/);
assert.equal(MEM.household.f('한스', '하인으로 들였다', 1), null);
assert.equal(MEM.bondage.f('한스', '몸값을 보내 노예에서 풀어 주었다', 3), null);

// 6-2. 이름이 같은 사람 둘에게 편지를 쓸 때 가려 적는다
g = mk('farmer', 65); at(g, 25);
const far = g.people.filter((p) => p.alive && !p.isPlayer && !g.player.familyIds.includes(p.id) && p.ageMonths > 240).slice(0, 2);
far.forEach((p, i) => { Object.assign(p, { name: '클라라', place: 'harfen', known: true, affection: 50, ageMonths: (30 + i) * 12 }); });
g.player.money = 20;
const lw = SCENES.letters_write.choices(g, { ids: far.map((p) => p.id) }).map((x) => x.label);
assert.equal(lw.length, 3); assert.equal(new Set(lw).size, 3, lw.join(' / '));

// 7. 약속한 친구와 같이 떠난다
g = mk('farmer', 63); at(g, 17);
const pal = g.people.find((p) => p.alive && !p.away && !p.isPlayer && !g.player.familyIds.includes(p.id) && p.ageMonths > 15 * 12 && p.ageMonths < 40 * 12);
pal.place = 'ern'; pal.known = true; Object.assign(g.childhood, { friend: pal.id }); Object.assign(g.childhood.bestie, { promise: 'leave', stage: 5, parted: null });
let t = show(g, { kind: 'travel' });
resolveEvent(g, rng, 0); assert.ok(!L(g).travel && L(g).queue.some((s) => s.kind === 'ch_leave_day') || L(g).scene?.kind === 'ch_leave_day');
const day = L(g).scene?.kind === 'ch_leave_day' ? g.pendingEvent : show(g, L(g).queue.find((s) => s.kind === 'ch_leave_day'));
assert.match(day.text, new RegExp(pal.name));
resolveEvent(g, rng, 0); assert.ok(L(g).travel, '떠났다'); assert.ok(members(g).some((p) => p.id === pal.id)); assert.equal(g.childhood.bestie.parted, 'together');
// 친구가 먼저 떠나자고 찾아온 날에도 같이 갈 수 있다
g = mk('farmer', 63); at(g, 16); const p3 = byId(g, pal.id); p3.known = true; Object.assign(g.childhood, { friend: p3.id }); Object.assign(g.childhood.bestie, { promise: 'leave', stage: 5, parted: null });
const cr = ev('ch_bestie_crossroads'), go = cr.choices[0];
assert.ok(go.show(g) && !/준비가 되어 있지 않았다/.test(cr.text(g))); go.run(g, rng);
assert.equal(L(g).travel?.to, 'harfen'); assert.ok(members(g).some((p) => p.id === p3.id));
g.childhood.bestie.promise = null; assert.ok(!go.show(g));
// 죽은 친구에게는 묻지 않는다
g = mk('farmer', 63); at(g, 17); const p2 = byId(g, pal.id); p2.alive = false; Object.assign(g.childhood, { friend: p2.id }); g.childhood.bestie.promise = 'leave';
t = show(g, { kind: 'travel' }); resolveEvent(g, rng, 0); assert.ok(L(g).travel);

// 8. 식구의 큰일
g = mk('farmer', 64); at(g, 20); kinMoments(g); g.fit.big = [];
const mum = byId(g, me(g).motherId); kill(g, mum, '노환'); kinMoments(g);
assert.equal(bigNow(g).filter((b) => b.kind === 'death' && b.who === mum.id).length, 1);
kinMoments(g); assert.equal(bigNow(g).length, 1);
assert.ok(g.chronicle.some((x) => x.big && x.text.includes(mum.name)));
const pa = byId(g, me(g).fatherId);
(g.prison ??= {}).npc = [{ id: pa.id, place: 'harfen', until: g.date.year * 12 + g.date.month + 6 }]; kinMoments(g);
assert.ok(bigNow(g).some((b) => b.kind === 'jail' && /아버지/.test(b.title)));
assert.ok(JSON.parse(JSON.stringify(g)).fit.kin);
assert.ok(misfit(g, SCENES.ch_leave_day, { pid: mum.id }) === 'dead');
console.log('peoplefittest: 모두 통과');
