// 58단계 도우미3: 마을이 늘고 줄기. 상태는 g.townflow 하나. 에른 마을(g.people) 사람 수가 마을 형편을 따라 오르내린다.
// - 형편(target): 소출·흉년·돌림병·전쟁·시대·이 고장에 들어온 기술·고장 공사. 사람이 형편보다 적으면 들어오고, 넘치면 젊은이가 나간다.
// - 들어옴: 피란민 가족(근처 고장이 전쟁·재앙·점령으로 밀어낼 때), 일꾼 무리(새 기술이 들어왔거나 공사가 있을 때), 새 가족(부부와 아이), 혼자 온 사람.
//   흉년에는 거의 들어오지 않는다. 빈집이 있으면 빈집에 든다.
// - 떠남: 흉년·돌림병이 길어지면 집 한 채씩(부부와 아이) 떠난다(p.leftWhy). 사람이 넘치면 젊은이가 도시로.
// - 돌아옴: 흉년·돌림병으로 떠난 집은 형편이 풀리고 한 해 넘게 지나면 일부가 돌아온다. 도시로 간 젊은이도 몇 해 뒤 가끔.
// - 집과 가게: 집 수가 사람을 따라 서고 빈다(시대에 따라 초가·벽돌집·온석 굴뚝 집). 이 고장에 기술이 들어오면 그 가게가 서고,
//   흉년이 길거나 새 기술에 밀리면 문을 닫는다.
// 소식은 afterNpc의 마을 소식(sim)에 넣는다. 화면용 townInfo(g), townLine(g). 공용 rng는 쓰지 않는다(ownRng).
import { HOOKS } from '../hooks.js';
import { J } from '../narrative/text.js';
import { makePerson, freshName, living, byId, ageYears, fullName } from '../npc.js';
import { JOBS, ADULT_JOB_CHOICES } from '../data.js';
import { makeRng } from '../rng.js';
import { atWar } from '../world.js';
import { NS, regionOf } from '../nature/state.js';
import { reachedAt } from '../techspread/state.js';
import { pushAt } from '../migrate/world.js';
import { PLACES } from '../places.js';
import { WORKS } from '../works/state.js';

export const mi = (g) => g.date.year * 12 + g.date.month;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const ownRng = (g, salt = 0) => makeRng({ s: ((g.rngState?.s ?? 588) ^ Math.imul(mi(g) * 151 + salt + 58, 2654435761)) | 0 });
export const HOME = 'ern';
export const NEAR = ['harfen', 'gruental', 'verden', 'milles', 'klein', 'kalten'];
const placeName = (pl) => PLACES[pl]?.name ?? '먼 고장';
const LOG_MAX = 30;

export function TF(g) {
  g.townflow ??= {};
  const s = g.townflow;
  s.log ??= [];          // [{ y, m, kind, text }]
  s.n ??= { in: 0, out: 0, back: 0, built: 0, emptied: 0, opened: 0, closed: 0 };
  s.houses ??= null;     // { lived, empty, kinds: { 초가, 벽돌, 온석 } }
  s.shops ??= [];        // [{ tech, name, owner, y, closed }]
  s.hardSince ??= null;  // 흉년·돌림병이 시작된 달
  s.lastIn ??= -999;
  s.lastOut ??= -999;
  s.lastShop ??= -999;
  return s;
}
export const tlog = (g, kind, text) => { const S = TF(g); S.log.push({ y: g.date.year, m: g.date.month, kind, text }); if (S.log.length > LOG_MAX) S.log.splice(0, S.log.length - LOG_MAX); };

/* ---------- 마을 형편 ---------- */
const crop = (g) => NS(g).crop?.[regionOf(HOME)] ?? 1;
const hard = (g) => !!(g.world?.famine || g.world?.plague);
const SHOP_TECH = {
  firestone: { name: '화석 가게', look: '부싯돌 대신 화석을 파는 가게' },
  paper: { name: '종이 가게', look: '넝마 종이와 먹을 파는 가게' },
  glass: { name: '유리 가게', look: '창에 맑은 유리를 끼워 주는 가게' },
  windmill: { name: '풍차 방앗간', look: '언덕 위 풍차 방앗간' },
  lens: { name: '안경방', look: '돋보기와 안경을 가는 작은 방' },
  clock: { name: '시계방', look: '추가 달린 벽시계를 고치는 집' },
  warmstone: { name: '온석 화로 가게', look: '온석 화로를 팔고 고치는 가게' },
  manamill: { name: '마석 방아간', look: '마석으로 도는 방아간' },
  type: { name: '인쇄소', look: '낱자 활자로 방과 달력을 찍는 집' },
  erngrind: { name: '작은 마석 방아', look: '마을 공동 마석 방아' },
};
const SHOP_IDS = Object.keys(SHOP_TECH);
// 새 기술에 밀려 문 닫는 가게
const OUTDONE = { windmill: 'manamill', manamill: 'erngrind' };
const techHere = (g) => (g.history?.inventions ?? []).filter((id) => reachedAt(g, id, HOME)).length;
const worksHere = (g) => Object.entries(g.works?.w ?? {}).filter(([id, w]) => WORKS[id]?.place === HOME && w?.stage === 'building').length;

