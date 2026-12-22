// 56단계 도우미2: 모은 돈이 삶을 바꾸는 집과 가업.
// - 집 매물(hs_offer): 여관·셋방·길바닥·부모님 집에서 오래 지내며 돈이 모이면, 고장에 집이 나왔다는 말이 온다.
//   셋방 → 작은 집(집값의 6할, 방 셋) → 집 → 넓은 집. 그동안 낸 방값을 센다(paid).
// - 집을 산 뒤: 집들이(hs_warm, 이웃·벗이 온다), 늙은 부모 모시기(hs_kin), 식구가 한 지붕 아래 산다.
// - 혼인하면 살림을 합친다: 배우자가 가진 돈 일부가 들어오고(merged), 함께 사는 배우자의 벌이가 달마다 살림에 든다(spouseWage).
// - 가업 잇기: 내가 하던 일(일한 달), 집·가게·밭은 자식에게 넘어간다. 이을 자식이 어른이면 '가업을 잇는다'(hs_trade)를 고른다.
// 상태는 game.house.hearth. 화면 연결점: hearthInfo(g), heirloom(g)
import { J } from '../narrative/text.js';
import { CHOICE_HOOKS } from '../events/core.js';
import { HOOKS } from '../hooks.js';
import { me, playerAge } from '../game.js';
import { byId, ageYears } from '../npc.js';
import { PLACES } from '../places.js';
import { JOBS } from '../data.js';
import { WORK, takeJob } from '../jobs.js';
import { L, defineScene, queueScene, sceneQueued, note, chron, stress, spend } from '../adventure/core.js';
import { E, HOME_LEVELS, LEVEL_MUL, homeOf } from '../estate/core.js';
import { makeRng } from '../rng.js';
import { heirsOf } from '../heir.js';
import { shop } from '../craft/shop.js';
import { farm } from '../farm/core.js';
import { H, mi, here, placeName, free, valueAt, recOf, houseName, logHouse, kindWord } from './core.js';

const ownRng = (g, salt = 0) => makeRng({ s: ((g.rngState?.s ?? 563) ^ Math.imul(mi(g) * 181 + salt + 307, 2654435761)) | 0 });
const hashOf = (s) => [...String(s)].reduce((a, ch) => a + ch.charCodeAt(0), 0);
export const SMALL_SHARE = 0.6;
export const smallPrice = (pl) => Math.round(valueAt(pl) * SMALL_SHARE);
export const housePrice = (pl) => valueAt(pl);
const growCost = (pl, lv) => Math.round(valueAt(pl) * (LEVEL_MUL[lv + 1] - LEVEL_MUL[lv]));
const upCost = (pl) => Math.round(valueAt(pl) * (1 - SMALL_SHARE) * 1.1); // 작은 집 → 집

function fresh() {
  return { paid: 0, paidGen: 0, offerAt: -99, offers: 0, bought: 0, warm: {}, took: [], merged: {}, wage: 0, wageY: 0, wageYear: 0, lastJob: null, trade: null, turn: 0 };
}
export const HS = (g) => { const h = H(g); if (!h.hearth || typeof h.hearth !== 'object') h.hearth = fresh(); return h.hearth; };
HOOKS.newGame.push((g) => { H(g).hearth = fresh(); });
HOOKS.migrate.push((g) => {
  const h = H(g);
  h.hearth = Object.assign(fresh(), h.hearth && typeof h.hearth === 'object' ? h.hearth : {});
  const s = h.hearth;
  if (!s.warm || typeof s.warm !== 'object') s.warm = {};
  if (!s.merged || typeof s.merged !== 'object') s.merged = {};
  if (!Array.isArray(s.took)) s.took = [];
  if (s.trade && !WORK[s.trade.id]) s.trade = null;
  if (s.lastJob && !WORK[s.lastJob.id]) s.lastJob = null;
});
const cycle = (g, arr) => { const s = HS(g); s.turn = (s.turn ?? 0) + 1; return arr[(s.turn * 7 + hashOf(here(g))) % arr.length]; };

