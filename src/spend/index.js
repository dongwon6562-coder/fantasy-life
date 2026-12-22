// 56단계 도우미3: 모은 돈을 쓸 큰 곳. 50살에 평균 800닢, 많으면 1900닢을 들고도 쓸 데가 없었다.
// - 장원 세 얻기(spend_manor): 지주 집안의 장원을 다섯 해 세 얻어 가을마다 소작료를 받는다. 받는 돈은 그해 소출과 빵값을 따른다.
//   흉년 가을에는 소작인들이 소작료를 깎아 달라고 찾아온다.
// - 큰 기부(spend_endow): 구호소·신전 종·학당 장학금에 큰돈을 내고 이름을 남긴다. 값은 빵값과 시대를 따라 오른다.
// - spendInfo(g): 지금 돈으로 갈 수 있는 큰 씀씀이 목록(화면 '내 일' 카드 밑에 가장 가까운 것 하나).
// 공용 afterMonth rng는 쓰지 않는다(다른 갈래 점검의 주사위를 흔들지 않게).
import { ACTIONS } from '../actions.js';
import { HOOKS } from '../hooks.js';
import { J } from '../narrative/text.js';
import { me } from '../game.js';
import { PLACES } from '../places.js';
import { L, defineScene, queueScene, sceneQueued, note, chron, spend, canSpend, stress } from '../adventure/core.js';
import { deed } from '../repute/index.js';
import { priceIndex } from '../world.js';
import { NS, regionOf } from '../nature/state.js';
import { free } from '../works/life.js';
import { farmland, fieldPrice } from '../farm/core.js';
import { SHOP_COST } from '../craft/shop.js';
import { costOf, innOk } from '../inn/core.js';
import { LENDERS } from '../estate/core.js';
import { TITLE_PRICE } from '../domain/rule.js';

const here = (g) => L(g).place;
const mi = (g) => g.date.year * 12 + (g.date.month - 1);
const placeName = (pl) => PLACES[pl]?.name ?? '먼 고장';
const era = (g) => g.realm?.era ?? 0;
const r10 = (v) => Math.max(10, Math.round(v / 10) * 10);
export const SP = (g) => {
  g.spend ??= { manor: null, gifts: [], giftAt: -999, manors: 0 };
  g.spend.gifts ??= [];
  return g.spend;
};
// 큰돈 값: 빵값과 시대를 따라 오른다(빵값은 반만 따른다: 땅값·은화 값이 빵처럼 출렁이지는 않으니까)
export const bigPrice = (g, base) => r10(base * (1 + (priceIndex(g) - 1) * 0.5) * (1 + era(g) * 0.06));

