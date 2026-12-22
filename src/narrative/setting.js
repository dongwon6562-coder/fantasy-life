// 때와 곳에 맞는 말 (62단계). 글 대부분은 에른 마을에서 자라던 때에 쓰여서, 왕도에서도 '마을 어귀'가 나오고 항구 아이가 헛간 짚더미에 누웠다.
//  - settingOf(g): 지금 있는 곳이 어떤 곳인가 → 'village' | 'city' | 'harbor' | 'forest' | 'mine' | 'wild'
//  - 글감(pickLine)에는 at: ['city', 'harbor']처럼 적어 그 자리에서만 고르게 한다 (text.js matches)
//  - fixSetting(g, text): 도시·항구에서 '마을 어귀' 같은 말을 그곳 말로 바꾼다. fixParents 옆에서 내보내기 직전에 부른다.
// 다른 파일을 부르지 않는다(places.js·text.js가 이 파일을 쓴다). 고장 목록은 places.js가 bindPlaces로 넘긴다.
let PLACES = {};
export const bindPlaces = (p) => { PLACES = p; };

const BY_ID = { // 이름만으로 갈래가 안 잡히는 곳
  estella: 'wild', garum: 'wild', wolf: 'wild', silverleaf: 'forest', iela: 'forest', silver: 'forest', hammer: 'mine', grondar: 'mine',
  barka: 'harbor', portel: 'harbor', klein: 'harbor', saltmare: 'harbor', stein: 'harbor', saltrock: 'harbor', crow: 'harbor',
};
const CITY = new Set(['harfen', 'verden', 'leocast', 'eisen', 'solaris', 'serenia', 'graubel', 'roten', 'rosen', 'krossen', 'libera', 'scholae', 'gorge']);
export function settingAt(place) {
  if (BY_ID[place]) return BY_ID[place];
  if (CITY.has(place)) return 'city';
  if (/^fr_/.test(place ?? '')) return 'wild';
  const kind = PLACES[place]?.kind ?? '마을';
  if (/항|섬|포구/.test(kind)) return 'harbor';
  if (/마을|촌/.test(kind)) return 'village';
  if (/도시|왕도|제도|성읍|수도|성도|학원/.test(kind)) return 'city';
  if (/숲/.test(kind)) return 'forest';
  if (/광산|갱|굴/.test(kind)) return 'mine';
  return 'village';
}
export const settingOf = (g) => (g?.life?.travel ? 'wild' : settingAt(g?.life?.place ?? 'ern')); // 길 위에서는 성벽도 부두도 없다
/** 성벽이나 부두가 있는 큰 고장인가 (글에서 논밭·헛간을 빼야 하는 곳) */
export const isTown = (g) => { const s = settingOf(g); return s === 'city' || s === 'harbor'; };

const batchim = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 !== 0 ? c % 28 : 0; };
const JO = { 이: ['이', '가'], 가: ['이', '가'], 은: ['은', '는'], 는: ['은', '는'], 을: ['을', '를'], 를: ['을', '를'], 과: ['과', '와'], 와: ['과', '와'] };
const withJo = (w, j) => {
  if (!j) return w;
  const b = batchim(w);
  if (j === '으로' || j === '로') return w + (b && b !== 8 ? '으로' : '로');
  return JO[j] ? w + JO[j][b ? 0 : 1] : w + j;
};
const WORDS = {
  city: { '마을 어귀': '성문 앞', '마을 변두리': '성벽 밑 변두리', '마을 외곽': '성벽 밑 변두리', '마을 밖': '성문 밖', '마을 끝': '골목 끝', '마을 사람들': '동네 사람들', '마을 사람': '동네 사람', '마을 아이들': '동네 아이들', '마을 아이': '동네 아이', '마을 어른들': '동네 어른들', '마을 우물': '골목 우물', '온 마을': '온 동네', '마을 광장': '광장' },
  harbor: { '마을 어귀': '부두 어귀', '마을 변두리': '항구 변두리', '마을 외곽': '항구 변두리', '마을 밖': '항구 밖', '마을 끝': '부두 끝', '마을 사람들': '항구 사람들', '마을 사람': '항구 사람', '마을 아이들': '항구 아이들', '마을 아이': '항구 아이', '마을 어른들': '항구 어른들', '마을 우물': '항구 우물', '온 마을': '온 항구', '마을 광장': '광장' },
};
const KEYS = Object.keys(WORDS.city).sort((a, b) => b.length - a.length).join('|');
const RE = new RegExp(`(\\S+ )?(${KEYS})(으로|로|이|가|은|는|을|를|과|와)?(?![가-힣]*(?:촌장))`, 'g');
// 바로 앞 말이 다른 마을을 가리키면 그대로 둔다: '에른 마을 어귀', '이웃 마을 사람', '불탄 마을 밖', '그 마을 사람들'
const OTHER = /(이웃|옆|윗|아랫|산|숲|산골|들판|작은|다른|어느|그|이|저|먼|시골|고향|국경|두|세|한|여러|강가|바닷가|엘프|드워프|수인|옛|새|빈|있는|없는|사는|불타는|되는|가는|오는|하는|많은|작은|늙은|깊은|외딴)$|(의|던|한|된|른|큰|탄|린)$/;
export function fixSetting(g, text) {
  if (typeof text !== 'string' || text.indexOf('마을') < 0 || !isTown(g)) return text;
  const map = WORDS[settingOf(g)];
  return text.replace(RE, (all, prev, w, j) => {
    const pw = (prev ?? '').trim();
    if (pw && (OTHER.test(pw) || Object.values(PLACES).some((p) => p.name === pw || p.name.split(' ')[0] === pw))) return all;
    return `${prev ?? ''}${withJo(map[w], j)}`;
  });
}