/* ---------- 살 수 있는 집 ---------- */
const owns = (g, pl = here(g)) => L(g).houses.includes(pl);
const lodging = (g) => ['inn', 'rent', 'street'].includes(L(g).home) || (L(g).home === 'family' && playerAge(g) >= 24);
// 화면과 장면이 함께 쓰는 사다리. kind: rent(셋방) small(작은 집) house(집) grow(넓은 집으로)
export function buyOptions(g, pl = here(g)) {
  const P = PLACES[pl], money = g.player.money, out = [];
  if (!P || P.hidden) return out;
  const r = owns(g, pl) ? recOf(g, pl) : null;
  const why = (c) => (money >= c ? null : `은화 ${c - money}닢 모자람`);
  if (!r) {
    if (L(g).home === 'inn' || L(g).home === 'street') out.push({ kind: 'rent', word: '셋방', price: P.rent * 2, monthly: P.rent, can: money >= P.rent * 2, why: why(P.rent * 2) });
    out.push({ kind: 'small', word: '작은 집', price: smallPrice(pl), can: money >= smallPrice(pl), why: why(smallPrice(pl)) });
    out.push({ kind: 'house', word: '집', price: housePrice(pl), can: money >= housePrice(pl), why: why(housePrice(pl)) });
  } else if (r.kind === 'small') {
    out.push({ kind: 'up', word: '집', price: upCost(pl), can: money >= upCost(pl), why: why(upCost(pl)) });
  } else if (r.kind === 'house') {
    const lv = E(g).homes[pl]?.level ?? 0;
    if (lv < 2) { const c = growCost(pl, lv); out.push({ kind: 'grow', word: HOME_LEVELS[lv + 1], price: c, can: money >= c, why: why(c) }); }
  }
  return out;
}

function buy(g, kind) {
  const pl = here(g), life = L(g), h = H(g), s = HS(g);
  const o = buyOptions(g).find((x) => x.kind === kind);
  if (!o || !spend(g, o.price)) return null;
  if (kind === 'rent') { life.home = 'rent'; return 'rent'; }
  if (kind === 'small' || kind === 'house') {
    life.houses.push(pl); life.home = 'own';
    E(g).homes[pl] = { level: 0, cond: kind === 'small' ? 70 : 80, servants: 0 };
    h.homes[pl] = { kind, name: houseName(hashOf(pl) + g.date.year), built: g.date.year, by: g.player.name, rooms: [], gens: 1, lived: 0, marks: [] };
    s.bought += 1;
    logHouse(g, `${placeName(pl)}에 ${J(kind === 'small' ? '작은 집' : '집', '을/를')} 샀다. 은화 ${o.price}닢.`);
    chron(g, `${g.player.name}, ${placeName(pl)}에 ${kind === 'small' ? '작은 집을' : '집을'} 사다.`);
    return kind;
  }
  if (kind === 'up') { recOf(g, pl).kind = 'house'; homeOf(g, pl).cond = Math.max(homeOf(g, pl).cond, 75); logHouse(g, `${placeName(pl)}의 작은 집을 늘려 제대로 된 집으로 만들었다.`); return kind; }
  if (kind === 'grow') { const e = homeOf(g, pl); e.level += 1; logHouse(g, `${placeName(pl)}의 집을 ${J(HOME_LEVELS[e.level], '으로/로')} 넓혔다.`); if (e.level === 2) chron(g, `${g.player.name}, ${placeName(pl)}에 저택을 짓다.`, 40); return kind; }
  return null;
}

/* ---------- 집 매물 ---------- */
const SELLERS = [
  (pl, k) => `${placeName(pl)} 골목 끝 ${k}의 주인 노파가 딸네로 들어간다며 집을 내놓았다. 마당에 늙은 배나무가 한 그루 있다.`,
  (pl, k) => `${placeName(pl)}의 통장이 귀띔했다. 빚에 몰린 집안이 ${J(k, '을/를')} 판다고 한다. 값을 깎으면 깎일 것 같다고.`,
  (pl, k) => `${placeName(pl)} 장터 뒤 ${J(k, '이/가')} 비었다. 주인이 먼 고장으로 일을 따라 떠났다. 지붕은 멀쩡하고 굴뚝이 하나다.`,
  (pl, k) => `여관 주인이 술잔을 내려놓으며 말했다. "언제까지 여기서 살 텐가. ${placeName(pl)} 동쪽에 ${J(k, '이/가')} 하나 나왔네."`,
  (pl, k) => `${placeName(pl)}의 과부가 아들 곁으로 간다며 ${J(k, '을/를')} 판다. 부엌 화덕이 아직 따뜻했다.`,
  (pl, k) => `대장장이 아내가 지나가며 일러 주었다. 냇가 쪽 ${J(k, '이/가')} 나왔다고. 봄이면 물소리가 방까지 들린다고.`,
];
const UP_LINES = [
  '작은 집 벽이 좁다. 옆 빈터를 사서 방 둘을 들이면 제대로 된 집이 된다고 목수가 말했다.',
  '살림이 늘어 작은 집이 비좁다. 목수가 지붕을 높이고 방을 늘리자고 했다.',
];
const GROW_LINES = [
  '이웃집이 나왔다. 사서 담을 트면 마당이 두 배가 된다.',
  '모은 돈이 넉넉하다. 집을 넓혀 손님방과 마당을 들일 때인가 싶다.',
];

