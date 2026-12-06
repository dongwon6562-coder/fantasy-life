// 60단계 도우미2: 이방인으로 살기.
// 다른 나라에 옮겨 살면 처음 몇 해는 텃세와 서툰 말을 겪고, 그 나라 법에 걸려 넘어지고, 고향을 그리워한다.
// 그러다 이웃이 받아들이고, 현지 사람과 벗이 되거나 짝을 만나고, 시민권을 얻을 수도 있다.
// 상태 g.abroad:
//   home: 고향(내 나라에서 마지막으로 산 고장), homesick 0~100(향수), sceneAt(마지막 장면 달)
//   stays[나라] = { since, accept 0~100(이웃이 받아들인 정도), nb(내가 만든 이웃 id), friend, wed, belong, law(겪은 법 일 수), asked(시민권 권유 달), n(장면 수) }
//   log, tally
// 장면: ab_cold(텃세) ab_tongue(서툰 말·말씨) ab_welcome(이웃이 받아들임) ab_law(다른 법) ab_home(고향 소식·돌아갈까)
//       ab_match(현지 혼처) ab_citizen(시민권 권유) ab_belong(이 고장 사람이 됨)
import { J } from '../narrative/text.js';
import { HOOKS } from '../hooks.js';
import { me, playerAge, gainStat } from '../game.js';
import { makePerson, byId, fullName, ageYears } from '../npc.js';
import { PLACES } from '../places.js';
import { L, defineScene, queueScene, sceneQueued, traveling, note, chron, stress, spend, canSpend, check } from '../adventure/core.js';
import { remember } from '../relations.js';
import { isJailed, reportCrime } from '../crime.js';
import { REALMS, realmOf, realmState, realmPersonName, localBy, treatmentIn, naturalizeBlock, naturalMonths } from '../realms/index.js';
import { setRace } from '../races/index.js';
import { tongueLvl, learnTongue, tongueName, tongueWordOf } from '../envoy/index.js';
import { makeRng } from '../rng.js';
import { mark, rested, turn } from '../fresh/index.js';
import { FLAVOR, flavorOf, COLD, TONGUE, ACCENT, WELCOME, LAW, HOME_NEWS } from './data.js';

const mi = (g) => g.date.year * 12 + g.date.month;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fresh = () => ({ home: 'ern', homesick: 0, sceneAt: -99, stays: {}, log: [], tally: {} });
export function abroadState(g) {
  g.abroad ??= fresh();
  const a = g.abroad;
  a.stays ??= {}; a.log ??= []; a.tally ??= {};
  if (!Number.isFinite(a.homesick)) a.homesick = 0;
  if (!Number.isFinite(a.sceneAt)) a.sceneAt = -99;
  a.home ??= 'ern';
  return a;
}
const A = abroadState;
HOOKS.newGame.push((g) => { g.abroad = fresh(); });
HOOKS.migrate.push((g) => { A(g); });
// 대를 이으면 향수와 장면 차례는 새로 (받아 준 정도는 그 집안이 산 고장이라 반쯤 남는다)
HOOKS.heir.push((g) => {
  const a = A(g);
  a.homesick = 0; a.sceneAt = mi(g);
  for (const st of Object.values(a.stays)) { st.accept = Math.round((st.accept ?? 0) * 0.5); st.since = mi(g); st.belong = false; st.friend = null; st.wed = false; st.law = 0; st.n = 0; }
});

const here = (g) => L(g).place ?? 'ern';
const curRealm = (g) => realmOf(here(g));
const citizen = (g) => realmState(g).citizen ?? 'leonia';
// 이방인인가: 사람이 다스리는 나라나 섬에서, 내 국적이 아닌 곳
const knownRealm = (r) => !!REALMS[r] || r === 'sea';
export const isStranger = (g) => knownRealm(curRealm(g)) && curRealm(g) !== citizen(g);
const HAE = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '열한', '열두', '열세', '열네', '열다섯', '열여섯', '열일곱', '열여덟', '열아홉', '스무'];
const hae = (n) => (n <= 20 ? `${HAE[Math.max(1, n)]} 해` : `${n}년`);
const placeNm = (pl) => PLACES[pl]?.name ?? '고향';
const realmNm = (r) => REALMS[r]?.short ?? (r === 'sea' ? '섬' : '그 땅');
const tally = (g, k) => { const t = A(g).tally; t[k] = (t[k] ?? 0) + 1; };
function log(g, text) { const a = A(g); a.log.push({ y: g.date.year, m: g.date.month, text }); if (a.log.length > 24) a.log.shift(); }
const ownRng = (g, salt = 0) => makeRng({ s: ((g.rngState?.s ?? 6011) ^ Math.imul(mi(g) * 389 + salt + 6007, 2654435761)) | 0 });
const free = (g) => !g.over && !L(g).heirPending && !traveling(g) && !isJailed(g) && playerAge(g) >= 16;

