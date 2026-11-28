// 52단계 성을 둘러싼 싸움(공성전) (도우미스레드3). 화면 연결점: siegeInfo(g)(지금 에워싸인 성들·내 자리·지난 공성), siegeLine(g)(오늘의 장면 한 줄).
// 세상 흐름 world.js, 성 안팎의 내 삶 life.js, 상태와 말 state.js. 장면 앞머리 sg_, 행동 앞머리 siege_, 할 일 묶음 '공성'.
import { J } from '../narrative/text.js';
import { addFact } from '../rumor/index.js';
import { KINDS as RUMOR } from '../rumor/facts.js';
import { seldom } from '../rumor/seldom.js';
import { PLACES } from '../places.js';
import {
  SG, active, mi, placeName, sideName, sideShort, armyOf, weaponsOf, weaponLine, stageOf, foodPct, moraleWord, HOW_WORD,
} from './state.js';
import { FEED } from './world.js';
import { insideOf, outsideOf } from './life.js';

/* ---------- 소문으로 ---------- */
const at = (d) => (PLACES[d.pl] ? d.pl : 'ern');
const END_SAY = { fell: '함락되었다', surrendered: '성문을 열고 항복했다', lifted: '포위가 풀렸다' };
Object.assign(RUMOR, {
  sg_start: {
    at, big: false,
    truth: (d) => `${d.by ?? '적'}군이 ${J(d.name ?? '먼 성', '을/를')} 에워쌌다고 한다.`,
    wrong: [(d) => `${d.name ?? '그 성'}에는 십 년 먹을 곡식이 쌓여 있어 끄떡없다는 말이 돈다.`, (d) => `${d.name ?? '그 성'} 성주가 벌써 몰래 달아났다는 말이 돈다.`],
  },
  sg_end: {
    at, big: false,
    truth: (d) => `${J(d.name ?? '먼 성', '이/가')} ${d.months ?? 0}달을 버티다 ${END_SAY[d.how] ?? '조용해졌다'}고 한다.`,
    wrong: [(d) => `${d.name ?? '그 성'} 사람들은 땅굴로 모두 빠져나가 성이 텅 비어 있었다는 말이 돈다.`, (d) => `${d.name ?? '그 성'} 성문은 안에서 누가 돈을 받고 열어 주었다는 말이 돈다.`],
  },
});
FEED.fact = (g, k, d) => addFact(g, k, d);

/* ---------- 화면용 ---------- */
const ENGINE_OF = { trench: '참호', engine: '공성 무기', tunnel: '땅굴', sutler: '종군 장사' };
function row(g, S, mine) {
  return {
    id: S.id, place: S.place ?? null, placeName: S.name,
    attacker: sideName(S.by), defender: sideName(S.def),
    monthsIn: Math.max(0, mi(g) - S.start), stage: stageOf(g, S),
    food: foodPct(S), morale: Math.round(S.morale), walls: Math.round(S.walls), sick: Math.round(S.sick),
    camp: { trenches: Math.round(S.trenches), engines: weaponsOf(g, S.by), tunnel: Math.round(S.tunnel) },
    envoy: S.envoy ?? null, mine: !!mine, weapons: weaponLine(g, S),
    moraleWord: moraleWord(S.morale),
  };
}
/** 화면 한 장: 지금 에워싸인 성들, 내 자리, 지난 공성 */
export function siegeInfo(g) {
  if (!g?.siege) return null;
  const W = SG(g), inS = g.life ? insideOf(g) : null, outS = g.life ? outsideOf(g) : null;
  const my = inS ?? outS, myRole = inS ? 'inside' : outS ? 'outside' : null;
  const sieges = active(g).map((S) => row(g, S, my && S.id === my.id)).sort((a, b) => b.mine - a.mine || b.monthsIn - a.monthsIn);
  return {
    here: my ? row(g, my, true) : null,
    myRole, job: outS ? ENGINE_OF[W.me.job] ?? null : null,
    sieges,
    past: W.past.slice(-8).reverse().map((p) => ({ placeName: p.name, year: p.y, how: p.how, word: HOW_WORD[p.how], months: p.months, attacker: sideShort(p.by) })),
    tally: { ...W.tally },
    log: W.me.log.slice(-10), news: W.log.slice(-8).reverse(),
    line: siegeLine(g),
  };
}

const INSIDE = [
  (S) => `배급 줄이 우물가까지 늘어섰다. ${foodPct(S) < 25 ? '오늘도 죽 한 국자다.' : '오늘은 빵 반 덩이가 나왔다.'}`,
  (S) => `성벽 너머에서 ${armyOf(S.by)} 북소리가 밤새 들린다.`,
  (S) => `${moraleWord(S.morale)}.`,
  () => '돌덩이가 지붕을 넘어 날아든 자리마다 사람들이 기와를 줍는다.',
  () => '성 안 개와 비둘기가 하나둘 보이지 않는다. 아무도 묻지 않는다.',
];
const OUTSIDE = [
  (S, g) => `진지에서 ${S.name} 성벽이 손에 잡힐 듯 보인다. ${J(weaponsOf(g, S.by)[0] ?? '투석기', '이/가')} 쉬지 않는다.`,
  () => '참호 바닥에 빗물이 고였다. 다들 발이 젖은 채로 잔다.',
  () => '종군 장사꾼이 술을 성 안 곡식 값으로 판다.',
];
/** 오늘의 장면 한 줄 (같은 말은 몇 해에 한 번) */
export function siegeLine(g) {
  if (!g?.siege || !g.date || !g.life || g.life.travel) return null;
  const inS = insideOf(g);
  if (inS) { const i = (mi(g) + inS.start) % INSIDE.length; return seldom(g, `sg_in${i}`, 5) ? INSIDE[i](inS) : null; }
  const outS = outsideOf(g);
  if (outS) { const i = (mi(g) + outS.start) % OUTSIDE.length; return seldom(g, `sg_out${i}`, 3) ? OUTSIDE[i](outS, g) : null; }
  const scar = SG(g).scars[g.life.place];
  if (scar && g.date.year - scar.y <= 20 && seldom(g, 'sg_scar', 48)) {
    const n = g.date.year - scar.y, when = n <= 0 ? '얼마 전' : n === 1 ? '지난해' : `${n}년 전`;
    return scar.how === 'fell'
      ? `${when} 무너진 성벽 자리가 아직 다 메워지지 않았다.`
      : scar.how === 'surrendered' ? `성문 옆 돌에 ${when} 항복하던 날 새긴 표시가 남아 있다.` : null;
  }
  return null;
}
export { stageOf, weaponsOf };