function offerReady(g) {
  if (playerAge(g) < 18 || !free(g) || g.bondage?.slave || g.exile?.banish || L(g).home === 'barracks') return false;
  const s = HS(g), now = mi(g), pl = here(g);
  if (now - s.offerAt < (s.offers ? 18 : 6) || sceneQueued(g, 'hs_offer') || L(g).queue.length >= 2) return false;
  const opts = buyOptions(g, pl).filter((o) => o.kind !== 'rent');
  if (!opts.length) return false;
  const best = opts[0];
  if (!owns(g, pl)) return lodging(g) && g.player.money >= best.price;
  return g.player.money >= best.price + 120 && (recOf(g, pl)?.lived ?? 0) >= 24; // 집을 늘리는 건 두 해 넘게 살고 넉넉할 때만
}

HOOKS.afterMonth.push((g) => {
  if (g.over || !g.player) return;
  const s = HS(g), life = L(g), now = mi(g), P = PLACES[here(g)];
  // 집이 새로 생기면(어느 길로든) 한동안 매물 말은 오지 않는다
  if (life.houses.length > (s.nh ?? 0)) s.offerAt = Math.max(s.offerAt, now);
  s.nh = life.houses.length;
  // 방값 세기 (이 대의 삶에서)
  if (P && !life.travel) { const c = { inn: P.inn, rent: P.rent }[life.home] ?? 0; s.paid += c; }
  // 하던 일 기억 (대를 이을 때 넘긴다)
  if (life.job && WORK[life.job.id]) s.lastJob = { id: life.job.id, months: life.job.months ?? 0, place: life.job.place ?? here(g), name: WORK[life.job.id].name };
  // 혼인: 살림 합치기와 배우자의 벌이
  spouseTick(g, now);
  // 집 매물
  const rng = ownRng(g, 1);
  if (offerReady(g) && rng.chance(owns(g) ? 0.05 : 0.18)) { s.offerAt = now; queueScene(g, 'hs_offer', { n: s.offers, own: owns(g) }); }
  // 사는 집은 틈틈이 손본다: 집은 달마다 1.1씩 낡아(estate) 손대지 않으면 여섯 해 만에 무너질 지경이 되고, 불 한 번에 사라졌다.
  // 내가 사는 집은 일 쉬는 날 지붕을 고치고 벽을 바른다 (일흔까지만, 그 위는 목수를 불러야)
  if (life.home === 'own' && owns(g) && !life.travel) { const e = homeOf(g, here(g)); if (e && e.cond < 70) e.cond = Math.min(70, e.cond + 2); }
  // 집을 산 뒤: 집들이, 늙은 부모 모시기
  if (life.home === 'own' && owns(g) && free(g) && !life.travel) {
    const pl = here(g), r = recOf(g, pl);
    if (r && !s.warm[pl] && (r.lived ?? 0) >= 1 && !sceneQueued(g, 'hs_warm')) { s.warm[pl] = now; queueScene(g, 'hs_warm', {}); }
    else if (playerAge(g) >= 25 && now - (s.kinAt ?? -99) >= 36 && !sceneQueued(g, 'hs_kin') && rng.chance(0.08)) {
      const p = oldParent(g);
      if (p) { s.kinAt = now; queueScene(g, 'hs_kin', { pid: p.id }); }
    }
  }
});

