import './lsshim.js';
import '../src/content.js';
// 61단계 도우미3: 마법을 배우는 길 점검 (1분 안)
import { newGame, circleOf, CIRCLE_MANA, CIRCLE_SKILL } from '../src/game.js';
import { ACTIONS } from '../src/actions.js';
import { L } from '../src/adventure/core.js';
import { EVENTS } from '../src/events/core.js';
import { crimeState } from '../src/crime.js';
import { makeRng } from '../src/rng.js';
import { HOOKS } from '../src/hooks.js';
import { byId } from '../src/npc.js';
import { MP, TOWERS, press, magicPathInfo } from '../src/magic/path.js';
import { pathInfo } from '../src/ui/mypath.js';

const T0 = Date.now();
let fail = 0;
const check = (ok, msg) => { if (!ok) { fail++; console.log('FAIL', msg); } };
const BAD = /undefined|NaN|\[object|null(?![가-힣])|\(으\)|을\/를|이\/가|은\/는|과\/와/;
const act = (id) => ACTIONS.find((a) => a.id === id);
const can = (g, id) => !!act(id)?.available(g) && !act(id).block?.(g); // 62단계: 까닭이 있으면 못 하는 일
const mk = (place, seed = 6101) => {
  const g = newGame({ name: '하린', sex: 'f', familyId: 'farmer', mode: 'free', seed });
  for (const p of g.people) p.ageMonths += 16 * 12;
  g.date.year += 16;
  L(g).place = place; L(g).travel = null; crimeState(g).jailed = null; g.pendingEvent = null;
  const p = g.player;
  p.manaAwakened = true; p.mana = 60; p.manaPotential = 0.5; p.skills.magic = 0; p.money = 100; p.fatigue = 0;
  return g;
};
const run = (g, id, rng) => { const t = act(id).run(g, rng, { id }); check(typeof t === 'string' && t.length > 10 && !BAD.test(t), `${id} 글: ${t}`); g.player.fatigue = 0; return t; };

// 1. 에른 밖 황무지: 스승 찾기·혼자 더듬기는 되고, 스승 수업은 아직 안 된다
{
  const g = mk('fr_moor'), rng = makeRng({ s: 11 });
  check(can(g, 'magic_seek'), '황무지에서 스승 찾기');
  check(can(g, 'magic_alone'), '황무지에서 혼자 더듬기');
  check(!can(g, 'magic_teacher'), '스승 없으면 수업 없음');
  check(!can(g, 'magic_tower'), '황무지에는 탑 없음');
  const a0 = g.player.skills.magic;
  for (let i = 0; i < 6; i++) run(g, 'magic_alone', rng);
  check(g.player.skills.magic > a0, '혼자 더듬어도 조금은 는다');
  let k = 0;
  while (!MP(g).teacher && k++ < 30) run(g, 'magic_seek', rng);
  check(!!MP(g).teacher, `스승 찾음 (${k}번)`);
  const t = byId(g, MP(g).teacher);
  check(t?.job === 'hedge_mage' && t.place === 'fr_moor', '떠돌이 마법사가 이 고장에 머문다');
  check(can(g, 'magic_teacher') && !can(g, 'magic_seek') && !can(g, 'magic_alone'), '스승이 생기면 수업, 찾기·혼자는 사라짐');
  const s0 = g.player.skills.magic;
  for (let i = 0; i < 60; i++) { run(g, 'magic_teacher', rng); g.player.money = 100; }
  check(g.player.skills.magic >= 15 && circleOf(g) >= 1, `스승에게 배워 1서클 (솜씨 ${g.player.skills.magic.toFixed(1)})`);
  check(g.player.skills.magic - s0 < 35, `너무 빨리 오르지 않음 (${(g.player.skills.magic - s0).toFixed(1)})`);
  // 돈이 없으면 일을 해 주고 덜 배운다
  g.player.money = 0; const b = g.player.skills.magic; const txt = run(g, 'magic_teacher', rng);
  check(g.player.skills.magic > b && /장작|빨래|서클/.test(txt), '돈 없을 때 일 해 주고 배움');
  // 떠돌이는 떠난다
  MP(g).until = 0; for (const f of HOOKS.endOfMonth) { try { f(g, rng); } catch { /* 다른 갈래 */ } }
  check(!MP(g).teacher && !can(g, 'magic_teacher') && can(g, 'magic_seek'), '떠돌이 스승이 떠나면 다시 찾기');
  // 떠돌이는 3서클 너머를 잘 못 가르친다
  const g2 = mk('fr_moor'); g2.player.skills.magic = 50; g2.player.mana = 300;
  while (!MP(g2).teacher) run(g2, 'magic_seek', rng);
  const c0 = g2.player.skills.magic; for (let i = 0; i < 12; i++) run(g2, 'magic_teacher', rng);
  check(g2.player.skills.magic - c0 < 2.5, `떠돌이 스승 위쪽 한계 (${(g2.player.skills.magic - c0).toFixed(2)})`);
}

// 2. 에른: 원래 떠돌이 마법사가 있으니 새 길은 뜨지 않는다
{
  const g = mk('ern');
  const hedge = g.people.some((p) => p.alive && p.job === 'hedge_mage' && (p.place ?? 'ern') === 'ern');
  if (hedge) check(!can(g, 'magic_seek') && !can(g, 'magic_alone'), '에른에서는 원래 스승');
  g.player.manaAwakened = false;
  check(!can(g, 'magic_seek') && !can(g, 'magic_alone') && !can(g, 'magic_book'), '마력이 없으면 안 뜸');
}

// 3. 마탑 입문 시험: 탑이 있는 도시에서만, 붙으면 견습, 떨어지면 한 해 쉼. 세레니아 본 탑은 따로
{
  check(!TOWERS.serenia, '세레니아는 src/tower가 맡음');
  const rng = makeRng({ s: 5 });
  let passed = 0, failed = 0;
  for (let i = 0; i < 20; i++) {
    const g = mk('leocast', 7000 + i);
    g.player.skills.magic = 10; g.player.stats.int = 40;
    check(can(g, 'magic_tower'), '왕도에서 입문 시험');
    run(g, 'magic_tower', rng);
    if (MP(g).tower) {
      passed++;
      check(can(g, 'magic_towerwork') && !can(g, 'magic_tower') && !can(g, 'magic_seek'), '견습이 되면 탑 수업');
      const b = g.player.skills.magic; run(g, 'magic_towerwork', rng);
      check(g.player.skills.magic > b, '탑 수업으로 는다');
    } else { failed++; check(!can(g, 'magic_tower'), '떨어지면 한 해 뒤에'); }
    check(g.player.money === 95, '응시료 5닢');
  }
  check(passed >= 3 && failed >= 2, `시험은 붙기도 떨어지기도 (${passed}/${failed})`);
  const g = mk('serenia'); check(!can(g, 'magic_tower'), '세레니아에서는 이 시험이 아님');
  g.player.money = 2; L(g).place = 'leocast'; check(!can(g, 'magic_tower'), '응시료가 없으면 못 봄');
}

// 4. 헌책 마법서: 책방 있는 고장에서 사고, 적힌 데까지만
{
  const g = mk('harfen'), rng = makeRng({ s: 9 });
  check(can(g, 'magic_bookshop') && !can(g, 'magic_book'), '하르펜 헌책방');
  run(g, 'magic_bookshop', rng);
  check(!!MP(g).book && g.player.money < 100 && can(g, 'magic_book') && !can(g, 'magic_alone'), '책을 사면 읽기');
  const b = g.player.skills.magic; for (let i = 0; i < 5; i++) run(g, 'magic_book', rng);
  check(g.player.skills.magic > b, '책으로 는다');
  g.player.skills.magic = MP(g).book.cap; const t = run(g, 'magic_book', rng);
  check(/더 얻을 것이 없다/.test(t), '책의 끝');
  check(can(g, 'magic_bookshop'), '더 나은 책');
  const g2 = mk('solaris'); check(!can(g2, 'magic_bookshop'), '성도에서는 마법서를 안 판다');
}

// 5. 서클 문턱 장면: 돌파·스승 손·기다리기. 마지막은 무난
{
  const e = EVENTS.find((x) => x.id === 'magic_gate');
  const g = mk('fr_moor'); g.player.mana = 60; g.player.skills.magic = 13.5;
  check(e.cond(g), '문턱 바로 아래면 문턱 장면');
  const ctx = e.prepare(g, makeRng({ s: 1 }));
  const text = e.text(g, ctx);
  check(ctx.n === 1 && /1서클/.test(text) && !BAD.test(text), `문턱 글: ${text}`);
  check(!e.cond(g), '한 번 본 뒤 쉼');
  let ok = 0, bad = 0;
  for (let i = 0; i < 40; i++) {
    const h = mk('fr_moor'); h.player.mana = 300; h.player.skills.magic = 43; h.player.stats.wil = 30;
    const c = e.prepare(h, makeRng({ s: 1 }));
    check(c.n === 3, '3서클 문턱');
    const out = e.choices[0].run(h, makeRng({ s: 100 + i }), c);
    check(!BAD.test(out), `문턱 결과 글: ${out}`);
    if (circleOf(h) === 3) ok++; else bad++;
  }
  check(ok >= 5 && bad >= 5, `돌파는 될 때도 안 될 때도 (${ok}/${bad})`);
  const h = mk('fr_moor'); h.player.mana = 300; h.player.skills.magic = 43; const c = e.prepare(h, makeRng({ s: 2 }));
  check(!e.choices[1].show(h, c), '스승이 없으면 스승 손 고르기 숨김');
  const m0 = h.player.money, out = e.choices[e.choices.length - 1].run(h, makeRng({ s: 3 }), c);
  check(h.player.money === m0 && h.player.injuries.length === 0 && !BAD.test(out), '기다리기는 무난');
  const hi = mk('fr_moor'); hi.player.mana = 999; hi.player.skills.magic = 91;
  check(!e.cond(hi), '7서클 문턱은 장면으로 밀지 않음');
}

// 6. 정체: 마력이 넘치면 배움이 빨라지고, 오래 그대로면 정체 장면
{
  const g = mk('fr_moor'); g.player.mana = 10;
  check(press(g) === 1, '마력이 모자라면 밀어 줌 없음');
  g.player.mana = 500; check(press(g) > 1.2 && press(g) <= 1.35, `넘치는 마력 ${press(g)}`);
  const e = EVENTS.find((x) => x.id === 'magic_stuck');
  MP(g).skillAt = { v: 0, at: g.date.year * 12 + g.date.month - 30 };
  check(e.cond(g), '두 해 넘게 그대로면 정체 장면');
  const ctx = e.prepare(g, makeRng({ s: 1 }));
  check(!BAD.test(e.text(g, ctx)), '정체 글');
  check(!e.cond(g), '정체 장면 쉼');
  const m0 = g.player.money, out = e.choices[e.choices.length - 1].run(g, makeRng({ s: 3 }), ctx);
  check(g.player.money === m0 && !BAD.test(out), '그냥 두기는 무난');
}

// 7. 화면 정보
{
  const g = mk('fr_moor');
  const info = magicPathInfo(g);
  check(info.awakened && info.next.circle === 1 && info.next.needSkill === CIRCLE_SKILL[1] && info.next.needMana === CIRCLE_MANA[1], 'magicPathInfo 다음 문턱');
  check(/가르쳐 줄 사람이 없다/.test(info.blocked) && info.where === null, `막힌 까닭: ${info.blocked}`);
  const pm = pathInfo(g).find((x) => x.id === 'magic');
  check(/마법 스승 찾기/.test(pm?.learn ?? ''), `내 길 화면 배울 곳: ${pm?.learn}`);
  const r4 = makeRng({ s: 4 });
  while (!MP(g).teacher) run(g, 'magic_seek', r4);
  check(magicPathInfo(g).where?.kind === 'teacher', '스승이 생기면 배우는 곳');
  check(!/스승 없이/.test(pathInfo(g).find((x) => x.id === 'magic')?.block ?? ''), '스승 있으면 혼자로는 더디다 뗌');
  // 대를 이으면 새로
  for (const f of HOOKS.heir) { if (f.toString().includes('mpath')) f(g); }
  check(!MP(g).teacher && !MP(g).book, '대를 이으면 배우는 곳 새로');
}

console.log(fail ? `magicpathtest: ${fail}개 실패` : 'magicpathtest: 모두 통과', `${((Date.now() - T0) / 1000).toFixed(1)}초`);
if (fail) process.exit(1);
