// 숲지기와 나무꾼 (52단계 도우미4). 상태와 자료.
// - 고장마다 숲이 하나씩 있다. 숲의 크기(0~100)는 사람들이 베어 쓰는 만큼 줄고, 그냥 두면 천천히 다시 자란다.
//   큰 고장일수록, 기술 시대가 갈수록 많이 벤다. 여름 가뭄에는 산불이 난다. 숲이 너무 줄면 주인이 벌목을 막는다(숲 법).
// - 숲 주인: 마을(누구나 땔감을 벤다), 영주·왕실·교단(벌목권을 사야 한다), 엘프(아무도 베지 못한다).
// - 오래된 숲에는 손대지 않는 나무가 있다(금기). 정령(spirit)·망자(haunt)는 읽지도 않고 글로만 닿는다.
// - 사냥(hunter)의 영주 숲과 밀렵, 산적(outlaws)은 읽기만 한다.
// 상태는 game.forest 하나:
//   woods { 고장: { size, prev(한 해 전 크기), ban(null|풀리는 조건), fire(null|{ at, until, sev }), keeper(NPC 숲지기 이름), low(크게 줄었다고 알린 적), cut(지난달 벤 양) } }
//   me { job(null|cutter|charcoal|keeper), since, permit{고장: 끝나는 달}, stock{ wood, timber, coal }, kilns[{ place, at, loads, state }],
//        keeper(null|고장), keptAt(마지막 순찰 달), caught, fined, felled, planted, taboo{고장: 'cut'|'paid'}, barred{고장: 풀리는 달}, earned, warnAt, fireAt, log[] }
//   fires(지금까지 난 산불 수), log[{ y, m, text }]
import { HOOKS } from '../hooks.js';
import { PLACES } from '../places.js';
import { L } from '../adventure/core.js';
import { isJailed } from '../crime.js';
import { makeRng } from '../rng.js';
import { playerAge } from '../game.js';

export const mi = (g) => g.date.year * 12 + g.date.month;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const here = (g) => L(g).place ?? 'ern';
export const placeName = (pl) => PLACES[pl]?.name ?? '먼 고장';
export const pick = (rng, a) => a[Math.floor(rng.next() * a.length)];
export const ownRng = (g, salt = 0) => makeRng({ s: ((g.rngState?.s ?? 83) ^ Math.imul(mi(g) * 211 + salt + 173, 2654435761)) | 0 });
export const free = (g) => !L(g).travel && !isJailed(g) && !g.explore?.exp && !g.army?.campaign && !g.army?.captive && !g.bondage?.slave && !g.over && !L(g).heirPending;
export const grown = (g) => playerAge(g) >= 16;
export const SUMMER = (m) => m >= 6 && m <= 8;
export const WINTER = (m) => m === 12 || m <= 2;