defineScene('hs_offer', {
  // 띄울 때의 형편(집이 있었나)과 지금이 같을 때만: 사이에 집을 사면 '넓힌다'가 바로 뜨던 것
  need: (g, sc) => free(g) && owns(g) === !!sc.own && (!sc.own || (recOf(g, here(g))?.lived ?? 0) >= 24) && buyOptions(g).some((o) => o.kind !== 'rent'),
  title: (g) => (owns(g) ? '집을 늘릴 때' : `${placeName(here(g))}에 집이 나왔다`),
  text: (g) => {
    const pl = here(g), s = HS(g), r = owns(g, pl) ? recOf(g, pl) : null, life = L(g);
    if (r) return `${cycle(g, r.kind === 'small' ? UP_LINES : GROW_LINES)} 가진 돈은 은화 ${g.player.money}닢.`;
    const k = g.player.money >= housePrice(pl) ? '집' : '작은 집';
    const paid = s.paid >= 60 ? ` ${life.home === 'family' ? '부모님 집에 얹혀산 지 오래다.' : `그동안 ${life.home === 'rent' ? '셋방' : '여관'} 값으로 낸 돈이 은화 ${s.paid}닢이다. 그 돈이면 벌써 ${s.paid >= housePrice(pl) ? '집' : '작은 집'} 하나였다.`}` : '';
    return `${cycle(g, SELLERS)(pl, k)}${paid} 작은 집은 은화 ${smallPrice(pl)}닢, 제대로 된 집은 ${housePrice(pl)}닢쯤 한다. 가진 돈은 은화 ${g.player.money}닢.`;
  },
  choices: (g) => {
    const out = [];
    for (const o of buyOptions(g)) {
      if (!o.can) continue;
      if (o.kind === 'rent') out.push({ label: `셋방이라도 얻는다 (보증금 ${o.price}닢, 달마다 ${o.monthly}닢)`, key: 'rent' });
      else if (o.kind === 'up') out.push({ label: `작은 집을 늘려 집으로 만든다 (은화 ${o.price}닢)`, key: 'up' });
      else if (o.kind === 'grow') out.push({ label: `${J(o.word, '으로/로')} 넓힌다 (은화 ${o.price}닢)`, key: 'grow' });
      else out.push({ label: `${J(o.word, '을/를')} 산다 (은화 ${o.price}닢)`, key: o.kind });
    }
    // 사는 쪽을 먼저 (셋방은 맨 뒤 앞)
    out.sort((a, b) => (a.key === 'rent') - (b.key === 'rent'));
    out.push({ label: '아직은 모아 둔다', key: 'no' });
    return out;
  },
  resolve(g, rng, sc, key) {
    const s = HS(g), pl = here(g);
    s.offers += 1;
    if (key === 'no') return cycle(g, ['돈주머니를 만지작거리다 내려놓았다. 아직은 아니다.', '한 번 더 집 앞을 지나가 보았다. 불 꺼진 창이 오래 눈에 밟혔다.', '"다음에 또 나오겠지." 그렇게 말하고 돌아섰다.']);
    const done = buy(g, key);
    if (!done) return '값을 치르려 보니 돈이 모자랐다.';
    stress(g, -10);
    if (done === 'rent') return '여관 짐을 싸서 골목 안쪽 셋방으로 옮겼다. 내 문고리가 생겼다. 작은 것이 이렇게 다르다.';
    if (done === 'up') { note(g, `${placeName(pl)}의 작은 집을 늘렸다.`); return '목수들이 석 달을 드나들었다. 방이 둘 늘고 지붕이 높아졌다. 이제 손님이 와도 재울 데가 있다.'; }
    if (done === 'grow') { note(g, `${placeName(pl)}의 집을 넓혔다.`); return `담을 트고 마당을 넓혔다. ${J(kindWord(g, pl), '이/가')} 되었다. 지나가는 사람들이 한 번씩 대문을 올려다본다.`; }
    note(g, `${placeName(pl)}에 내 ${done === 'small' ? '작은 집' : '집'}을 마련했다. 방값이 나가지 않는다.`);
    const paid = s.paid >= 60 ? ` ${s.paid}닢을 방값으로 흘려보낸 세월이 끝났다.` : '';
    return `${done === 'small' ? '방 둘에 부엌 하나. 작지만 내 것이다.' : '대문 열쇠가 손바닥에 묵직했다.'} 첫날 밤은 잠이 오지 않아 빈방을 몇 번이나 서성였다.${paid} 이 집은 자식에게 물려줄 수 있다.`;
  },
});

