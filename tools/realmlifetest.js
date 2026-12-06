import './lsshim.js';
import '../src/content.js';
// 60단계 도우미3: 다른 나라 살림 사건 점검 (1분 안)
import { newGame } from '../src/game.js';
import { L } from '../src/adventure/core.js';
import { EVENTS } from '../src/events/core.js';
import { crimeState } from '../src/crime.js';
import { makeRng } from '../src/rng.js';
import { PLACES } from '../src/places.js';
import { REALM_LIFE, realmLifeInfo, RL } from '../src/realmlife/index.js';

const T0 = Date.now();
let fail = 0;
const check = (ok, msg) => { if (!ok) { fail++; console.log('FAIL', msg); } };
const BAD = /undefined|NaN|\[object|null(?![가-힣])|\(으\)|을\(를\)|이\(가\)|은\(는\)/;
const HOME = { valhart: 'eisen', holy: 'solaris', serenia: 'serenia', free: 'barka', elf: 'silverleaf', dwarf: 'hammer', beast: 'fur', sea: 'saltmare', march: 'graubel' };
const mk = (place) => {
  const g = newGame({ name: '하린', sex: 'f', familyId: 'farmer', mode: 'free', seed: 6001 });
  for (const p of g.people) p.ageMonths += 25 * 12;
  g.date.year += 25; (g.flags ??= {}).adult = true;
  L(g).place = place; L(g).travel = null; crimeState(g).jailed = null; g.pendingEvent = null;
  g.player.money = 100;
  return g;
};
// pickEvent와 같은 차례: prepare → 본 수 +1 → text
const fire = (g, e) => { const ctx = e.prepare ? e.prepare(g, makeRng({ s: 7 })) ?? {} : {}; (g.evSeen ??= {})[e.id] = (g.evSeen[e.id] ?? 0) + 1; return { ctx, text: e.text(g, ctx) }; };

// 1. 아홉 나라 모두 살림 사건이 있고, 그 나라에서만 뜬다
let total = 0;
for (const [realm, list] of Object.entries(REALM_LIFE)) {
  check(list.length >= (realm === 'march' ? 4 : 10), `${realm} 살림 사건 ${list.length}`);
  check(PLACES[HOME[realm]]?.realm === realm, `${realm} 대표 고장`);
  const kinds = new Set(list.map((d) => d.kind));
  check(realm === 'march' || kinds.size >= 6, `${realm} 갈래 종류 ${[...kinds]}`);
  for (const d of list) {
    total++;
    const e = EVENTS.find((x) => x.id === d.id);
    check(!!e, `${d.id} 사건이 없다`);
    if (!e) continue;
    const g = mk(HOME[realm]);
    g.date.month = d.months?.[0] ?? 5;
    check(e.cond(g), `${d.id} 그 나라·그 철에 안 뜬다`);
    const ern = mk('ern'); ern.date.month = g.date.month;
    check(!e.cond(ern), `${d.id} 에른에서도 뜬다`);
    if (d.months) { const off = mk(HOME[realm]); off.date.month = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].find((m) => !d.months.includes(m)); check(!e.cond(off), `${d.id} 철이 아닌데 뜬다`); }
    // 처음 글과 두 번째 글이 다르다, 글이 깨지지 않는다
    const a = fire(g, e), b = fire(g, e);
    check(a.text !== b.text && !BAD.test(a.text) && !BAD.test(b.text), `${d.id} 두 번째 글 ${b.text.slice(0, 40)}`);
    check(d.choices.length >= 2 && !d.choices.at(-1).need, `${d.id} 마지막 고르기는 돈 안 드는 무난한 쪽`);
    // 고르기마다 결과 글, 돈은 음수가 되지 않는다
    d.choices.forEach((c, i) => {
      const h = mk(HOME[realm]); h.player.money = c.need ? c.need : 0;
      const ctx = fire(h, e).ctx;
      const out = e.choices[i].run(h, makeRng({ s: 11 + i }), ctx);
      check(typeof out === 'string' && out.length > 5 && !BAD.test(out), `${d.id} ${c.l} → ${out}`);
      check(h.player.money >= 0, `${d.id} ${c.l} 돈 ${h.player.money}`);
      const label = typeof e.choices[i].label === 'function' ? e.choices[i].label(h, ctx) : e.choices[i].label;
      check(!BAD.test(label), `${d.id} 고르기 이름 ${label}`);
    });
  }
}
check(total >= 80, `살림 사건 수 ${total}`);
// 2. 돈 모자라면 돈 드는 고르기는 안 보인다
{
  const d = REALM_LIFE.valhart.find((x) => x.id === 'rl_vh_levy'), e = EVENTS.find((x) => x.id === d.id);
  const g = mk('eisen'); g.player.money = 3;
  const i = d.choices.findIndex((c) => c.need);
  check(e.choices[i].show && !e.choices[i].show(g), '돈 모자라도 은화 고르기가 보인다');
}
// 3. 화면용 요약
{
  const g = mk('hammer'); g.date.month = 11;
  const e = EVENTS.find((x) => x.id === 'rl_dw_forge'); const ctx = fire(g, e).ctx; e.choices[0].run(g, makeRng({ s: 3 }), ctx);
  const info = realmLifeInfo(g);
  check(info.realm === 'dwarf' && info.here === 1 && info.total >= 10 && info.recent.length === 1 && info.recent[0].kind, `realmLifeInfo ${JSON.stringify(info)}`);
  check(RL(g).seen.rl_dw_forge === 1, '겪은 수');
}
console.log(fail ? `realmlifetest: 실패 ${fail}` : `realmlifetest: 통과 (${Date.now() - T0}ms)`);
process.exit(fail ? 1 : 0);