const BASE = { welcome: 22, normal: 8, wary: 0, scorn: -10, banned: -20 };
function stayOf(g, realm = curRealm(g)) {
  const a = A(g);
  let st = a.stays[realm];
  if (!st) st = a.stays[realm] = { since: mi(g), accept: BASE[treatmentIn(g, realm)] ?? 8, nb: null, friend: null, wed: false, belong: false, law: 0, asked: -999, n: 0 };
  return st;
}
const monthsIn = (g, st) => mi(g) - (st.since ?? mi(g));
const acceptWord = (v) => (v >= 70 ? '이 고장 사람으로 쳐 준다' : v >= 45 ? '이웃 몇이 마음을 열었다' : v >= 20 ? '얼굴은 익혔다' : v >= 0 ? '아직 남이다' : '눈총을 받는다');
const homesickWord = (v) => (v >= 70 ? '고향 생각에 잠을 못 이룬다' : v >= 40 ? '자주 고향 생각이 난다' : v >= 15 ? '가끔 고향이 그립다' : '고향 생각은 잘 안 난다');
const nudge = (g, n) => { const st = stayOf(g); st.accept = clamp((st.accept ?? 0) + n, -30, 100); };
const sick = (g, n) => { const a = A(g); a.homesick = clamp(a.homesick + n, 0, 100); };

// 그 고장 이웃: 이미 있는 이웃이 있으면 그 사람, 없으면 한 사람을 만든다 (placeNpcs는 건드리지 않는다: realms가 고장 사람을 만들 자리)
function neighborOf(g, rng) {
  const st = stayOf(g), place = here(g);
  const ex = localBy(g, place, 'neighbor');
  if (ex) return ex;
  let p = st.nb != null ? byId(g, st.nb) : null;
  if (p?.alive && p.place === place) return p;
  p = localPerson(g, rng, { age: rng.int(25, 50) });
  st.nb = p.id;
  return p;
}
function localPerson(g, rng, { sex, age, job } = {}) {
  const place = here(g), realm = realmOf(place);
  const p = makePerson(rng, { sex, ageMonths: age * 12 + rng.int(0, 11), job: job ?? rng.pick(['farmer', 'laborer', 'weaver', 'shopkeeper', 'carpenter', 'baker']) });
  const nm = realmPersonName(rng, realm, p.sex);
  if (nm) Object.assign(p, nm);
  const race = flavorOf(realm).race;
  if (race) setRace(p, race, rng, { rename: true, last: true });
  p.place = place; p.realm = realm; p.role = 'abroad_local';
  p.wealth = rng.int(15, 120);
  g.people.push(p);
  return p;
}
function befriend(g, p, aff, text, tone = 1) {
  if (!p) return;
  if (!p.known) { p.known = true; p.history.push({ y: g.date.year, m: g.date.month, text: `${J(g.player.name, '과/와')} 알게 되었다. 다른 나라에서 온 사람이다.` }); }
  p.affection = clamp((p.affection ?? 0) + aff, -100, 100);
  if (text) remember(g, p, text, tone, { tag: 'abroad' });
  const st = stayOf(g);
  if (p.affection >= 40 && st.friend == null) { st.friend = p.id; log(g, `${realmNm(curRealm(g))}에서 ${J(p.name, '과/와')} 벗이 되었다.`); tally(g, 'friend'); }
}

/* ---------- 고향 사람 ---------- */
function homeKin(g) {
  const m = me(g), home = A(g).home;
  const ids = [m.fatherId, m.motherId, ...(g.player.familyIds ?? [])];
  return [...new Set(ids)].map((id) => byId(g, id)).filter((p) => p?.alive && !p.isPlayer && !p.away && realmOf(p.place ?? 'ern') === realmOf(home) && p.id !== m.spouseId && !(m.childIds ?? []).includes(p.id));
}
function homeNews(g, rng) {
  const a = A(g), h = placeNm(a.home);
  const kin = homeKin(g);
  const m = me(g);
  if (kin.length && rng.chance(0.75)) {
    const p = rng.pick(kin);
    const iam = m.sex === 'f' ? 'f' : 'm';
    const elder = ageYears(p) > playerAge(g);
    const word = p.id === m.fatherId ? '아버지' : p.id === m.motherId ? '어머니'
      : elder ? (p.sex === 'm' ? (iam === 'm' ? '형' : '오라버니') : (iam === 'm' ? '누나' : '언니')) : '동생';
    const old = ageYears(p) >= 60;
    const lines = [
      `${h}에서 온 사람 편에 ${word} 소식을 들었다. ${old ? '허리가 많이 굽었다고 했다. 요즘은 밭에도 잘 못 나간다고.' : '잘 지낸다고 했다. 다만 내 얘기를 자주 한다고.'}`,
      `${h} 쪽 장사꾼이 ${word}의 안부를 전했다. 내 방은 그대로 두었다고 했다. 언제 오느냐고 묻더라고.`,
      `${word}가 남의 손을 빌려 짧은 쪽지를 보냈다. "밥은 먹고 다니냐." 그 한 줄을 몇 번이고 읽었다.`.replace(`${word}가`, J(word, '이/가')),
    ];
    return { text: turn(g, 'ab_homekin', lines), kin: p, word };
  }
  return { text: turn(g, 'ab_homenews', HOME_NEWS)(h), kin: null };
}