/* ---------- 집들이 ---------- */
function guests(g) {
  const meP = me(g), pl = here(g);
  return g.people.filter((p) => p.alive && !p.isPlayer && p.known && (p.place ?? 'ern') === pl && !p.away && (p.affection ?? 0) >= 20 && p.id !== meP.spouseId).sort((a, b) => (b.affection ?? 0) - (a.affection ?? 0)).slice(0, 3);
}
defineScene('hs_warm', {
  need: (g) => L(g).home === 'own' && owns(g),
  title: () => '집들이',
  text: (g) => {
    const gs = guests(g), nb = H(g).neighbors[here(g)];
    const who = gs.length ? `${J(gs.map((p) => p.name).join(', '), '이/가')} ${gs.length > 1 ? '함께 ' : ''}찾아왔다.` : '아직 아는 얼굴이 적어 찾아온 사람은 옆집 식구들뿐이었다.';
    return `${recOf(g, here(g))?.name ?? '새 집'}에 처음으로 손님을 들인다. ${who}${nb ? ` 옆집 ${nb.name}도 떡 한 접시를 들고 왔다.` : ''}`;
  },
  choices: (g) => [
    { label: '넉넉히 차려 대접한다 (은화 12닢)', key: 'feast' },
    { label: '조촐하게 국 한 솥을 끓인다', key: 'plain' },
  ],
  resolve(g, rng, s, key) {
    const gs = guests(g), h = H(g), pl = here(g);
    if (key === 'feast' && !spend(g, 12)) key = 'plain';
    const up = key === 'feast' ? 10 : 5;
    for (const p of gs) p.affection = Math.min(100, (p.affection ?? 0) + up);
    const nb = h.neighbors[pl]; if (nb) nb.mood = Math.min(50, (nb.mood ?? 0) + (key === 'feast' ? 12 : 6));
    stress(g, -12);
    logHouse(g, `${placeName(pl)}의 새 집에서 집들이를 했다.`);
    return key === 'feast' ? '고기를 굽고 술독을 열었다. 밤늦게까지 웃음소리가 담을 넘었다. 누군가 문지방에 복을 비는 글을 붙이고 갔다.' : '국 한 솥과 보리떡을 나눴다. 좁은 방에 무릎을 붙이고 앉았다. 그래도 내 지붕 아래였다.';
  },
});

/* ---------- 늙은 부모 모시기 ---------- */
function oldParent(g) {
  const meP = me(g);
  return [meP.fatherId, meP.motherId].map((id) => byId(g, id)).find((p) => p && p.alive && !p.away && ageYears(p) >= 55 && !HS(g).took.includes(p.id) && (!byId(g, p.spouseId)?.alive || ageYears(p) >= 68)) ?? null;
}
defineScene('hs_kin', {
  need: (g, s) => L(g).home === 'own' && !!byId(g, s.pid)?.alive,
  title: () => '늙은 부모',
  text: (g, s) => {
    const p = byId(g, s.pid), m = p.sex === 'm' ? '아버지' : '어머니', far = (p.place ?? 'ern') !== here(g);
    return `${m} ${J(p.name, '이/가')} ${ageYears(p)}살이 되었다. ${byId(g, p.spouseId)?.alive ? '두 분 다 기력이 예전 같지 않다.' : '혼자 지낸 지 오래다.'}${far ? ` ${placeName(p.place ?? 'ern')}에서 보낸 편지 글씨가 흔들린다.` : ' 장에 다녀오는 길에 몇 번이나 쉬어 간다는 말을 들었다.'} 내 집에는 방이 있다.`;
  },
  choices: (g, s) => [
    { label: '내 집으로 모신다', key: 'take' },
    { label: '달마다 생활비를 보낸다 (은화 4닢씩)', key: 'send' },
    { label: '지금은 형편이 안 된다', key: 'no' },
  ],
  resolve(g, rng, s, key) {
    const p = byId(g, s.pid), st = HS(g);
    const m = p?.sex === 'm' ? '아버지' : '어머니';
    if (!p) return '';
    if (key === 'take') {
      st.took.push(p.id); p.place = here(g); p.affection = Math.min(100, (p.affection ?? 0) + 15); stress(g, -6);
      if (p.spouseId && byId(g, p.spouseId)?.alive) { byId(g, p.spouseId).place = here(g); st.took.push(p.spouseId); }
      logHouse(g, `${m} ${J(p.name, '을/를')} 내 집으로 모셨다.`);
      return `${m}의 짐은 보따리 두 개뿐이었다. 볕 드는 방을 내드렸다. 이튿날 아침 부엌에서 오래전 그 국 냄새가 났다.`;
    }
    if (key === 'send') { st.allow = { id: p.id, left: 24 }; p.affection = Math.min(100, (p.affection ?? 0) + 6); return `달마다 ${m}께 은화 네 닢을 보내기로 했다. 답장은 늘 짧았다. "잘 받았다. 밥은 먹고 다니느냐."`; }
    p.affection = Math.max(-100, (p.affection ?? 0) - 4);
    return `${m}께 편지만 보냈다. 다음에, 하고 적었다. 붓끝이 오래 멈춰 있었다.`;
  },
});
HOOKS.afterMonth.push((g) => {
  const st = H(g).hearth;
  if (!st?.allow || g.over) return;
  const p = byId(g, st.allow.id);
  if (!p?.alive || st.allow.left <= 0) { st.allow = null; return; }
  if (g.player.money >= 4) { g.player.money -= 4; p.wealth = (p.wealth ?? 0) + 4; }
  st.allow.left -= 1;
});

