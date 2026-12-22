// 사람을 부리는 삶 (58단계 도우미4)
//  - 농장 품꾼(farm f.hands)·목장 일꾼(herd flock.hands)을 이름 있는 이웃으로. 숫자는 그 갈래가 그대로 쥐고, 여기서는 그 수만큼 사람을 붙인다.
//    들일 때는 마을 사람 가운데 셋을 보여 주고 고른다(hi_pick). 내보낼 때는 누구를 내보낼지 고른다.
//  - 부린 사람의 사정(hi_hand): 게으름, 도둑질, 오래 일한 품꾼이 제 땅을 일구러 독립(맞수가 됨), 혼인해 떠남, 다침, 고마운 일.
//  - 넉넉한 이웃(큰손): 마을에서 가장 넉넉한 상인·장인. 일이 시원찮은 나를 부르러 오거나(hi_patron), 내 농장·목장·가게의 맞수가 된다(hi_rival: 품꾼 빼 가기, 땅 사들이기, 값 깎기). 독립한 예전 품꾼도 맞수로 나온다.
//  - 예전에 부린 사람이 몇 해 뒤 다시 찾아온다(hi_back).
// 상태 g.hire { crew:[{pid, where, since, wage, trait, loyal, warned}], former:[{pid, why, at}], bigId, rivals:[pid], sceneAt, patronAt, rivalAt, turn }.
// 화면 연결점 hireInfo(g). 부린 사람은 known이 되고, 수첩(history)과 기억(remember)에 남는다.
import { J } from '../narrative/text.js';
import { ACTIONS } from '../actions.js';
import { HOOKS } from '../hooks.js';
import { me, playerAge, byId } from '../game.js';
import { makePerson, ageYears, living } from '../npc.js';
import { JOBS } from '../data.js';
import { L, defineScene, queueScene, sceneQueued, traveling, note, chron, stress, SCENES } from '../adventure/core.js';
import { isJailed } from '../crime.js';
import { makeRng } from '../rng.js';
import { PLACES } from '../places.js';
import { WORK, takeJob } from '../jobs.js';
import { remember } from '../relations.js';
import { deed } from '../repute/index.js';
import { farm, newField } from '../farm/core.js';
import { flock } from '../herd/core.js';
import { shop as craftShop, apprentices } from '../craft/shop.js';

const mi = (g) => g.date.year * 12 + g.date.month;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ownRng = (g, salt = 0) => makeRng({ s: ((g.rngState?.s ?? 58) ^ Math.imul(mi(g) * 43 + salt + 17, 2654435761)) | 0 });
export function hireState(g) {
  g.hire ??= {};
  const h = g.hire;
  h.crew ??= []; h.former ??= []; h.rivals ??= [];
  h.bigId ??= null; h.sceneAt ??= -99; h.patronAt ??= -99; h.rivalAt ??= -99; h.backAt ??= -99;
  h.turn ??= {};
  return h;
}
const H = hireState;
const cycle = (g, key, arr) => { const t = H(g).turn; t[key] = ((t[key] ?? -1) + 1) % arr.length; return arr[t[key]]; };
const free = (g) => !traveling(g) && !isJailed(g) && !g.over && !g.bondage?.slave && playerAge(g) >= 16;
const placeOf = (p) => p?.place ?? 'ern';
const pname = (pl) => PLACES[pl]?.name ?? '먼 고장';
const sexWord = (p) => (p.sex === 'm' ? '사내' : '여인');

/* ---------- 일터: 농장·목장 ---------- */
const SITES = {
  farm: { name: '농장', role: '품꾼', get: (g) => farm(g), wage: 3 },
  herd: { name: '목장', role: '목장 일꾼', get: (g) => flock(g), wage: 3 },
};
const siteOf = (g, where) => SITES[where]?.get(g) ?? null;
const sitePlace = (g, where) => siteOf(g, where)?.place ?? null;
const crewAt = (g, where) => H(g).crew.filter((c) => c.where === where);
export const crewPeople = (g) => H(g).crew.map((c) => ({ c, p: byId(g, c.pid) })).filter((x) => x.p);

const TRAITS = {
  steady: { name: '성실한', w: 4 },
  lazy: { name: '게으른', w: 2 },
  sly: { name: '손버릇 나쁜', w: 1.2 },
  keen: { name: '야무진', w: 2 },
  gentle: { name: '순한', w: 2 },
};
const TRAIT_IDS = Object.keys(TRAITS);
function pickTrait(rng, p) {
  const tr = p.traits ?? [];
  if (tr.includes('lazy') || tr.includes('drunkard')) return 'lazy';
  if (tr.includes('greedy') || tr.includes('cunning')) return rng.chance(0.5) ? 'sly' : 'keen';
  if (tr.includes('diligent') || tr.includes('honest')) return 'steady';
  const tot = TRAIT_IDS.reduce((a, k) => a + TRAITS[k].w, 0);
  let r = rng.next() * tot;
  for (const k of TRAIT_IDS) { r -= TRAITS[k].w; if (r <= 0) return k; }
  return 'steady';
}