/* ---------- 한 달 ---------- */
HOOKS.afterMonth.push((g) => {
  if (g.over || !g.player || L(g).heirPending) return;
  const a = A(g);
  const realm = curRealm(g);
  if (traveling(g)) return;
  if (!isStranger(g)) {
    // 내 나라: 고향을 적어 두고, 향수는 빠르게 가라앉는다
    if (realm === citizen(g)) a.home = here(g);
    a.homesick = Math.max(0, a.homesick - 4);
    return;
  }
  if (playerAge(g) < 15) return;
  const st = stayOf(g, realm);
  const months = monthsIn(g, st);
  // 받아 주기는 저절로 조금씩, 말이 늘수록 더 (저절로는 55까지만, 그 위는 장면으로)
  const tl = tongueLvl(g, realm);
  if (st.accept < 55) st.accept = Math.min(55, st.accept + 0.25 + tl / 400);
  // 현지 사람과 짝을 맺으면 이웃의 눈이 달라진다
  const sp = byId(g, me(g).spouseId);
  if (sp?.alive && !st.wed && realmOf(sp.place ?? here(g)) === realm && sp.realm === realm) { st.wed = true; nudge(g, 15); log(g, `${realmNm(realm)} 사람 ${J(sp.name, '과/와')} 짝을 맺었다. 이웃들이 나를 보는 눈이 달라졌다.`); tally(g, 'wed'); }
  // 향수: 처음 세 해가 가장 짙다. 받아 준 이웃이 많을수록, 이 고장에 짝이 있으면 옅다. 고향에 부모가 살아 있으면 짙다
  const kin = homeKin(g);
  const parents = kin.some((p) => p.id === me(g).fatherId || p.id === me(g).motherId);
  let d = (months < 36 ? 0.8 : 0.3) + (parents ? 0.35 : 0) - (st.accept >= 50 ? 0.7 : 0) - (st.wed ? 0.5 : 0) - (st.friend != null ? 0.25 : 0);
  if (st.belong) d -= 0.6;
  sick(g, d);
  if (a.homesick >= 75) stress(g, 1);
  // 장면 고르기
  if (!free(g) || L(g).queue.length >= 2 || [...SCENES].some((k) => sceneQueued(g, k))) return;
  const gap = months < 24 ? 4 : months < 72 ? 7 : 10;
  if (mi(g) - a.sceneAt < gap) return;
  const rng = ownRng(g, 11);
  if (!rng.chance(months < 24 ? 0.5 : 0.35)) return;
  const kind = pickKind(g, rng, realm, st, months, tl);
  if (!kind) return;
  a.sceneAt = mi(g); st.n = (st.n ?? 0) + 1;
  mark(g, `ab:${kind}`); mark(g, `ab:${kind}:${realm}`);
  queueScene(g, kind, { realm });
});
const SCENES = new Set(['ab_cold', 'ab_tongue', 'ab_welcome', 'ab_law', 'ab_home', 'ab_match', 'ab_citizen', 'ab_belong']);
function pickKind(g, rng, realm, st, months, tl) {
  const a = A(g), o = [];
  const single = me(g).spouseId == null && !(g.people ?? []).some((p) => p.alive && p.bond === 'lover');
  const age = playerAge(g);
  if (st.accept >= 70 && !st.belong) o.push(['ab_belong', 6]);
  if (REALMS[realm] && !naturalizeBlock(g, realm) && mi(g) - (st.asked ?? -999) >= 24 && months >= naturalMonths(g, realm)) o.push(['ab_citizen', 5]);
  if (months < 36 && st.accept < 45 && rested(g, `ab:ab_cold:${realm}`, 5)) o.push(['ab_cold', 3]);
  if (months < 60 && (tl < 55 || (tl >= 100 && months < 30)) && rested(g, `ab:ab_tongue:${realm}`, 8)) o.push(['ab_tongue', tl < 55 ? 2.5 : 1.2]);
  if (months >= 5 && st.accept >= 18 && rested(g, `ab:ab_welcome:${realm}`, 14)) o.push(['ab_welcome', 2.2]);
  if ((st.law ?? 0) < (LAW[realm] ?? []).length && rested(g, `ab:ab_law:${realm}`, 16)) o.push(['ab_law', 2]);
  if (a.homesick >= 30 && rested(g, 'ab:ab_home', 9)) o.push(['ab_home', 1.4 + a.homesick / 40]);
  if (single && age >= 18 && age <= 42 && months >= 15 && st.accept >= 28 && rested(g, `ab:ab_match:${realm}`, 30)) o.push(['ab_match', 1.6]);
  if (!o.length) return null;
  let r = rng.next() * o.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of o) { r -= w; if (r <= 0) return k; }
  return o[o.length - 1][0];
}

