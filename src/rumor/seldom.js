// 48단계 도우미3: '오늘의 장면'·'들려온 소식'에 고장마다 붙는 한 줄이 같은 말을 달마다 되풀이하지 않게 한다.
// 화면은 한 달에 여러 번 그려질 수 있으니, 같은 달 안에서는 같은 답을 준다.
// 기록은 g.lineSeen { 열쇠@고장: 달 } 하나뿐이고, 저장에 그대로 실린다. 아무 갈래도 가져오지 않는다(돌림 import 없음).
const now = (g) => g.date.year * 12 + g.date.month;
const slot = (g, key) => `${key}@${g.life?.place ?? ''}`;

/** 이 줄을 이번 달 보여도 되나: 마지막으로 보인 지 gap달이 지났으면 참(그리고 이번 달로 적는다) */
export function seldom(g, key, gap = 36) {
  if (!g?.date) return true;
  const S = (g.lineSeen ??= {}), k = slot(g, key), t = now(g), last = S[k];
  if (last === t) return true;
  if (last != null && t - last < gap) return false;
  S[k] = t;
  return true;
}

/** '막 ~했다' 같은 줄: 이 고장에서 처음 보인 뒤 months달 동안만 참 */
export function firstMonths(g, key, months = 3) {
  if (!g?.date) return true;
  const S = (g.lineSeen ??= {}), k = slot(g, `first:${key}`), t = now(g);
  S[k] ??= t;
  return t - S[k] < months;
}

/* ---------- 53단계 도우미3: 같은 글 덜 되풀이하기 ---------- */
// 글 자체(숫자는 지움)를 열쇠로, 마지막으로 보인 달을 g.lineSeen['t:…']에 적는다. 오래된 기록은 가끔 비운다.
const textKey = (t) => {
  const s = String(t ?? '').replace(/[0-9]+/g, '#').replace(/\s+/g, ' ').trim();
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return `t:${(h >>> 0).toString(36)}`;
};
function prune(g) {
  const S = g.lineSeen, t = now(g), keys = Object.keys(S);
  if (keys.length < 3000) return;
  for (const k of keys) if (k.startsWith('t:') && t - S[k] > 72) delete S[k];
}
/** 이 글을 gap달 안에 보였나 (이번 달에 보인 건 아직 새 글로 친다) */
export function seenRecently(g, text, gap = 18) {
  if (!g?.date) return false;
  const last = g.lineSeen?.[textKey(text)];
  return last != null && last !== now(g) && now(g) - last < gap;
}
/** 이 글을 이번 달에 보였다고 적는다 */
export function markSeen(g, text) {
  if (!g?.date) return;
  (g.lineSeen ??= {})[textKey(text)] = now(g);
  prune(g);
}
/** 줄들 가운데 gap달 안에 안 보인 것을 앞에서부터 n개까지 고른다. 다 본 것뿐이면 가장 오래전에 본 하나. 고른 줄은 보였다고 적는다.
 *  줄은 글이거나 {text,…}. */
export function freshLines(g, lines, n = 3, gap = 18) {
  const list = (lines ?? []).filter((x) => (typeof x === 'string' ? x : x?.text));
  const txt = (x) => (typeof x === 'string' ? x : x.text);
  let out = list.filter((x) => !seenRecently(g, txt(x), gap)).slice(0, n);
  if (!out.length && list.length) {
    const S = g?.lineSeen ?? {};
    out = [[...list].sort((a, b) => (S[textKey(txt(a))] ?? -1) - (S[textKey(txt(b))] ?? -1))[0]];
  }
  for (const x of out) markSeen(g, txt(x));
  return out;
}
/** 줄 무리에서 최근에 안 쓴 것을 고른다 (rng로 고르되, gap달 안에 쓴 줄은 피함). 고른 줄은 보였다고 적는다. */
export function pickFresh(g, arr, rng, gap = 36) {
  if (!arr?.length) return null;
  const txt = (x) => (typeof x === 'string' ? x : x?.t ?? x?.text ?? '');
  const fresh = arr.filter((x) => !seenRecently(g, txt(x), gap));
  const pool = fresh.length ? fresh : [[...arr].sort((a, b) => (g?.lineSeen?.[textKey(txt(a))] ?? -1) - (g?.lineSeen?.[textKey(txt(b))] ?? -1))[0]];
  const x = rng ? rng.pick(pool) : pool[0];
  markSeen(g, txt(x));
  return x;
}
