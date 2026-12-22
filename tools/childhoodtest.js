import '../src/content.js';
// 62단계 도우미4 점검: 못 하는 일의 까닭, 에른 밖 어린 시절, 할멈마저 잃은 고아, 저택 값, 첫 싸움·첫 의뢰·첫 일자리·옥살이 큰 장면.
import assert from 'node:assert/strict';
import { newGame, availableActions, blockedActions, me, rngOf, endMonth } from '../src/game.js';
import { ACTIONS } from '../src/actions.js';
import { FAMILIES } from '../src/data.js';
import { byId } from '../src/npc.js';
import { L, SCENES, SCENE_STRICT, showScene, queueScene } from '../src/adventure/core.js';
import { resolveEvent } from '../src/events.js';
import { bigNow } from '../src/fit.js';
import { firstFight } from '../src/firsts.js';
import { takeJob } from '../src/jobs.js';
import { jail } from '../src/crime.js';
import { makeRng } from '../src/rng.js';
import { terrainOf, PLAY_AT, NOBODY_AT } from '../src/narrative/childhood-places.js';
import { keepParents, fixParents } from '../src/narrative/parents.js';
SCENE_STRICT.on = true;
const make = (familyId, age, seed = 5) => { const g = newGame({ name: '하린', sex: 'f', familyId, mode: 'free', seed }); me(g).ageMonths = age * 12 + 3; g.pendingEvent = null; L(g).queue = []; return g; };
const act = (id) => ACTIONS.find((a) => a.id === id);
const has = (g, id) => availableActions(g).some((a) => a.id === id);
const fams = (Array.isArray(FAMILIES) ? FAMILIES : Object.values(FAMILIES)).map((f) => f.id);