export function targetOf(g) {
  const why = [];
  let t = 42;
  const era = g.realm?.era ?? 0;
  if (era) { t += era * 1.5; why.push(['era', era * 1.5]); }
  const c = crop(g);
  if (Math.abs(c - 1) >= 0.05) { t += (c - 1) * 12; why.push(['crop', (c - 1) * 12]); }
  const tech = Math.min(6, techHere(g) * 0.25);
  if (tech) { t += tech; why.push(['tech', tech]); }
  const shops = TF(g).shops.filter((x) => !x.closed).length;
  if (shops) { t += shops * 0.8; why.push(['shops', shops * 0.8]); }
  if (g.world?.famine) { t -= 7; why.push(['famine', -7]); }
  if (g.world?.plague) { t -= 4; why.push(['plague', -4]); }
  if (atWar(g)) { t -= 2; why.push(['war', -2]); }
  return { t: clamp(t, 34, 62), why };
}
const WHY_WORD = { era: '시대가 바뀌어 일거리가 늘었다', crop: '', tech: '새 물건과 일거리가 들어왔다', shops: '가게가 늘었다', famine: '흉년이다', plague: '돌림병이 돈다', war: '전쟁 중이다' };

/* ---------- 집안(가구) 묶기 ---------- */
// 내 집안과 내 곁 사람(핏줄 두 촌까지와 그 배우자, 아는 사이로 정이 든 사람, 연인·벗·스승 같은 맺음)은 마을 흐름으로 떠나보내지 않는다
function mine(g) {
  const p = g.player, s = new Set([p.id, ...(p.familyIds ?? [])]);
  const meP = byId(g, p.id);
  const addKin = (x, depth) => {
    if (!x || depth < 0) return;
    s.add(x.id);
    if (x.spouseId != null) s.add(x.spouseId);
    for (const id of x.childIds ?? []) { s.add(id); if (depth > 0) addKin(byId(g, id), depth - 1); }
  };
  addKin(meP, 2);
  for (const id of [meP?.fatherId, meP?.motherId]) { const par = byId(g, id); if (!par) continue; addKin(par, 2); for (const gid of [par.fatherId, par.motherId]) addKin(byId(g, gid), 2); }
  for (const id of [...s]) { const x = byId(g, id); if (x) addKin(x, 0); }
  for (const x of g.people) if (x.alive && (x.bond || (x.known && (x.affection ?? 0) >= 30))) s.add(x.id);
  // 벗 장부에 오른 사람(벗·선대의 벗·벗의 자식)과 그 식구
  const F = g.friends;
  for (const f of [...(F?.list ?? []), ...(F?.elders ?? []), ...(F?.legacy ?? [])]) { const x = byId(g, f.pid); if (x) addKin(x, 1); }
  return s;
}
// 플레이어 집안이 아닌 어른 하나를 머리로, 배우자와 열다섯 아래 아이를 한 집으로
function householdOf(g, p) {
  const out = [p];
  const sp = p.spouseId != null ? byId(g, p.spouseId) : null;
  if (sp?.alive && !sp.away && !sp.isPlayer) out.push(sp);
  for (const id of new Set([...(p.childIds ?? []), ...(sp?.childIds ?? [])])) { const c = byId(g, id); if (c?.alive && !c.away && ageYears(c) < 15) out.push(c); }
  return out;
}
const households = (g) => {
  const seen = new Set(), list = [];
  for (const p of living(g)) {
    if (p.isPlayer || seen.has(p.id) || ageYears(p) < 15) continue;
    const h = householdOf(g, p);
    h.forEach((x) => seen.add(x.id));
    list.push(h);
  }
  return list;
};
const houseKind = (g) => (reachedAt(g, 'warmstone', HOME) ? '온석' : reachedAt(g, 'brick', HOME) || (g.realm?.era ?? 0) >= 1 ? '벽돌' : '초가');
const HOUSE_WORD = { 초가: '초가집', 벽돌: '붉은 벽돌집', 온석: '온석 굴뚝이 달린 벽돌집' };