/* ---------- 장면 ---------- */
const F = (s) => flavorOf(s.realm);
const need = (g, s) => isStranger(g) && curRealm(g) === s.realm;
const nameOf = (g, s) => byId(g, s.pid)?.name ?? '이웃';

defineScene('ab_cold', {
  need,
  title: () => '텃세',
  text: (g, s) => { s.v ??= turn(g, `ab_cold:${s.realm}`, COLD.map((_, i) => i)); return COLD[s.v](F(s)); },
  choices: (g) => [
    { label: '못 들은 척 참는다', key: 'bear' },
    { label: '따진다', key: 'stand' },
    { label: `${flavorOf(curRealm(g)).they} 식대로 해 본다`, key: 'local' },
  ],
  resolve(g, rng, s, key) {
    tally(g, 'cold');
    const f = F(s);
    if (key === 'bear') { stress(g, 4); nudge(g, 3); return turn(g, 'ab_cold_bear', ['고개를 숙이고 지나갔다. 참는 것도 이 고장에서 사는 값이다.', '아무 말도 하지 않았다. 집에 와서 한참 벽을 보고 앉아 있었다.', '웃어넘겼다. 웃는 얼굴 뒤로 이를 꽉 물었다.']); }
    if (key === 'stand') {
      if (check(rng, g.player.stats.cha * 0.5 + g.player.stats.wil * 0.5, 34)) { nudge(g, 6); gainStat(g, 'wil', 0.3); return `물러서지 않았다. 목소리를 높이지 않고 하나하나 짚었다. 주위에서 듣던 ${f.they} 몇이 고개를 끄덕였다. 다음부터는 그 사람도 함부로 하지 않았다.`; }
      nudge(g, -4); stress(g, 6);
      return `따지자 사람들이 더 모여들었다. "${f.call} 주제에 어디서 큰소리야." 이길 수 없는 싸움이었다.`;
    }
    const tl = tongueLvl(g, s.realm);
    if (tl >= 30 || check(rng, g.player.stats.cha, 40)) { nudge(g, 9); return `${f.they}가 하는 대로 했다. 먼저 인사하고, 고개를 그 고장 식으로 숙이고, 값은 웃으며 깎았다. 상대가 잠깐 멈칫하더니 피식 웃었다. "흉내는 제법 내는군."`.replace(`${f.they}가`, J(f.they, '이/가')); }
    nudge(g, 2);
    return `그 고장 식으로 해 보려 했지만 어색했다. 상대는 비웃었지만, 적어도 애쓰는 건 알아본 눈치였다.`;
  },
});