// 들일 만한 마을 사람: 이 고장에 사는 일 없는·날품 파는 어른, 내 식구와 이미 부리는 사람은 빼고
const LOW_JOBS = new Set(['idle', 'laborer', 'farmhand', 'beggar', 'child']);
function poolAt(g, place) {
  const taken = new Set(H(g).crew.map((c) => c.pid));
  const fam = new Set([g.player.id, ...(g.player.familyIds ?? [])]);
  return living(g).filter((p) => !p.isPlayer && !fam.has(p.id) && !taken.has(p.id) && placeOf(p) === place && ageYears(p) >= 15 && ageYears(p) <= 55 && (LOW_JOBS.has(p.job) || (p.wealth ?? 0) < 25) && p.id !== H(g).bigId && !H(g).rivals.includes(p.id));
}
// 마을에 맞는 사람이 없으면 떠돌이가 온다
function stranger(g, rng, place) {
  const p = makePerson(rng, { ageMonths: rng.int(17, 40) * 12 + rng.int(0, 11), job: 'laborer' });
  p.place = place; p.wealth = rng.int(0, 8);
  p.history.push({ y: g.date.year, m: g.date.month, text: `일거리를 찾아 ${pname(place)}에 흘러들었다.` });
  g.people.push(p);
  return p;
}
function candidates(g, where, n = 3) {
  const place = sitePlace(g, where) ?? L(g).place;
  const rng = ownRng(g, where.length * 31);
  const pool = poolAt(g, place).sort((a, b) => (b.affection ?? 0) - (a.affection ?? 0) || a.id - b.id);
  const out = [];
  for (const p of pool) { if (out.length >= n) break; if (!out.includes(p.id)) out.push(p.id); }
  // 앞에서 둘까지만 아는 얼굴, 나머지는 섞는다
  return out.map((id) => ({ id, trait: pickTrait(rng, byId(g, id)) }));
}
function enlist(g, where, p, trait, { wage } = {}) {
  const st = H(g);
  if (!p || st.crew.some((c) => c.pid === p.id)) return null;
  const c = { pid: p.id, where, since: mi(g), wage: wage ?? SITES[where].wage, trait: trait ?? pickTrait(ownRng(g, p.id), p), loyal: 50, warned: 0 };
  st.crew.push(c);
  p.known = true; p.affection = Math.max(p.affection ?? 0, 15);
  p.job = JOBS.farmhand ? 'farmhand' : 'laborer';
  p.employer = g.player.id;
  p.place = sitePlace(g, where) ?? placeOf(p);
  p.history.push({ y: g.date.year, m: g.date.month, text: `${g.player.name}의 ${SITES[where].name}에 ${J(SITES[where].role, '으로/로')} 들어갔다.` });
  remember(g, p, `나를 ${J(SITES[where].role, '으로/로')} 들였다`, 1, { tag: 'hire' });
  st.former = st.former.filter((x) => x.pid !== p.id);
  return c;
}
function release(g, c, why, tone = 0) {
  const st = H(g), p = byId(g, c.pid);
  st.crew = st.crew.filter((x) => x !== c);
  if (!p) return;
  if (p.employer === g.player.id) p.employer = null;
  if (p.job === 'farmhand') p.job = 'laborer';
  st.former.unshift({ pid: p.id, why, at: mi(g), where: c.where, months: mi(g) - c.since });
  if (st.former.length > 12) st.former.length = 12;
  const text = { fired: `${SITES[c.where].role} 자리에서 내쳤다`, left: `${J(SITES[c.where].name, '을/를')} 떠나게 두었다`, thief: '도둑으로 몰아 내쫓았다', rise: '독립을 축복해 주었다', wed: '혼인해 떠날 때 보내 주었다', poached: '더 나은 삯을 찾아 떠나게 했다', unpaid: '삯을 주지 못해 떠나게 했다' }[why] ?? '함께 일했다';
  remember(g, p, text, tone, { tag: 'hire' });
  p.history.push({ y: g.date.year, m: g.date.month, text: `${g.player.name}의 ${SITES[c.where].name} 일을 그만두었다.` });
}

/* ---------- 숫자와 사람 맞추기 ---------- */
// 농장·목장 갈래가 품꾼 수를 바꾸면(들이기·내보내기·삯 밀림·사건) 그만큼 사람을 붙이거나 뗀다.
function sync(g) {
  const st = H(g);
  // 죽었거나 떠난 사람
  for (const c of [...st.crew]) {
    const p = byId(g, c.pid);
    if (!p || !p.alive || p.away || p.isPlayer) {
      st.crew = st.crew.filter((x) => x !== c);
      const s = siteOf(g, c.where);
      if (s && s.hands > 0) s.hands -= 1;
      if (p && !p.alive) note(g, `${SITES[c.where].role} ${J(p.name, '이/가')} 세상을 떠났다.`);
    }
  }
  for (const where of Object.keys(SITES)) {
    const s = siteOf(g, where);
    const list = crewAt(g, where);
    const want = s ? clamp(Math.round(s.hands ?? 0), 0, 8) : 0;
    if (list.length > want) {
      // 덜 정든 사람부터 떠난다
      for (const c of list.sort((a, b) => a.loyal - b.loyal).slice(0, list.length - want)) release(g, c, s ? 'unpaid' : 'left');
    } else if (list.length < want) {
      const place = s.place;
      for (let i = list.length; i < want; i++) {
        const pool = poolAt(g, place);
        const rng = ownRng(g, i + where.length);
        const p = pool.length ? pool[rng.int(0, pool.length - 1)] : stranger(g, rng, place);
        enlist(g, where, p);
      }
    }
  }
}

/* ---------- 들이기·내보내기: 농장·목장 장면을 덧씌운다 ---------- */
// 들일 때: 그 갈래가 숫자를 올린 뒤 바로 사람을 붙이고, 글에 이름을 넣는다. 고르고 싶으면 '품꾼 고르기' 행동으로.
function wrapManage(kind, where) {
  const def = SCENES[kind];
  if (!def) return;
  const prev = def.resolve;
  def.resolve = function (g, rng, s, key) {
    const before = new Set(crewAt(g, where).map((c) => c.pid));
    // 내보낼 때: 가장 덜 정든 사람을 먼저 정해 둔다
    let leaving = null;
    if (key === 'fire') leaving = crewAt(g, where).slice().sort((a, b) => a.loyal - b.loyal || a.since - b.since)[0] ?? null;
    if (leaving) release(g, leaving, 'fired', -1);
    const text = prev.call(this, g, rng, s, key);
    if (key === 'hire') {
      sync(g);
      const c = crewAt(g, where).find((x) => !before.has(x.pid));
      const p = c && byId(g, c.pid);
      if (p) return `${text} 이름은 ${p.name}, ${ageYears(p)}살. ${TRAITS[c.trait].name} ${sexWord(p)}라는 말을 들었다.`;
    }
    if (leaving) { const p = byId(g, leaving.pid); if (p) return `${text} 떠난 사람은 ${p.name}. ${Math.max(1, mi(g) - leaving.since)}달을 같이 일했다.`; }
    return text;
  };
}

