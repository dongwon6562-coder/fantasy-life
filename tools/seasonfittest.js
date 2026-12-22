import './lsshim.js';
import '../src/content.js';
// 62단계 도우미3: 때와 곳의 앞뒤. 철·달·고장·조사가 맞는 글이 나오는지, 아이가 식구를 돌볼 수 있는지, 큰 순간이 남는지 본다.
import { newGame, availableActions, playerAge, circleOf, CIRCLE_MANA, CIRCLE_SKILL } from '../src/game.js';
import { ACTIONS } from '../src/actions.js';
import { EVENTS } from '../src/events/core.js';
import { PLACES } from '../src/places.js';
import { makeRng } from '../src/rng.js';
import { L } from '../src/adventure/core.js';
import { fixSetting, settingAt } from '../src/narrative/setting.js';
import { pickLine } from '../src/narrative/text.js';
import * as T from '../src/narrative/actions-text.js';
import { tailFor } from '../src/arc/vary.js';
import { A } from '../src/arc/state.js';
import { feastSeen, feastMark, seasonOf, nth } from '../src/fit.js';
import { HS } from '../src/health/state.js';
import { careHint } from '../src/health/child.js';
import { magicMoments, CHILD_CAP } from '../src/magic/moments.js';
import { byId } from '../src/npc.js';

let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.error('✗', m); } };
const ev = (id) => EVENTS.find((e) => e.id === id);
const at = (g, y) => { byId(g, g.player.id).ageMonths = y * 12; };
const mk = (familyId = 'farmer', seed = 7) => newGame({ name: '하린', sex: 'f', familyId, mode: 'free', seed });

