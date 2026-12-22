import './lsshim.js';
import '../src/content.js';
// 헛걸음 재기 (62단계 도우미4): 고르기 전에 이미 안 될 것이 정해진 할 일을 찾는다.
// 여러 집안의 삶을 무작위로 살며 할 일마다 그 자리에서 몇 번 해 본다(게임은 복사본). 한 번이라도 무언가 달라지면(돈·솜씨·사람·장면) 헛걸음이 아니다.
//   헛걸음 = 어느 주사위로도 지친 것 말고는 아무것도 달라지지 않거나, 뜬 장면의 선택지가 '그만둔다'뿐.
//   '가난' 줄은 주머니와 집안 돈을 0으로 두고 해 본 것.
// npm test에는 넣지 않는다. 직접 실행: node tools/futilewatch.js [해] [할 일마다 해 볼 자리 수]
import { newGame, endMonth, availableActions, slotsFor, playerAge, rngOf, me } from '../src/game.js';
import { ACTIONS } from '../src/actions.js';
import { makeRng } from '../src/rng.js';
import { FAMILIES } from '../src/data.js';
import { resolveEvent } from '../src/events.js';
import { L, SCENES } from '../src/adventure/core.js';

const YEARS = +(process.argv[2] ?? 30), CAP = +(process.argv[3] ?? 5);
const LEAVE = /^(그만|돌아|나간|나온|떠난|물러|다음에|구경만|아직|닫|됐다|그냥|안 |지나|아무것도|오늘은|발길|망설|마음을 접|내려놓|덮)|(그만둔다|돌아간다|돌아선다|돌아온다|나온다|나간다|물러난다|구경만 한다|다음에 온다|관둔다|않는다|지나친다|미룬다|덮는다|떠난다|둔다)\.?$/;
const IGN = new Set(['fatigue', 'stress']);
const TEXT = new Set(['fresh', 'seenLines', 'narr', 'lineMemory', 'rngState', 'seed', 'rng', ...(process.env.IGN ?? '').split(',')]); // 글을 돌려 쓰느라 적는 것
const top = (g) => Object.fromEntries(Object.entries(g).filter(([k]) => !TEXT.has(k)).map(([k, v]) => [k, JSON.stringify(k === 'player' ? Object.entries(v).filter(([x]) => !IGN.has(x)) : v)]));
const snap = (g) => { const t = top(g); return JSON.stringify(t); };
const seen = {}, bad = {};
function tryAct(g, a, poor) {
  const key = `${poor ? '가난' : '보통'}:${a.id}`; const c = (seen[key] ??= 0); if (c >= CAP) return;
  let txt = null;
  for (let r = 0; r < 10; r++) {
    const h = structuredClone(g);
    if (poor) { h.player.money = 0; h.player.familyMoney = 0; if (!availableActions(h).some((x) => x.id === a.id)) return; }
    const q0 = h.life.queue.length, before = snap(h);
    let t; try { t = a.run(h, makeRng({ s: 11 + r * 97 }), { id: a.id }); } catch (e) { t = `오류 ${e.message}`; }
    const q = h.life.queue[h.life.queue.length - 1];
    if (h.life.queue.length > q0 && q) {
      const def = SCENES[q.kind]; let cs = null;
      try { cs = typeof def.choices === 'function' ? def.choices(h, q.data ?? q) : def.choices; } catch { cs = null; }
      const labels = (cs ?? []).filter((x) => !x.show || (() => { try { return x.show(h, q.data ?? q); } catch { return true; } })()).map((x) => (typeof x === 'string' ? x : typeof x.label === 'function' ? '?' : x.label));
      if (!cs || labels.some((l) => !LEAVE.test(l ?? ''))) { txt = null; break; }
      txt = `[장면 ${q.kind}] ${labels.join(' / ')}`;
    } else if (snap(h) !== before) { txt = null; break; } else txt = String(t);
  }
  seen[key] = c + 1;
  if (txt != null) { const b = (bad[key] ??= { n: 0, ex: [] }); b.n++; if (b.ex.length < 2) b.ex.push(`${playerAge(g)}살 ${L(g).place} ${txt}`.slice(0, 200)); }
}
for (const [fi, f] of FAMILIES.entries()) {
  const g = newGame({ name: '하린', sex: fi % 2 ? 'm' : 'f', familyId: f.id, mode: 'free', seed: 62100 + fi });
  if (fi === 0 && process.env.KEYS) { const h = structuredClone(g); me(h).ageMonths = 240; const b = top(h); for (const id of ['rest', 'pray', 'wander']) { ACTIONS.find((x) => x.id === id).run(h, makeRng({ s: 1 }), { id }); } const c = top(h); console.log('달라진 칸', Object.keys({ ...b, ...c }).filter((k) => b[k] !== c[k])); }
  for (let mo = 0; mo < 12 * YEARS && !g.over; mo++) {
    const rng = rngOf(g), all = availableActions(g), acts = all.filter((a) => !a.needsTarget), ch = [];
    if (mo % 3 === 0 && slotsFor(g)) for (const a of acts) { tryAct(g, a, false); tryAct(g, a, true); }
    for (let i = 0; i < slotsFor(g); i++) { const a = g.player.fatigue > 70 ? acts.find((x) => x.id === 'rest') ?? acts[0] : rng.pick(acts); if (a) ch.push({ id: a.id }); }
    endMonth(g, ch);
    let k = 0;
    while (g.pendingEvent && k++ < 8) { const b = g.pendingEvent; resolveEvent(g, rngOf(g), rngOf(g).int(0, b.choices.length - 1)); if (g.pendingEvent === b) break; }
  }
}
const ids = new Set(Object.keys(seen).map((k) => k.slice(3)));
console.log(`해 본 할 일 ${ids.size}가지. 헛걸음 후보 ${Object.keys(bad).length}줄 (n/해 본 자리)`);
for (const [k, b] of Object.entries(bad).sort((a, z) => (z[1].n / seen[z[0]]) - (a[1].n / seen[a[0]]))) { console.log(`  ${b.n}/${seen[k]} ${k}`); for (const e of b.ex) console.log(`      ${e}`); }