/* ---------- 행동: 품꾼 고르기 ---------- */
const hireSites = (g) => Object.keys(SITES).filter((w) => { const s = siteOf(g, w); return s && s.place === L(g).place && (s.hands ?? 0) < (w === 'farm' ? 8 : 4); });
ACTIONS.push({
  id: 'hire_pick', name: '일손 고르기', icon: 'people',
  desc: '마을 사람 가운데 누구를 내 농장·목장 일손으로 들일지 직접 고른다. 사람마다 품성이 다르다.',
  available: (g) => free(g) && hireSites(g).length > 0 && g.player.money >= 6 && !sceneQueued(g, 'hi_pick'),
  run(g) {
    const where = hireSites(g)[0];
    queueScene(g, 'hi_pick', { where, cands: candidates(g, where) });
    return `${J(SITES[where].role, '을/를')} 구한다는 말을 장터에 냈다.`;
  },
});
const candLine = (g, x) => { const p = byId(g, x.id); if (!p) return ''; const job = JOBS[p.job]?.name; return `${p.name}(${ageYears(p)}살${job && p.job !== 'laborer' ? `, ${job}` : ''}, ${TRAITS[x.trait].name} ${p.sex === 'm' ? '사내' : '여인'})`; };
defineScene('hi_pick', {
  title: (g, s) => `${SITES[s.where]?.role ?? '일손'} 들이기`,
  need: (g, s) => free(g) && !!siteOf(g, s.where),
  text: (g, s) => {
    const xs = (s.cands ?? []).filter((x) => byId(g, x.id)?.alive);
    if (!xs.length) return `${J(SITES[s.where].role, '을/를')} 구한다는 말을 냈지만 마을에서는 아무도 오지 않았다. 떠돌이라도 오기를 기다려야 한다.`;
    return `${SITES[s.where].role} 자리를 바라고 ${xs.length}명이 찾아왔다. ${xs.map((x) => candLine(g, x)).join(', ')}. 마을 사람들 말로는 그렇다. 달마다 은화 ${SITES[s.where].wage}닢씩 나간다.`;
  },
  choices: (g, s) => {
    const xs = (s.cands ?? []).filter((x) => byId(g, x.id)?.alive);
    const out = xs.map((x) => ({ label: `${J(byId(g, x.id).name, '을/를')} 들인다`, key: `p:${x.id}` }));
    if (xs.length) out.push({ label: '삯을 조금 더 주고 가장 야무진 사람을 붙잡는다', key: 'best' });
    out.push({ label: '오늘은 아무도 들이지 않는다', key: 'none' });
    return out;
  },
  resolve(g, rng, s, key) {
    const site = siteOf(g, s.where);
    if (!site) return '들일 일터가 이제 없다.';
    if (key === 'none') return '찾아온 사람들을 돌려보냈다. 다들 다음 마을로 걸음을 돌렸다.';
    const xs = (s.cands ?? []).filter((x) => byId(g, x.id)?.alive);
    let x = key === 'best' ? xs.slice().sort((a, b) => ['keen', 'steady', 'gentle', 'lazy', 'sly'].indexOf(a.trait) - ['keen', 'steady', 'gentle', 'lazy', 'sly'].indexOf(b.trait))[0] : xs.find((y) => `p:${y.id}` === key);
    if (!x) return '그 사이 그 사람은 다른 일을 찾아 떠났다.';
    const p = byId(g, x.id);
    site.hands = (site.hands ?? 0) + 1;
    const c = enlist(g, s.where, p, x.trait, { wage: SITES[s.where].wage + (key === 'best' ? 1 : 0) });
    if (!c) { site.hands = Math.max(0, site.hands - 1); return `${J(p.name, '은/는')} 벌써 내 일을 하고 있었다.`; } // 58단계 도우미2: 이미 부리는 사람이 후보에 섞이면 enlist가 null이라 멈추던 것
    if (key === 'best') c.loyal += 10;
    const tail = { steady: '말없이 고개를 숙이고, 다음 날 해 뜨기 전에 와 있었다.', lazy: '첫날부터 점심이 길었다. 두고 볼 일이다.', sly: '눈이 빨랐다. 곳간 열쇠가 어디 있는지 먼저 물었다.', keen: '연장을 받자마자 날부터 살폈다. 제 땅이 있었으면 하는 눈이었다.', gentle: '짐승들이 먼저 따랐다. 사람에게는 말이 적었다.' }[x.trait];
    return `${J(p.name, '을/를')} ${J(SITES[s.where].role, '으로/로')} 들였다. ${tail}`;
  },
});

