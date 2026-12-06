// 같은 장면 덜 보기 (59단계 도우미4): 어른 삶·생산 장면이 함께 쓰는 작은 도구.
//  - seen(g, key): 이 사람이 이 장면(또는 장면의 한 갈래)을 몇 번 보았나. mark(g, key)로 센다.
//  - rested(g, key, months): 마지막으로 본 지 months달이 지났나 (쉼).
//  - firstOr(g, key, long, short): 처음엔 긴 글, 다음부터 짧은 글.
//  - turn(g, key, arr): 글 갈래를 차례로 돌려 쓴다 (같은 글이 붙어 나오지 않게).
// 상태 g.fresh { n:{key:보인 수}, at:{key:마지막 달}, t:{key:돌림 자리} }. 대를 이으면 본 수는 새로 시작하되(새 사람이 처음 보는 것), 쉼은 남긴다.
import { HOOKS } from '../hooks.js';

const mi = (g) => g.date.year * 12 + g.date.month;
export function freshState(g) {
  g.fresh ??= {};
  const f = g.fresh;
  f.n ??= {}; f.at ??= {}; f.t ??= {};
  return f;
}
const F = freshState;
export const seen = (g, key) => F(g).n[key] ?? 0;
export function mark(g, key) { const f = F(g); f.n[key] = (f.n[key] ?? 0) + 1; f.at[key] = mi(g); return f.n[key]; }
export const lastAt = (g, key) => F(g).at[key] ?? -999;
export const rested = (g, key, months) => mi(g) - lastAt(g, key) >= months;
export const firstOr = (g, key, long, short) => (seen(g, key) > 0 ? short : long);
export function turn(g, key, arr) {
  if (!arr?.length) return '';
  const t = F(g).t;
  t[key] = ((t[key] ?? -1) + 1) % arr.length;
  return arr[t[key]];
}
// 장면 정의의 text를 감싸, 처음 본 뒤에는 짧은 글을 쓴다. short(g, s, n)이 null이면 원래 글.
// 한 번 그린 장면을 다시 그릴 때(화면이 몇 번 부르는 일) 세지 않도록, 장면 객체(s)에 표시를 남긴다.
export function shortenAfterFirst(def, key, short) {
  if (!def || def.__fresh) return;
  def.__fresh = true;
  const prev = def.text;
  def.__origText = prev;
  def.text = function (g, s) {
    const k = typeof key === 'function' ? key(g, s) : key;
    if (!k) return prev.call(this, g, s);
    if (s && s.__seenN == null) { s.__seenN = seen(g, k); mark(g, k); }
    const n = s?.__seenN ?? seen(g, k);
    if (n > 0 && s?.__short) return s.__short;
    const t = n > 0 ? short(g, s, n) : null;
    if (t && s) s.__short = t;
    return t ?? prev.call(this, g, s);
  };
}
HOOKS.heir.push((g) => { const f = F(g); f.n = {}; });
HOOKS.newGame.push((g) => { F(g); });
HOOKS.migrate.push((g) => { F(g); });