defineScene('ab_tongue', {
  need,
  title: (g, s) => (tongueLvl(g, s.realm) >= 100 ? '말씨' : '서툰 말'),
  text: (g, s) => {
    const tl = tongueLvl(g, s.realm), f = F(s);
    if (tl >= 100) { s.v ??= turn(g, `ab_accent:${s.realm}`, ACCENT.map((_, i) => i)); return ACCENT[s.v](f); }
    s.v ??= turn(g, `ab_tongue:${s.realm}`, TONGUE.map((_, i) => i));
    return `${TONGUE[s.v](f, tongueName(s.realm))} (${tongueName(s.realm)}: ${tongueWordOf(g, s.realm)})`;
  },
  choices: (g, s) => {
    const tl = tongueLvl(g, s.realm);
    const out = [{ label: '웃어넘긴다', key: 'laugh' }];
    if (tl < 100) {
      if (canSpend(g, 6)) out.push({ label: '말을 가르쳐 줄 사람을 찾는다 (은화 6닢)', key: 'learn' });
      out.push({ label: '이웃에게 말을 배우겠다고 청한다', key: 'ask' });
    } else out.push({ label: '그 고장 말씨를 흉내 내 본다', key: 'mimic' });
    return out;
  },
  resolve(g, rng, s, key) {
    tally(g, 'tongue');
    if (key === 'laugh') {
      if (check(rng, g.player.stats.cha, 32)) { nudge(g, 4); return turn(g, 'ab_tongue_laugh', ['같이 웃었다. 웃음은 어느 나라 말로도 통한다. 그날 장사꾼이 덤을 얹어 주었다.', '내가 먼저 웃어 버렸다. 사람들 웃음이 비웃음에서 그냥 웃음으로 바뀌었다.']); }
      stress(g, 4); return '웃으려 했지만 얼굴이 굳었다. 돌아오는 길 내내 그 말이 귀에 맴돌았다.';
    }
    if (key === 'learn') {
      if (!spend(g, 6)) return '가르칠 사람은 찾았지만 삯이 모자랐다.';
      learnTongue(g, s.realm, 7); nudge(g, 2);
      return `늙은 서기에게 한 달 저녁마다 말을 배웠다. ${J(tongueName(s.realm), '은/는')} 같은 뜻도 누구에게 하느냐에 따라 낱말이 달라진다. 혀가 조금 풀렸다. (${tongueName(s.realm)}: ${tongueWordOf(g, s.realm)})`;
    }
    if (key === 'ask') {
      const p = neighborOf(g, rng);
      learnTongue(g, s.realm, 4);
      befriend(g, p, 8, '말을 가르쳐 달라고 청했다', 1); nudge(g, 4);
      return `${J(p.name, '은/는')} 처음엔 귀찮은 얼굴이더니, 저녁마다 물건 이름을 하나씩 가르쳐 주었다. 틀리면 손바닥으로 탁자를 쳤다. (${tongueName(s.realm)}: ${tongueWordOf(g, s.realm)})`;
    }
    if (check(rng, g.player.stats.cha * 0.6 + g.player.stats.sen * 0.4, 36)) { nudge(g, 5); return '그 고장 사람처럼 말끝을 올려 보았다. 장사꾼이 눈을 크게 뜨더니 웃었다. "벌써 물이 들었구먼."'; }
    nudge(g, -1); return '흉내를 냈더니 놀리는 줄 알았는지 상대가 얼굴을 찌푸렸다. 말씨는 흉내로 바뀌지 않는다.';
  },
});

defineScene('ab_welcome', {
  need,
  title: () => '이웃',
  text: (g, s) => {
    const p = byId(g, s.pid) ?? neighborOf(g, ownRng(g, 3));
    s.pid = p.id;
    s.v ??= turn(g, `ab_welcome:${s.realm}`, WELCOME.map((_, i) => i));
    return WELCOME[s.v](F(s), p.name);
  },
  choices: (g, s) => [
    { label: canSpend(g, 3) ? '작은 선물을 들고 간다 (은화 3닢)' : '고맙다며 간다', key: 'go' },
    { label: '고향 음식을 만들어 들고 간다', key: 'dish' },
    { label: '바쁘다며 사양한다', key: 'no' },
  ],
  resolve(g, rng, s, key) {
    tally(g, 'welcome');
    const p = byId(g, s.pid);
    if (!p?.alive) return '그 이웃은 이미 고장을 떠났다.';
    if (key === 'no') { nudge(g, -3); befriend(g, p, -3, null); return `${J(p.name, '은/는')} 고개를 끄덕이고 돌아섰다. 그 뒤로 다시 부르지 않았다.`; }
    if (key === 'go') { if (canSpend(g, 3)) spend(g, 3); nudge(g, 10); befriend(g, p, 14, '이방인인 나를 집에 불렀다', 1); stress(g, -6); return turn(g, 'ab_welcome_go', [`${p.name}네 식구들은 처음엔 말이 없었다. 술이 한 순배 돌자 아이들이 내 고향 이야기를 졸랐다. 돌아오는 길이 덜 낯설었다.`, `그 집 부엌에서 처음으로 이 고장 사람들이 어떻게 웃는지 보았다. 웃음은 비슷했다.`, `${J(p.name, '이/가')} 다른 이웃들에게 나를 소개했다. "이 사람, 괜찮은 사람이오." 그 한마디가 몇 해 몫을 했다.`]); }
    if (check(rng, g.player.stats.dex * 0.4 + g.player.stats.cha * 0.4, 30)) { nudge(g, 14); befriend(g, p, 16, '고향 음식을 맛보여 주었다', 1); stress(g, -8); sick(g, -6); return `고향 식으로 끓인 국을 들고 갔다. ${J(p.name, '은/는')} 한 숟갈 뜨더니 말없이 그릇을 비웠다. "어디서 왔다고 했지? 언젠가 가 보고 싶군." 그날 밤 오랜만에 고향 꿈 없이 잤다.`; }
    nudge(g, 6); befriend(g, p, 8, '고향 음식을 들고 왔다', 1);
    return `고향 음식은 이 고장 입맛에 너무 짰다. ${J(p.name, '은/는')} 억지로 다 먹고 물을 세 잔 마셨다. 그래도 그 마음은 받은 눈치였다.`;
  },
});

