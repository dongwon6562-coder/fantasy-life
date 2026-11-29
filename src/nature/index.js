// 13단계: 하늘과 땅의 재앙과 계절. 고장마다 오는 가뭄·홍수·혹한·지진·메뚜기 떼·큰 폭풍, 그해 소출과 흉년,
// 철마다 다른 살림(파종·둑·가을걷이·겨울나기). 화면용: natureInfo(g), natureLine(g).
import { NS, REGIONS, REGION_IDS, KINDS, SEASON, SEASON_NAME, regionOf, winterOf, cropWord, activeAt } from './state.js';
import './world.js';
import './life.js';
import './events.js';
import { L } from '../adventure/core.js';
import { since, phaseOf, byTurn } from '../rumor/phase.js';
export { startDisaster } from './world.js';
export { winterCost } from './life.js';
export { REGIONS, KINDS, regionOf };
export const natureState = NS;

const SEV_WORD = (s) => (s >= 0.7 ? '크다' : s >= 0.45 ? '심하다' : '가볍다');
// 54단계 도우미3: 철마다 셋뿐이라 해마다 같은 줄이 같은 달에 섰다. 여덟으로 늘리고 해마다 밀려 돌게 한다
const SKY = {
  winter: ['눈이 내린다', '얼음장 같은 바람이 분다', '하늘이 낮게 내려앉았다', '처마 끝에 고드름이 팔뚝만 하다', '밤새 내린 눈에 길이 지워졌다', '해가 나도 볕에 힘이 없다', '우물 두레박줄이 얼어 뻣뻣하다', '진눈깨비가 오락가락한다'],
  spring: ['보리밭에 새싹이 올라온다', '진흙 길이 마르기 시작했다', '들판에 씨 뿌리는 사람들이 보인다', '개울물이 불어 소리가 커졌다', '산그늘에만 눈이 남았다', '버드나무 가지에 물이 올랐다', '봄비가 사흘째 보슬보슬 온다', '종달새가 밭 위에 떠 운다'],
  summer: ['뙤약볕이 내리쬔다', '장마 구름이 몰려온다', '밤에도 땅이 식지 않는다', '소나기가 한바탕 지나갔다', '풀벌레 소리가 밤새 그치지 않는다', '밭고랑에 아지랑이가 오른다', '개울가 버드나무 밑만 시원하다', '천둥이 먼 산을 넘어간다'],
  autumn: ['들판이 누렇게 익었다', '낫 가는 소리가 난다', '첫서리가 내렸다', '나뭇잎이 길을 덮었다', '아침마다 안개가 들판에 깔린다', '기러기 떼가 남쪽으로 간다', '도리깨 소리가 마을을 울린다', '바람 끝이 차가워졌다'],
};
const skyOf = (g, season) => { const list = SKY[season], k = g.date.month % 3; return list[(g.date.year * 3 + k) % list.length]; };

export function natureInfo(g) {
  const N = NS(g);
  const place = L(g).place;
  const season = SEASON(g.date.month);
  const here = activeAt(g, place);
  const sky = here.length ? KINDS[here[0].kind].desc : skyOf(g, season);
  return {
    season, seasonName: SEASON_NAME[season], sky,
    region: { id: regionOf(place), name: REGIONS[regionOf(place)].name, crop: Math.round(N.crop[regionOf(place)] * 100), cropWord: cropWord(N.crop[regionOf(place)]) },
    regions: REGION_IDS.map((id) => ({ id, name: REGIONS[id].name, farm: !!REGIONS[id].farm, crop: Math.round(N.crop[id] * 100), cropWord: cropWord(N.crop[id]) })),
    active: N.active.map((d) => ({ kind: d.kind, name: KINDS[d.kind].name, region: REGIONS[d.region].name, sev: d.sev, sevWord: SEV_WORD(d.sev), left: d.left, here: d.region === regionOf(place) })),
    past: N.past.slice(-10).reverse().map((d) => ({ name: KINDS[d.kind]?.name ?? d.kind, region: REGIONS[d.region]?.name ?? '', y: d.y, m: d.m, sevWord: SEV_WORD(d.sev) })),
    famine: !!g.world?.famine, lean: N.lean, bread: g.realm?.bread ?? 1,
    winterReady: N.ready === winterOf(g) || (g.date.month >= 9 && N.ready === g.date.year),
    dike: N.dike[place] === g.date.year,
    log: N.log.slice(-10).reverse(),
  };
}