/* ---------- 숲 ---------- */
// owner: common 마을 · lord 영주 · crown 왕실 · church 교단 · elf 엘프
// base: 처음 크기(다 자라면 여기까지), use: 한 달에 사람들이 베어 쓰는 양(그 고장 크기와 쓰임), fee: 한 해 벌목권 값(은화)
// tree: 무슨 나무 숲인가, grove: 오래된 숲의 금기 (없으면 null)
export const WOODS = {
  ern: { name: '마을 뒤 참나무 숲', owner: 'common', base: 70, use: 0.16, tree: '참나무', grove: null },
  harfen: { name: '하르펜 영주의 멧돼지 숲', owner: 'lord', base: 66, use: 0.32, fee: 16, tree: '너도밤나무와 떡갈나무', grove: null },
  verden: { name: '베르덴 백작의 너도밤나무 숲', owner: 'lord', base: 78, use: 0.26, fee: 18, tree: '너도밤나무', grove: null },
  gruental: { name: '그륀탈 영주의 사슴 숲', owner: 'lord', base: 64, use: 0.18, fee: 14, tree: '잡목과 오리나무', grove: null },
  leocast: { name: '왕실 붉은 사슴 숲', owner: 'crown', base: 72, use: 0.4, fee: 30, tree: '떡갈나무', grove: null },
  rosen: { name: '로젠탈 백작의 장미 언덕 숲', owner: 'lord', base: 60, use: 0.22, fee: 16, tree: '자작나무', grove: null },
  eisen: { name: '황실 수렵원', owner: 'crown', base: 62, use: 0.38, fee: 28, tree: '가문비와 참나무', grove: null },
  roten: { name: '로텐부르크 숯 숲', owner: 'lord', base: 58, use: 0.5, fee: 20, tree: '너도밤나무', grove: null },
  solaris: { name: '성광국 교단 숲', owner: 'church', base: 60, use: 0.24, fee: 20, tree: '향나무와 참나무', grove: null },
  riana: { name: '성 리아나 수도원 숲', owner: 'church', base: 66, use: 0.1, fee: 10, tree: '밤나무', grove: null },
  graubel: { name: '천룡 산맥 기슭 가문비 숲', owner: 'lord', base: 74, use: 0.34, fee: 14, tree: '가문비나무', grove: null },
  kalten: { name: '칼텐 개척 숲', owner: 'common', base: 76, use: 0.2, tree: '전나무', grove: null },
  gorge: { name: '구렁목 골짜기 숲', owner: 'common', base: 58, use: 0.24, tree: '소나무', grove: null },
  hammer: { name: '쇠망치 골 위 잣나무 비탈', owner: 'common', base: 56, use: 0.3, tree: '잣나무', grove: null },
  border: { name: '경계촌 숲', owner: 'common', base: 80, use: 0.1, tree: '물푸레와 너도밤나무', grove: null },
  wolfwood: { name: '볼프스 깊은 숲', owner: 'common', base: 92, use: 0.14, tree: '아름드리 전나무', grove: { tree: '늑대 어미 나무', who: '마을 노인', lore: '사냥꾼들은 이 나무 밑에서 첫 사냥감의 피를 땅에 붓는다. 이 나무를 벤 집은 그해 겨울 늑대에게 아이를 잃는다는 말이 있다.' } },
  fr_wood: { name: '물푸레 숲 끝의 깊은 숲', owner: 'common', base: 90, use: 0.08, tree: '물푸레나무', grove: { tree: '검은 물푸레', who: '개척민 노파', lore: '마신 전쟁 전부터 서 있었다는 나무다. 줄기에 손바닥 자국 같은 옹이가 일곱 개 있다. 밤에 그 옹이에서 누가 우는 소리가 난다고 한다.' } },
  silverleaf: { name: '대삼림 가장자리', owner: 'elf', base: 96, use: 0, tree: '은잎나무', grove: { tree: '은잎 어머니 나무', who: '엘프 숲지기', lore: '엘프들은 이 나무가 마을보다 먼저 있었다고 한다. 가지 하나 꺾는 것도 엘프 장로회에 물어야 한다.' } },
};
export const WOOD_IDS = Object.keys(WOODS).filter((k) => PLACES[k]);
export const woodAt = (pl) => (WOODS[pl] && PLACES[pl] ? WOODS[pl] : null);
export const OWNER = { common: '마을', lord: '영주', crown: '왕실', church: '교단', elf: '엘프' };
export const KEEPER_WORD = { lord: '영주의 숲지기', crown: '왕실 숲지기', church: '교단 숲지기', common: '마을 숲지기', elf: '엘프 숲지기' };
export const needsPermit = (pl) => ['lord', 'crown', 'church'].includes(woodAt(pl)?.owner);
export const KEEPERS = ['늙은 토비아스', '외팔이 하인츠', '말 없는 엘자', '붉은 수염 볼프', '절름발이 아르민', '매부리코 우르술라', '젊은 레온하르트', '곰 같은 크누트'];