/* ---------- 들어옴 ---------- */
export function newcomer(g, rng, opt = {}) {
  const p = makePerson(rng, { ageMonths: opt.age ?? rng.int(18, 38) * 12, job: opt.job ?? rng.pick(ADULT_JOB_CHOICES), lastName: opt.lastName, sex: opt.sex });
  p.name = freshName(p.name, p.sex, new Set(g.people.filter((x) => x.alive).map((x) => x.name)));
  if (p.job !== 'child') p.skill = rng.int(10, 45);
  p.wealth = opt.wealth ?? rng.int(5, 60);
  p.cameFrom = opt.from ?? null; p.cameAt = mi(g); p.cameWhy = opt.why ?? null;
  g.people.push(p);
  return p;
}
function family(g, rng, why, from) {
  const h = newcomer(g, rng, { sex: 'm', age: rng.int(24, 40) * 12, why, from, wealth: why === 'refugee' ? rng.int(0, 10) : undefined });
  const w = newcomer(g, rng, { sex: 'f', age: Math.max(18, ageYears(h) + rng.int(-6, 3)) * 12, lastName: h.lastName, why, from, wealth: 0 });
  h.spouseId = w.id; w.spouseId = h.id;
  const kids = [];
  for (let i = 0, n = rng.int(why === 'refugee' ? 1 : 0, 3); i < n; i++) {
    const c = newcomer(g, rng, { age: rng.int(1, 13) * 12, job: 'child', lastName: h.lastName, why, from, wealth: 0 });
    c.fatherId = h.id; c.motherId = w.id; h.childIds.push(c.id); w.childIds.push(c.id); kids.push(c);
  }
  return [h, w, ...kids];
}
function arrive(g, rng, ev, S, pop, target) {
  // 근처 고장이 밀어내면 피란민, 새 기술·공사면 일꾼, 형편이 좋으면 새 가족
  const pushed = NEAR.map((pl) => [pl, pushAt(g, pl)]).filter(([, x]) => x.v >= 18).sort((a, b) => b[1].v - a[1].v)[0];
  const workers = worksHere(g) > 0 || TF(g).shops.some((x) => !x.closed && mi(g) - (x.y * 12) <= 24);
  let kind = pushed && rng.chance(0.7) ? 'refugee' : workers && rng.chance(0.5) ? 'workers' : target - pop >= 4 && rng.chance(0.6) ? 'family' : 'single';
  let ppl = [], text = '';
  const into = S.houses?.empty > 0 ? '빈집에 들었다' : `마을 어귀에 ${J(HOUSE_WORD[houseKind(g)], '을/를')} 올렸다`;
  if (kind === 'refugee') {
    const [pl, x] = pushed;
    ppl = family(g, rng, 'refugee', pl);
    const why = { war: '전쟁', occupied: '점령', calamity: '재앙', plague: '돌림병', dragon: '용의 불', ruin: '불탄 마을', monsters: '마물', famine: '흉년' }[x.why] ?? '난리';
    text = `${placeName(pl)}에서 ${J(why, '을/를')} 피해 온 ${fullName(ppl[0])}네 식구 ${ppl.length}명이 ${into}. 수레에 실린 것이 단출하다.`;
    for (const p of ppl) p.history.push({ y: g.date.year, m: g.date.month, text: `${J(why, '을/를')} 피해 ${placeName(pl)}에서 에른 마을로 왔다.` });
  } else if (kind === 'workers') {
    const n = rng.int(2, 3);
    const job = rng.pick(['laborer', 'carpenter', 'smith', 'laborer']);
    for (let i = 0; i < n; i++) ppl.push(newcomer(g, rng, { job: i === 0 ? job : rng.pick(['laborer', 'carpenter', 'smith']), why: 'work', from: rng.pick(NEAR) }));
    text = `일거리를 듣고 ${placeName(ppl[0].cameFrom)} 쪽에서 일꾼 ${n}명이 왔다. ${J(fullName(ppl[0]), '이/가')} 앞장섰다고 한다. 셋방을 얻어 함께 지낸다.`;
    for (const p of ppl) p.history.push({ y: g.date.year, m: g.date.month, text: `일거리를 찾아 에른 마을로 왔다.` });
  } else if (kind === 'family') {
    const from = rng.pick(NEAR);
    ppl = family(g, rng, 'family', from);
    text = `${placeName(from)}에서 ${fullName(ppl[0])}네 식구가 이사 와 ${into}. ${JOBS[ppl[0].job]?.name ?? '일꾼'} 일을 한다고 한다.`;
    for (const p of ppl) p.history.push({ y: g.date.year, m: g.date.month, text: `식구와 함께 ${placeName(from)}에서 에른 마을로 이사 왔다.` });
  } else {
    const p = newcomer(g, rng, { why: 'single', from: rng.pick(NEAR) });
    ppl = [p];
    text = `낯선 ${p.sex === 'm' ? '남자' : '여자'}가 마을에 정착했다. ${JOBS[p.job]?.name ?? '일꾼'}인 ${J(fullName(p), '이라고/라고')} 한다.`;
    p.history.push({ y: g.date.year, m: g.date.month, text: `${JOBS[p.job]?.name ?? '일꾼'} 일을 하러 에른 마을로 이사 왔다.` });
  }
  ev(text, ppl.map((p) => p.id), kind === 'refugee' ? 3 : 2);
  tlog(g, 'in', text);
  S.n.in += ppl.length; S.lastIn = mi(g);
  if (kind !== 'workers') { if (S.houses?.empty > 0) S.houses.empty--; else if (S.houses) { S.houses.lived++; S.houses.kinds[houseKind(g)] = (S.houses.kinds[houseKind(g)] ?? 0) + 1; S.n.built++; } }
}