/* ---------- 장원 세 얻기 ---------- */
const MANOR = {
  small: { name: '작은 장원', base: 320, homes: 5, word: '밭 열두 뙈기와 소작 다섯 집' },
  large: { name: '큰 장원', base: 820, homes: 14, word: '밭 서른 뙈기와 물방앗간, 소작 열네 집' },
};
const MANOR_NAMES = ['참나무 장원', '개울목 장원', '북쪽 비탈 장원', '물방앗간 장원', '버드나무 장원', '옛 기사 장원', '돌담 장원', '느릅나무 장원'];
const LEASE_YEARS = 5;
const manorOk = (pl) => farmland(pl) && (PLACES[pl]?.house ?? 0) < 700;
const manorCost = (g, size) => bigPrice(g, MANOR[size].base);
const cropAt = (g, pl) => NS(g).crop?.[regionOf(pl)] ?? 1;
// 가을 소작료: 소출이 줄면 곡식이 줄지만 빵값이 오르면 곡식 값이 올라 조금은 메운다
export const manorRent = (g, m) => Math.round(m.paid * 0.27 * cropAt(g, m.place) * Math.pow(priceIndex(g), 0.6) * (m.relief ? 0.5 : 1));
const canManor = (g) => free(g) && !SP(g).manor && manorOk(here(g)) && g.player.money >= manorCost(g, 'small');
ACTIONS.push({
  id: 'spend_manor', name: '장원 세를 얻는다', icon: 'coin',
  desc: `지주 집안의 장원을 ${LEASE_YEARS}해 동안 세 얻는다. 세는 미리 한 번에 내고, 가을마다 소작인들에게서 소작료를 받는다. 받는 돈은 그해 소출과 빵값을 따른다.`,
  available: (g) => canManor(g) && !sceneQueued(g, 'spend_manor'),
  run(g) { queueScene(g, 'spend_manor', { place: here(g) }, { first: true }); return '장원을 내놓은 집안의 집사를 찾아갔다.'; },
});
defineScene('spend_manor', {
  need: (g) => free(g) && !SP(g).manor,
  title: () => '장원 세',
  text: (g, s) => {
    const pl = s.place, c = cropAt(g, pl);
    return `${placeName(pl)} 들판 끝에 대가 기운 지주 집안이 장원을 세 놓는다. 집사가 장부를 펼쳤다. "${LEASE_YEARS}해 세를 한 번에 내시면 그동안 소작료는 나리 몫입니다." 작은 장원은 ${MANOR.small.word}, 은화 ${manorCost(g, 'small')}닢. 큰 장원은 ${MANOR.large.word}, 은화 ${manorCost(g, 'large')}닢. 올해 이 들판은 ${c >= 1.12 ? '풍년' : c >= 0.92 ? '평년' : '소출이 줄었다'}이고, 빵값은 평년의 ${priceIndex(g).toFixed(1)}배다. 흉년이 들면 소작료도 준다.`;
  },
  choices: (g) => [
    ...(['small', 'large'].filter((k) => canSpend(g, manorCost(g, k))).map((k) => ({ label: `${J(MANOR[k].name, '을/를')} ${LEASE_YEARS}해 세 얻는다 (은화 ${manorCost(g, k)}닢)`, key: k, loses: `은화 ${manorCost(g, k)}닢` }))),
    { label: '장부를 덮는다', key: 'no' },
  ],
  resolve(g, rng, s, key) {
    if (!MANOR[key]) return '집사에게 다음에 오겠다고 했다. 집사는 아쉬운 얼굴로 장부를 덮었다.';
    const cost = manorCost(g, key);
    if (!spend(g, cost)) return '돈이 모자랐다.';
    const S = SP(g);
    const name = MANOR_NAMES[(g.date.year + (s.place?.length ?? 0)) % MANOR_NAMES.length];
    S.manor = { size: key, place: s.place, name, paid: cost, from: mi(g), until: mi(g) + LEASE_YEARS * 12, got: 0, relief: false, years: 0 };
    S.manors += 1;
    note(g, `${placeName(s.place)}의 ${J(name, '을/를')} ${LEASE_YEARS}해 세 얻었다. 은화 ${cost}닢.`);
    deed(g, 'generous', 2, null, s.place);
    return `봉인한 세 문서를 받았다. ${MANOR[key].homes}집 소작인들이 마당에 나와 새 세주에게 모자를 벗었다. 가을이 오면 곡식 수레가 내 장부로 들어온다.`;
  },
});
// 흉년 가을: 소작인들이 깎아 달라고 온다
defineScene('spend_manor_lean', {
  need: (g) => !!SP(g).manor,
  title: (g) => SP(g).manor?.name ?? '장원',
  text: (g) => `흉년이다. ${SP(g).manor.name} 소작인 대표가 모자를 쥐고 찾아왔다. "올해는 반만 받아 주십시오. 다 바치면 겨울에 아이들 먹일 게 없습니다." 이웃 장원들은 다 받는다고들 한다.`,
  choices: () => [
    { label: '올해 소작료를 반으로 깎아 준다', key: 'cut', loses: '올해 소작료 반' },
    { label: '문서대로 다 받는다', key: 'all', loses: '소작인들의 마음' },
    { label: '집사에게 알아서 하라고 한다', key: 'steward', loses: null },
  ],
  extra: (g, s) => ({ stake: ['올가을 소작료', '소작인들의 마음'], loses: (s.choices ?? []).map((c) => c.loses ?? null) }),
  resolve(g, rng, s, key) {
    const m = SP(g).manor;
    if (!m) return '장원 일은 이미 끝났다.';
    if (key === 'cut') { m.relief = true; deed(g, 'kind', 6, `${J(g.player.name, '이/가')} 흉년에 소작료를 반으로 깎아 줬다더라`, m.place); stress(g, -4); return '대표가 몇 번이나 고개를 숙였다. 그해 겨울 장원 굴뚝마다 연기가 났다.'; }
    if (key === 'all') { deed(g, 'kind', -5, `${J(g.player.name, '이/가')} 흉년에도 소작료를 한 톨 안 깎았다더라`, m.place); return '대표가 아무 말 없이 돌아갔다. 곡식 수레는 왔지만, 마당에서 모자를 벗는 사람은 없었다.'; }
    m.relief = rng.chance(0.5);
    return m.relief ? '집사가 삼분의 일쯤 깎아 주고 왔다고 했다. 셈은 반 깎은 것과 같았다.' : '집사가 다 받아 왔다. 소작인들이 뭐라고 했는지는 묻지 않았다.';
  },
});

