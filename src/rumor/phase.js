// 54단계 도우미3: 세상 일이 오래 이어질 때(전쟁 몇 해, 흉년 두 해, 왕의 병) 달마다 같은 줄 대신 '시작·한창·지침·끝 무렵'으로 진행되는 줄.
// 언제 시작했는지는 g.longRun = { 일 이름: 시작한 달 }에 적는다(끝나면 지움). 다른 갈래를 가져오지 않는다.
//   since(g, key) 몇 달째인가 · phaseOf(지난 달, 끝 무렵인가) 'start'|'peak'|'tired'|'end' · byTurn(g, 글들, n) n달마다 돌려 쓰기
import { HOOKS } from '../hooks.js';

const mi = (g) => g.date.year * 12 + g.date.month;
const ON = {
  famine: (g) => !!g.world?.famine,
  plague: (g) => !!g.world?.plague,
  balhart: (g) => !!g.realm?.balhart?.war,
  north: (g) => !!g.realm?.north?.war,
  kingill: (g) => g.realm?.ruler === 'oswald' && (g.realm?.king?.health ?? 100) < 25,
  civilwar: (g) => g.realm?.succession === 'civilwar',
  brink: (g) => !g.realm?.balhart?.war && (g.realm?.balhart?.tension ?? 0) > 70,
  massing: (g) => !g.realm?.north?.war && !g.realm?.north?.fallen && (g.realm?.north?.garbes ?? 0) > 60,
};
export function trackRuns(g) {
  if (!g?.date) return;
  const s = (g.longRun ??= {}), now = mi(g);
  for (const [k, fn] of Object.entries(ON)) {
    let on = false;
    try { on = fn(g); } catch { on = false; }
    if (on && s[k] == null) s[k] = now;
    else if (!on && s[k] != null) delete s[k];
  }
}
HOOKS.afterMonth.push((g) => trackRuns(g));
HOOKS.newGame.push((g) => { g.longRun = {}; });

/** 그 일이 몇 달째인가 (적힌 게 없으면 0) */
export function since(g, key) {
  const at = g?.longRun?.[key];
  return at == null ? 0 : Math.max(0, mi(g) - at);
}
/** 시작(두 달 안)·끝 무렵·지침(열여덟 달 넘게)·한창 */
export function phaseOf(elapsed, nearEnd = false) {
  if (elapsed <= 2) return 'start';
  if (nearEnd) return 'end';
  if (elapsed >= 18) return 'tired';
  return 'peak';
}
/** n달마다 다음 글로 (같은 철에 같은 줄이 달마다 서지 않게) */
export const byTurn = (g, list, n = 2, salt = 0) => (list?.length ? list[(Math.floor(mi(g) / n) + salt) % list.length] : '');
/** 몇 해째 (열두 달 넘으면 '두 해째'처럼) */
export const yearsWord = (m) => ['한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'][Math.min(9, Math.floor(m / 12))] + ' 해째';