/* ---------- 부린 사람의 사정 ---------- */
function handEvent(g, rng) {
  const st = H(g);
  const xs = crewPeople(g).filter(({ c }) => sitePlace(g, c.where) === L(g).place && mi(g) - c.since >= 3);
  if (!xs.length) return null;
  const opts = [];
  for (const { c, p } of xs) {
    const months = mi(g) - c.since;
    if (c.trait === 'lazy') opts.push({ ev: 'lazy', pid: p.id, w: 3 });
    if (c.trait === 'sly') opts.push({ ev: 'thief', pid: p.id, w: 3 });
    if ((c.trait === 'keen' || c.trait === 'steady') && months >= 30 && ageYears(p) >= 22) opts.push({ ev: 'rise', pid: p.id, w: c.trait === 'keen' ? 3 : 1 });
    if (!p.spouseId && ageYears(p) >= 18 && ageYears(p) <= 34 && months >= 12) opts.push({ ev: 'wed', pid: p.id, w: 1.2 });
    if (months >= 6) opts.push({ ev: 'hurt', pid: p.id, w: 0.8 });
    if (c.loyal >= 55 && months >= 18) opts.push({ ev: 'good', pid: p.id, w: 1.2 });
  }
  if (!opts.length) return null;
  const tot = opts.reduce((a, o) => a + o.w, 0);
  let r = rng.next() * tot;
  const o = opts.find((x) => (r -= x.w) <= 0) ?? opts[0];
  void st;
  return o;
}
const crewOf = (g, pid) => H(g).crew.find((c) => c.pid === pid) ?? null;
defineScene('hi_hand', {
  title: (g, s) => `${SITES[crewOf(g, s.pid)?.where]?.role ?? '일꾼'} ${byId(g, s.pid)?.name ?? ''}`,
  need: (g, s) => free(g) && !!crewOf(g, s.pid) && !!byId(g, s.pid)?.alive,
  text: (g, s) => {
    const p = byId(g, s.pid), c = crewOf(g, s.pid), site = SITES[c.where];
    const yrs = Math.floor((mi(g) - c.since) / 12);
    const since = yrs ? `${yrs}해째 내 ${site.name}에서 일하는` : `내 ${site.name}에 들어온 지 얼마 안 된`;
    const sp = s.spouse ? byId(g, s.spouse) : null;
    return {
      lazy: `${since} ${J(p.name, '이/가')} 또 보이지 않았다. 찾아보니 볏짚 더미 그늘에서 자고 있었다. 다른 일손들이 힐끔힐끔 나를 본다. 내가 어떻게 하는지 보려는 눈이다.`,
      thief: `곳간 자루가 자꾸 빈다. 어젯밤 늦게 ${J(p.name, '이/가')} 곳간 쪽에서 나오는 것을 본 사람이 있다. ${since} 사람이다. 증거는 그 말 하나뿐이다.`,
      rise: `${since} ${J(p.name, '이/가')} 저녁에 모자를 벗고 찾아왔다. 모은 품삯으로 강 건너 묵은 밭을 빌리겠다고 한다. 제 손으로 제 땅을 일구고 싶다고. 나에게 배운 것으로.`,
      wed: `${since} ${J(p.name, '이/가')} ${sp ? `${J(sp.name, '과/와')}` : '옆 마을 사람과'} 혼인하게 되었다며 머리를 긁적였다. 혼인하면 처가 쪽 마을로 가야 한다고 한다. 거둘 철을 앞두고서.`,
      hurt: `${J(p.name, '이/가')} 일하다 다쳤다. ${cycle(g, 'hurt', ['낫에 정강이를 베였다.', '소에게 받혀 갈비가 나갔다.', '수레바퀴에 발이 깔렸다.'])} 한 달은 일을 못 한다. 품꾼에게 한 달 품삯은 한 달 먹을 것이다.`,
      good: `${since} ${J(p.name, '이/가')} 이번 철에 나 대신 한 일이 있다. ${cycle(g, 'good', ['장대비가 오던 밤 혼자 나가 물꼬를 텄다. 밭 두 뙈기가 살았다.', '도둑이 들던 밤 몽둥이를 들고 곳간 앞을 지켰다.', '장날에 값을 후려치던 상인을 상대로 한 푼도 깎이지 않고 팔아 왔다.'])} 말로 고맙다고 하기엔 모자란 일이다.`,
    }[s.ev];
  },
  choices: (g, s) => ({
    lazy: [{ label: '불러 세우고 한 번만 봐준다고 한다', key: 'warn' }, { label: '이번 달 품삯을 깎는다', key: 'dock' }, { label: '그 자리에서 내보낸다', key: 'fire' }, { label: '못 본 척한다', key: 'ignore' }],
    thief: [{ label: '불러서 따진다', key: 'confront' }, { label: '몰래 지켜보고 잡는다', key: 'watch' }, { label: '경비대에 넘긴다', key: 'guard' }, { label: '사정이 있겠지, 덮어 준다', key: 'forgive' }],
    rise: [{ label: '축복하고 씨앗 한 자루를 얹어 보낸다', key: 'bless' }, { label: '삯을 올려 줄 테니 남으라고 붙잡는다', key: 'keep' }, { label: '배은망덕하다며 내쫓는다', key: 'angry' }],
    wed: [{ label: '잔칫값을 얹어 보내 준다', key: 'gift' }, { label: '짝까지 같이 들이겠다고 한다', key: 'both' }, { label: '거둘 때까지만 있어 달라고 한다', key: 'wait' }],
    hurt: [{ label: '품삯을 그대로 주고 약값도 낸다', key: 'care' }, { label: '품삯만 그대로 준다', key: 'pay' }, { label: '일을 못 하면 삯도 없다', key: 'none' }],
    good: [{ label: '삯을 올려 준다', key: 'raise' }, { label: '사람들 앞에서 고맙다고 한다', key: 'thank' }, { label: '은화 열 닢을 따로 쥐여 준다', key: 'bonus' }],
  }[s.ev] ?? []),
  resolve(g, rng, s, key) {
    const p = byId(g, s.pid), c = crewOf(g, s.pid);
    if (!p?.alive || !c) return '그 사이 일이 저절로 정리되었다.';
    const site = siteOf(g, c.where), role = SITES[c.where].role;
    const loyal = (n) => { c.loyal = clamp(c.loyal + n, 0, 100); p.affection = clamp((p.affection ?? 0) + Math.round(n / 2), -100, 100); };
    const drop = (why, tone) => { release(g, c, why, tone); if (site && site.hands > 0) site.hands -= 1; };
    const payOut = (n) => { const f = Math.min(g.player.money, n); g.player.money -= f; return f; };
    switch (`${s.ev}:${key}`) {
      case 'lazy:warn': c.warned += 1; loyal(4); if (rng.chance(0.5)) c.trait = 'steady'; return `${J(p.name, '을/를')} 불러 세웠다. 다음은 없다고 했다. ${J(p.name, '은/는')} 고개를 푹 숙였다. 그 뒤로 점심이 조금 짧아졌다.`;
      case 'lazy:dock': loyal(-10); g.player.money += c.wage; return `이번 달 품삯에서 은화 ${c.wage}닢을 뺐다. ${J(p.name, '은/는')} 말없이 받아 갔다. 다른 일손들은 허리를 폈다.`;
      case 'lazy:fire': drop('fired', -1); deed(g, 'kind', -1, '게으른 품꾼을 내쳤다'); return `${J(p.name, '을/를')} 내보냈다. 짐이라야 보따리 하나였다. 문을 나서며 한 번 돌아보았다.`;
      case 'lazy:ignore': loyal(2); for (const x of crewAt(g, c.where)) if (x !== c) x.loyal = clamp(x.loyal - 3, 0, 100); return '못 본 척 지나갔다. 그날 저녁 다른 일손들 얼굴이 조금 굳어 있었다.';
      case 'thief:confront': if (rng.chance(0.6)) { drop('thief', -1); return `불러서 따지자 ${J(p.name, '은/는')} 한참 버티다가 털어놓았다. 아픈 어미 약값이었다고. 사정은 알겠지만 곁에 둘 수는 없었다. 그날로 내보냈다.`; } loyal(-15); return `${J(p.name, '은/는')} 끝까지 아니라고 했다. 눈을 똑바로 보며. 그 뒤로 곳간이 비지는 않았다. 진실은 모른다.`;
      case 'thief:watch': if (rng.chance(0.7)) { drop('thief', -1); stress(g, 3); return `사흘 밤을 지켜보았다. 나흘째 밤, 자루를 지고 나오던 ${J(p.name, '과/와')} 눈이 마주쳤다. 아무 말도 하지 않고 보따리를 쌌다.`; } c.trait = 'steady'; return '사흘 밤을 지켜보았지만 아무도 오지 않았다. 쥐구멍이 셋 나왔다. 괜한 사람을 의심했다.';
      case 'thief:guard': drop('thief', -1); deed(g, 'just', 1, '곳간 도둑을 경비대에 넘겼다'); p.wealth = Math.max(0, (p.wealth ?? 0) - 10); return `경비대에 넘겼다. ${J(p.name, '은/는')} 끌려가면서 마을 사람들 앞에서 고개를 들지 못했다. 그 집 식구들은 한동안 나를 보면 길을 돌아갔다.`;
      case 'thief:forgive': loyal(20); if (rng.chance(0.6)) { c.trait = 'steady'; return `아무것도 묻지 않았다. 다음 날 곳간 앞에 빈 자루가 잘 개켜져 놓여 있었다. ${J(p.name, '은/는')} 그 뒤로 누구보다 일찍 나왔다.`; } return '덮어 주었다. 다음 달에 또 비었다. 사람은 잘 안 바뀐다.';
      case 'rise:bless': {
        drop('rise', 1); loyal(20); p.job = 'farmer'; p.wealth = (p.wealth ?? 0) + 30; p.affection = clamp((p.affection ?? 0) + 15, -100, 100);
        H(g).rivals = [...new Set([p.id, ...H(g).rivals])].slice(0, 4);
        payOut(4); deed(g, 'generous', 1, '오래 일한 품꾼의 독립을 도왔다');
        chron(g, `${p.name}, ${g.player.name}의 ${J(SITES[c.where].name, '을/를')} 나와 제 땅을 일구다.`, 15);
        return `씨앗 한 자루를 얹어 보냈다. ${J(p.name, '은/는')} 문간에서 큰절을 했다. 이제 강 건너에 ${p.name}네 밭이 생긴다. 언젠가 장터에서 내 곡식과 나란히 놓일 것이다.`;
      }
      case 'rise:keep': if (g.player.money >= 6 && rng.chance(0.55)) { c.wage += 2; loyal(10); return `품삯을 둘 더 얹겠다고 했다. ${J(p.name, '은/는')} 한참 생각하다 한 해만 더 있겠다고 했다. 한 해만.`; } drop('rise', 0); p.job = 'farmer'; H(g).rivals = [...new Set([p.id, ...H(g).rivals])].slice(0, 4); return `붙잡았지만 ${J(p.name, '은/는')} 고개를 저었다. "품삯 때문이 아닙니다." 다음 달, 강 건너 묵은 밭에 연기가 올랐다.`;
      case 'rise:angry': drop('fired', -2); p.job = 'farmer'; p.affection = clamp((p.affection ?? 0) - 30, -100, 100); H(g).rivals = [...new Set([p.id, ...H(g).rivals])].slice(0, 4); deed(g, 'kind', -1, '독립하려는 품꾼을 내쫓았다'); return `배은망덕하다고 소리쳤다. ${J(p.name, '은/는')} 대꾸하지 않고 떠났다. 강 건너에 선 그 집 밭은 첫해부터 잘되었다. 마을 사람들이 그 이야기를 할 때면 내 이름이 같이 나왔다.`;
      case 'wed:gift': drop('wed', 1); payOut(6); return `잔칫값으로 은화 여섯 닢을 쥐여 보냈다. 잔칫날 ${J(p.name, '은/는')} 나에게 첫 잔을 올렸다. 내 ${SITES[c.where].name}에서 일한 세월이 그 집 이야기에 남을 것이다.`;
      case 'wed:both': if (s.spouse && byId(g, s.spouse)?.alive && site) { const q = byId(g, s.spouse); if (!crewOf(g, q.id)) { site.hands = (site.hands ?? 0) + 1; enlist(g, c.where, q); } loyal(15); return `짝인 ${q.name}까지 같이 들이겠다고 했다. 둘은 내 ${SITES[c.where].name} 끝 오두막에 살림을 차렸다. 일손이 하나 늘었다.`; } loyal(5); return '짝까지 들이겠다고 했지만 처가에서 허락하지 않았다. 그래도 그 마음은 고맙게 받았다며 거둘 때까지는 있겠다고 했다.';
      case 'wed:wait': if (rng.chance(0.6)) { loyal(-5); s.wait = true; return `거둘 때까지만 있어 달라고 했다. ${J(p.name, '은/는')} 잠깐 망설이다 그러겠다고 했다. 가을이 끝나는 날 떠났다.`; } drop('wed', -1); return `${J(p.name, '은/는')} 미안하다며 다음 날 떠났다. 혼인날은 바뀌지 않는다.`;
      case 'hurt:care': { const n = payOut(c.wage + 4); loyal(18); remember(g, p, '다쳤을 때 약값까지 내 주었다', 1, { tag: 'hire_hurt' }); return `품삯에 약값까지 은화 ${n}닢을 보냈다. 한 달 뒤 ${J(p.name, '은/는')} 절룩이며 돌아와 맨 먼저 일터에 섰다.`; }
      case 'hurt:pay': loyal(8); payOut(c.wage); return `품삯은 그대로 주었다. ${J(p.name, '은/는')} 고맙다는 말을 세 번 했다.`;
      case 'hurt:none': loyal(-20); g.player.money += c.wage; if (c.loyal < 30) { drop('fired', -1); return `일을 못 하면 삯도 없다고 했다. ${J(p.name, '은/는')} 다리를 끌고 돌아갔고, 다시 오지 않았다.`; } return `일을 못 하면 삯도 없다고 했다. 한 달 뒤 ${J(p.name, '은/는')} 돌아왔지만 눈을 마주치지 않았다.`;
      case 'good:raise': c.wage += 1; loyal(15); return `품삯을 한 닢 올렸다. ${J(p.name, '은/는')} 별말 없이 고개를 끄덕였다. 다른 일손들이 그 일을 오래 이야기했다.`;
      case 'good:thank': loyal(8); for (const x of crewAt(g, c.where)) x.loyal = clamp(x.loyal + 3, 0, 100); return `저녁에 일손들을 다 모아 놓고 ${J(p.name, '이/가')} 한 일을 말했다. ${J(p.name, '은/는')} 귀까지 빨개졌다.`;
      case 'good:bonus': { const n = payOut(10); loyal(12); return `은화 ${n}닢을 따로 쥐여 주었다. ${J(p.name, '은/는')} 그 돈으로 어미에게 겨울 외투를 샀다고 했다.`; }
    }
    return '일은 그렇게 지나갔다.';
  },
});