/* ---------- 혼인: 살림 합치기와 배우자의 벌이 ---------- */
const spouseOf = (g) => { const s = byId(g, me(g).spouseId); return s && s.alive && !s.isPlayer ? s : null; };
export const spouseWage = (g) => {
  const sp = spouseOf(g);
  if (!sp || sp.away || ageYears(sp) < 16 || ageYears(sp) >= 68) return 0;
  const inc = JOBS[sp.job]?.income ?? 0;
  if (!inc || sp.job === 'child' || sp.job === 'idle') return 0;
  return Math.max(1, Math.round(inc * (0.6 + (sp.skill ?? 0) / 120)));
};
function spouseTick(g, now) {
  const s = HS(g), sp = spouseOf(g);
  if (!sp) return;
  if (!s.merged[sp.id]) {
    const bring = Math.max(0, Math.floor((sp.wealth ?? 0) * 0.7));
    s.merged[sp.id] = now;
    if (bring > 0) { sp.wealth -= bring; g.player.money += bring; }
    note(g, `${J(sp.name, '과/와')} 살림을 합쳤다.${bring > 0 ? ` ${J(sp.name, '이/가')} 모아 온 은화 ${bring}닢이 한 궤짝에 들어갔다.` : ''}${JOBS[sp.job]?.income ? ` ${J(sp.name, '은/는')} ${JOBS[sp.job].name} 일을 계속한다.` : ''}`);
    logHouse(g, `${J(sp.name, '과/와')} 살림을 합쳤다.`);
    return;
  }
  const w = spouseWage(g);
  if (!w) return;
  // 한 솥 밥을 먹으니 배우자의 벌이가 고스란히 살림에 든다 (배우자 몫의 쓰임은 집안 살림비에서 나간다)
  const take = w;
  g.player.money += take; s.wage += take;
  if (g.date.year !== s.wageYear) {
    if (s.wageYear && s.wageY >= 12) note(g, `지난 한 해 ${J(sp.name, '이/가')} 벌어 살림에 보탠 돈이 은화 ${s.wageY}닢이다.`);
    s.wageYear = g.date.year; s.wageY = 0;
  }
  s.wageY += take;
}

