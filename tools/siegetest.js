import './lsshim.js';
import '../src/content.js';

// 52단계 성을 둘러싼 싸움(공성전) 점검 (도우미스레드3). 1분 안.
import { newGame, endMonth, availableActions, slotsFor, rngOf } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { run as runHooks, HOOKS } from '../src/hooks.js';
import { ACTIONS } from '../src/actions.js';
import { L, showScene, SCENE_STRICT, queueScene } from '../src/adventure/core.js';
import { makeRng } from '../src/rng.js';
import { crimeState } from '../src/crime.js';
import { encodeSave, decodeSave } from '../src/save.js';
import { PS } from '../src/politics/state.js';
import { PLACES } from '../src/places.js';
import { siegeInfo, siegeLine } from '../src/siege/index.js';
import { SG, active, siegeAt, siegeById, weaponsOf, weaponPower, stageOf } from '../src/siege/state.js';
import { startSiege, endSiege, worldSiege, siegeMonth } from '../src/siege/world.js';

const T0 = Date.now();
SCENE_STRICT.on = true;
let fail = 0;
const check = (ok, msg) => { if (!ok) { fail++; console.log('FAIL', msg); } };
const BAD = /undefined|NaN|\[object|null(?![가-힣])|\(으\)|을\(를\)|이\(가\)|은\(는\)/;
const grown = (g, y) => { for (const p of g.people) p.ageMonths += y * 12; g.date.year += y; (g.flags ??= {}).adult = true; };
const stay = (g, place) => { L(g).place = place; L(g).travel = null; crimeState(g).jailed = null; g.player.fatigue = 0; g.pendingEvent = null; L(g).scene = null; };
const has = (g, id) => availableActions(g).some((a) => a.id === id);
const queued = (g, kind) => L(g).queue.some((s) => s.kind === kind) || L(g).scene?.kind === kind;
const act = (g, id, seed = 3) => { const a = ACTIONS.find((x) => x.id === id); const out = a.run(g, makeRng({ s: seed })); check(typeof out === 'string' && !BAD.test(out), `${id}: ${out}`); return out; };
const said = [];
const say = (t) => { said.push(t); check(typeof t === 'string' && !BAD.test(t), `소식 글: ${t}`); };
const scene = (g, kind, key, seed = 5) => {
  const q = L(g).queue, i = q.findIndex((x) => x.kind === kind);
  if (i < 0) { check(false, `장면 ${kind}이 대기열에 없다`); return ''; }
  const [s] = q.splice(i, 1);
  g.pendingEvent = null; L(g).scene = null;
  if (!showScene(g, s, { force: true })) { check(false, `장면 ${kind}을 띄우지 못했다`); return ''; }
  const pe = g.pendingEvent;
  check(!BAD.test(pe.text) && !BAD.test(pe.title), `${kind} 글: ${pe.title} / ${pe.text}`);
  for (const c of pe.choices) check(!BAD.test(c.label ?? c.text ?? ''), `${kind} 선택지: ${c.label ?? c.text}`);
  const idx = key == null ? 0 : s.choices.findIndex((c) => c.key === key);
  check(idx >= 0, `${kind}에 선택지 ${key}가 없다 (${s.choices.map((c) => c.key)})`);
  const out = resolveEvent(g, makeRng({ s: seed }), Math.max(0, idx));
  if (process.env.SHOW) console.log(`[${kind}/${key}] ${pe.text}\n  > ${out}`);
  check(typeof out === 'string' && !BAD.test(out), `${kind}/${key} 결과: ${out}`);
  return out;
};
const mk = (seed = 52, fam = 'farmer') => newGame({ name: '아론', sex: 'm', familyId: fam, mode: 'free', seed });
const adult = (seed, place, y = 22) => { const g = mk(seed); grown(g, y); stay(g, place); g.player.injuries = []; L(g).queue = []; g.player.money = 200; return g; };
const numsOK = (o, what) => { for (const [k, v] of Object.entries(o)) if (typeof v === 'number') check(Number.isFinite(v) && v >= 0, `${what}.${k} = ${v}`); };
const infoOK = (g, what) => {
  const I = siegeInfo(g);
  check(I && Array.isArray(I.sieges) && Array.isArray(I.past) && 'here' in I && 'myRole' in I, `${what}: 화면 틀`);
  for (const s of I.sieges) {
    for (const k of ['id', 'placeName', 'attacker', 'defender', 'stage']) check(typeof s[k] === 'string' && !BAD.test(s[k]), `${what}: ${k}=${s[k]}`);
    numsOK(s, `${what} ${s.placeName}`); numsOK(s.camp, `${what} 진지`);
    check(Array.isArray(s.camp.engines) && s.camp.engines.length > 0, `${what}: 공성 무기`);
    check(s.food <= 100 && s.walls <= 100 && s.morale <= 100, `${what}: 백분율`);
  }
  for (const p of I.past) check(['fell', 'surrendered', 'lifted'].includes(p.how) && typeof p.year === 'number' && !BAD.test(p.placeName), `${what}: 지난 공성 ${JSON.stringify(p)}`);
  return I;
};
const tick = (g, n = 1) => { for (let i = 0; i < n; i++) { g.date.month = g.date.month % 12 + 1; if (g.date.month === 1) g.date.year += 1; worldSiege(g, say); } };

// 1. 발하르트 전선: 전선이 밀려오면 그륀탈이 에워싸이고, 점령되면 함락으로 끝난다
{
  const g = mk(1); const b = g.realm.balhart;
  b.war = true; b.front = -2;
  tick(g, 60);
  const S = siegeAt(g, 'gruental') ?? SG(g).list.find((x) => x.place === 'gruental');
  check(!!S && S.kind === 'front', '전선이 밀려오면 그륀탈이 에워싸인다');
  if (S && !S.out) {
    (g.occ ??= {}).places ??= {}; g.occ.places.gruental = { by: 'valhart' };
    tick(g);
    check(S.out === 'fell' || S.out === 'surrendered', `점령되면 공성도 끝난다 (${S.out})`);
    check(SG(g).scars.gruental, '함락된 고장에 흉터가 남는다');
  }
  // 전쟁이 끝나면 풀린다
  const h = mk(2); h.realm.balhart.war = true; h.realm.balhart.front = -4.5;
  const V = startSiege(h, { place: 'verden', by: 'valhart', def: 'leonia', kind: 'front', at: -5.5 }, makeRng({ s: 1 }), say);
  check(!!V, '베르덴 공성이 선다');
  h.realm.balhart.war = false; tick(h);
  check(V?.out === 'lifted', '전쟁이 끝나면 포위가 풀린다');
}

// 2. 북부: 그라우벨이 무너지면 함락, 전쟁이 끝나면 풀림
{
  const g = mk(3); const n = g.realm.north ??= {};
  n.war = true; n.warMonths = 3; n.fallen = false;
  let S = null; for (let i = 0; i < 80 && !S; i++) { tick(g); S = siegeAt(g, 'graubel'); }
  check(!!S && S.by === 'demon', '북부 전쟁에 그라우벨이 에워싸인다');
  check(S && weaponsOf(g, S.by).includes('하늘을 나는 마물'), '마족군의 공성 무기');
  if (S) { n.fallen = true; tick(g); check(S.out === 'fell', '그라우벨이 무너지면 공성도 함락'); }
}

// 3. 나라 사이 전쟁: politics가 고를 땅을 에워싸고, 땅 주인이 바뀌면 끝난다
{
  const g = mk(4); const P = PS(g);
  P.wars = [{ a: 'valhart', b: 'free', since: g.date.year, score: 10, weary: 0, taken: [], push: 0 }];
  let S = null; for (let i = 0; i < 80 && !S; i++) { tick(g); S = active(g).find((x) => x.kind === 'war'); P.wars[0].score = 10; }
  check(!!S && S.land === 'krossen' && S.place === 'krossen', `앞선 쪽이 다음 땅을 에워싼다 (${S?.land})`);
  if (S) {
    const before = P.wars[0].push ?? 0; S.food = 0; S.walls = 10;
    siegeMonth(g, S, makeRng({ s: 2 }), say);
    check((P.wars[0].push ?? 0) > before, '굶주리는 성은 에워싼 쪽에 힘을 보탠다');
    P.owner.krossen = 'valhart'; const n0 = said.length; tick(g);
    check(S.out === 'fell' || S.out === 'surrendered', `땅 주인이 바뀌면 끝난다 (${S.out})`);
    check(said.length === n0, 'politics가 알린 함락은 멀리서 되풀이하지 않는다');
  }
  const h = mk(5); PS(h).wars = [{ a: 'valhart', b: 'free', since: 1, score: 10, weary: 0, taken: [], push: 0 }];
  const T = startSiege(h, { place: 'libera', land: 'libera', by: 'valhart', def: 'free', kind: 'war', war: 'valhart|free' }, makeRng({ s: 3 }), say);
  PS(h).wars = []; tick(h);
  check(T?.out === 'lifted', '전쟁이 끝나면 풀린다');
}

// 4. 시대마다 공성 무기
{
  const g = mk(6);
  const w0 = weaponsOf(g, 'valhart'), p0 = weaponPower(g, 'valhart');
  g.realm.era = 3; (g.history.inventions ??= []).push('gun', 'airship');
  const w3 = weaponsOf(g, 'valhart');
  check(w0.includes('투석기') && w0.includes('공성탑') && !w0.includes('마도 총포'), `첫 시대 무기 ${w0}`);
  check(w3.includes('마석 투석기') && w3.includes('마도 총포') && w3.includes('비행선') && !w3.includes('공성탑'), `뒤 시대 무기 ${w3}`);
  check(weaponPower(g, 'valhart') > p0, '뒤 시대 무기가 성벽을 더 빨리 깎는다');
}

// 5. 성 안: 장면마다
{
  const mkIn = (seed, y = 22) => {
    const g = adult(seed, 'gruental', y);
    const S = startSiege(g, { place: 'gruental', by: 'valhart', def: 'leonia', kind: 'front', at: -3 }, makeRng({ s: seed }), say);
    return [g, S];
  };
  const [g, S] = mkIn(10);
  for (const f of HOOKS.afterMonth) f(g, makeRng({ s: 1 }));
  check(queued(g, 'sg_gate'), '처음 에워싸인 달에는 성문이 닫히는 장면');
  scene(g, 'sg_gate', 'wall');
  check(has(g, 'siege_wall') && has(g, 'siege_sneak'), '성 안 어른의 행동');
  check(!has(g, 'siege_camp') && !has(g, 'siege_work'), '성 안에서는 진지 일이 없다');
  S.food = S.foodMax * 0.1; S.envoy = '성문을 열면 목숨은 살려 준다는 조건'; S.tunnel = 60; S.sick = 60;
  for (const [kind, keys] of Object.entries({
    sg_ration: ['take', 'give', 'cheat'], sg_hunger: ['forage', 'none'], sg_council: ['hold', 'yield', 'envoy', 'none'], sg_spy: ['tell', 'follow', 'none'],
    sg_sick: ['care', 'shut', 'argue'], sg_countermine: ['dig', 'carry', 'none'], sg_wall: ['fire', 'mend', 'spear'], sg_sneak: ['forage', 'none', 'go'],
  })) for (const [i, k] of keys.entries()) { stay(g, 'gruental'); L(g).queue = []; queueScene(g, kind, { id: S.id }); scene(g, kind, k, 7 + i); }
  // 숨긴 곡식
  stay(g, 'gruental'); SG(g).me.hid = 2; queueScene(g, 'sg_hunger', { id: S.id }); scene(g, 'sg_hunger', 'share');
  // 아이
  const [k, K] = mkIn(11, 9);
  queueScene(k, 'sg_night', { id: K.id }); scene(k, 'sg_night', 'ask');
  check(!has(k, 'siege_wall') && !has(k, 'siege_sneak'), '아이는 성벽·탈출 행동이 없다');
  let council = false;
  for (let i = 0; i < 40; i++) { for (const f of HOOKS.afterMonth) f(k, makeRng({ s: i })); council ||= queued(k, 'sg_council') || queued(k, 'sg_countermine') || queued(k, 'sg_spy'); L(k).queue = []; k.date.month = k.date.month % 12 + 1; }
  check(!council, '아이에게는 항복 회의·맞굴·첩자 장면이 없다');
  // 끝: 함락·항복·풀림
  for (const [how, key] of [['fell', 'hide'], ['fell', 'stand'], ['fell', 'none'], ['surrendered', 'none'], ['lifted', 'none']]) {
    const [e, E] = mkIn(12 + key.length); for (const f of HOOKS.afterMonth) f(e, makeRng({ s: 1 })); L(e).queue = [];
    endSiege(e, E, how, say);
    for (const f of HOOKS.afterMonth) f(e, makeRng({ s: 2 }));
    check(queued(e, 'sg_end'), `성 안에서 ${how}을 겪는다`);
    scene(e, 'sg_end', key);
    numsOK({ money: e.player.money }, '끝난 뒤 돈');
  }
  infoOK(g, '성 안');
  const I = siegeInfo(g);
  check(I.myRole === 'inside' && I.here?.mine, '성 안이면 내 자리가 inside');
  const a = siegeLine(g), b = siegeLine(g);
  check(typeof a === 'string' && a === b && !BAD.test(a), `성 안 한 줄: ${a}`);
}

// 6. 성 밖: 진지에서
{
  const g = adult(20, 'krossen');
  const S = startSiege(g, { place: 'gruental', near: 'krossen', by: 'valhart', def: 'leonia', kind: 'front', at: -3 }, makeRng({ s: 2 }), say);
  check(S?.near === 'krossen' && has(g, 'siege_camp'), '이웃 고장에서 진지로 갈 수 있다');
  for (const job of ['trench', 'engine', 'tunnel', 'sutler']) {
    stay(g, 'krossen'); Object.assign(SG(g).me, { role: null, sid: null, job: null, at: {} }); act(g, 'siege_camp'); scene(g, 'sg_camp', job);
    check(SG(g).me.role === 'outside' && SG(g).me.job === job, `진지 일: ${job}`);
    check(has(g, 'siege_work') && has(g, 'siege_leave') && !has(g, 'siege_camp'), `진지 일꾼의 행동 (${job})`);
    for (const k of job === 'sutler' ? ['fair', 'credit', 'gouge'] : ['steady', 'push', 'safe']) { stay(g, 'krossen'); SG(g).me.at = {}; act(g, 'siege_work'); scene(g, 'sg_work', k); }
  }
  infoOK(g, '성 밖');
  check(siegeInfo(g).myRole === 'outside', '진지 일꾼은 outside');
  const ol = siegeLine(g); check(ol == null || (typeof ol === 'string' && !BAD.test(ol)), `진지 한 줄: ${ol}`);
  S.envoy = '배상금을 내면 포위를 풀겠다는 조건';
  for (const [kind, keys] of Object.entries({ sg_envoy: ['go', 'soft', 'none'], sg_assault: ['front', 'carry', 'none'], sg_campsick: ['care', 'none', 'away'] })) {
    for (const [i, k] of keys.entries()) { stay(g, 'krossen'); L(g).queue = []; SG(g).me.role = 'outside'; SG(g).me.sid = S.id; queueScene(g, kind, { id: S.id }); scene(g, kind, k, 3 + i); }
  }
  stay(g, 'krossen'); Object.assign(SG(g).me, { role: 'outside', sid: S.id, job: 'trench' }); L(g).queue = [];
  endSiege(g, S, 'lifted', say);
  for (const f of HOOKS.afterMonth) f(g, makeRng({ s: 1 }));
  check(queued(g, 'sg_end') && SG(g).me.role == null, '공성이 끝나면 진지 일도 끝난다');
  scene(g, 'sg_end', 'none');
  // 그만두기
  const h = adult(21, 'krossen');
  startSiege(h, { place: 'gruental', near: 'krossen', by: 'valhart', def: 'leonia', kind: 'front', at: -3 }, makeRng({ s: 2 }), say);
  act(h, 'siege_camp'); scene(h, 'sg_camp', 'trench'); act(h, 'siege_leave');
  check(SG(h).me.role == null && !has(h, 'siege_work'), '그만두면 진지 행동이 사라진다');
  // 열네 살은 진지에 못 간다
  const y = adult(22, 'krossen', 14);
  startSiege(y, { place: 'gruental', near: 'krossen', by: 'valhart', def: 'leonia', kind: 'front', at: -3 }, makeRng({ s: 2 }), say);
  check(!has(y, 'siege_camp'), '열네 살은 진지 일을 하지 않는다');
}

// 7. 성과 상관없는 곳에서는 행동이 없다, 흉터 한 줄
{
  const g = adult(30, 'ern');
  check(!ACTIONS.filter((a) => a.id.startsWith('siege_')).some((a) => has(g, a.id)), '공성이 없으면 공성 행동도 없다');
  check(siegeLine(g) == null, '공성이 없으면 한 줄도 없다');
  SG(g).scars.ern = { y: g.date.year - 3, how: 'fell', by: 'valhart' };
  const l = siegeLine(g); check(typeof l === 'string' && !BAD.test(l), `흉터 한 줄: ${l}`);
  g.date.month = g.date.month % 12 + 1;
  check(siegeLine(g) == null, '흉터 한 줄은 몇 해에 한 번');
}

// 8. 저장 왕복·대 잇기·예전 판·혼자 굴러가는 세상
{
  const g = adult(40, 'gruental');
  const S = startSiege(g, { place: 'gruental', by: 'valhart', def: 'leonia', kind: 'front', at: -3 }, makeRng({ s: 1 }), say);
  for (const f of HOOKS.afterMonth) f(g, makeRng({ s: 1 }));
  const back = decodeSave(encodeSave(g));
  check(JSON.stringify(back.siege) === JSON.stringify(g.siege), '저장 왕복');
  SG(g).me.role = 'outside'; SG(g).me.sid = S.id; SG(g).me.wall = 3;
  for (const f of HOOKS.heir) f(g, makeRng({ s: 1 }), g.player);
  check(SG(g).me.role == null && SG(g).me.wall === 0, '대 잇기: 자리는 그 사람의 것');
  const o = mk(41); delete o.siege; runHooks('migrate', o);
  check(o.siege && Array.isArray(o.siege.list) && o.siege.me.seen, '예전 판에도 공성 상태가 생긴다');
  // 오래 굴리기: 전쟁이 자주 나는 세상에서 수치가 망가지지 않는다
  // 58단계 도우미3: 마을 흐름이 주사위를 바꿔 마흔 해에 공성이 하나도 안 서는 판이 나와 씨앗만 42→43
  const p = mk(43); grown(p, 16); stay(p, 'ern'); p.player.money = 100;
  const stages = new Set();
  for (let m = 0; m < 12 * 40 && !p.over; m++) {
    if (m % 120 === 10) { p.realm.balhart.war = true; p.realm.balhart.front = -2.5; }
    const acts = availableActions(p), rng = rngOf(p), ch = [];
    for (let i = 0; i < slotsFor(p); i++) { const pool = acts.filter((a) => /^siege_|rest|work/.test(a.id)); ch.push({ id: rng.pick(pool.length ? pool : acts).id }); }
    endMonth(p, ch);
    for (const s of active(p)) { stages.add(stageOf(p, s)); numsOK({ food: s.food, walls: s.walls, morale: s.morale, sick: s.sick, tunnel: s.tunnel, trenches: s.trenches }, `공성 ${s.name}`); }
    for (let k = 0; k < 6 && p.pendingEvent; k++) {
      const pe = p.pendingEvent;
      check(!BAD.test(pe.text) && !BAD.test(pe.title), `플레이 글: ${pe.title} / ${pe.text}`);
      const out = resolveEvent(p, rngOf(p), rngOf(p).int(0, pe.choices.length - 1));
      check(!BAD.test(String(out)), `플레이 결과: ${out}`);
    }
  }
  check(SG(p).tally.started >= 2 && SG(p).past.length >= 1, `혼자 굴러가는 공성 ${JSON.stringify(SG(p).tally)}`);
  check(stages.size >= 2, `공성 단계 ${[...stages]}`);
  infoOK(p, '플레이 뒤');
  check(Object.keys(PLACES).includes('gruental') && Object.keys(PLACES).includes('graubel'), '고장 이름');
}

console.log(fail ? `siegetest: 실패 ${fail}` : `siegetest: 통과 (${Date.now() - T0}ms)`);
process.exit(fail ? 1 : 0);