/* ---------- 떠남과 돌아옴 ---------- */
function leave(g, rng, ev, S, why) {
  const fam = mine(g);
  const cands = households(g).filter((h) => !h.some((x) => fam.has(x.id)) && h[0].job !== 'elder' && ageYears(h[0]) < 60);
  if (!cands.length) return false;
  // 가난한 집이 먼저 떠난다
  cands.sort((a, b) => (a[0].wealth ?? 0) - (b[0].wealth ?? 0));
  const h = cands[Math.min(cands.length - 1, rng.int(0, Math.min(3, cands.length - 1)))];
  const to = rng.pick(why === 'crowd' ? ['harfen', 'leocast', 'verden'] : ['harfen', 'verden', 'milles', 'krossen']);
  for (const p of h) { p.away = true; p.leftWhy = why; p.leftAt = mi(g); p.leftTo = to; p.history.push({ y: g.date.year, m: g.date.month, text: why === 'crowd' ? `${J(placeName(to), '으로/로')} 일을 찾아 떠났다.` : `${why === 'plague' ? '돌림병' : '흉년'}을 피해 식구와 ${J(placeName(to), '으로/로')} 떠났다.` }); }
  const text = why === 'crowd'
    ? `${J(fullName(h[0]), '이/가')} 마을에 일자리가 모자라다며 ${J(placeName(to), '으로/로')} 떠났다.`
    : `${h.length > 1 ? `${fullName(h[0])}네 식구 ${h.length}명이` : J(fullName(h[0]), '이/가')} ${why === 'plague' ? '돌림병을' : '흉년을'} 견디지 못하고 ${J(placeName(to), '으로/로')} 떠났다. 문짝에 빗장만 걸어 두었다.`;
  ev(text, h.map((p) => p.id), 3);
  tlog(g, 'out', text);
  S.n.out += h.length; S.lastOut = mi(g);
  if (h.length > 1 && S.houses) { S.houses.empty++; S.houses.lived = Math.max(0, S.houses.lived - 1); S.n.emptied++; }
  return true;
}
function comeBack(g, rng, ev, S) {
  const now = mi(g);
  const fam = mine(g);
  const wentToCity = (p) => /도시에서 일을 찾겠다며/.test(p.history?.at(-1)?.text ?? '');
  const away = g.people.filter((p) => p.alive && p.away && !p.isPlayer && !fam.has(p.id));
  // 흉년·돌림병으로 떠난 집: 형편이 풀리고 한 해 넘게 지났으면
  const heads = away.filter((p) => ['famine', 'plague'].includes(p.leftWhy) && now - (p.leftAt ?? now) >= 12 && ageYears(p) >= 15 && !p.backAt);
  let h = null, kind = 'hard';
  if (heads.length && !hard(g) && rng.chance(0.08)) h = rng.pick(heads);
  else {
    // 59단계 도우미2: 싸움터에 끌려간 사람(p.drafted)은 도시로 간 사람이 아니다. 전쟁이 끝나야 돌아온다(aftermath)
    // 59단계 도우미3: 감옥·바다·빚 종살이·교단 같은 다른 away 갈래도 걸리지 않게, 마지막 기록이 '도시에서 일을 찾겠다며 떠났다'인 사람만
    const city = away.filter((p) => !p.leftWhy && !p.nb?.left && !p.backAt && !p.drafted && wentToCity(p) && ageYears(p) >= 20 && ageYears(p) <= 50 && now - (p.leftAt ?? p.awayAt ?? 0) >= 36 && p.job !== 'adventurer');
    if (city.length && rng.chance(0.012)) { h = rng.pick(city); kind = 'city'; }
  }
  if (!h) return false;
  const back = [h];
  if (kind === 'hard') for (const x of away) if (x !== h && x.leftAt === h.leftAt && (x.id === h.spouseId || x.fatherId === h.id || x.motherId === h.id)) back.push(x);
  for (const p of back) { p.away = false; p.backAt = now; p.history.push({ y: g.date.year, m: g.date.month, text: '에른 마을로 돌아왔다.' }); }
  const text = kind === 'hard'
    ? `${h.leftWhy === 'plague' ? '돌림병' : '흉년'}에 떠났던 ${back.length > 1 ? `${fullName(h)}네 식구 ${back.length}명이` : J(fullName(h), '이/가')} 돌아왔다. ${S.houses?.empty > 0 ? '빗장을 풀고 묵은 집 거미줄부터 걷었다.' : '살던 집엔 남이 들어 있어 셋방을 얻었다.'}`
    : `도시로 갔던 ${J(fullName(h), '이/가')} ${ageYears(h)}살이 되어 돌아왔다. 도시 말씨가 조금 묻었다.`;
  ev(text, back.map((p) => p.id), 3);
  tlog(g, 'back', text);
  S.n.back += back.length;
  if (kind === 'hard' && S.houses?.empty > 0) { S.houses.empty--; S.houses.lived++; }
  return true;
}