/* ---------- 가업 잇기 ---------- */
HOOKS.heir.push((g) => {
  const s = HS(g), j = s.lastJob;
  s.paid = 0; s.offers = 0; s.offerAt = mi(g); s.took = []; s.allow = null;
  s.trade = null;
  if (!j || j.months < 24 || !WORK[j.id] || WORK[j.id].faction) { s.lastJob = null; return; }
  s.trade = { id: j.id, months: Math.floor(j.months * 0.5), place: j.place, name: /일$/.test(j.name) ? j.name : `${j.name} 일`, from: H(g).lastName ?? '선대', at: mi(g) };
  s.lastJob = null;
  if (L(g).job?.id === j.id) { L(g).job.months = Math.max(L(g).job.months ?? 0, s.trade.months); note(g, `${J(s.trade.from, '이/가')} 하던 ${J(s.trade.name, '을/를')} 이어 한다. 손님들이 "그 집 자식"이라며 찾아온다.`); s.trade = null; return; }
  if (playerAge(g) >= 15) queueScene(g, 'hs_trade', {}, { first: true });
});
defineScene('hs_trade', {
  need: (g) => !!HS(g).trade && playerAge(g) >= 15,
  title: () => '선대의 일',
  text: (g) => {
    const t = HS(g).trade, far = t.place !== here(g) && WORK[t.id]?.places && !WORK[t.id].places.includes(here(g));
    return `${J(t.from, '은/는')} ${placeName(t.place)}에서 ${Math.floor(t.months * 2 / 12)}해 동안 ${J(t.name, '을/를')} 했다. 그 손님과 거래처, 연장과 이름이 남았다.${far ? ` 이으려면 ${J(placeName(t.place), '으로/로')} 가야 한다.` : ''} ${L(g).job ? `지금 나는 ${WORK[L(g).job.id]?.name ?? '다른'} 일을 하고 있다.` : ''}`;
  },
  choices: (g) => {
    const t = HS(g).trade, ok = WORK[t.id]?.places?.includes(here(g)) ?? t.place === here(g);
    return [
      ...(ok ? [{ label: `가업을 잇는다 (${t.name}, ${t.months}달 해 온 셈으로)`, key: 'take' }] : []),
      { label: ok ? '내 길을 간다' : '여기서 내 길을 간다', key: 'no' },
    ];
  },
  resolve(g, rng, sc, key) {
    const s = HS(g), t = s.trade;
    s.trade = null;
    if (!t) return '';
    if (key !== 'take') return `${t.from}의 연장은 광에 넣어 두었다. 가끔 기름을 먹인다.`;
    const req = WORK[t.id].req?.(g);
    takeJob(g, t.id, { months: t.months, inherited: true });
    chron(g, `${g.player.name}, ${t.from}의 뒤를 이어 ${placeName(here(g))}에서 ${J(t.name, '을/를')} 하다.`, 10);
    return `${J(t.from, '이/가')} 쓰던 앞치마를 둘렀다. 단골들이 내 얼굴에서 ${J(t.from, '을/를')} 찾았다.${req ? ` 아직 모자란 데가 있다(${req}). 그래도 이름이 먼저 일을 데려온다.` : ''}`;
  },
});

/* ---------- 집 궤짝 ---------- */
// 내 집이 있으면 돈 대부분은 그 집 궤짝에 있다. 길 강도·소매치기·여관 밤손님에게는 지닌 돈만 잃는다.
// 대신 궤짝이 있는 집에 도둑이나 불이 들면 궤짝이 위험하다(house_event 밤손님·estate 불이 돈을 가져간다).
// 돈은 여전히 g.player.money 하나로 센다: 빼앗긴 뒤 궤짝 몫을 되돌린다.
export const chestPlace = (g) => { const life = L(g); if (!life.houses?.length) return null; return life.home === 'own' && life.houses.includes(here(g)) ? here(g) : life.houses[0]; };
export const carried = (g, money = g.player.money) => (chestPlace(g) ? Math.min(money, Math.max(30, Math.round(money * 0.15))) : money);
const AWAY = /^(adult_highway_robbery|out_ambush|merch_bandits|ruin_robbers|trade_bandits|crime_pickpocket|bandits)$/;
const ROB = /강도|소매치기|산적|도적|노상|주머니를 (털|내놓|던져)|가진 거 다 내놔|돈 단지/;
const atChest = (g) => { const pl = chestPlace(g), life = L(g); return !!pl && life.home === 'own' && here(g) === pl && !life.travel; };
let chestPre = null;
CHOICE_HOOKS.push((g, { pe, phase, out }) => {
  if (!g.player || g.over) return;
  const sc = pe.id === 'life_scene' ? L(g).scene : null, kind = sc?.kind ?? pe.id ?? '';
  if (phase === 'pre') { chestPre = { money: g.player.money, kind, text: `${pe.title ?? ''} ${pe.text ?? ''}` }; return; }
  const pre = chestPre; chestPre = null;
  if (!pre || pre.kind !== kind || !chestPlace(g)) return;
  const lost = pre.money - g.player.money;
  if (lost <= 0 || !(AWAY.test(kind) || ROB.test(pre.text))) return;
  if (atChest(g) && !AWAY.test(kind)) return; // 궤짝이 있는 내 집에서 털린 것은 궤짝 몫이다
  const keep = carried(g, pre.money), back = lost - Math.min(lost, keep);
  if (back <= 0) return;
  g.player.money += back;
  const s = HS(g); s.chestSaved = (s.chestSaved ?? 0) + back;
  note(g, `빼앗긴 것은 지니고 다니던 은화 ${lost - back}닢뿐이다. 나머지 ${back}닢은 ${placeName(chestPlace(g))} 집 궤짝에 있다.`);
});
// 궤짝이 있는 집이 불타 무너지면 궤짝도 상한다 (estate 불·옆집 불이 집을 앗아 간 달)
// whole: 집이 무너졌다(궤짝 몫의 2~4할), 아니면 반쯤 탔다(0.5~1.5할). 집이 이미 목록에서 빠졌어도 그 집이 궤짝 자리였으면 센다
export function chestBurn(g, pl, rng, whole = true, wasChest = chestPlace(g) === pl) {
  if (!wasChest) return 0;
  const stash = Math.max(0, g.player.money - Math.min(g.player.money, Math.max(30, Math.round(g.player.money * 0.15))));
  const [a, b] = whole ? [0.2, 0.4] : [0.05, 0.15];
  const n = Math.round(stash * (rng ? rng.float(a, b) : (a + b) / 2));
  if (n <= 0) return 0;
  g.player.money -= n;
  const s = HS(g); s.chestLost = (s.chestLost ?? 0) + n;
  note(g, whole ? `잿더미에서 궤짝을 찾았다. 쇠붙이는 녹아 붙었고 은화 ${n}닢어치가 사라졌다.` : `불길이 광까지 닿았다. 궤짝 한쪽이 타서 은화 ${n}닢어치가 녹았다.`);
  return n;
}