// 장면 글보다 고르기를 먼저 만들므로, 어떤 법 일인지는 한 번만 정해 둔다
function lawOf(g, s) {
  const arr = LAW[s.realm] ?? LAW.leonia;
  s.v ??= turn(g, `ab_law:${s.realm}`, arr.map((_, i) => i));
  return arr[s.v] ?? arr[0];
}
defineScene('ab_law', {
  need,
  title: () => '다른 나라의 법',
  text: (g, s) => {
    const L0 = lawOf(g, s);
    return `${L0.t}${L0.fine ? ` 벌금은 은화 ${L0.fine}닢이다.` : L0.loss ? ` 잃을 것은 은화 ${L0.loss}닢어치다.` : ''}`;
  },
  choices: (g, s) => {
    const L0 = lawOf(g, s);
    return [
      { label: L0.fine ? `그 나라 법을 따른다 (은화 ${L0.fine}닢)` : '그 나라 법을 따른다', key: 'follow' },
      { label: '고향 식으로 버틴다', key: 'defy' },
      ...(REALMS[s.realm]?.law?.bribe > -0.2 && canSpend(g, 6) ? [{ label: '조용히 은화를 찔러 준다 (은화 6닢)', key: 'bribe' }] : []),
    ];
  },
  resolve(g, rng, s, key) {
    tally(g, 'law');
    const st = stayOf(g); st.law = (st.law ?? 0) + 1;
    const L0 = lawOf(g, s);
    if (key === 'follow') {
      const cost = L0.fine ?? 0;
      if (cost && !spend(g, cost)) { nudge(g, -2); stress(g, 5); return '낼 돈이 없었다. 하루를 붙잡혀 있다가 장부에 빚으로 적히고 풀려났다.'; }
      if (L0.loss) g.player.money = Math.max(0, g.player.money - Math.min(g.player.money, L0.loss));
      nudge(g, 6);
      log(g, `${realmNm(s.realm)}의 법을 하나 배웠다.`);
      return L0.follow;
    }
    if (key === 'bribe') {
      spend(g, 6);
      const odds = clamp(0.55 + (REALMS[s.realm]?.law?.bribe ?? 0), 0.1, 0.9);
      if (rng.chance(odds)) { nudge(g, -2); return '은화가 소매 속으로 사라졌다. 아무 일도 없었다. 다만 이 고장 사람들이 나를 그런 사람으로 기억할 것이다.'; }
      reportCrime(g, 'fraud', here(g), { mult: 0.4 }); nudge(g, -6);
      return '은화를 내밀자 상대의 얼굴이 굳었다. "이 나라를 어디로 보고." 죄가 하나 더 늘었다.';
    }
    // 버틴다
    if (check(rng, g.player.stats.wil * 0.5 + g.player.stats.cha * 0.5, 40)) { nudge(g, -2); stress(g, 3); return `${L0.defy} 상대가 한참 나를 보더니 손을 내저었다. "이번만이오. 여기는 ${realmNm(s.realm)} 땅이오." 넘어갔지만 소문은 남았다.`; }
    reportCrime(g, 'assault', here(g), { mult: 0.25 }); nudge(g, -7); stress(g, 8);
    return `${L0.defy} 일이 더 커졌다. 끌려가 하룻밤을 갇혔다가 나왔다. 이 고장 사람들은 그 일을 오래 이야기했다.`;
  },
});