/* ---------- 가게가 서고 문 닫기 ---------- */
function shops(g, rng, ev, S, pop) {
  const now = mi(g);
  if (now - S.lastShop < 8) return;
  // 새 기술에 밀리거나, 흉년이 길거나, 사람이 너무 줄면 문을 닫는다
  for (const s of S.shops) {
    if (s.closed) continue;
    const beat = OUTDONE[s.tech] && S.shops.some((x) => x.tech === OUTDONE[s.tech] && !x.closed);
    const starve = S.hardSince != null && now - S.hardSince >= 10 && rng.chance(0.08);
    const empty = pop < 34 && rng.chance(0.06);
    if (!beat && !starve && !empty) continue;
    s.closed = g.date.year;
    const owner = byId(g, s.owner);
    const text = beat ? `${J(SHOP_TECH[s.tech].name, '이/가')} 문을 닫았다. ${SHOP_TECH[OUTDONE[s.tech]].name}에 손님을 다 뺏겼다.` : `${J(SHOP_TECH[s.tech].name, '이/가')} 문을 닫았다. ${starve ? '흉년에 물건 살 사람이 없다.' : '사람이 줄어 손님이 없다.'}`;
    if (owner) owner.history.push({ y: g.date.year, m: g.date.month, text: `${SHOP_TECH[s.tech].name} 문을 닫았다.` });
    ev(text, owner ? [owner.id] : [], 2);
    tlog(g, 'closed', text);
    S.n.closed++; S.lastShop = now;
    return;
  }
  if (hard(g) || pop < 38) return;
  const tech = SHOP_IDS.find((id) => reachedAt(g, id, HOME) && !S.shops.some((x) => x.tech === id));
  if (!tech || !rng.chance(0.25)) return;
  const fam = mine(g);
  const owners = living(g).filter((p) => !p.isPlayer && !fam.has(p.id) && ageYears(p) >= 20 && ageYears(p) < 60 && p.job !== 'child' && p.job !== 'elder').sort((a, b) => (b.wealth ?? 0) - (a.wealth ?? 0));
  const owner = owners.length ? owners[Math.min(owners.length - 1, rng.int(0, 2))] : newcomer(g, rng, { job: 'merchant', why: 'shop', from: rng.pick(NEAR), wealth: rng.int(80, 200) });
  S.shops.push({ tech, owner: owner.id, y: g.date.year, closed: null });
  owner.history.push({ y: g.date.year, m: g.date.month, text: `마을에 ${J(SHOP_TECH[tech].name, '을/를')} 열었다.` });
  const text = `${J(fullName(owner), '이/가')} 마을에 ${J(SHOP_TECH[tech].name, '을/를')} 열었다. ${J(SHOP_TECH[tech].look, '이/가')} 에른에도 생긴 것이다.`;
  ev(text, [owner.id], 2);
  tlog(g, 'opened', text);
  S.n.opened++; S.lastShop = now;
}

