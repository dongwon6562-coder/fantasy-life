// 53단계 도우미3: 들려온 소식이 나와 가까운가. 내 고장·이웃 고장·내 나라·내 사람(관계 rel≥40)과 닿으면 가깝다.
// 글에 나온 고장·나라 이름으로 가린다. 이름이 하나도 없으면(왕실·전선 같은 우리 나라 이야기, 내 집 일) 가깝다고 본다.
// 다른 갈래를 가져오지 않는다(places·realms 자료만).
import { PLACES } from '../places.js';
import { REALMS } from '../realms/data.js';
import { REGIONS } from '../nature/state.js';

const realmOf = (pl) => PLACES[pl]?.realm ?? (pl?.startsWith?.('fr_') ? 'wild' : 'leonia');
let NAMES = null;
// 긴 이름부터 (짧은 이름이 긴 이름 속에 들어 있을 때 긴 것을 먼저 잡게)
function names() {
  if (NAMES) return NAMES;
  const list = [];
  for (const [id, p] of Object.entries(PLACES)) {
    if (!p?.name) continue;
    list.push({ name: p.name, pl: id, realm: realmOf(id) });
    // '순례의 마을 아벨' → '아벨'처럼 끝 낱말만 써도 알아본다 (두 글자 넘을 때만)
    const last = p.name.split(' ').pop();
    if (last !== p.name && last.length >= 2) list.push({ name: last, pl: id, realm: realmOf(id) });
  }
  // 땅 묶음 이름('강 유역', '천룡 산맥'…)은 그 묶음 고장들로 본다
  for (const r of Object.values(REGIONS)) list.push({ name: r.name, pls: r.places, realms: [...new Set(r.places.map(realmOf))] });
  for (const [id, r] of Object.entries(REALMS)) {
    if (r.name) list.push({ name: r.name, realm: id });
    if (r.short && r.short.length >= 2) list.push({ name: r.short, realm: id });
  }
  list.sort((a, b) => b.name.length - a.name.length);
  NAMES = list;
  return list;
}
/** 글에 나온 고장·나라 [{pl?, realm}] (겹치는 짧은 이름은 뺀다) */
export function placesIn(text) {
  let t = String(text ?? '');
  const out = [];
  for (const n of names()) {
    if (!t.includes(n.name)) continue;
    out.push(n);
    t = t.split(n.name).join('\u0000');
  }
  return out;
}
/** 내 고장과 이웃 고장, 내 나라 */
export function myNear(g) {
  const here = g?.life?.travel?.to ?? g?.life?.place ?? 'ern';
  const home = g?.life?.place ?? here;
  const set = new Set([here, home, ...Object.keys(PLACES[here]?.links ?? {}), ...Object.keys(PLACES[home]?.links ?? {})]);
  for (const h of g?.life?.houses ?? []) set.add(h);
  return { places: set, realm: realmOf(home) };
}
/** 이 소식이 나와 가까운가. item: 글 또는 {text, rel, near, pl} */
export function newsNear(g, item) {
  const it = typeof item === 'string' ? { text: item } : item ?? {};
  if (it.near != null) return !!it.near;
  if ((it.rel ?? 0) >= 40 && it.rel !== 60) return true; // 60은 세상 소식에 붙는 기본값이라 따로 본다
  const me = myNear(g);
  if (it.pl && PLACES[it.pl]) return me.places.has(it.pl) || realmOf(it.pl) === me.realm;
  const hits = placesIn(it.text);
  if (!hits.length) return true;
  return hits.some((h) => (h.pl && me.places.has(h.pl)) || h.realm === me.realm || h.pls?.some((p) => me.places.has(p)) || h.realms?.includes(me.realm));
}
/** 소식 줄 세우기: 가까운 것 먼저(관계 높은 것부터), 먼 것은 크게 터진 것만 펼치고 나머지는 접는다. → { near[], farBig[], farFold[] } */
export function sortNews(g, list) {
  const near = [], farBig = [], farFold = [];
  for (const n of list ?? []) {
    if (newsNear(g, n)) near.push(n);
    else if (n.big) farBig.push(n);
    else farFold.push(n);
  }
  near.sort((a, b) => (b.rel ?? 0) - (a.rel ?? 0));
  return { near, farBig, farFold };
}

/* ---------- 나와 닿는 소식 → 내 쪽에서 할 수 있는 일 ---------- */
// 글의 낱말로 고르고, 지금 할 수 있는 일(avail: 할 일 id 집합)만 붙인다. 앞의 것이 먼저.
const ACT_BY = [
  [/에워쌌|에워싸|포위|성문이 닫혔/, ['siege_wall', 'siege_camp']],
  [/돌림병|기침병|열병|역병|병이 돈|이질|천연두/, ['health_tend', 'holy_heal']],
  [/흉년|밀값|굶어|귀리죽|빵값이 올/, ['poor_alms', 'repute_feast', 'nature_harvest']],
  [/불탄 마을|불탔|잿더미/, ['aftermath_rebuild']],
  [/과부|고아|상이군인|귀향/, ['aftermath_aid']],
  [/피난|난민|피란/, ['mg_help']],
  [/대회|시합|씨름|활쏘기/, ['contest_fair', 'contest_arena']],
  [/현상금|수배/, ['bh_board']],
  [/마물|둥지|떼가|습격/, ['wilds_hunt', 'wilds_nest']],
  [/홍수|장마|둑이|강물이 넘/, ['nature_dike']],
  [/봉기|들고일어/, ['revolt_stir', 'revolt_suppress']],
  [/전쟁|전선|징집|군대를 모/, ['army_enlist', 'pol_merc']],
  [/산불|벌목|숲이 탔/, ['fo_plant', 'fo_patrol']],
];
/** 이 소식에 이어 할 수 있는 일 id (없으면 null) */
export function newsAct(g, item, avail) {
  const t = typeof item === 'string' ? item : item?.text ?? '';
  for (const [re, ids] of ACT_BY) if (re.test(t)) { const id = ids.find((x) => avail.has(x)); if (id) return id; }
  return null;
}