// 가을걷이 달(10월)에 소작료가 들어오고, 세가 끝나면 장원을 돌려준다. rng를 쓰지 않는다.
HOOKS.afterMonth.push((g) => {
  const S = g.spend, m = S?.manor;
  if (!m) return;
  if (mi(g) >= m.until) {
    note(g, `${m.name} 세가 끝났다. ${LEASE_YEARS}해 동안 소작료로 은화 ${m.got}닢을 받았다 (세 ${m.paid}닢).`);
    if (m.got >= m.paid * 1.15) chron(g, `${g.player.name}, ${placeName(m.place)}의 ${J(m.name, '을/를')} 세 얻어 ${LEASE_YEARS}해 동안 넉넉히 거두다`, 40);
    S.manor = null;
    return;
  }
  if (g.date.month === 9 && g.world?.famine && !m.asked) { m.asked = g.date.year; queueScene(g, 'spend_manor_lean', {}); }
  if (g.date.month !== 10) return;
  const rent = manorRent(g, m);
  g.player.money += rent; m.got += rent; m.years += 1; m.relief = false; m.asked = 0;
  note(g, `${m.name}에서 소작료가 들어왔다. 은화 ${rent}닢.`);
});

/* ---------- 큰 기부로 이름 남기기 ---------- */
const GIFTS = {
  alms: { name: '구호소 곡식 창고', act: '구호소 곡식 창고를 채운다', axis: 'kind', plaque: '구호소 문설주에', rumor: '구호소 창고를 채웠다' },
  bell: { name: '신전 종', act: '신전에 새 종을 단다', axis: 'generous', plaque: '종 허리에', rumor: '신전에 종을 달아 줬다' },
  school: { name: '학당 장학금', act: '학당에 가난한 아이 장학금을 남긴다', axis: 'generous', plaque: '학당 현판 아래에', rumor: '학당에 장학금을 남겼다' },
};
const TIERS = [200, 500, 1000];
const giftCost = (g, n) => bigPrice(g, n);
const endowOk = (pl) => (PLACES[pl]?.house ?? 0) >= 200;
const canEndow = (g) => free(g) && endowOk(here(g)) && mi(g) - SP(g).giftAt >= 12 && canSpend(g, giftCost(g, TIERS[0]));
ACTIONS.push({
  id: 'spend_endow', name: '큰 기부로 이름을 남긴다', icon: 'coin',
  desc: '구호소·신전 종·학당 장학금에 큰돈을 내고 이름을 남긴다. 많이 내면 돌이나 쇠에 이름이 새겨져 대를 넘어 남는다. 빵값이 비쌀 때 구호소에 낸 돈은 더 오래 기억된다.',
  available: (g) => canEndow(g) && !sceneQueued(g, 'spend_endow'),
  run(g) { queueScene(g, 'spend_endow', { place: here(g) }, { first: true }); return '고장 원로를 찾아가 큰돈 쓸 곳을 물었다.'; },
});
defineScene('spend_endow', {
  need: (g) => free(g) && endowOk(here(g)),
  title: () => '이름을 남길 돈',
  text: (g, s) => {
    const mine = SP(g).gifts.filter((x) => x.place === s.place);
    const dear = priceIndex(g) >= 1.3;
    return `${placeName(s.place)} 원로가 셋을 꼽았다. 구호소 곡식 창고는 ${dear ? '빵값이 올라 바닥을 보인다. 지금 채우면 굶는 집이 준다' : '아직은 버틴다'}. 신전은 금 간 종을 몇 해째 그냥 친다. 학당에는 글 배울 돈이 없는 아이들이 창밖에서 듣는다. 은화 ${giftCost(g, 500)}닢이 넘으면 이름이 새겨진다.${mine.length ? ` 이 고장에는 이미 내 집안 이름이 ${mine.length}군데 있다.` : ''}`;
  },
  choices: (g) => {
    const out = [];
    for (const n of TIERS.slice().reverse()) {
      const c = giftCost(g, n);
      if (!canSpend(g, c)) continue;
      for (const k of Object.keys(GIFTS)) if (out.length < 6) out.push({ label: `${GIFTS[k].act} (은화 ${c}닢)`, key: `${k}:${n}`, loses: `은화 ${c}닢` });
      if (out.length >= 3) break;
    }
    out.push({ label: '그만둔다', key: 'no' });
    return out;
  },
  resolve(g, rng, s, key) {
    if (key === 'no') return '원로에게 생각해 보겠다고 했다.';
    const [k, nStr] = key.split(':');
    const G = GIFTS[k], n = +nStr, cost = giftCost(g, n);
    if (!G || !spend(g, cost)) return '돈이 모자랐다.';
    const S = SP(g);
    S.giftAt = mi(g);
    const dear = k === 'alms' && priceIndex(g) >= 1.3;
    const big = n >= 500, val = (n >= 1000 ? 14 : n >= 500 ? 8 : 4) + (dear ? 4 : 0);
    L(g).renown = (L(g).renown ?? 0) + (n >= 1000 ? 12 : n >= 500 ? 6 : 3) + (dear ? 2 : 0);
    deed(g, G.axis, val, `${J(g.player.name, '이/가')} ${G.rumor}더라`, s.place);
    stress(g, -6);
    const fam = me(g)?.lastName || '';
    const carved = `${fam ? `${fam} 집안의 ` : ''}${g.player.name}`;
    S.gifts.push({ kind: k, place: s.place, y: g.date.year, n: cost, name: big ? carved : null });
    note(g, `${placeName(s.place)}에 ${J(G.name, '으로/로')} 은화 ${cost}닢을 냈다.`);
    if (big) chron(g, `${carved}, ${placeName(s.place)}에 ${J(G.name, '을/를')} 남기다`, n >= 1000 ? 70 : 45);
    const tail = big ? ` ${G.plaque} "${carved}"라고 새기기로 했다.` : '';
    if (k === 'alms') return `${dear ? '빵값이 미친 해였다. ' : ''}곡식 자루가 창고 천장까지 쌓였다. 구호소 앞 줄이 그날부터 짧아졌다.${tail}`;
    if (k === 'bell') return `새 종이 처음 울린 날, 고장 사람들이 다 밖에 나와 하늘을 봤다. 금 간 소리가 아니었다.${tail}`;
    return `학당 선생이 아이 이름을 하나씩 장부에 적었다. 창밖에 섰던 아이들이 처음으로 안에 앉았다.${tail}`;
  },
});