/* ---------- 넉넉한 이웃: 큰손 ---------- */
const BIG_JOBS = ['merchant', 'shopkeeper', 'smith', 'innkeeper', 'miller', 'brewer'].filter((j) => JOBS[j]);
function bigOf(g) {
  const st = H(g);
  let b = byId(g, st.bigId);
  if (b && b.alive && !b.away && !b.isPlayer) return b;
  const fam = new Set([g.player.id, ...(g.player.familyIds ?? [])]);
  const here = L(g).place;
  const pool = living(g).filter((p) => !p.isPlayer && !fam.has(p.id) && placeOf(p) === here && ageYears(p) >= 28 && ageYears(p) <= 65 && !st.crew.some((c) => c.pid === p.id));
  b = pool.sort((a, c2) => (c2.wealth ?? 0) - (a.wealth ?? 0))[0] ?? null;
  if (!b) return null;
  if (!BIG_JOBS.includes(b.job)) b.job = BIG_JOBS[b.id % BIG_JOBS.length] ?? b.job;
  b.wealth = Math.max(b.wealth ?? 0, 450);
  b.history.push({ y: g.date.year, m: g.date.month, text: `${pname(here)}에서 손꼽히게 넉넉한 집이 되었다.` });
  st.bigId = b.id;
  return b;
}
const bigName = (g, b) => `${JOBS[b.job]?.name ?? '상인'} ${b.name}`;
// 나를 부르러 온다: 일이 없거나 날품을 팔 때
const patronJob = (g) => (WORK.shop && !WORK.shop.req?.(g) ? 'shop' : 'laborer');
defineScene('hi_patron', {
  title: () => '넉넉한 이웃의 부름',
  need: (g) => free(g) && !mySite(g) && !!bigOf(g) && (!L(g).job || L(g).job.id === 'laborer'),
  text: (g) => {
    const b = bigOf(g);
    return `${pname(L(g).place)}에서 제일 큰 집, ${J(bigName(g, b), '이/가')} 사람을 보내 나를 불렀다. 마당에 짐 수레가 셋, 일꾼이 열이 넘는다. ${J(b.name, '은/는')} 내 손을 한번 보더니 말했다. "날품 팔아서는 평생 그 자리다. 내 밑에서 일해 보지 않겠나. 삯은 남들보다 한 닢 더 주지."`;
  },
  choices: (g) => [
    { label: `${bigOf(g)?.name ?? '그 집'}의 밑에서 일한다`, key: 'yes' },
    { label: '삯을 더 부르고 흥정한다', key: 'haggle' },
    { label: '남 밑에서 일하지 않겠다고 한다', key: 'no' },
  ],
  resolve(g, rng, s, key) {
    const b = bigOf(g);
    if (!b) return '그 집은 그 사이 문을 닫았다.';
    if (key === 'no') { b.affection = clamp((b.affection ?? 0) - 5, -100, 100); remember(g, b, '내 부름을 거절했다', -1, { tag: 'hire_patron' }); return `정중히 거절했다. ${J(b.name, '은/는')} 웃었다. "그 말 하는 사람을 많이 봤지." 그 웃음이 오래 남았다.`; }
    if (key === 'haggle' && !(g.player.stats.cha >= 30 + rng.int(0, 30))) { remember(g, b, '삯을 흥정하다 틀어졌다', -1, { tag: 'hire_patron' }); return `한 닢 더 불렀다. ${J(b.name, '은/는')} 고개를 저었다. "내 집 앞엔 그 삯에 오겠다는 사람이 줄을 섰네." 이야기는 거기서 끝났다.`; }
    const id = patronJob(g);
    if (!WORK[id].places.includes(L(g).place)) WORK[id].places.push(L(g).place);
    takeJob(g, id, { boss: b.id, bonus: key === 'haggle' ? 2 : 1 });
    b.known = true; b.affection = clamp((b.affection ?? 0) + 10, -100, 100);
    remember(g, b, '내 밑에서 일하게 되었다', 1, { tag: 'hire_patron' });
    b.history.push({ y: g.date.year, m: g.date.month, text: `${J(g.player.name, '을/를')} 일꾼으로 들였다.` });
    return `${b.name}의 집 일꾼이 되었다. ${key === 'haggle' ? '흥정 끝에 삯을 두 닢 더 받기로 했다. ' : ''}"일하러 가기"로 ${bigName(g, b)}의 일을 한다. 그 집 장부에 내 이름이 한 줄 적혔다.`;
  },
});
// 맞수: 큰손이나 독립한 예전 품꾼이 내 일터를 넘본다
function rivalOf(g) {
  const st = H(g);
  const old = st.rivals.map((id) => byId(g, id)).find((p) => p?.alive && !p.away && placeOf(p) === L(g).place);
  const big = bigOf(g);
  return old && (!big || ownRng(g, 5).chance(0.5)) ? { p: old, old: true } : big ? { p: big, old: false } : null;
}
const mySite = (g) => Object.keys(SITES).find((w) => sitePlace(g, w) === L(g).place) ?? (craftShop(g)?.place === L(g).place ? 'shop' : null);
defineScene('hi_rival', {
  title: () => '맞수',
  need: (g, s) => free(g) && !!byId(g, s.pid)?.alive && !!mySite(g),
  text: (g, s) => {
    const p = byId(g, s.pid), where = mySite(g);
    const who = s.old ? `예전에 내 ${SITES[where]?.name ?? '가게'}에서 일하던 ${p.name}` : bigName(g, p);
    const place = SITES[where]?.name ?? '가게';
    return {
      poach: `${J(who, '이/가')} 내 일손들에게 사람을 보냈다. 삯을 한 닢 더 준다고. ${s.hand && byId(g, s.hand) ? `벌써 ${J(byId(g, s.hand).name, '이/가')}` : '벌써 하나가'} 짐을 싸는 것 같다.`,
      land: `내 ${place} 옆 땅이 매물로 나왔다. ${J(who, '이/가')} 먼저 값을 불렀다는 말이 돌았다. 그 땅을 가져가면 물길도 그쪽으로 돌릴 것이다.`,
      price: `장터에서 ${J(who, '이/가')} 같은 물건을 내 값보다 두 푼 싸게 내놓기 시작했다. 단골 몇이 그쪽으로 갔다.`,
    }[s.ev];
  },
  choices: (g, s) => ({
    poach: [{ label: '나도 삯을 올려 붙잡는다', key: 'match' }, { label: '가겠다는 사람은 보낸다', key: 'let' }, { label: `찾아가 따진다`, key: 'talk' }],
    land: [{ label: '값을 더 불러 그 땅을 산다', key: 'buy' }, { label: '같이 물길을 쓰자고 약조한다', key: 'share' }, { label: '내버려 둔다', key: 'leave' }],
    price: [{ label: '나도 값을 내린다', key: 'cut' }, { label: '물건이 다르다며 값을 지킨다', key: 'hold' }, { label: '손잡고 값을 맞추자고 한다', key: 'deal' }],
  }[s.ev] ?? []),
  resolve(g, rng, s, key) {
    const p = byId(g, s.pid);
    if (!p?.alive) return '맞수는 그 사이 사라졌다.';
    const like = (n) => { p.affection = clamp((p.affection ?? 0) + n, -100, 100); };
    const pay = (n) => { const f = Math.min(g.player.money, n); g.player.money -= f; return f; };
    switch (`${s.ev}:${key}`) {
      case 'poach:match': { const n = crewPeople(g).length; for (const { c } of crewPeople(g)) { c.wage += 1; c.loyal = clamp(c.loyal + 5, 0, 100); } like(-5); return `일손 ${n}명 모두 삯을 한 닢씩 올렸다. 달마다 나가는 돈이 늘었다. 대신 아무도 떠나지 않았다.`; }
      case 'poach:let': { const c = crewOf(g, s.hand); const h = byId(g, s.hand); if (c && h) { release(g, c, 'poached', 0); const site = siteOf(g, c.where); if (site?.hands > 0) site.hands -= 1; h.employer = p.id; h.history.push({ y: g.date.year, m: g.date.month, text: `${p.name}의 집으로 일터를 옮겼다.` }); return `${J(h.name, '은/는')} ${p.name}네로 갔다. 떠나며 미안하다고 했다. 미안할 일은 아니다. 품꾼은 삯을 따라간다.`; } return '가겠다던 사람이 마음을 바꿨다.'; }
      case 'poach:talk': like(-8); remember(g, p, '일손 빼 가는 일로 따지러 왔다', -1, { tag: 'hire_rival' }); if (g.player.stats.cha + rng.int(0, 40) >= 55) return `찾아가 따졌다. ${J(p.name, '은/는')} 웃으며 오해라고 했다. 그 뒤로 사람을 보내지 않았다.`; return `찾아가 따졌지만 ${J(p.name, '은/는')} 어깨만 으쓱했다. "삯은 내가 정하는 거요."`;
      case 'land:buy': { const n = 50 + rng.int(0, 30); if (g.player.money + g.player.familyMoney < n) return `값을 더 부르려 했지만 돈궤에 은화가 모자랐다. 땅은 ${p.name}에게 갔다.`; const f = Math.min(g.player.familyMoney, n); g.player.familyMoney -= f; g.player.money -= n - f; like(-10); const fm = farm(g); if (fm && fm.fields.length < 8 && fm.place === L(g).place) fm.fields.push(newField(g)); /* 58단계 도우미3: 땅심·id 없는 밭이 들어가 파종 글에 NaN이 뜨던 것 */ return `은화 ${n}닢에 그 땅을 샀다. ${J(p.name, '은/는')} 장터에서 나를 보고도 못 본 척했다.`; }
      case 'land:share': like(8); remember(g, p, '물길을 같이 쓰자고 약조했다', 1, { tag: 'hire_rival' }); return `${J(p.name, '과/와')} 마주 앉아 물길을 반씩 쓰자고 약조했다. 술 한 잔이 오갔다. 맞수와도 손잡을 날이 있다.`;
      case 'land:leave': { const fm = farm(g); if (fm) fm.water = clamp((fm.water ?? 60) - 15, 0, 100); return `내버려 두었다. ${J(p.name, '은/는')} 그 땅에 둑을 쌓았다. 그해 여름 내 밭머리 물이 눈에 띄게 줄었다.`; }
      case 'price:cut': { const n = pay(rng.int(4, 10)); like(-5); return `나도 값을 내렸다. 단골은 돌아왔지만 그 철 벌이는 은화 ${n}닢쯤 줄었다. 장터 사람들만 좋았다.`; }
      case 'price:hold': if (rng.chance(0.55)) return '값을 지켰다. 한 철 지나자 싼 쪽 물건이 무르다는 말이 돌았다. 단골들이 슬그머니 돌아왔다.'; pay(rng.int(3, 8)); return '값을 지켰다. 단골 몇은 끝내 돌아오지 않았다.';
      case 'price:deal': like(10); remember(g, p, '장터 값을 같이 맞추자고 했다', 1, { tag: 'hire_rival' }); return `${J(p.name, '을/를')} 찾아가 값을 맞추자고 했다. ${J(p.name, '은/는')} 한참 셈을 하더니 손을 내밀었다. 장터 사람들은 투덜댔다.`;
    }
    return '맞수와의 일은 그렇게 지나갔다.';
  },
});
// 예전에 부린 사람이 다시 찾아온다
defineScene('hi_back', {
  title: (g, s) => `${J(byId(g, s.pid)?.name ?? '옛 일꾼', '이/가')} 찾아오다`,
  need: (g, s) => free(g) && !!byId(g, s.pid)?.alive,
  text: (g, s) => {
    const p = byId(g, s.pid), f = H(g).former.find((x) => x.pid === s.pid);
    const yrs = Math.max(1, Math.floor((mi(g) - (f?.at ?? mi(g))) / 12));
    const good = (p.affection ?? 0) >= 20;
    const head = `${yrs}해 전 내 ${SITES[f?.where]?.name ?? '일터'}에서 일하던 ${J(p.name, '이/가')} 문을 두드렸다.`;
    if ((p.wealth ?? 0) >= 60) return `${head} 옷차림이 달라졌다. ${good ? '그때 배운 것으로 먹고산다며 술 한 병을 내밀었다.' : '그때 일을 잊지 않았다고, 웃으며 말했다. 웃음이 차가웠다.'}`;
    return `${head} ${good ? '형편이 어려워졌다며 다시 일할 수 없겠느냐고 물었다.' : '돈을 꾸러 왔다고 했다. 그때 일은 서로 입에 올리지 않았다.'}`;
  },
  choices: (g, s) => {
    const p = byId(g, s.pid), rich = (p?.wealth ?? 0) >= 60;
    const out = [];
    if (!rich && Object.keys(SITES).some((w) => siteOf(g, w))) out.push({ label: '다시 들인다', key: 'rehire' });
    out.push({ label: rich ? '술잔을 나눈다' : '은화 다섯 닢을 쥐여 보낸다', key: 'kind' });
    out.push({ label: '돌려보낸다', key: 'no' });
    return out;
  },
  resolve(g, rng, s, key) {
    const p = byId(g, s.pid);
    if (!p?.alive) return '그 사람은 이제 없다.';
    if (key === 'rehire') {
      const where = Object.keys(SITES).find((w) => siteOf(g, w));
      const site = siteOf(g, where);
      site.hands = (site.hands ?? 0) + 1;
      const c = enlist(g, where, p, 'steady');
      if (c) c.loyal = 70;
      return `다시 들였다. ${J(p.name, '은/는')} 옛날 쓰던 낫이 아직 헛간에 걸려 있는 것을 보고 한참 웃었다.`;
    }
    if (key === 'kind') {
      if ((p.wealth ?? 0) >= 60) { p.affection = clamp((p.affection ?? 0) + 10, -100, 100); remember(g, p, '다시 찾아갔을 때 술잔을 나눴다', 1, { tag: 'hire_back' }); return `밤늦게까지 그 시절 이야기를 했다. 누가 게을렀고 누가 손이 빨랐는지. ${J(p.name, '은/는')} 다음 장날 내 물건을 넉넉히 사 갔다.`; }
      const n = Math.min(5, g.player.money); g.player.money -= n; p.wealth = (p.wealth ?? 0) + n; p.affection = clamp((p.affection ?? 0) + 12, -100, 100);
      remember(g, p, '어려울 때 은화를 쥐여 주었다', 1, { tag: 'hire_back' });
      return `은화 ${n}닢을 쥐여 보냈다. ${J(p.name, '은/는')} 갚겠다는 말 대신 고개를 깊이 숙였다.`;
    }
    p.affection = clamp((p.affection ?? 0) - 6, -100, 100);
    return `돌려보냈다. ${J(p.name, '은/는')} 문간에 잠깐 서 있다가 갔다.`;
  },
});