// 값 (은화): 장작 한 바리, 다듬은 목재 한 짐, 숯 한 자루
export const ITEM = { wood: '장작', timber: '목재', coal: '숯' };
export const ITEM_UNIT = { wood: '바리', timber: '짐', coal: '자루' };
const SMITHY = new Set(['hammer', 'roten', 'eisen', 'harfen', 'grondar', 'graubel']);
const BUILD = new Set(['leocast', 'eisen', 'portel', 'libera', 'krossen', 'barka', 'stein']);
export function priceOf(g, pl, item) {
  const m = g.date.month, w = W(g).woods[pl], scarce = w ? clamp((60 - w.size) / 120, 0, 0.4) : 0.15;
  if (item === 'wood') return Math.round((2 + (WINTER(m) ? 1.4 : m === 11 || m === 3 ? 0.6 : 0)) * (1 + scarce) * 10) / 10;
  if (item === 'timber') return Math.round((6 + (BUILD.has(pl) ? 2 : 0)) * (1 + scarce));
  return Math.round((4 + (SMITHY.has(pl) ? 2 : 0)) * (1 + scarce * 0.5));
}

/* ---------- 상태 ---------- */
const freshMe = () => ({ job: null, since: null, permit: {}, stock: { wood: 0, timber: 0, coal: 0 }, kilns: [], keeper: null, keptAt: -99, caught: 0, fined: 0, felled: 0, planted: 0, taboo: {}, barred: {}, busted: {}, earned: 0, warnAt: -99, fireAt: -99, log: [] });
const freshWood = (k, rng) => ({ size: Math.round(WOODS[k].base * (0.82 + rng.next() * 0.18)), prev: null, ban: null, fire: null, keeper: KEEPERS[Math.floor(rng.next() * KEEPERS.length)], low: false, cut: 0 });
export function fresh(g) {
  const rng = makeRng({ s: ((g?.rngState?.s ?? 83) ^ 0x51ab) | 0 }), woods = {};
  for (const k of WOOD_IDS) woods[k] = freshWood(k, rng);
  return { woods, me: freshMe(), fires: 0, log: [] };
}
export const W = (g) => (g.forest ??= fresh(g));
export const M = (g) => W(g).me;
export const woodOf = (g, pl = here(g)) => (woodAt(pl) ? W(g).woods[pl] : null);
export function flog(g, text) {
  const me = M(g);
  me.log.push({ y: g.date.year, m: g.date.month, text });
  if (me.log.length > 20) me.log.splice(0, me.log.length - 20);
}
export function wlog(g, text) {
  const s = W(g);
  s.log.push({ y: g.date.year, m: g.date.month, text });
  if (s.log.length > 30) s.log.splice(0, s.log.length - 30);
}
export const hasPermit = (g, pl = here(g)) => (M(g).permit[pl] ?? 0) > mi(g);
export const barred = (g, pl = here(g)) => (M(g).barred[pl] ?? 0) > mi(g);
export const isKeeper = (g, pl = here(g)) => M(g).keeper === pl;
// 지금 이 숲에서 마음대로 베어도 되는가 (마을 숲이 막히지 않았거나, 벌목권이 있거나, 내가 숲지기)
export function lawful(g, pl = here(g)) {
  const w = woodOf(g, pl), a = woodAt(pl);
  if (!w || a.owner === 'elf') return false;
  if (w.ban) return false;
  if (a.owner === 'common') return true;
  return hasPermit(g, pl) || isKeeper(g, pl);
}
export const sizeWord = (n) => (n >= 80 ? '빽빽하다' : n >= 60 ? '우거졌다' : n >= 40 ? '듬성듬성하다' : n >= 20 ? '휑하다' : '거의 남지 않았다');
export const stockCount = (g) => { const s = M(g).stock; return s.wood + s.timber + s.coal; };

HOOKS.newGame.push((g) => { W(g); });
HOOKS.migrate.push((g) => {
  const s = W(g), rng = makeRng({ s: 0x51ac });
  s.me = { ...freshMe(), ...(s.me ?? {}) };
  s.me.stock = { wood: 0, timber: 0, coal: 0, ...(s.me.stock ?? {}) };
  s.woods ??= {};
  for (const k of WOOD_IDS) s.woods[k] = { ...freshWood(k, rng), ...(s.woods[k] ?? {}) };
  s.log ??= []; s.fires ??= 0;
});
// 대를 이으면 숲지기 자리와 벌목권, 숯가마는 남지 않는다. 쌓아 둔 장작과 목재는 집에 남는다.
HOOKS.heir.push((g) => {
  const me = M(g), stock = { ...me.stock }, taboo = { ...me.taboo };
  W(g).me = { ...freshMe(), stock, taboo };
});
