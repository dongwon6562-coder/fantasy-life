// 이야기 앞뒤 맞추기 (62단계 헤드): 장면마다 따로 묻던 '그 사람이 살아 있나, 이미 만났나, 나이·있는 곳·철이 맞나'를 한곳에서 본다.
// 쓰는 법
//   1) 사건(EVENTS)·장면(defineScene)에 fit을 적으면 뜨기 직전에 여기서 걸러진다. 안 맞으면 뜨지 않는다.
//      fit: { age: [7, 8], season: ['spring'], place: ['ern'], notPlace: ['harfen'], who: (g, s) => 사람 id 또는 [id…] (모두 살아 있어야 함), met: false (who를 아직 몰라야 함) }
//      fit은 (g, s) => 객체로 적어도 된다. s는 장면이면 장면 데이터, 사건이면 undefined.
//   2) 한 죽음에 장례는 한 번: 장례·임종 뒤 장면을 띄우기 전에 rested(g, id, 'funeral')를 보고, 치렀으면 rest(g, id, 'funeral')로 적는다.
//      무엇을 치렀나는 'funeral'(장례)·'keepsake'(유품)·'estate'(유산 나눔) 셋만 쓴다.
//   3) 못 하는 일: 할 일(ACTIONS)에 block: (g) => '까닭 한 줄' | null 을 적으면 목록에서 빠지고 blockedActions(g)에 까닭과 함께 나온다 (화면은 흐리게).
//   4) 내 삶의 큰일: bigMoment(g, {...})로 적으면 연대기에 남고 이번 달 맨 위 큰 카드로 뜬다 (bigNow).
import { HOOKS } from './hooks.js';

const person = (g, id) => g.people.find((p) => p.id === id);
export const ageOf = (g) => Math.floor((person(g, g.player.id)?.ageMonths ?? 0) / 12);
export const seasonOf = (m) => (m <= 2 || m === 12 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn');
/** 이 사건을 몇 번째 보나 (0이 처음). 글을 n갈래 적어 두고 [글들][nth(g, id, n)]로 고른다: 처음은 첫 글, 그 뒤는 나머지를 돌린다. 사건의 text·run에서 부른다(evSeen은 뜰 때 하나 는다) */
export const nth = (g, id, n) => { const k = Math.max(0, (g.evSeen?.[id] ?? 1) - 1); return k === 0 ? 0 : 1 + ((k - 1) % (n - 1)); };
const monthNo = (g) => g.date.year * 12 + g.date.month;

/** 안 맞으면 까닭('age'|'season'|'place'|'dead'|'met'), 맞으면 null */
export function misfit(g, def, s) {
  const f = typeof def?.fit === 'function' ? def.fit(g, s) : def?.fit;
  if (!f) return null;
  const age = ageOf(g), here = g.life?.place ?? 'ern';
  if (f.age && (age < f.age[0] || age > (f.age[1] ?? Infinity))) return 'age';
  if (f.season && !f.season.includes(seasonOf(g.date.month))) return 'season';
  if (f.place && !f.place.includes(here)) return 'place';
  if (f.notPlace && f.notPlace.includes(here)) return 'place';
  if (f.who) {
    const w = f.who(g, s);
    for (const id of Array.isArray(w) ? w : [w]) {
      const p = person(g, id);
      if (!p || !p.alive) return 'dead';
      if (f.met === false && p.known) return 'met';
    }
  }
  return null;
}

/* ---------- 한 죽음에 한 번 ---------- */
export const rested = (g, id, what = 'funeral') => !!g.fit?.rest?.[id]?.[what];
export function rest(g, id, what = 'funeral') { ((g.fit ??= {}).rest ??= {})[id] = { ...(g.fit.rest[id] ?? {}), [what]: monthNo(g) }; }

/** 그 사람이 떠난 지 몇 달 (살아 있으면 -1) */
export function goneAgo(g, p) { if (!p || p.alive) return -1; const h = p.history?.[p.history.length - 1]; return h ? Math.max(0, monthNo(g) - (h.y * 12 + h.m)) : 999; }
/* ---------- 같은 축제는 한 해에 한 장면 ---------- */
// 봉인제·망자의 밤·수확제를 마을 사건(events)·축제 장면(rites)·신앙의 축일(faith)이 따로 띄워 같은 밤이 두 번 오던 것 (62단계)
const FEAST = [[/봉인/, 'seal'], [/망자/, 'dead'], [/수확|추수/, 'harvest']];
const feastKey = (name) => FEAST.find(([re]) => re.test(name))?.[1] ?? name;
export const feastSeen = (g, name) => g.fit?.feast?.[feastKey(name)] === g.date.year;
export function feastMark(g, name) { ((g.fit ??= {}).feast ??= {})[feastKey(name)] = g.date.year; }

/* ---------- 내 삶의 큰일 ---------- */
/** kind: 'jail'|'sick'|'death'|'teacher'|'fight'|'wed'|'birth'|… · title 짧은 제목 · text 한두 문장 · who 사람 id · tone: 'good'|'bad'|'grave' · todo: 이어서 할 일 id */
export function bigMoment(g, { kind, title, text, who = null, tone = 'good', todo = null }) {
  const st = (g.fit ??= {}), t = monthNo(g);
  st.big = (st.big ?? []).filter((b) => t - b.t < 24);
  if (st.big.some((b) => b.t === t && b.kind === kind && b.who === who)) return; // 같은 달 같은 일은 한 번만
  st.big.push({ t, turn: st.turn ?? 0, kind, title, text, who, tone, todo });
  g.chronicle.push({ y: g.date.year, m: g.date.month, text: `${title}. ${text}`, rel: 100, big: true });
}
/** 이번 달 화면에 크게 보일 일들: 지난 '이 달을 보낸다'부터 지금까지 적힌 것 (행동 중에 적혀도, 달이 넘어간 뒤 사건에서 적혀도 다음에 달을 보낼 때까지 보인다) */
export const bigNow = (g) => (g.fit?.big ?? []).filter((b) => b.turn === (g.fit.turn ?? 0));
/** endMonth 맨 앞에서 한 번 */
export const nextTurn = (g) => { (g.fit ??= {}).turn = (g.fit.turn ?? 0) + 1; };

HOOKS.heir?.push((g, rng, old) => {
  if (g.fit) g.fit.big = [];
  if (old?.id != null) { rest(g, old.id, 'funeral'); rest(g, old.id, 'keepsake'); rest(g, old.id, 'estate'); } // 앞 주인의 장례·유품·유산은 대를 잇는 장면에서 치렀다
});