/* ---------- 달마다 ---------- */
HOOKS.afterMonth.push((g) => {
  if (!g?.player || g.over) return;
  const st = H(g), t = mi(g);
  sync(g);
  // 부린 사람: 정이 조금씩 쌓이고, 내 수첩·사람 화면에 남는다
  for (const { c, p } of crewPeople(g)) {
    if ((t - c.since) % 12 === 0 && t > c.since) { c.loyal = clamp(c.loyal + (c.trait === 'sly' ? 0 : 2), 0, 100); p.affection = clamp((p.affection ?? 0) + 1, -100, 100); }
    p.known = true; p.employer = g.player.id;
  }
  // 큰손은 해마다 조금 더 넉넉해진다 (마을의 큰 집으로 남게)
  const big = byId(g, st.bigId);
  if (big?.alive && g.date.month === 1) big.wealth = Math.max(big.wealth ?? 0, 450) + 20;
  if (!free(g) || L(g).queue.length >= 2 || t - st.sceneAt < 5) return;
  const rng = ownRng(g, 7);
  const fire = (kind, data) => { st.sceneAt = t; queueScene(g, kind, data); };
  // 부린 사람의 사정
  if (st.crew.length && rng.chance(0.18 + Math.min(0.12, st.crew.length * 0.03))) {
    const o = handEvent(g, rng);
    if (o) {
      const data = { ev: o.ev, pid: o.pid };
      if (o.ev === 'wed') { const p = byId(g, o.pid); const q = living(g).find((x) => !x.isPlayer && !x.spouseId && x.sex !== p.sex && Math.abs(ageYears(x) - ageYears(p)) <= 6 && ageYears(x) >= 17 && x.id !== p.id && !(g.player.familyIds ?? []).includes(x.id) && !crewOf(g, x.id)); if (q) data.spouse = q.id; }
      return fire('hi_hand', data);
    }
  }
  // 맞수: 두 해에 한 번쯤
  if (mySite(g) && t - st.rivalAt >= 24 && rng.chance(0.12)) {
    const r = rivalOf(g);
    if (r) {
      const evs = ['price'];
      if (st.crew.length) evs.push('poach');
      if (farm(g)?.place === L(g).place) evs.push('land');
      const ev = evs[rng.int(0, evs.length - 1)];
      const hand = ev === 'poach' ? crewPeople(g).sort((a, b) => a.c.loyal - b.c.loyal)[0]?.p.id ?? null : null;
      st.rivalAt = t;
      return fire('hi_rival', { ev, pid: r.p.id, old: r.old, hand });
    }
  }
  // 큰손의 부름: 일이 없거나 날품
  if (!mySite(g) && (!L(g).job || L(g).job.id === 'laborer') && playerAge(g) >= 18 && playerAge(g) <= 50 && t - st.patronAt >= 30 && rng.chance(0.08)) {
    if (bigOf(g)) { st.patronAt = t; return fire('hi_patron', {}); }
  }
  // 옛 일꾼이 찾아온다
  const back = st.former.find((f) => t - f.at >= 24 && byId(g, f.pid)?.alive && placeOf(byId(g, f.pid)) === L(g).place && !f.back);
  if (back && t - st.backAt >= 30 && rng.chance(0.06)) { back.back = true; st.backAt = t; return fire('hi_back', { pid: back.pid }); }
});
// 큰손 밑에서 일하면 삯이 한두 닢 더 (일하러 가기 뒤)
HOOKS.afterActions.push((g, rng, res) => {
  const j = L(g).job;
  if (!j?.boss || !Array.isArray(res)) return;
  const worked = res.filter((r) => r?.id === 'work').length;
  if (worked) g.player.money += worked * (j.bonus ?? 1);
});
// 대를 이으면: 부리던 사람은 그대로 집안 일손으로 남고(숫자도 그 갈래에서 넘어간다), 맞수·큰손도 그대로다
HOOKS.heir.push((g) => {
  const st = H(g);
  for (const { c, p } of crewPeople(g)) { c.loyal = clamp(c.loyal - 10, 0, 100); p.employer = g.player.id; remember(g, p, '대를 이은 새 주인을 섬기게 되었다', 0, { tag: 'hire' }); }
  st.sceneAt = -99;
});
HOOKS.newGame.push((g) => { H(g); });
HOOKS.migrate.push((g) => { H(g); });