// 한 줄 요약: 철, 이 고장에 든 재앙, 흉년
export function natureLine(g) {
  const N = NS(g);
  const place = L(g).place;
  const parts = [SEASON_NAME[SEASON(g.date.month)]];
  for (const d of activeAt(g, place)) parts.push(`${KINDS[d.kind].name} (${SEV_WORD(d.sev)})`);
  if (g.world?.famine) parts.push(famineWord(g));
  const m = g.date.month;
  if ((m === 12 || m <= 2) && N.ready !== winterOf(g) && ['own', 'street', 'rent'].includes(L(g).home)) parts.push('겨울 준비가 없다');
  return parts.join(' · ');
}

// 풍경 그림(sceneImage의 calamity)에 넘길 이름: 그 고장에 지금 든 가장 큰 재앙. 없으면 null.
// 혹한은 frost, 큰 폭풍은 바닷물이 골목까지 드는 그림이라 flood로 그린다.
const CALAMITY = { drought: 'drought', flood: 'flood', winter: 'frost', locust: 'locust', quake: 'quake', storm: 'flood' };
export function calamityAt(g, place = L(g).place) {
  const list = activeAt(g, place).slice().sort((a, b) => b.sev - a.sev);
  return list.length ? CALAMITY[list[0].kind] ?? null : null;
}

/* ---------- 54단계 도우미3: 흉년이 이어질 때 달마다 같은 줄 대신 시작·한창·지침·끝 무렵 ---------- */
const bread = (g) => (g.realm?.bread ?? 1).toFixed(1);
/** 한 줄 요약에 붙는 짧은 말 ('흉년'은 늘 들어간다: 화면 경고 빛이 이 낱말로 잡는다) */
export function famineWord(g) {
  const N = NS(g), m = since(g, 'famine');
  const ph = N.lean >= 2 ? 'tired' : phaseOf(m, (g.world?.famineMonths ?? 9) <= 2);
  if (ph === 'tired') return `${N.lean >= 2 ? `${N.lean}해째` : '긴'} 흉년${byTurn(g, ['', ' · 다들 핼쑥하다', ' · 떠나는 집이 는다'], 2)}`;
  if (ph === 'peak') return byTurn(g, ['흉년 한창', '흉년 · 귀리죽 철', '흉년 · 곳간이 비어 간다'], 2);
  return { start: '흉년이 들었다', end: '흉년 끝 무렵' }[ph];
}
/** 이번 달 카드의 흉년 한 줄 */
export function famineLine(g) {
  if (!g.world?.famine) return '';
  const N = NS(g), m = since(g, 'famine'), b = bread(g);
  const ph = N.lean >= 2 && m > 2 ? 'tired' : phaseOf(m, (g.world?.famineMonths ?? 9) <= 2);
  const T = {
    start: [`흉년이 들었다. 곡식 상인들이 곳간을 걸어 잠갔고, 빵값이 벌써 평년의 ${b}배다.`, `흉년이다. 장터 곡식 자루가 하루 만에 동났다. 빵값 평년의 ${b}배.`],
    peak: [`흉년이 한창이다. 빵값 평년의 ${b}배, 집집마다 귀리죽을 쑨다.`, `빵값이 평년의 ${b}배. 장날에도 곡식 자루가 드물다.`, `흉년 속에 다들 끼니를 줄였다. 빵 한 덩이가 평년의 ${b}배.`, `구호소 앞 줄이 길어졌다. 빵값은 평년의 ${b}배.`],
    tired: [`${N.lean >= 2 ? `${N.lean}해째` : '오래 이어진'} 흉년. 빵값 평년의 ${b}배, 다들 얼굴이 핼쑥하다.`, `흉년이 길다. 씨앗 자루에까지 손대는 집이 생겼다. 빵값 평년의 ${b}배.`, `굶주림에 익숙해졌다는 말이 나온다. 그게 더 무섭다. 빵값 평년의 ${b}배.`, `흉년이 이어져 도시로 떠나는 집이 늘었다. 빵값 평년의 ${b}배.`],
    end: [`흉년의 끝이 보인다. 새 곡식이 들 날을 손꼽는다. 빵값은 아직 평년의 ${b}배.`, `들판에 이삭이 다시 고개를 든다. 조금만 더 버티면 된다. 빵값 평년의 ${b}배.`],
  }[ph];
  return byTurn(g, T, 2);
}