defineScene('ab_home', {
  title: () => '고향 생각',
  text: (g, s) => {
    const n = homeNews(g, ownRng(g, 5));
    s.kin = n.kin?.id ?? null; s.word = n.word ?? null;
    const a = A(g);
    return `${n.text} ${a.homesick >= 60 ? `${J(placeNm(a.home), '으로/로')} 돌아갈까. 그 생각이 요즘 하루에도 몇 번씩 든다.` : '고향이 멀다는 게 오늘따라 실감 났다.'}`;
  },
  choices: (g, s) => {
    const out = [];
    if (canSpend(g, 10) && s.kin) out.push({ label: '고향 식구에게 돈을 부친다 (은화 10닢)', key: 'send' });
    out.push({ label: '고향으로 돌아간다', key: 'back' });
    out.push({ label: '이 고장에서 버틴다', key: 'stay' });
    return out;
  },
  resolve(g, rng, s, key) {
    tally(g, 'home');
    const a = A(g);
    if (key === 'send') {
      const p = byId(g, s.kin);
      if (!p?.alive || !spend(g, 10)) { sick(g, -4); return '부칠 길이 끊겼다. 대신 그쪽을 향해 오래 서 있었다.'; }
      p.wealth = (p.wealth ?? 0) + 10; p.affection = clamp((p.affection ?? 0) + 6, -100, 100);
      sick(g, -14);
      remember(g, p, '먼 나라에서 돈을 부쳐 왔다', 1, { tag: 'abroad' });
      return `은화 열 닢을 싸서 ${placeNm(a.home)} 가는 상인 편에 보냈다. ${s.word ? `${J(s.word, '이/가')} 받으면 또 쓸데없는 데 돈 쓴다고 하겠지.` : ''} 그래도 마음이 가벼워졌다.`;
    }
    if (key === 'back') {
      tally(g, 'back');
      log(g, `${J(placeNm(a.home), '으로/로')} 돌아가기로 했다.`);
      queueScene(g, 'travel', { to: a.home }, { first: true });
      sick(g, -10);
      return `짐을 싸기 시작했다. ${realmNm(curRealm(g))}에서 산 세월이 짐보다 무거웠다.`;
    }
    gainStat(g, 'wil', 0.3); sick(g, -6);
    return turn(g, 'ab_home_stay', ['창문을 닫고 등잔을 켰다. 여기서 시작한 일이 있다. 아직은 아니다.', '고향 쪽 하늘을 한 번 보고, 내일 할 일을 헤아렸다.', `돌아가면 다시 ${placeNm(a.home)} 사람이 될 수 있을까. 그 물음에 답할 수 없어서 남았다.`]);
  },
});

defineScene('ab_match', {
  need,
  title: () => '혼처',
  text: (g, s) => {
    const rng = ownRng(g, 7);
    const nb = byId(g, s.nb) ?? neighborOf(g, rng);
    s.nb = nb.id;
    let p = byId(g, s.pid);
    if (!p) { const sex = me(g).sex === 'm' ? 'f' : 'm'; p = localPerson(g, rng, { sex, age: clamp(playerAge(g) + rng.int(-4, 3), 18, 45) }); s.pid = p.id; }
    const f = F(s);
    return `${J(nb.name, '이/가')} 넌지시 말을 꺼냈다. "우리 고장에 ${J(p.name, '이/가')} 있는데, ${ageYears(p)}살이고 ${p.sex === 'f' ? '손끝이 야무지오' : '성실하오'}. 이방인이라고 마다할 집안도 아니고." ${J(f.they, '과/와')} 혼인하면 이 고장에 뿌리를 내리는 것이다.`;
  },
  choices: () => [
    { label: '한번 만나 본다', key: 'meet' },
    { label: '고향 사람과 맺고 싶다', key: 'home' },
    { label: '아직 혼자가 편하다', key: 'no' },
  ],
  resolve(g, rng, s, key) {
    tally(g, 'match');
    const p = byId(g, s.pid), nb = byId(g, s.nb);
    if (key === 'meet' && p?.alive) {
      befriend(g, p, 30, '이방인과 혼처로 만났다', 1);
      p.romance = clamp((p.romance ?? 0) + 30, 0, 100);
      if (nb) befriend(g, nb, 5, null);
      nudge(g, 5);
      log(g, `${realmNm(s.realm)} 사람 ${J(p.name, '과/와')} 혼처로 만났다.`);
      return turn(g, 'ab_match_meet', [`장터 찻집에서 ${J(p.name, '과/와')} 마주 앉았다. 말이 자주 끊겼지만, 끊긴 사이가 어색하지 않았다. 또 보자고 했다.`, `${J(p.name, '은/는')} 내 고향을 물었다. 대답하다 보니 길어졌다. ${J(p.name, '은/는')} 끝까지 들었다.`]);
    }
    if (key === 'home') { if (nb) befriend(g, nb, -2, null); sick(g, 4); return `"고향 사람을 찾겠소." ${nb ? J(nb.name, '은/는') : '이웃은'} 서운한 얼굴로 고개를 끄덕였다. 그 말이 돌고 돌아, 나를 아직 남으로 여기는 사람이 늘었다.`; }
    return '고맙지만 아직은 혼자가 편하다고 했다. 이웃은 언제든 말하라며 웃었다.';
  },
});