/* ---------- spendInfo: 지금 돈으로 갈 수 있는 큰 씀씀이 ---------- */
// [{ id, name, cost, can(지금 돈으로 되는가), open(지금 여기서 할 일이 열렸나), where, act(할 일 id) }]
// 가까운 순: 여기서 바로 되는 것 → 돈은 되는데 다른 고장 → 돈이 모자란 것(모자란 돈이 적은 순)
const actOpen = (g, id) => { try { const a = ACTIONS.find((x) => x.id === id); return !!a?.available(g) && !a.block?.(g); } catch { return false; } };
const OUTLETS = [
  { id: 'farm', act: 'farm_land', name: '밭 한 뙈기 사기', cost: (g) => fieldPrice(farmland(here(g)) ? here(g) : 'ern'), where: (g) => (farmland(here(g)) ? placeName(here(g)) : '들이 있는 마을') },
  { id: 'shop', act: 'open_shop', name: '내 가게 내기', cost: (g) => SHOP_COST[here(g)] ?? SHOP_COST.ern, where: (g) => (SHOP_COST[here(g)] != null ? placeName(here(g)) : '에른·그륀탈·하르펜·베르덴·왕도') },
  { id: 'tavern', act: 'inn_open', name: '주점이나 여관 사기', cost: (g) => costOf(innOk(here(g)) ? here(g) : 'harfen', 'tavern'), where: (g) => (innOk(here(g)) ? placeName(here(g)) : '사람 많은 고장') },
  { id: 'invest', act: 'estate_invest', name: '상단에 돈 대기', cost: () => 100, where: (g) => (LENDERS.company.places.includes(here(g)) ? placeName(here(g)) : '하르펜·베르덴·왕도 같은 상단 거리') },
  { id: 'manor', act: 'spend_manor', name: '장원 세 얻기', cost: (g) => manorCost(g, 'small'), where: (g) => (manorOk(here(g)) ? placeName(here(g)) : '들판 마을') },
  { id: 'endow', act: 'spend_endow', name: '큰 기부로 이름 남기기', cost: (g) => giftCost(g, 500), where: (g) => (endowOk(here(g)) ? placeName(here(g)) : '큰 고장') },
  { id: 'works', act: 'works_fund', name: '큰 공사에 돈 대기', cost: () => 150, where: () => '공사가 있는 고장' },
  { id: 'title', act: 'buy_title', name: '작위 사기', cost: () => TITLE_PRICE, where: () => '왕도 레오카스트 (이름값 30)' },
];
export function spendInfo(g) {
  if (!g?.player) return [];
  const money = g.player.money ?? 0;
  const S = g.spend;
  const list = [];
  for (const o of OUTLETS) {
    if (o.id === 'manor' && S?.manor) continue;
    let cost; try { cost = Math.round(o.cost(g)); } catch { continue; }
    list.push({ id: o.id, name: o.name, cost, can: money >= cost, open: actOpen(g, o.act), where: o.where(g), act: o.act });
  }
  const rank = (x) => (x.open && x.can ? 0 : x.can ? 1 : 2);
  return list.sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? a.cost - b.cost : b.cost - a.cost));
}
// 화면 카드용 묶음: 세 얻은 장원과 이름 새긴 곳
export function spendStatus(g) {
  const S = g.spend;
  const m = S?.manor;
  return {
    manor: m ? { name: m.name, place: placeName(m.place), size: MANOR[m.size]?.name, paid: m.paid, got: m.got, leftMonths: Math.max(0, m.until - mi(g)) } : null,
    gifts: (S?.gifts ?? []).slice(-6).map((x) => ({ what: GIFTS[x.kind]?.name ?? x.kind, place: placeName(x.place), y: x.y, n: x.n, carved: x.name })),
    list: spendInfo(g),
  };
}

HOOKS.migrate.push((g) => {
  if (!g.spend) return;
  SP(g);
  if (g.spend.manor && !MANOR[g.spend.manor.size]) g.spend.manor = null;
});
