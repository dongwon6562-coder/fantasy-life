// 숲지기와 나무꾼 (52단계 도우미4): 벌목·장작·숯가마·목재 팔기, 영주·왕실·교단의 숲 법과 벌목권, 숲지기 되어 밀렵꾼·도벌꾼 잡기,
// 산불, 숲이 줄고 다시 자라는 세계 변화, 오래된 숲의 금기. 플레이어 없이도 숲이 줄고 자라고 탄다.
// 화면: forestInfo(g) 숲 카드 묶음, forestLine(g) 오늘의 장면 한 줄.
import { L } from '../adventure/core.js';
import { J } from '../narrative/text.js';
import { seldom } from '../rumor/seldom.js';
import { W, M, mi, here, placeName, WOODS, WOOD_IDS, woodAt, woodOf, OWNER, priceOf, hasPermit, isKeeper, sizeWord, SUMMER, WINTER } from './state.js';
import { forestMonth, startFire } from './world.js';
import './life.js';

export { W as forestState, forestMonth, startFire };

const JOB = { cutter: '나무꾼', charcoal: '숯쟁이', keeper: '숲지기' };
const RULE = {
  common: '마을 숲. 누구나 땔감을 벤다',
  lord: '영주의 숲. 벌목권이 있어야 벤다',
  crown: '왕실 숲. 벌목권이 있어야 벤다',
  church: '교단 숲. 벌목권이 있어야 벤다',
  elf: '엘프의 숲. 아무도 베지 못한다',
};
function trendOf(w) {
  if (w.fire) return 'shrink';
  if (w.prev == null) return 'steady';
  const d = w.size - w.prev;
  return d > 1.5 ? 'grow' : d < -1.5 ? 'shrink' : 'steady';
}

/** 화면용 묶음: 숲 카드. 지금 고장의 숲이 맨 앞, 나머지는 크기 순 */
export function forestInfo(g) {
  const s = W(g), me = M(g), pl = here(g), t = mi(g);
  const forests = WOOD_IDS.map((k) => {
    const a = WOODS[k], w = s.woods[k];
    return {
      id: k, place: k, placeName: placeName(k), name: a.name, size: Math.round(w.size), trend: trendOf(w), owner: OWNER[a.owner],
      rule: w.ban && a.owner !== 'elf' ? '숲이 줄어 벌목이 막혔다' : RULE[a.owner],
      fire: w.fire ? `${J(a.name, '이/가')} 타고 있다` : null,
      taboo: a.grove ? `${J(a.grove.tree, '은/는')} 베지 않는다` : null,
      here: k === pl,
    };
  }).sort((a, b) => (b.here - a.here) || b.size - a.size);
  const lic = Object.entries(me.permit).filter(([, u]) => u > t).sort((a, b) => b[1] - a[1])[0];
  const job = me.keeper ? 'keeper' : me.job;
  return {
    forests,
    mine: {
      job: JOB[job] ?? null,
      keeper: me.keeper ? WOODS[me.keeper].name : null,
      licence: lic ? { forestName: WOODS[lic[0]].name, untilYear: Math.floor((lic[1] - 1) / 12) } : null,
      kilns: me.kilns.map((k) => ({ placeName: placeName(k.place), state: k.state === 'ready' ? '열 때가 되었다' : t - k.at >= 1 ? '연기가 맑아지는 중' : '불을 넣었다', charge: Math.min(100, Math.round(((t - k.at) / 1) * 70 + 30)) })),
      caught: me.caught,
      stock: { 장작: me.stock.wood, 목재: me.stock.timber, 숯: me.stock.coal },
      log: me.log.slice(-6).map((x) => x.text),
    },
    prices: { 장작: priceOf(g, pl, 'wood'), 목재: priceOf(g, pl, 'timber'), 숯: priceOf(g, pl, 'coal') },
  };
}
export const forestStatus = forestInfo;

/** 오늘의 장면에 붙는 한 줄. 할 말이 없으면 null. */
export function forestLine(g) {
  if (!g?.player || g.over || L(g).travel) return null;
  const pl = here(g), a = woodAt(pl), w = woodOf(g, pl), me = M(g), m = g.date.month, t = mi(g);
  if (!a) return null;
  if (w.fire) return `${J(a.name, '이/가')} 타고 있다. 해가 연기 속에서 붉은 쟁반처럼 떠 있다.`;
  if (me.kilns.some((k) => k.place === pl && k.state === 'burn')) return '숲 빈터의 숯가마에서 흰 연기가 가늘게 오른다. 밤에 두어 번 나가 흙을 다독였다.';
  if (isKeeper(g, pl) && t - me.keptAt >= 2) return `${J(a.name, '을/를')} 두 달째 돌지 않았다. 집사가 장부를 들고 나를 찾았다는 말이 들린다.`;
  if (w.ban && seldom(g, `forest:ban:${pl}`, 12)) return `${a.name} 어귀에 벌목 금지 방이 붙어 있다. 땔감 수레가 먼 숲에서 와서 값이 올랐다.`;
  if (w.burnt && t - w.burnt < 24 && seldom(g, `forest:burnt:${pl}`, 18)) return `불탄 ${a.name} 자리에 검은 그루터기 사이로 고사리와 버들이 먼저 올라온다.`;
  if (w.size < 25 && seldom(g, `forest:thin:${pl}`, 24)) return `${J(a.name, '이/가')} 휑하다. 예전엔 마을에서 숲 지붕이 보였는데 이제는 산등성이 흙이 보인다.`;
  if (WINTER(m) && seldom(g, `forest:winter:${pl}`, 12)) return '집집마다 처마 밑에 장작을 쌓아 올렸다. 장작 더미 높이로 그 집 살림을 짐작한다.';
  if (SUMMER(m) && a.grove && seldom(g, `forest:grove:${pl}`, 24)) return `숲 한가운데 ${a.grove.tree} 둘레에 누가 새 꽃다발을 놓고 갔다.`;
  if (hasPermit(g, pl) && seldom(g, `forest:permit:${pl}`, 18)) return `허리에 찬 벌목권 나무패가 걸을 때마다 달그락거린다. ${a.name} 나무는 ${sizeWord(w.size)}.`;
  return null;
}