defineScene('ab_citizen', {
  need: (g, s) => need(g, s) && !!REALMS[s.realm] && !naturalizeBlock(g, s.realm),
  title: () => '이 나라 사람이 될까',
  text: (g, s) => {
    const r = REALMS[s.realm], st = stayOf(g);
    const yrs = Math.max(1, Math.floor(monthsIn(g, st) / 12));
    return `${realmNm(s.realm)}에서 산 지 ${hae(yrs)}. ${st.friend != null ? `${J(byId(g, st.friend)?.name ?? '벗', '이/가')}` : '이웃이'} 말했다. "이제 관청에 이름을 올려도 되지 않소?" ${r.naturalize.how}${r.naturalize.fee ? ` 수수료는 은화 ${r.naturalize.fee}닢.` : ''} ${REALMS[citizen(g)]?.short ?? '고향'} 사람으로 남을지, 이 나라 사람이 될지.`;
  },
  choices: () => [
    { label: '관청에 가 본다', key: 'go' },
    { label: '아직은 고향 나라 사람으로 남는다', key: 'no' },
  ],
  resolve(g, rng, s, key) {
    tally(g, 'citizen');
    const st = stayOf(g); st.asked = mi(g);
    if (key === 'go') { queueScene(g, 'realm_office', {}, { first: true }); return '다음 날 아침 관청 앞에 줄을 섰다.'; }
    sick(g, -3);
    return `${REALMS[citizen(g)]?.short ?? '고향'} 사람으로 남기로 했다. 서류 한 장으로 사람이 바뀌지는 않는다. 다만 이 고장에 사는 동안 그 선택이 나를 따라다닐 것이다.`;
  },
});

defineScene('ab_belong', {
  need,
  title: () => '이 고장 사람',
  text: (g, s) => {
    const f = F(s), st = stayOf(g);
    const yrs = Math.max(1, Math.floor(monthsIn(g, st) / 12));
    const fr = st.friend != null ? byId(g, st.friend) : null;
    return `${hae(yrs)}째 되는 해였다. ${f.market}에서 누가 나를 두고 ${f.call} 운운하자, ${fr?.alive ? J(fr.name, '이/가') : '옆에 있던 이웃이'} 먼저 나섰다. "이 사람은 우리 고장 사람이오." 언제부터 그렇게 되었는지 모르겠다.`;
  },
  choices: () => [
    { label: '여기가 내 고장이다', key: 'here' },
    { label: '그래도 고향은 고향이다', key: 'home' },
  ],
  resolve(g, rng, s, key) {
    tally(g, 'belong');
    const st = stayOf(g); st.belong = true; nudge(g, 6);
    log(g, `${realmNm(s.realm)} 사람들이 나를 이 고장 사람으로 쳐 주었다.`);
    chron(g, `${g.player.name}, ${realmNm(s.realm)}에 뿌리를 내리다.`, 40);
    note(g, `${realmNm(s.realm)} 사람들이 나를 이 고장 사람으로 쳐 주었다.`);
    if (key === 'here') { sick(g, -30); return '그 말을 오래 곱씹었다. 고향은 태어난 곳이 아니라 나를 받아 준 곳일지도 모른다.'; }
    sick(g, -12);
    return `고마웠다. 그래도 밤이면 ${placeNm(A(g).home)}의 개울 소리가 들린다. 두 고장을 다 가진 사람도 있는 법이다.`;
  },
});

/* ---------- 화면용 (도우미스레드1) ---------- */
export function abroadInfo(g) {
  const a = A(g), realm = curRealm(g), st = a.stays[realm];
  const stranger = isStranger(g);
  const fr = st?.friend != null ? byId(g, st.friend) : null;
  return {
    stranger, realm, realmName: realmNm(realm), home: a.home, homeName: placeNm(a.home),
    months: st ? monthsIn(g, st) : 0,
    tongue: tongueLvl(g, realm), tongueName: tongueName(realm), tongueWord: tongueWordOf(g, realm),
    accept: st ? Math.round(st.accept) : null, acceptWord: st ? acceptWord(st.accept) : null,
    homesick: Math.round(a.homesick), homesickWord: homesickWord(a.homesick),
    friend: fr?.alive ? fullName(fr) : null, wed: !!st?.wed, belong: !!st?.belong,
    canNaturalize: stranger && !!REALMS[realm] && !naturalizeBlock(g, realm), block: stranger && REALMS[realm] ? naturalizeBlock(g, realm) : null,
    lived: Object.entries(a.stays).map(([r, x]) => ({ realm: r, name: realmNm(r), accept: Math.round(x.accept), belong: !!x.belong })),
    log: a.log.slice(-8).map((x) => ({ ...x })), tally: { ...a.tally },
  };
}
// 이번 달 화면 한 줄
export function abroadLine(g) {
  if (!isStranger(g)) return null;
  const i = abroadInfo(g);
  return `${i.realmName} ${i.months < 12 ? '첫해' : `${hae(Math.floor(i.months / 12) + 1)}째`}. ${i.acceptWord}. ${i.homesickWord}.`;
}
export const _test = { pickKind, stayOf, neighborOf, homeNews, FLAVOR };