// 1. 고장 갈래와 '마을 …' 바꾸기
for (const [p, s] of [['ern', 'village'], ['leocast', 'city'], ['portel', 'harbor'], ['silverleaf', 'forest'], ['fr_moor', 'wild'], ['gorge', 'city'], ['hammer', 'mine'], ['post', 'harbor']]) ok(settingAt(p) === s, `settingAt ${p} → ${settingAt(p)}`);
{
  const g = mk();
  ok(fixSetting(g, '마을 어귀에 섰다.') === '마을 어귀에 섰다.', '에른에서는 그대로');
  L(g).place = 'leocast';
  ok(fixSetting(g, '마을 어귀에 밧줄이 쳐졌다.') === '성문 앞에 밧줄이 쳐졌다.', '왕도의 마을 어귀');
  ok(fixSetting(g, '마을 사람들이 왔다.') === '동네 사람들이 왔다.', '왕도의 마을 사람');
  ok(fixSetting(g, '마을 변두리의 마법사') === '성벽 밑 변두리의 마법사', '왕도의 변두리');
  for (const t of ['에른 마을 어귀에서', '이웃 마을 사람들이', '불탄 마을 밖으로', '그 마을 사람은']) ok(fixSetting(g, t) === t, `다른 마을은 그대로: ${t} → ${fixSetting(g, t)}`);
  L(g).place = 'portel';
  ok(fixSetting(g, '온 마을이 조용했다') === '온 항구가 조용했다', `조사도 함께: ${fixSetting(g, '온 마을이 조용했다')}`);
}
// 2. 도시·항구의 쉬기·몸 단련에 논밭이 없고, 고를 글이 모자라지 않는다
for (const place of ['leocast', 'portel', 'ern']) for (const [name, pool] of [['REST', T.REST], ['TRAIN_BODY', T.TRAIN_BODY], ['DAY_LABOR', T.DAY_LABOR]]) for (const y of [5, 9, 14, 30, 60]) {
  const g = mk(); L(g).place = place; at(g, y);
  const rng = makeRng({ s: y * 7 + 1 }), seen = new Set();
  for (let i = 0; i < 60; i++) { g.date.month = (i % 12) + 1; const t = pickLine(g, rng, pool); if (t) seen.add(t); if (place !== 'ern' && /헛간|짚단|개울|밭에서|뒷산|들판|맷돌/.test(t)) ok(false, `${place} ${name}: ${t}`); }
  ok(seen.size >= (name === 'DAY_LABOR' ? 2 : 4), `${place} ${name} ${y}살 글 ${seen.size}`);
}
// 3. 옥살이·종살이 꼬리의 철
{
  const WRONG = { spring: /찜통|모기|성에|낙엽|눈이/, summer: /성에|서리|입김|낙엽|눈이/, autumn: /찜통|모기|꽃 냄새|성에/, winter: /찜통|모기|꽃|낙엽|땀/ };
  for (const cat of ['jail', 'bond']) for (let m = 1; m <= 12; m++) for (let i = 0; i < 40; i++) {
    const g = mk(); at(g, 25); g.date.month = m;
    const t = tailFor(g, makeRng({ s: i * 31 + m }), cat, A(g));
    ok(!WRONG[seasonOf(m)].test(t), `${m}월 ${cat}: ${t}`);
    if (cat === 'bond') ok(!/간수|감방|창살|옥/.test(t), `종살이에 옥 글: ${t}`);
  }
}
// 4. 부모의 병은 앓은 철의 말로 끝난다
for (const m of [1, 4, 7, 10]) for (const survive of [true, false]) {
  const g = mk(); at(g, 10); g.date.month = m;
  g.chains = { illness: { stage: 2, at: 0, data: { id: byId(g, g.player.id).motherId, care: 2 } } };
  const e = ev('chain_illness_end'), t = e.text(g, { survive });
  const all = `${typeof e.title === 'string' ? e.title : ''} ${t}`;
  ok(e.title !== '봄' && (m === 4 || !/봄|얼음/.test(all)), `${m}월 병의 끝: ${all}`);
}
// 5. 같은 축제는 한 해 한 번, 국상 뒤 대관
{
  const g = mk(); at(g, 20); g.date.month = 2;
  ok(ev('night_of_dead').cond(g), '망자의 밤이 뜰 수 있다');
  feastMark(g, '망자의 밤');
  ok(!ev('night_of_dead').cond(g) && feastSeen(g, '망자의 밤'), '이미 지낸 밤은 또 오지 않는다');
  g.date.year++; ok(ev('night_of_dead').cond(g), '다음 해에는 다시');
  const r = g.realm, now = g.date.year * 12 + g.date.month;
  r.king = { ...(r.king ?? {}), alive: false, diedAt: now, name: '왕' }; r.succession = 'settled'; r.ruler = 'erik'; r.crownedAt = now;
  ok(ev('king_mourning').cond(g) && !ev('coronation').cond(g), '국상이 먼저');
  g.flags = { ...g.flags, world_ev_king_mourning: true }; ok(ev('coronation').cond(g), '국상을 치르면 대관');
  g.flags = { ...g.flags, world_ev_king_mourning: false, world_ev_coronation: true }; ok(!ev('king_mourning').cond(g), '대관 뒤에 국상은 없다');
}
// 6. 거듭 듣는 이야기는 다른 글
for (const id of ['bard', 'old_soldier', 'noah_scholar', 'wounded_traveler']) {
  const g = mk(); at(g, 12); (g.evSeen ??= {})[id] = 1; const a = ev(id).text(g, {}); g.evSeen[id] = 2; const b = ev(id).text(g, {});
  ok(nth(g, id, 2) === 1 && a !== b && b, `${id} 두 번째`);
}
// 7. 아이가 앓는 어머니를 돌본다
for (const place of ['ern', 'leocast']) {
  const g = mk(); at(g, 8); L(g).place = place;
  const mo = byId(g, byId(g, g.player.id).motherId); mo.place = place;
  const s = { id: 1, kind: 'fever', who: mo.id, sev: 50, peak: 50, months: 0, start: 0, treat: null };
  HS(g).sick.push(s);
  const ids = () => ACTIONS.filter((a) => /^health_kid/.test(a.id) && a.available(g)).map((a) => a.id);
  ok(ids().length === 3, `${place} 여덟 살 돌보기 ${ids()}`);
  ok(/간병/.test(careHint(g)) && !/치료 구하기/.test(careHint(g)), '아이에게 맞는 안내');
  const run = (id, r) => ACTIONS.find((a) => a.id === id).run(g, r);
  const t = run('health_kid_nurse', makeRng({ s: 1 })); ok(s.sev < 50 && t.includes(mo.name) && !/undefined|NaN|\[object/.test(t), `간병: ${t}`);
  const v = s.sev; run('health_kid_nurse', makeRng({ s: 2 })); ok(s.sev === v, '한 달에 한 번만 듣는다');
  g.player.familyMoney = 50; const c = run('health_kid_call', makeRng({ s: 3 })); ok(s.treat && g.player.familyMoney < 50 && !/undefined|NaN/.test(c), `의원: ${c}`);
  s.treat = null; g.player.familyMoney = 0; let got = 0; for (let i = 0; i < 40; i++) { s.treat = null; run('health_kid_call', makeRng({ s: i * 97 + 5 })); got += s.treat ? 1 : 0; } ok(got > 0 && got < 40, `돈 없이 매달리기 ${got}/40`);
  got = 0; for (let i = 0; i < 40; i++) { s.treat = null; const h = run('health_kid_herb', makeRng({ s: i * 97 + 5 })); got += s.treat ? 1 : 0; ok(!/undefined|NaN/.test(h), h); } ok(got > 10 && got < 40, `풀 구하기 ${got}/40`);
  at(g, 13); ok(ids().join() === 'health_kid_nurse', '열세 살은 간병만(나머지는 치료 구하기)');
}
// 8. 일찍 깨어난 아이는 조금씩 늘되 1서클은 못 넘고, 깨어남과 서클은 큰 순간으로 남는다
{
  const g = mk(); at(g, 6); magicMoments(g);
  g.player.manaAwakened = true; g.player.mana = 2; g.player.manaPotential = 0.6; magicMoments(g); magicMoments(g);
  ok(g.fit.big.filter((b) => b.kind === 'awaken').length === 1, '깨어남은 한 번');
  const a = ACTIONS.find((x) => x.id === 'magic_play'), rng = makeRng({ s: 4 });
  ok(availableActions(g).some((x) => x.id === 'magic_play'), '여섯 살이 손끝 빛으로 논다');
  for (let i = 0; i < 72 && a.available(g); i++) { const t = a.run(g, rng); ok(!/undefined|NaN/.test(t), t); }
  ok(g.player.skills.magic > 2 && g.player.skills.magic < CIRCLE_SKILL[1] && g.player.skills.magic <= CHILD_CAP + 0.6, `여섯 해 솜씨 ${g.player.skills.magic}`);
  ok(circleOf(g) === 0, '혼자 놀아서는 서클이 없다');
  g.player.mana = CIRCLE_MANA[2] + 1; g.player.skills.magic = CIRCLE_SKILL[2] + 1; magicMoments(g);
  g.player.skills.magic = 1; magicMoments(g); g.player.skills.magic = CIRCLE_SKILL[2] + 1; magicMoments(g);
  ok(g.fit.big.filter((b) => b.kind === 'circle').length === 1 && g.chronicle.some((c) => /2서클에 오르다/.test(c.text)), '서클은 처음 오를 때만');
  const o = mk(); at(o, 30); o.player.manaAwakened = true; o.player.mana = 100; o.player.skills.magic = 50; magicMoments(o);
  ok(!(o.fit?.big ?? []).length, '옛 저장은 지금을 바탕으로');
}
console.log(bad ? `seasonfittest: ${bad}/${n} 어긋남` : `seasonfittest: ${n}개 모두 맞음`);
process.exit(bad ? 1 : 0);
