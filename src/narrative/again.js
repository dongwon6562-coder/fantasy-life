// 59단계 도우미2: 같은 장면을 두 번째로 볼 때부터는 첫 글을 짧게 줄이고, 줄인 글도 돌려 가며 쓴다.
// 예전에는 서원(oath_vow) 첫 글이 한 삶에 25번, 의형제(oath_blood) 18번 똑같이 떴다.
// 세는 것은 공용 도구 src/fresh/(seen·mark)에 맡긴다: 대를 이으면 새로 센다.
// 같은 달에 다시 불리면(화면이 글을 여러 번 그릴 때) 세지 않고 같은 글을 돌려준다.
import { seen, mark, lastAt } from '../fresh/index.js';

const monthOf = (g) => g.date.year * 12 + g.date.month;
const KEY = (key) => `again:${key}`;

function slot(g, key) {
  const k = KEY(key);
  if (lastAt(g, k) === monthOf(g) && seen(g, k) > 0) return seen(g, k) - 1;
  const i = seen(g, k);
  mark(g, k);
  return i;
}

// 이 장면을 이번 대에 몇 번째로 보는가 (0 = 처음). 부르면 센다.
export const seenTimes = (g, key) => slot(g, key);
// 지금까지 본 횟수만 본다 (세지 않는다)
export const seenSoFar = (g, key) => seen(g, KEY(key));

// first: 처음 볼 때의 글(문자열이나 함수). later: 두 번째부터 돌려 쓸 짧은 글들.
export function again(g, key, first, later) {
  const i = slot(g, key);
  const v = i === 0 || !later?.length ? first : later[(i - 1) % later.length];
  return typeof v === 'function' ? v() : v;
}
