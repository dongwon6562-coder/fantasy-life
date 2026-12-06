// 59단계 같은 장면 덜 보기 (화면 쪽 공통 틀). 읽기만 한다.
// - 장면 창: 전에 본 문장으로 시작하면 그 앞 덩이를 접어 한 줄('전에 본 장면 · 첫 문장')로. 펼치면 다 보인다. 새 문장은 그대로 보인다.
//   이미 아는 설명(짐승 장터 값 목록·대상단 차림·국경 같은 글)도 같은 틀로 두 번째부터 접힌다.
// - 결과 창: 같은 장면의 결과 글이 지난번과 같으면 '지난번처럼 · 첫 문장' 한 줄로 접는다. 얻은 것(gains)은 그대로 보인다.
// 같은지 볼 때 사람 이름은 @, 숫자는 #로 바꿔 견준다(이름만 바뀐 글도 같은 글). 본 문장 지문은 prefs.txtSeen(최근 1500개), 결과는 prefs.outSeen(장면마다 마지막 하나).
import { prefs, setPref } from './settings.js';
import { esc } from './util.js';

const SPLIT = /(?<=[.!?…][”"’」』)]?)\s+/;
const MIN_FOLD = 50; // 접을 덩이가 이보다 짧으면 접지 않는다
const MAX_SEEN = 1500;

export const sentences = (text) => String(text ?? '').split(SPLIT).filter((x) => x.trim());

let nameCache = { n: -1, set: null };
function names(g) {
  const n = g?.people?.length ?? 0;
  if (nameCache.set && nameCache.n === n) return nameCache.set;
  const set = new Set();
  for (const p of g?.people ?? []) for (const w of String(p.name ?? '').split(/\s+/)) if (w.length >= 2) set.add(w);
  if (g?.player?.name) set.add(g.player.name);
  nameCache = { n, set };
  return set;
}

/** 이름·숫자를 지운 문장 꼴 */
export function shape(g, s) {
  const set = names(g);
  return String(s).replace(/\d+/g, '#').split(/\s+/).map((tok) => {
    const t = tok.replace(/^["“'‘(「『]+/, '');
    for (let k = Math.min(6, t.length); k >= 2; k--) if (set.has(t.slice(0, k))) return '@';
    return tok;
  }).join(' ').trim();
}
const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const fp = (g, s) => hash(shape(g, s));

const seenList = () => { const a = prefs().txtSeen; return Array.isArray(a) ? a : []; };

/** 장면 글 접기 계획: { fold: [문장], rest: [문장] } — 처음 그릴 때 한 번 정하고, 본 문장으로 적는다 */
export function planScene(g, text) {
  const ss = sentences(text);
  if (!ss.length) return { fold: [], rest: ss };
  const seen = new Set(seenList());
  const fps = ss.map((s) => fp(g, s));
  let k = 0;
  while (k < ss.length && seen.has(fps[k])) k++;
  let fold = ss.slice(0, k), rest = ss.slice(k);
  if (fold.join(' ').length < MIN_FOLD) { fold = []; rest = ss; }
  // 본 문장으로 적기
  const add = fps.filter((f) => !seen.has(f));
  if (add.length) setPref('txtSeen', [...seenList(), ...add].slice(-MAX_SEEN));
  return { fold, rest };
}

/** 결과 글이 이 장면의 지난 결과와 같은가 (그리고 이번 것을 적는다) */
export function sameOutcome(g, key, sceneText) {
  const s = String(sceneText ?? '').trim();
  if (!key || s.length < 30) return false;
  const f = fp(g, s);
  const m = prefs().outSeen && typeof prefs().outSeen === 'object' ? prefs().outSeen : {};
  const same = m[key] === f;
  if (!same) {
    const keys = Object.keys(m);
    const next = { ...m, [key]: f };
    if (keys.length > 300) delete next[keys[0]];
    setPref('outSeen', next);
  }
  return same;
}

const short = (s, n = 80) => (s.length > n ? `${s.slice(0, n)}…` : s);

/** 접힌 한 줄 (펼치면 글 전부) */
export function foldHtml(label, ss, cls = '') {
  if (!ss.length) return '';
  return `<details class="ev-seen${cls ? ` ${cls}` : ''}"><summary><b>${esc(label)}</b><span>${esc(short(ss.slice(0, 2).join(' ')))}</span></summary><p>${esc(ss.join(' '))}</p></details>`;
}
