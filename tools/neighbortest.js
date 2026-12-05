import '../src/content.js';
// 58단계 도우미2: 이웃의 삶 굴곡.
// 1) 굽이마다 글(깨짐·조사)과 바뀐 상태: 견습·장인·가게 열고 닫기·큰 장사·손해·빚·목돈·다툼과 화해·재혼·떠남과 돌아옴·물려주기
// 2) 스무 해 저절로: 일 바꾼 이웃, 수첩과 p.turns, 마을 굽이
// 3) 아는 사람은 찾아와 제 입으로 전한다 (cl_news turn)
// 4) 옛 저장
import { newGame, endMonth, playerAge, rngOf, me } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { run as runHooks } from '../src/hooks.js';
import { L, SCENES } from '../src/adventure/core.js';
import { makePerson, living } from '../src/npc.js';
import { makeRng } from '../src/rng.js';
import { NS, neighborTurns, villageTurns, _test } from '../src/neighbor/index.js';

let problems = 0;
const fail = (...a) => { problems++; console.log('FAIL', ...a); };
const ok = (c, ...a) => { if (!c) fail(...a); };
const bad = (t) => typeof t !== 'string' || /undefined|NaN|\[object|null/.test(t);
const josa = (t) => /\(으\)|을\(를\)|이\(가\)|은\(는\)|과\(와\)|에게\(/.test(t);
const SHOW = process.argv.includes('-v');
const samples = [];

const g = newGame({ name: '이웃', sex: 'f', familyId: 'farmer', mode: 'free', seed: 5801 });
const rng = makeRng({ s: 5801 });
const mk = (age, extra = {}) => { const p = makePerson(rng, { ageMonths: age * 12 + 1, job: 'farmer', ...extra }); p.place = 'ern'; g.people.push(p); return p; };
function run(p, kind) {
  const sim = [];
  const before = { job: p.job, wealth: p.wealth, spouse: p.spouseId, away: p.away, h: p.history.length };
  _test.act(g, sim, p, kind, rng);
  const t = p.turns?.at(-1);
  ok(t && t.kind === kind, '굽이 기록', kind, JSON.stringify(t));
  for (const x of [t?.text, t?.visit, sim[0]?.text]) if (bad(x) || josa(x)) fail('글', kind, x);
  ok(p.history.length > before.h, '수첩', kind);
  samples.push(`${kind}: ${sim[0]?.text}\n   수첩: ${t?.text}\n   찾아와: ${t?.visit}`);
  return before;
}

// 1) 굽이마다
{
  const a = mk(30, { job: 'apprentice' }); a.skill = 25;
  run(a, 'craft_up'); ok(['smith', 'carpenter', 'weaver', 'baker'].includes(a.job), '장인', a.job);
  const b = mk(28, { job: 'laborer' }); run(b, 'apprentice'); ok(b.job === 'apprentice', '견습');
  const c = mk(35); c.wealth = 150; run(c, 'open_shop'); ok(['shopkeeper', 'baker', 'merchant', 'innkeeper'].includes(c.job) && c.wealth < 150 && c.nb.shop, '가게 열기', c.job, c.wealth);
  ok(_test.options(g, c, rng).some(([k]) => k === 'shop_fail'), '가게 주인은 망할 수도');
  c.wealth = 10; run(c, 'shop_fail'); ok(c.job === 'laborer' && c.wealth < 0 && !c.nb.shop, '문 닫고 날품', c.job, c.wealth);
  const d = mk(40, { job: 'smith' }); d.skill = 50; d.wealth = 100; run(d, 'shop_boom'); ok(d.wealth >= 320, '크게 일어남');
  d.wealth = 800; run(d, 'big_loss'); ok(d.wealth < 600 && d.wealth > 200, '큰 손해', d.wealth);
  const e = mk(33, { job: 'hunter' }); run(e, 'switch'); ok(e.job !== 'hunter', '일 바꿈', e.job);
  const f = mk(30); f.wealth = 20; run(f, 'debt'); ok(f.wealth < 0, '빚');
  f.wealth = -50; run(f, 'debt_clear'); ok(f.wealth >= 0, '빚 갚음');
  f.wealth = 30; run(f, 'windfall'); ok(f.wealth >= 150, '목돈');
  const q1 = mk(40), q2 = mk(41);
  ok(_test.options(g, q1, rng).some(([k]) => k === 'quarrel'), '다툼 고를 수 있음');
  // 다툴 사람을 둘로 좁힌다
  const others = living(g).filter((p) => !p.isPlayer && p.id !== q1.id && p.id !== q2.id);
  for (const p of others) (p.nb ??= {}).foe = -1;
  run(q1, 'quarrel'); ok(q1.nb.foe === q2.id && q2.nb.foe === q1.id, '다툼은 둘 다', q1.nb.foe);
  for (const p of others) p.nb.foe = null;
  ok(!_test.options(g, q1, rng).some(([k]) => k === 'reconcile'), '바로 화해하지 않음');
  g.date.year += 2;
  ok(_test.options(g, q1, rng).some(([k]) => k === 'reconcile'), '두 해 뒤 화해할 수 있음');
  run(q1, 'reconcile'); ok(!q1.nb.foe && !q2.nb.foe, '화해');
  const w = mk(45, { sex: 'm' }); w.nb = { wed: true, wedBefore: true };
  const x = mk(42, { sex: 'f' }); x.job = 'weaver';
  ok(_test.singlesFor(g, w).some((p) => p.id === x.id), '짝 후보');
  run(w, 'remarry'); ok(w.spouseId && byIdx(w.spouseId)?.spouseId === w.id, '재혼');
  const l = mk(24); l.spouseId = null; run(l, 'leave'); ok(l.away && l.nb.left?.to, '떠남');
  let rich = 0, poor = 0;
  for (let i = 0; i < 12; i++) {
    const r = mk(26); r.away = true; r.nb = { left: { at: 0, to: '하르펜' } };
    const sim = []; _test.comeBack(g, sim, r, rng);
    ok(!r.away && r.nb.left.back, '돌아옴');
    const k = r.turns.at(-1).kind; if (k === 'back_rich') rich++; else poor++;
    if (bad(sim[0]?.text) || josa(sim[0]?.text)) fail('돌아옴 글', sim[0]?.text);
    if (i < 2) samples.push(`${k}: ${sim[0]?.text}`);
  }
  ok(rich && poor, '잘 되어서도 빈손으로도', rich, poor);
  const old = mk(64, { job: 'baker' }); old.skill = 60; old.wealth = 300;
  const kid = mk(36, { job: 'farmer', fatherId: old.id }); old.childIds = [kid.id];
  ok(_test.options(g, old, rng).some(([k]) => k === 'hand_down'), '물려주기 고를 수 있음');
  run(old, 'hand_down'); ok(kid.job === 'baker' && old.nb.retired && old.wealth < 300 && kid.wealth >= 150, '일과 가산 물려줌', kid.job, kid.wealth);
  ok(!_test.options(g, old, rng).some(([k]) => ['switch', 'open_shop', 'hand_down'].includes(k)), '물러난 뒤엔 일 굽이 없음');
}
function byIdx(id) { return g.people.find((p) => p.id === id); }

// 2) 스무 해 저절로
{
  const h = newGame({ name: '이웃', sex: 'm', familyId: 'merchant', mode: 'free', seed: 5802 });
  const jobs0 = new Map(living(h).filter((p) => !p.isPlayer && p.job !== 'child').map((p) => [p.id, p.job]));
  for (let m = 0; m < 12 * 20 && !h.over; m++) { endMonth(h, [{ id: 'rest' }]); let k = 0; while (h.pendingEvent && k++ < 8) resolveEvent(h, rngOf(h), (h.pendingEvent.choices?.length ?? 1) - 1); }
  const changed = [...jobs0].filter(([id, j]) => { const p = h.people.find((x) => x.id === id); return p?.alive && p.job !== j; }).length;
  ok(changed >= 4, '스무 해에 일 바꾼 이웃', changed);
  const withTurns = h.people.filter((p) => p.turns?.length);
  ok(withTurns.length >= 15, '굽이를 겪은 사람', withTurns.length);
  const vt = villageTurns(h);
  ok(vt.length >= 8 && vt.every((x) => !bad(x.text) && !josa(x.text)), '마을 굽이', JSON.stringify(vt[0]));
  const nt = neighborTurns(h, withTurns[0]);
  ok(nt.length && nt[0].y >= nt.at(-1).y, '한 사람 굽이 새것 먼저', JSON.stringify(nt));
  const t = NS(h).tally;
  ok(Object.keys(t).length >= 8, '여러 갈래 굽이', JSON.stringify(t));
  ok(h.chronicle.some((c) => vt.some((x) => x.text === c.text)) || h.people.some((p) => p.known && p.turns?.length), '소식으로 퍼짐');
  if (SHOW) console.log('tally', JSON.stringify(t), '일 바꿈', changed);
}

// 3) 아는 사람은 찾아와 전한다
{
  while (playerAge(g) < 18 && !g.over) { endMonth(g, [{ id: 'rest' }]); let k = 0; while (g.pendingEvent && k++ < 8) resolveEvent(g, rngOf(g), 0); }
  L(g).queue = []; L(g).scene = null; g.pendingEvent = null;
  // 자라는 동안 길을 떠났거나 갇혔을 수 있다: 집에 둔다
  L(g).travel = null; if (g.crime) g.crime.jailed = null; if (g.army) Object.assign(g.army, { service: null, campaign: null, captive: null }); if (g.explore) g.explore.exp = null; if (g.bondage) g.bondage.slave = null; if (g.exile) g.exile.banish = null;
  const p = mk(35); p.known = true; p.affection = 30; p.place = L(g).place ?? 'ern';
  p.wealth = 150; run(p, 'open_shop');
  for (const key of ['a', 'b', 'c']) {
    const def = SCENES.cl_news, s = { kind: 'cl_news', pid: p.id, topic: 'turn', rw: '이웃', turn: p.turns.at(-1).visit, seed: 1 };
    g.player.money = 50;
    ok(def.need(g, s), 'turn 장면 뜸');
    const t = def.text(g, s), ch = def.choices(g, s);
    if (bad(t) || josa(t) || ch.some((c) => bad(c.label))) fail('turn 장면 글', t, ch.map((c) => c.label));
    const a0 = p.affection, out = def.resolve(g, rngOf(g), s, key);
    if (bad(out) || josa(out)) fail('turn 결과', key, out);
    ok(key === 'c' || p.affection > a0, '호감', key);
    samples.push(`[찾아옴] ${t}\n   ${ch.map((c) => c.label).join(' / ')}\n   ${key} → ${out}`);
  }
  ok(!SCENES.cl_news.need(g, { pid: p.id, topic: 'turn', turn: '' }), '전할 굽이 없으면 안 뜸');
}

// 4) 옛 저장
{
  delete g.neighbor;
  runHooks('migrate', g, rngOf(g));
  ok(g.neighbor && Array.isArray(g.neighbor.log), 'migrate');
  g.neighbor = { log: 'x', tally: 3 };
  runHooks('migrate', g, rngOf(g));
  ok(Array.isArray(g.neighbor.log) && typeof g.neighbor.tally === 'object', 'migrate 망가진 값');
  ok(neighborTurns(g, { }).length === 0, '굽이 없는 사람');
}

if (SHOW) for (const s of samples) console.log(s + '\n');
console.log(problems ? `neighbortest: ${problems} problem(s)` : 'neighbortest: ok');
process.exit(problems ? 1 : 0);