// 1. 어느 집안이든 일곱 살이면 뛰어놀고 돌아다니고 집안일을 돕는다. 글 배우기는 되거나, 안 되면 까닭이 나온다
for (const fam of fams) {
  const g = make(fam, 7); g.player.familyMoney = 5;
  for (const id of ['play', 'wander', 'help_home']) assert.ok(has(g, id), `${fam} ${L(g).place} ${id}`);
  assert.ok(availableActions(g).length >= 7, `${fam} 할 일 ${availableActions(g).length}`);
  for (const id of ['play', 'wander', 'help_home', 'study']) for (let i = 0; i < 6; i++) {
    const t = act(id).run(g, makeRng({ s: i * 31 + 7 }), {});
    assert.ok(t && t.length > 15 && !/undefined|NaN|\[object/.test(t), `${fam} ${id}: ${t}`);
    if (L(g).place !== 'ern') assert.ok(!/에른|방앗간/.test(t), `에른 밖인데 ${fam} ${id}: ${t}`);
  }
}
// 돈이 없으면 글 배우기는 까닭과 함께 막힌다
{ const g = make('port_folk', 8); g.player.money = 0; g.player.familyMoney = 0;
  assert.ok(!has(g, 'study')); const b = blockedActions(g).find((x) => x.action.id === 'study'); assert.ok(b?.why.includes('은화'), '글 배우기 까닭'); }
// 어른이 되면 에른 밖 뛰어놀기·돌아다니기는 빠진다
{ const g = make('port_folk', 20); assert.ok(!has(g, 'wander') && !has(g, 'play')); }
// 고장마다 글이 넉넉한가
for (const [k, v] of Object.entries(PLAY_AT)) assert.ok(v.length >= 7 && NOBODY_AT[k].length >= 3, k);
assert.equal(terrainOf('portel'), 'harbor'); assert.equal(terrainOf('leocast'), 'city');

// 2. 다른 고장으로 떠난 사람을 이 고장에서 새로 만나지 않는다
{ const g = make('farmer', 9); for (const p of g.people) if (!p.isPlayer && !g.player.familyIds.includes(p.id)) { p.place = 'portel'; p.known = false; }
  for (let i = 0; i < 20; i++) { act('wander').run(g, makeRng({ s: i }), {}); act('play').run(g, makeRng({ s: i }), {}); }
  assert.ok(!g.people.some((p) => p.known && p.place === 'portel' && !g.player.familyIds.includes(p.id)), '떠난 사람을 마을에서 만남'); }

// 3. 빈민가 고아: 할멈이 살아 있으면 아무도 거두러 오지 않고, 할멈이 떠나면 거둘 사람을 고른다
{ const g = make('slum_orphan', 5); const granny = byId(g, g.origins.ties.fence);
  for (let i = 0; i < 6; i++) { granny.alive = true; granny.away = false; me(g).ageMonths = 66; endMonth(g, []); assert.ok(!g.adopt.guardian, '할멈이 있는데 거둠'); g.pendingEvent = null; L(g).scene = null; }
  granny.alive = false; L(g).queue = []; me(g).ageMonths = 7 * 12 + 2; endMonth(g, []);
  assert.ok(g.adopt.guardian, '할멈을 잃었는데 아무도 안 옴');
  const s = L(g).scene?.kind === 'ad_taken' ? L(g).scene : L(g).queue.find((x) => x.kind === 'ad_taken'); assert.ok(s, 'ad_taken');
  const t = SCENES.ad_taken.text(g, s); assert.ok(t.includes(granny.name) && !/어머니|아버지/.test(t), t);
  g.pendingEvent = null; L(g).scene = null; L(g).queue = []; assert.ok(showScene(g, s)); const n = g.pendingEvent.choices.length;
  assert.ok(n >= 1 && !/사제의 장례|돌봐 주는 어른/.test(g.pendingEvent.text), g.pendingEvent.text);
  resolveEvent(g, n - 1, rngOf(g)); assert.equal(g.adopt.guardian.kind, 'chapel'); }
// 보통 아이가 부모를 잃었을 때도 장례 글에 부모가 부모로 나온다
{ const g = make('farmer', 7); const m = me(g); for (const id of [m.fatherId, m.motherId]) byId(g, id).alive = false;
  queueScene(g, 'ad_taken', { lost: '아버지와 어머니의', cands: [{ id: null, kind: 'chapel', label: '고아원', say: '사제가 왔다.' }] });
  const s = L(g).queue.pop(); assert.ok(showScene(g, s)); assert.ok(g.pendingEvent.text.startsWith('아버지와 어머니의 장례'), g.pendingEvent.text);
  assert.equal(fixParents(g, keepParents('어머니가 떠났다.')), '어머니가 떠났다.'); assert.notEqual(fixParents(g, '어머니가 웃었다.'), '어머니가 웃었다.'); }

// 4. 저택을 넘기면 받는 돈과 까닭이 글에 나온다
{ const g = make('fallen_knight', 30); const before = g.player.money, s = { rich: '베른 집안', sex: 'f' };
  assert.ok(SCENES.na_noble_debt.text(g, s).includes('250닢')); const out = SCENES.na_noble_debt.resolve(g, rngOf(g), s, 'sell');
  assert.equal(g.player.money - before, 250); assert.ok(out.includes('250닢')); }

// 5. 처음들은 큰 장면으로, 처음 한 번만
{ const g = make('farmer', 20); const kinds = () => bigNow(g).map((b) => b.kind);
  firstFight(g, '늑대 셋', 'win'); firstFight(g, '들개', 'lose'); assert.equal(kinds().filter((k) => k === 'fight').length, 1);
  takeJob(g, 'laborer'); L(g).job = null; takeJob(g, 'laborer'); assert.equal(kinds().filter((k) => k === 'job').length, 1);
  jail(g, 3); assert.ok(kinds().includes('jail') && g.chronicle.some((c) => c.big && /감옥/.test(c.text)));
  const f = make('farmer', 20); (L(f).fac ??= {}).guild = { member: true, rank: 0, merit: 0 }; L(f).place = 'leocast'; act('quest').run(f, rngOf(f), {}); assert.equal(f.chronicle.filter((c) => /길드 장부에 처음으로/.test(c.text)).length, 1); assert.ok(!bigNow(f).length); }

// 6. 까닭 있는 일: 막힌 일은 목록에 없고 까닭은 한 줄 글
for (const fam of fams) for (const age of [10, 25]) { const g = make(fam, age); g.player.money = 0; g.player.familyMoney = 0; const on = new Set(availableActions(g).map((a) => a.id));
  for (const b of blockedActions(g)) { assert.ok(!on.has(b.action.id)); const why = b.why; assert.ok(typeof why === 'string' && why.length > 3 && !/undefined|NaN/.test(why), `${b.action.id} ${why}`); } }
// 7. 사제가 떠나면 까닭을 보이다가 몇 달 뒤 새 사제가 오고 다시 배울 수 있다. 대장장이·약초사 자리도 찬다
{ const g = make('farmer', 8); g.player.familyMoney = 50; const JOBS_ = ['priest', 'smith', 'herbalist', 'guard', 'innkeeper'];
  const at = (j) => g.people.some((p) => p.alive && !p.away && p.job === j && (p.place ?? 'ern') === 'ern');
  assert.ok(has(g, 'study')); for (const p of g.people) if (JOBS_.includes(p.job) && !g.player.familyIds.includes(p.id)) { p.alive = false; }
  assert.ok(!has(g, 'study') && /교구/.test(blockedActions(g).find((x) => x.action.id === 'study').why));
  let months = 0; while (!JOBS_.every(at) && months < 20) { endMonth(g, []); g.pendingEvent = null; g.player.familyMoney = 50; months += 1; }
  assert.ok(JOBS_.every(at), '빈 자리가 차지 않음'); assert.ok(months >= 2 && months <= 14, `${months}달`); if (at('priest')) assert.ok(has(g, 'study')); }
console.log('childhoodtest: 에른 밖 어린 시절·고아·처음들·못 하는 일 통과');