// 농장·목장 장면 덧씌우기 (그 갈래들이 먼저 불러와져 있다)
wrapManage('farm_manage', 'farm');
wrapManage('herd_tend', 'herd');

/* ---------- 화면 ---------- */
export function hireInfo(g) {
  const st = H(g), t = mi(g);
  const crew = crewPeople(g).map(({ c, p }) => ({ id: p.id, name: p.name, age: ageYears(p), where: c.where, whereName: SITES[c.where].name, role: SITES[c.where].role, trait: c.trait, traitName: TRAITS[c.trait].name, wage: c.wage, loyal: Math.round(c.loyal), months: t - c.since }));
  const appr = (() => { try { return apprentices(g).map((p) => ({ id: p.id, name: p.name, age: ageYears(p), role: '제자' })); } catch { return []; } })();
  const former = st.former.map((f) => ({ f, p: byId(g, f.pid) })).filter((x) => x.p).slice(0, 6).map(({ f, p }) => ({ id: p.id, name: p.name, why: f.why, alive: p.alive, rival: st.rivals.includes(p.id) }));
  const big = byId(g, st.bigId);
  const boss = L(g).job?.boss ? byId(g, L(g).job.boss) : null;
  return {
    crew, apprentices: appr, former,
    wages: crew.reduce((a, c) => a + c.wage, 0),
    big: big?.alive ? { id: big.id, name: big.name, job: JOBS[big.job]?.name ?? '' } : null,
    boss: boss ? { id: boss.id, name: boss.name } : null,
    rivals: st.rivals.map((id) => byId(g, id)).filter((p) => p?.alive).map((p) => ({ id: p.id, name: p.name })),
  };
}
void me; void note;