/* ---------- 한 달 ---------- */
HOOKS.afterNpc.push((g, _rng, sim) => {
  if (!g.player || !g.people || g.over) return;
  const S = TF(g), rng = ownRng(g, 7), now = mi(g);
  const ev = (text, who, weight) => sim?.push?.({ text, who, weight });
  const pop = living(g).filter((p) => !p.isPlayer).length;
  if (!S.houses) { const n = households(g).length; S.houses = { lived: n, empty: Math.max(1, Math.round(n * 0.08)), kinds: { 초가: n } }; }
  if (hard(g)) S.hardSince ??= now; else S.hardSince = null;
  const { t } = targetOf(g);
  const gap = t - pop;
  // 들어옴: 형편보다 적을수록 잦다. 흉년엔 피란민 말고는 거의 없다. 주저앉은 마을엔 땅 값이 싸서 사람이 든다
  let pin = gap > 0 ? 0.015 + gap * 0.01 : 0.004;
  if (pop < 36) pin = Math.max(pin, 0.14);
  if (g.world?.famine) pin *= 0.25;
  if (now - S.lastIn >= 2 && rng.chance(Math.min(0.3, pin))) arrive(g, rng, ev, S, pop, t);
  // 떠남: 흉년·돌림병이 석 달 넘으면, 사람이 넘치면
  const longHard = S.hardSince != null && now - S.hardSince >= 3;
  const r2 = ownRng(g, 11);
  if (now - S.lastOut >= 3 && pop > 30) {
    if (longHard && r2.chance(g.world?.famine ? 0.16 : 0.08)) leave(g, r2, ev, S, g.world?.famine ? 'famine' : 'plague');
    else if (gap < -5 && r2.chance(0.04 + Math.min(0.08, (-gap - 5) * 0.01))) leave(g, r2, ev, S, 'crowd');
  }
  comeBack(g, ownRng(g, 13), ev, S);
  shops(g, ownRng(g, 17), ev, S, pop);
});
// 떠난 달을 모르는 예전 떠남(npc.js의 도시로 감)에 달을 붙인다
HOOKS.afterNpc.push((g) => { for (const p of g.people ?? []) if (p.away && p.alive && p.awayAt == null && p.leftAt == null) p.awayAt = mi(g); });
HOOKS.migrate.push((g) => { if (g.townflow) TF(g); });

/* ---------- 화면용 ---------- */
export function townInfo(g) {
  const S = TF(g);
  const pop = g.people ? living(g).filter((p) => !p.isPlayer).length : 0;
  const { t, why } = g.realm ? targetOf(g) : { t: 42, why: [] };
  return {
    pop, target: Math.round(t),
    trend: pop < t - 3 ? 'grow' : pop > t + 3 ? 'shrink' : 'steady',
    why: why.filter(([k]) => WHY_WORD[k]).map(([k, v]) => ({ k, v: Math.round(v * 10) / 10, word: WHY_WORD[k] })),
    houses: S.houses ? { lived: S.houses.lived, empty: S.houses.empty } : null,
    shops: S.shops.filter((x) => !x.closed).map((x) => ({ name: SHOP_TECH[x.tech]?.name ?? x.tech, owner: byId(g, x.owner) ? fullName(byId(g, x.owner)) : null, y: x.y })),
    closed: S.shops.filter((x) => x.closed).map((x) => ({ name: SHOP_TECH[x.tech]?.name ?? x.tech, y: x.closed })),
    recent: S.log.slice(-8).reverse(),
    n: { ...S.n },
  };
}
// 요즘 마을 한 줄 (한 해 안의 큰 바뀜만, 없으면 null)
export function townLine(g) {
  const S = g.townflow;
  if (!S?.log?.length) return null;
  const now = mi(g);
  const x = S.log.slice().reverse().find((e) => now - (e.y * 12 + e.m) <= 3);
  return x ? x.text : null;
}
