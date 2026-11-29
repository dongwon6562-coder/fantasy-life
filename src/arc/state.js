// 어른 삶의 높낮이 (53단계 도우미4): 상태와 공통 도우미.
// game.arc 하나에 담는다.
//   phase: 'calm' 조용한 철 | 'crisis' 고비 철 | 'after' 고비가 막 끝난 한두 달
//   kind·sub·start·len·step·score·flags: 지금 고비 / out: 끝맺음(맺는 달에 정해 둔다)
//   nextAt: 다음 큰 고비가 올 수 있는 달, smallAt: 다음 작은 고비(한 달짜리)가 올 수 있는 달
//   past: 지난 고비 [{ name, kind, y, end }], seen: 일 결과 글을 본 적 있나 { 해시: 1 }, year: 올해의 일터 사정
import { HOOKS } from '../hooks.js';
import { L, canSpend, spend } from '../adventure/core.js';
import { playerAge, me, byId } from '../game.js';
import { isJailed } from '../crime.js';
import { makeRng } from '../rng.js';

export const mi = (g) => g.date.year * 12 + g.date.month;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const ADULT = 18;

export function fresh() {
  return { v: 1, phase: 'calm', kind: null, sub: null, start: 0, len: 0, step: 0, score: 0, flags: {}, out: null, startedAt: -1, endAt: -99, endName: null, endLine: null, nextAt: null, smallAt: null, past: [], seen: {}, seenN: 0, year: null, smalls: 0 };
}
export const A = (g) => {
  if (!g.arc) g.arc = fresh();
  return g.arc;
};

/** 고비를 시작할 수 없는 처지: 길 위, 감옥, 노예, 군대, 원정, 대 잇기 중 */
export const busy = (g) => !!(g.over || L(g).travel || L(g).heirPending || isJailed(g) || g.bondage?.slave || g.army?.service || g.army?.campaign || g.army?.captive || g.explore?.exp);
export const grown = (g) => playerAge(g) >= ADULT;

// 이 고비만의 난수(저장된 흐름을 흔들지 않게 화면에서 쓸 때)
export const ownRng = (g, salt = 0) => makeRng({ s: ((g.rngState?.s ?? 91) ^ Math.imul(mi(g) * 131 + salt + 977, 2654435761)) | 0 });

/* ---------- 사람 ---------- */
export const spouseOf = (g) => { const s = byId(g, me(g)?.spouseId); return s && s.alive && !s.away ? s : null; };
export const kidsOf = (g) => g.people.filter((p) => p.alive && !p.isPlayer && !p.away && (p.fatherId === g.player.id || p.motherId === g.player.id));
export const parentsOf = (g) => [me(g)?.fatherId, me(g)?.motherId].map((id) => byId(g, id)).filter((p) => p && p.alive && !p.away);
export const ageOf = (p) => Math.floor((p?.ageMonths ?? 0) / 12);
export const friendOf = (g) => g.people.filter((p) => p.known && p.alive && !p.away && !p.isPlayer && (p.affection ?? 0) >= 20 && !g.player.familyIds.includes(p.id) && p.id !== me(g)?.spouseId).sort((a, b) => b.affection - a.affection)[0] ?? null;
export const fond = (p, n) => { if (p) p.affection = clamp((p.affection ?? 0) + n, -100, 100); };
export const byPid = (g, id) => (id != null ? byId(g, id) : null);

/* ---------- 돈 ---------- */
// 쓸 수 있는 돈(부모님 집이면 집안 돈 절반까지)
export const means = (g) => g.player.money + (L(g).home === 'family' ? Math.floor(g.player.familyMoney * 0.5) : 0);
/** 쓸 수 있는 돈의 몫, 적어도 lo, 많아야 hi */
export const share = (g, frac, lo = 3, hi = 9999) => clamp(Math.round(means(g) * frac), lo, hi);
export const pay = (g, n) => (n <= 0 ? true : canSpend(g, n) ? spend(g, n) : false);
/** 있는 만큼만 잃는다. 잃은 액수를 돌려준다 */
export const lose = (g, n) => { const m = Math.max(0, Math.min(g.player.money, Math.round(n))); g.player.money -= m; return m; };
export const earn = (g, n) => { const m = Math.max(0, Math.round(n)); g.player.money += m; return m; };
export const statDown = (g, id, n) => { const s = g.player.stats; if (s[id] != null) s[id] = Math.max(1, s[id] - n); };

/* ---------- 저장과 대 잇기 ---------- */
HOOKS.newGame.push((g) => { g.arc = fresh(); });
HOOKS.migrate.push((g) => {
  const d = fresh();
  g.arc = Object.assign(d, g.arc ?? {});
  g.arc.flags ??= {};
  g.arc.past ??= [];
  g.arc.seen ??= {};
});
// 대를 이으면 새 사람의 삶은 조용한 철부터. 지난 고비 기록은 앞 세대 것이라 비운다.
HOOKS.heir.push((g) => {
  const a = A(g), keep = a.seen;
  g.arc = Object.assign(fresh(), { seen: keep, seenN: a.seenN });
});
