import './lsshim.js';
import '../src/content.js';
// 53단계 도우미2: 선택이 돌아온다 점검 (1분 안팎)
import { newGame, endMonth, availableActions, slotsFor, playerAge, rngOf, me } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { L, showScene, SCENE_STRICT } from '../src/adventure/core.js';
import { byId, living } from '../src/npc.js';
import { echoState, echoInfo, classify, pastOf } from '../src/echo/index.js';
import { HOOKS } from '../src/hooks.js';

const t0 = Date.now();
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } };
const bad = (t) => typeof t !== 'string' || /undefined|NaN|\[object|null(?![가-힣])|\$\{/.test(t);
const show = (g, s) => { g.pendingEvent = null; L(g).scene = null; showScene(g, s, { force: true }); return g.pendingEvent ?? {}; };

// 1. 고른 글 읽기
ok(classify('road', '돈과 먹을 것을 나눠 준다')?.as === 'help', '길에서 나눠 줌');
ok(classify('road', '못 본 척 지나간다')?.bad === true, '길에서 못 본 척은 따질 일');
ok(classify('poor_slum', '경비병에게 넘긴다')?.as === 'betray', '넘김은 배신');
ok(classify('duel_round', '속인다 (허초)') === null, '결투 허초는 빚이 아니다');
ok(classify('st_horoscope', '아는 대로 정직하게 풀어 준다') === null, '별점 풀이는 빚이 아니다');
ok(classify('farm_storm', '가족과 밀을 거둔다') === null, '추수는 빚이 아니다');
ok(classify('sib_plea', '나도 어렵다며 돌려보낸다')?.as === 'snub', '형제를 돌려보냄');
ok(classify('x', '돕지 않는다') === null, '않는다는 빚이 아니다');
ok(pastOf('경비병에게 넘긴다') === '경비병에게 넘긴', `매김꼴 ${pastOf('경비병에게 넘긴다')}`);
ok(pastOf('편지를 받는다') === '편지를 받은', '는다');
ok(pastOf('앓는 아이를 업고 걷는다') === '앓는 아이를 업고 걸은', 'ㄷ 불규칙');
ok(pastOf('돈을 준다 (은화 5닢)') === '돈을 준', '괄호 떼기');

// 2. 무플레이에 가까운 삶 다섯: 어른 마흔 해에 돌아오는 일이 열 번 넘게, 반 넘게 내 것
const rows = [];
for (const [fam, seed] of [['farmer', 5301], ['merchant', 5302], ['farmer', 5303], ['fisher', 5304], ['fallen_knight', 5305]]) {
  let g;
  try { g = newGame({ name: '점검', sex: seed % 2 ? 'f' : 'm', familyId: fam, mode: 'free', seed }); } catch { g = newGame({ name: '점검', sex: 'f', familyId: 'farmer', mode: 'free', seed }); }
  let adult0 = null, shown = 0;
  for (let m = 0; m < 12 * 58 && !g.over; m++) {
    if (playerAge(g) === 18 && adult0 == null) adult0 = { ...echoState(g).tally };
    const rng = rngOf(g), acts = availableActions(g).filter((x) => x.id !== 'travel' && !/move|emigr|leave_home/.test(x.id)), ch = [];
    for (let i = 0; i < slotsFor(g); i++) { let a = rng.pick(acts); if (g.player.fatigue > 70) a = acts.find((x) => x.id === 'rest') ?? a; ch.push({ id: a.id }); }
    endMonth(g, ch);
    for (let k = 0; k < 6 && g.pendingEvent; k++) {
      const pe = g.pendingEvent, kind = L(g).scene?.kind;
      if (kind?.startsWith('ec_')) {
        shown++;
        ok(!bad(pe.title) && !bad(pe.text) && pe.choices.every((c) => !bad(c)), `${kind} 글 ${pe.text}`);
        ok(pe.echo && !bad(pe.echo.what) && /^\d+년|^(아버지|어머니) /.test(pe.echo.what) && ['repay', 'reckon'].includes(pe.echo.kind) && Number.isFinite(pe.echo.ago), `꼬리표 ${JSON.stringify(pe.echo)}`);
        ok(/그때/.test(pe.text), `그때 그 일이 글에 없음 ${pe.text}`);
      }
      const i = rng.int(0, pe.choices.length - 1);
      const r = resolveEvent(g, rng, i);
      if (kind?.startsWith('ec_')) ok(!bad(String(r ?? '')) && String(r).length > 10, `${kind} 결과 ${r}`);
    }
  }
  const t = echoState(g).tally, a0 = adult0 ?? { returned: 0, mine: 0 };
  rows.push({ fam, age: playerAge(g), adult: t.returned - a0.returned, mine: t.mine - a0.mine, all: t.returned, rec: t.recorded, shown });
  const info = echoInfo(g);
  ok(info.owed.every((o) => !bad(o.what) && !bad(o.who) && ['good', 'bad'].includes(o.kind)), `빚 목록 ${JSON.stringify(info.owed[0])}`);
  ok(info.back.every((x) => !bad(x.what) && !bad(x.text)), `돌아온 일 ${JSON.stringify(info.back[0])}`);
  ok(JSON.stringify(echoState(g)).length < 30000, `상태 무게 ${JSON.stringify(echoState(g)).length}`);
}
const avg = (k) => rows.reduce((a, r) => a + r[k], 0) / rows.length;
console.log('  ' + rows.map((r) => `${r.fam} ${r.age}살 어른 ${r.adult}(내 것 ${r.mine})`).join(' | '));
ok(avg('adult') >= 10, `어른 삶 돌아온 일 평균 ${avg('adult').toFixed(1)}`);
ok(avg('mine') >= avg('adult') / 2, `내 것 ${avg('mine').toFixed(1)} / ${avg('adult').toFixed(1)}`);

// 3. 장면 셋, 선택지마다: 갚으러·따지러·약속, 죽은 사람의 식구, 대를 넘은 빚
{
  for (const kind of ['mercy', 'help', 'lend', 'promise', 'betray', 'lie', 'insult', 'snub', 'blind', 'witness']) {
    for (const variant of ['alive', 'dead', 'anon', 'inh']) {
      for (let ci = 0; ci < 3; ci++) {
        const g = newGame({ name: '점검', sex: 'f', familyId: 'farmer', mode: 'free', seed: 5400 + ci });
        me(g).ageMonths = 35 * 12; g.player.money = 300; L(g).home = 'own';
        const s = echoState(g);
        const p = living(g).find((x) => !x.isPlayer && x.ageMonths > 30 * 12 && (x.childIds ?? []).some((id) => byId(g, id)?.alive && byId(g, id).ageMonths >= 16 * 12));
        const bad1 = ['betray', 'lie', 'insult', 'snub', 'witness'].includes(kind) || (kind === 'blind' && ci % 2);
        const o = { id: s.seq++, kind, bad: bad1, what: `${g.date.year - 9}년 봄, 에른 마을에서 돈을 준 일`, label: '돈을 준다', y: g.date.year - 9, m: 3, place: 'ern', pid: variant === 'anon' ? null : p.id, name: variant === 'anon' ? '길가의 사람' : `${p.name} ${p.lastName}`, realName: variant === 'anon' ? '한스 뮐러' : `${p.name} ${p.lastName}`, sex: 'm', due: 0, inh: variant === 'inh', gen: variant === 'inh' ? 1 : 0, tries: 0, pw: '어머니', pn: '마르타' };
        if (variant === 'dead') p.alive = false;
        s.owed.push(o);
        const scene = kind === 'promise' ? 'ec_due' : bad1 ? 'ec_reckon' : 'ec_repay';
        const who = variant === 'anon' ? { by: o.realName, by1: `${o.name}, ${o.realName}`, dead: false, orig: '아버지' } : variant === 'dead' ? { by: byId(g, p.childIds.find((id) => byId(g, id)?.alive)).name, by1: `${p.name}의 딸 아무개`, byId: p.childIds[0], dead: true, orig: '아버지' } : { by: o.name, by1: o.name, byId: p.id, dead: false, orig: '아버지' };
        SCENE_STRICT.on = true;
        const pe = show(g, { kind: scene, oid: o.id, ...who });
        ok(!!pe.title, `안 뜸 ${scene} ${kind} ${variant}`);
        if (!pe.title) continue;
        ok(!bad(pe.text) && pe.choices.every((c) => !bad(c)) && /그때/.test(pe.text), `${scene} ${kind} ${variant} 글 ${pe.text}`);
        ok(!!pe.echo && pe.echo.inherited === (variant === 'inh'), `꼬리표 ${JSON.stringify(pe.echo)}`);
        if (variant === 'inh') ok(/돌아가신 어머니 마르타/.test(pe.text), `물려받은 빚 글 ${pe.text}`);
        const r = String(resolveEvent(g, { next: () => 0.3, int: (a) => a, chance: (q) => q > 0.5, pick: (a) => a[0] }, ci % pe.choices.length) ?? '');
        ok(!bad(r) && r.length > 10, `${scene} ${kind} 결과 ${r}`);
        ok(g.player.money >= 0, '돈 음수');
        SCENE_STRICT.on = false;
      }
    }
  }
}

// 4. 대 잇기: 남은 빚 일부가 자식에게 넘어가고, 두 대를 넘지는 않는다
{
  const g = newGame({ name: '점검', sex: 'f', familyId: 'farmer', mode: 'free', seed: 5501 });
  const s = echoState(g);
  for (let i = 0; i < 20; i++) s.owed.push({ id: s.seq++, kind: 'help', bad: false, what: '500년 봄, 에른 마을에서 도운 일', y: 500, m: 3, place: 'ern', pid: null, name: 'x', realName: 'x', sex: 'm', due: 9999, inh: false, gen: 0, tries: 0, pw: '어머니', pn: '마르타' });
  for (const h of HOOKS.heir) { try { h(g); } catch { /* 다른 갈래 */ } }
  const n1 = echoState(g).owed.length;
  ok(n1 > 4 && n1 < 20 && echoState(g).owed.every((o) => o.inh && o.gen === 1), `넘어간 빚 ${n1}`);
  for (const h of HOOKS.heir) { try { h(g); } catch { /* 다른 갈래 */ } }
  ok(echoState(g).owed.length === 0, `두 대를 넘은 빚 ${echoState(g).owed.length}`);
}

console.log(`echotest ${fails ? `실패 ${fails}` : '통과'} (${((Date.now() - t0) / 1000).toFixed(1)}초)`);
if (fails) process.exit(1);
