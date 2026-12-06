// 59단계: 같은 장면을 두 번째로 볼 때부터는 첫 글을 짧게 줄이고, 줄인 글도 돌려 가며 쓴다.
// 예전에는 서원(oath_vow) 첫 글이 한 삶에 25번, 의형제(oath_blood) 18번 똑같이 떴다.
// 대가 바뀌면(다음 대 주인공) 처음부터 다시 센다. 같은 달에 다시 불리면 같은 글을 돌려준다.
import { HOOKS } from '../hooks.js';

const A = (g) => (g.again ??= {});
const monthOf = (g) => g.date.year * 12 + g.date.month;
const genOf = (g) => g.life?.gen ?? 1;

function slot(g, key) {
  const a = A(g), now = monthOf(g), gen = genOf(g);
  let r = a[key];
  if (!r || r.gen !== gen) r = a[key] = { n: 0, at: null, i: 0, gen };
  if (r.at !== now) { r.i = r.n; r.n += 1; r.at = now; }
  return r.i;
}

// 이 장면을 이번 대에 몇 번째로 보는가 (0 = 처음). 부르면 센다.
export const seenTimes = (g, key) => slot(g, key);
// 지금까지 본 횟수만 본다 (세지 않는다)
export const seenSoFar = (g, key) => { const r = A(g)[key]; return r && r.gen === genOf(g) ? r.n : 0; };

// first: 처음 볼 때의 글(문자열이나 함수). later: 두 번째부터 돌려 쓸 짧은 글들.
export function again(g, key, first, later) {
  const i = slot(g, key);
  const v = i === 0 || !later?.length ? first : later[(i - 1) % later.length];
  return typeof v === 'function' ? v() : v;
}

HOOKS.newGame.push((g) => { g.again = {}; });
HOOKS.migrate.push((g) => { g.again ??= {}; });