/* ---------- 화면 연결점 ---------- */
export function hearthInfo(g) {
  const s = HS(g), sp = spouseOf(g);
  return {
    buy: buyOptions(g).map((o) => ({ place: here(g), placeName: placeName(here(g)), kind: o.word, key: o.kind, price: o.price, can: o.can, why: o.why })),
    paid: s.paid, bought: s.bought,
    pooled: sp ? { name: sp.name, since: s.merged[sp.id] ?? null, spouseWage: spouseWage(g), total: s.wage } : null,
    took: s.took.map((id) => byId(g, id)).filter((p) => p?.alive).map((p) => p.name),
    trade: s.trade ? { name: s.trade.name, months: s.trade.months, place: placeName(s.trade.place), from: s.trade.from } : null,
    chest: chestPlace(g) ? { place: chestPlace(g), placeName: placeName(chestPlace(g)), carried: carried(g), stash: Math.max(0, g.player.money - carried(g)), saved: s.chestSaved ?? 0, lost: s.chestLost ?? 0 } : null,
  };
}
// 내가 죽으면 넘어갈 것 미리 보기
export function heirloom(g) {
  const life = L(g), heir = (() => { try { return heirsOf(g)[0] ?? null; } catch { return null; } })();
  const to = heir?.name ?? null, out = [];
  for (const pl of life.houses) { const r = recOf(g, pl); if (r) out.push({ what: '집', name: `${placeName(pl)}의 ${r.name} (${kindWord(g, pl)})`, to, share: 1 }); }
  const sh = (() => { try { return shop(g); } catch { return null; } })(), fm = (() => { try { return farm(g); } catch { return null; } })();
  if (sh) out.push({ what: '가게', name: `${placeName(sh.place)}의 ${sh.name ?? '가게'}`, to, share: 1 });
  if (fm) out.push({ what: '밭', name: `${placeName(fm.place)}의 ${fm.name ?? '밭'}`, to, share: 1 });
  if (life.job && WORK[life.job.id] && (life.job.months ?? 0) >= 24 && !WORK[life.job.id].faction) out.push({ what: '일 단계', name: `${WORK[life.job.id].name} ${life.job.months}달`, to, share: 0.5 });
  if (g.player.money > 0) out.push({ what: '돈', name: `은화 ${Math.floor(g.player.money * 0.85)}닢 (장례·세금 뗀 뒤)`, to, share: 0.85 });
  return out;
}
