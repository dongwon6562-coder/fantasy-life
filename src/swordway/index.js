// 검과 모험가의 길 (61단계 도우미4): 어디서 태어나도 찾아갈 수 있는 검의 스승과 모험가 길드.
//  - 마을 퇴역병(sword_veteran): 마을·작은 고장마다 한 사람. 은화 1닢에 검의 기본을 가르친다. 마흔다섯쯤에서 더 가르칠 것이 없다.
//  - 도시 도장(sword_hall): 도시마다 하나. 은화 3닢. 일흔 남짓까지 끌어올린다.
//    처음 배우면 그 스승의 문하(유파 입문)가 되고, 그 스승이 mastersHere에 들어가 도장 수련·승급 대련(퇴역병은 숙련, 도장은 상급까지)을 쓸 수 있다.
//  - 혼자 형 수련(sword_drill): 기본을 익힌 뒤에는 혼자서도 조금씩 는다.
//  - 떠돌이 검객(sw_wander): 몇 해에 한 번 고장을 지나간다. 돈을 내고 배우기·대련·구경.
//  - 길드 연락소(guild_post·guild_errand·guild_review): 지부가 없는 고장에도 주점 한구석에 연락소가 있다. 등록하고, 등급에 맞는 작은 의뢰를 받고, 공적이 차면 등급 심사를 받는다.
//    첫 의뢰는 장면(gd_first)으로.
// 상태 g.swordway { t:{place:{name,skill,age}}, gd:{reviewAt, errands, first}, n:{} }. 화면 연결점 swordwayInfo(g). 주사위는 ownRng.
import { firstQuest } from '../firsts.js';
import { J } from '../narrative/text.js';
import { ACTIONS } from '../actions.js';
import { HOOKS } from '../hooks.js';
import { playerAge, gainSkill, gainStat } from '../game.js';
import { L, defineScene, queueScene, sceneQueued, traveling, stress, spend, tired, note, chron, lacks } from '../adventure/core.js';
import { isJailed } from '../crime.js';
import { makeRng } from '../rng.js';
import { PLACES, travelMonths, leaveJob } from '../places.js';
import { FACTIONS, fac, guildRank } from '../factions.js';
import { playerPower } from '../adventure/combat.js';
import { MASTER_EXTRA, SCHOOLS, swordState, rankOf, schoolFits, schoolName } from '../duel/schools.js';
import { queueDuel } from '../duel/registry.js';
import { realmOf } from '../realms/index.js';
import { seen, mark, rested, turn } from '../fresh/index.js';

const mi = (g) => g.date.year * 12 + g.date.month;
const ownRng = (g, salt = 0) => makeRng({ s: ((g.rngState?.s ?? 61) ^ Math.imul(mi(g) * 67 + salt + 31, 2654435761)) | 0 });
const hash = (str) => { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h | 0; };
export function swordwayState(g) {
  g.swordway ??= {};
  const s = g.swordway;
  s.t ??= {};
  s.gd ??= { reviewAt: -99, errands: 0, first: false };
  s.n ??= { vet: 0, hall: 0, drill: 0, wander: 0, errand: 0, review: 0 };
  return s;
}
const W = swordwayState;
const here = (g) => L(g).place ?? 'ern';
const pname = (pl) => PLACES[pl]?.name ?? '이 고장';
const free = (g) => !g.over && !!g.player && !traveling(g) && !isJailed(g) && !g.bondage?.slave && !g.army?.campaign && !g.army?.captive;
const sword = (g) => g.player.skills.sword ?? 0;

/* ---------- 스승: 마을 퇴역병·도시 도장 ---------- */
const CITY = /도시|성읍|왕도|제도|성도|소도시/;
export const isCity = (pl) => CITY.test(PLACES[pl]?.kind ?? PLACES[pl]?.t ?? '');
// 그 나라에서 흔한 검: 받아 주지 않으면 유수류로
const REALM_SCHOOL = { valhart: 'ganggeom', march: 'ganggeom', free: 'hwanyeong', sea: 'mulgyeol', elf: 'ipsae', dwarf: 'moru', beast: 'balto' };
const VET_NAMES = ['늙은 하겐', '외눈 브람', '절름발이 오스발트', '마르그레트 할멈', '퇴역 십인장 루돌프', '흰수염 콘라트'];
const HALL_NAMES = ['사범 디트마어', '사범 이졸데', '사범 베른하르트', '사범 레나', '사범 쿠노', '사범 아가테'];
// 이름 앞에 붙는 말: '도장 사범 사범 레나', '퇴역병 퇴역 십인장 루돌프'처럼 겹치지 않게
const callWho = (t) => (t.kind === 'hall' ? t.who.replace(/ 사범$/, '') : /^퇴역/.test(t.name) ? '마을에 사는' : t.who);
function teacher(g, pl = here(g)) {
  if (!PLACES[pl] || PLACES[pl].hidden) return null;
  const S = W(g);
  if (!S.t[pl]) {
    const city = isCity(pl);
    const r = makeRng({ s: hash(`sw:${pl}`) });
    const rs = REALM_SCHOOL[realmOf(pl)];
    const school = rs && schoolFits(g, rs) ? rs : 'yusu';
    S.t[pl] = city
      ? { kind: 'hall', name: r.pick(HALL_NAMES), skill: 64 + r.int(0, 12), school, who: `${pname(pl)} 도장 사범` }
      : { kind: 'vet', name: r.pick(VET_NAMES), skill: 44 + r.int(0, 8), school, who: '마을 퇴역병' };
  }
  const t = S.t[pl];
  if (!schoolFits(g, t.school)) t.school = 'yusu';
  return t;
}
const CAP = { vet: 42, hall: 78 };
const MAX_RANK = { vet: 1, hall: 2 };
MASTER_EXTRA.push((g, pl) => {
  const t = teacher(g, pl);
  if (!t || W(g).n[t.kind] <= 0) return null; // 한 번이라도 배운 뒤에야 그 사람이 내 스승 목록에 든다
  return { school: t.school, id: null, name: t.name, skill: t.skill, who: callWho(t), maxRank: MAX_RANK[t.kind], cap: CAP[t.kind], way: t.kind };
});

const VET_LINES = [
  (t) => `${t.name}의 마당에서 목검을 쥐었다. "칼은 팔로 휘두르는 게 아니다. 발로 휘두른다." 하루 종일 발만 옮겼다.`,
  (t) => `${J(t.name, '은/는')} 전쟁터 이야기를 하나 하고는 막기 하나를 백 번 시켰다. 이야기는 매번 조금씩 달랐다.`,
  (t) => `헛간 기둥에 짚단을 묶어 놓고 베었다. ${J(t.name, '이/가')} 담뱃대를 물고 지켜보다가 한 번씩 지팡이로 내 팔꿈치를 쳤다.`,
  (t) => `"살아남는 게 검술이다." ${J(t.name, '은/는')} 이기는 법보다 물러서는 법을 먼저 가르쳤다.`,
  (t) => `비 오는 날이라 처마 밑에서 칼 쥐는 법만 고쳤다. ${t.name}의 손은 굳은살뿐이었다.`,
];
const VET_CAPPED = [
  (t) => `${J(t.name, '은/는')} 내 칼을 한참 보더니 말했다. "내가 가르칠 건 거의 다 가르쳤다. 더 배우려면 도시로 가라."`,
  (t) => `오늘은 ${J(t.name, '이/가')} 내 칼에 몇 번 밀렸다. 노인은 웃었지만 오래 숨을 골랐다.`,
];
const HALL_LINES = [
  (t) => `${pname(t.pl)} 도장 마루에서 문하생 열두 명과 같은 형을 했다. ${J(t.name, '이/가')} 줄 사이를 걸으며 칼끝 높이를 하나하나 고쳤다.`,
  (t) => `도장에서 선배와 목검을 맞댔다. 세 번 지고 한 번 버텼다. ${J(t.name, '은/는')} 버틴 한 번만 기억하라고 했다.`,
  (t) => `오늘은 진검으로 짚단 베기를 했다. 처음으로 단번에 베어졌다. 문하생 몇이 고개를 돌려 보았다.`,
  (t) => `${J(t.name, '이/가')} 다른 유파의 수를 흉내 내며 받아 보라고 했다. "남의 검을 알아야 내 검이 산다."`,
  (t) => `도장 바닥을 닦는 것으로 시작해 형 스무 번으로 끝났다. 손바닥 물집이 터졌다.`,
];
const HALL_CAPPED = [
  (t) => `${J(t.name, '은/는')} 대련 뒤 목검을 내려놓았다. "이 도장에선 더 줄 것이 많지 않다. 유파 본산을 찾아가 봐라."`,
];
const DRILL_LINES = [
  '새벽에 혼자 마당에서 형을 처음부터 끝까지 했다. 숨이 고르게 될 때까지 다시 했다.',
  '나무에 매단 줄을 칼끝으로 맞히는 연습을 했다. 열에 셋.',
  '그림자를 상대로 대련했다. 그림자는 늘 한 박자 빨랐다.',
  '물 채운 항아리를 들고 자세를 버텼다. 팔이 떨려도 칼끝은 떨리지 않게.',
  '스승에게 배운 형 하나를 천천히, 아주 천천히 다시 해 보았다. 빠를 때는 몰랐던 빈틈이 보였다.',
];
function enroll(g, t) {
  if (rankOf(g) >= 0) return '';
  const s = swordState(g);
  s.school = t.school; s.rank = 0; s.master = null; s.house = false; s.masterName = t.name;
  chron(g, `${g.player.name}, ${callWho(t)} ${t.name}에게서 ${SCHOOLS[t.school].name}의 기본을 배우기 시작하다.`);
  return ` 그날부터 ${t.name}의 문하, ${J(SCHOOLS[t.school].name, '을/를')} 배우는 사람이다. ${SCHOOLS[t.school].motto}`;
}
function lesson(g, rng, kind) {
  const t = teacher(g);
  if (!t || t.kind !== kind) return '찾아간 곳에 스승이 없었다.';
  const cost = kind === 'hall' ? 3 : 1;
  if (!spend(g, cost)) { stress(g, 4); return kind === 'hall' ? `도장 문 앞에서 한 달 수련비 은화 ${cost}닢을 세다 말았다. 모자랐다.` : `${J(t.name, '은/는')} 빈손을 보더니 혀를 찼다. "술 한 병 값은 가져와야지."`; }
  tired(g, 16); stress(g, 3);
  const S = W(g);
  const first = S.n[kind] === 0;
  S.n[kind]++;
  const capped = sword(g) >= CAP[kind];
  const base = (kind === 'hall' ? 2.3 : 1.6) * (capped ? 0.25 : 1);
  const sc = SCHOOLS[t.school];
  const k = gainSkill(g, 'sword', base, sc?.stat ?? 'agi');
  const st = gainStat(g, sc?.stat ?? 'agi', 0.4);
  const ctx = { ...t, pl: here(g) };
  const line = capped ? turn(g, `sw:${kind}:capped`, kind === 'hall' ? HALL_CAPPED : VET_CAPPED)(ctx) : turn(g, `sw:${kind}`, kind === 'hall' ? HALL_LINES : VET_LINES)(ctx);
  const head = first ? (kind === 'hall' ? `${pname(here(g))} 도장 문을 처음 두드렸다. ${J(t.name, '이라는/라는')} 사범이 내 손바닥을 보고 들어오라고 했다. ` : `${pname(here(g))}에는 칼을 쓸 줄 아는 노인이 하나 있다. 젊어서 국경 전쟁에 나갔던 ${t.name}. 술 한 병을 들고 찾아갔다. `) : '';
  return `${head}${line}${first ? enroll(g, t) : ''} (검술 +${k.toFixed(1)}${st > 0.04 ? `, 몸 +${st.toFixed(1)}` : ''})`;
}
ACTIONS.push(
  {
    id: 'sword_veteran', name: '마을 퇴역병에게 검 배우기', icon: 'sword',
    desc: '전쟁에 나갔던 노인에게 검의 기본을 배운다. 은화 1닢. 기본 너머는 가르치지 못한다.',
    available: (g) => playerAge(g) >= 12 && free(g) && teacher(g)?.kind === 'vet',
    block: (g) => lacks(g, 1, '술 한 병 값'),
    run: (g, rng) => lesson(g, rng, 'vet'),
  },
  {
    id: 'sword_hall', name: '도시 도장 다니기', icon: 'sword',
    desc: '도시 도장에서 문하생들과 함께 배운다. 한 달 은화 3닢. 퇴역병보다 훨씬 높이 끌어올린다.',
    available: (g) => playerAge(g) >= 12 && free(g) && teacher(g)?.kind === 'hall',
    block: (g) => lacks(g, 3, '한 달 수련비'),
    run: (g, rng) => lesson(g, rng, 'hall'),
  },
  {
    id: 'sword_drill', name: '혼자 형 수련', icon: 'sword',
    desc: '배운 형을 혼자 되풀이한다. 스승 밑보다 느리지만 돈이 들지 않는다.',
    available: (g) => playerAge(g) >= 15 && free(g) && sword(g) >= 15,
    run(g, rng) {
      tired(g, 12);
      W(g).n.drill++;
      const k = gainSkill(g, 'sword', 0.8, 'wil');
      const w = gainStat(g, 'wil', 0.2);
      return `${turn(g, 'sw:drill', DRILL_LINES)} (검술 +${k.toFixed(1)}${w > 0.04 ? `, 의지 +${w.toFixed(1)}` : ''})`;
    },
  },
);

// 퇴역병에게 더 배울 것이 없으면 같은 나라 가까운 도시 도장을 찾아 떠난다
function hallCity(g) {
  const pl = here(g), realm = realmOf(pl);
  const cs = Object.keys(PLACES).filter((p) => p !== pl && !PLACES[p].hidden && isCity(p) && realmOf(p) === realm);
  if (!cs.length) return null;
  return cs.sort((a, b) => travelMonths(pl, a) - travelMonths(pl, b))[0];
}
ACTIONS.push({
  id: 'sword_hall_travel', name: '검을 더 배우러 도시로 떠나기', icon: 'sword',
  desc: '마을 퇴역병에게 배울 것은 다 배웠다. 같은 나라 가까운 도시의 도장을 찾아 떠난다. 하던 일은 그만둔다.',
  available: (g) => { const a = playerAge(g); return a >= 15 && a <= 40 && free(g) && teacher(g)?.kind === 'vet' && sword(g) >= CAP.vet - 2 && !!hallCity(g); },
  run(g) {
    const to = hallCity(g), t = teacher(g), life = L(g);
    if (!to) return '찾아갈 만한 도시가 떠오르지 않았다.';
    const m = Math.max(1, travelMonths(here(g), to));
    if (life.job) leaveJob(g, `검을 배우러 ${J(PLACES[to].name, '으로/로')} 떠나며 일을 그만두었다.`);
    life.travel = { to, left: m, from: here(g) };
    note(g, `검을 더 배우려 ${J(PLACES[to].name, '으로/로')} 떠났다.`);
    return `${J(t.name, '이/가')} 떠나는 날 아침 낡은 칼 한 자루를 내밀었다. "${PLACES[to].name} 도장에 가거든 내 이름은 대지 마라. 거기 사범한테 빚이 있다." 짐을 지고 ${J(PLACES[to].name, '으로/로')} 향했다. ${m}달 길이다.`;
  },
});

/* ---------- 떠돌이 검객 ---------- */
const WANDERERS = [
  { name: '회색 망토의 검객', from: '북쪽 국경', look: '칼집이 낡았는데 칼자루만 반들반들하다.' },
  { name: '외팔 여검객', from: '남쪽 바다', look: '남은 한 팔로 칼을 등에 메고 다닌다.' },
  { name: '말 없는 동방 검객', from: '먼 동쪽', look: '칼이 가늘고 휘었다. 말을 거의 하지 않는다.' },
  { name: '늙은 결투꾼', from: '자유도시', look: '얼굴에 흉터가 일곱 개다. 하나하나에 이야기가 있다고 했다.' },
];
defineScene('sw_wander', {
  title: () => '떠돌이 검객',
  need: (g) => free(g),
  text: (g, s) => {
    const w = WANDERERS[s.v % WANDERERS.length];
    return `${pname(here(g))} 주막에 ${w.from}에서 왔다는 ${J(w.name, '이/가')} 묵고 있다. ${w.look} 내가 칼을 쓴다는 말을 들었는지 술잔 너머로 나를 보았다. "며칠 머물 거다. 배우고 싶으면 값을 치러라."`;
  },
  choices: (g) => [
    { label: '은화 8닢을 내고 며칠 배운다', key: 'learn' },
    { label: '목검 대련을 청한다', key: 'spar' },
    { label: '멀찍이서 칼 쓰는 것만 구경한다', key: 'watch' },
  ],
  resolve(g, rng, s, key) {
    const w = WANDERERS[s.v % WANDERERS.length];
    W(g).n.wander++;
    if (key === 'learn') {
      if (!spend(g, 8)) { stress(g, 3); return `주머니에 은화 8닢이 없었다. ${J(w.name, '은/는')} 어깨를 으쓱하고 다른 술잔을 들었다.`; }
      const k = gainSkill(g, 'sword', 6, 'agi');
      tired(g, 20);
      return `사흘 동안 ${w.name}의 그림자처럼 따라다녔다. 칼보다 눈을 먼저 쓰라고 했다. 상대 어깨가 움직이기 전에 발이 먼저 움직인다는 것을 처음 알았다. 떠나는 날 아침 ${J(w.name, '은/는')} 뒤도 돌아보지 않았다. (검술 +${k.toFixed(1)})`;
    }
    if (key === 'spar') {
      if (g.duelQueued) return `오늘은 이미 잡힌 대련이 있었다. ${J(w.name, '은/는')} 다음에 보자고 했다. 다음은 오지 않을 것이다.`;
      queueDuel(g, { kind: 'spar', title: '떠돌이 검객과의 대련', intro: `${J(w.name, '이/가')} 주막 마당에 목검 두 자루를 던졌다. "한 판."`, foe: { name: w.name, skill: Math.min(92, Math.round(sword(g) + 18)), style: ['swift', 'tricky', 'steady', 'bold'][s.v % 4] }, ctx: { id: null } });
      const k = gainSkill(g, 'sword', 2.5, 'agi');
      return `${w.name}에게 대련을 청했다. 칼을 맞대기도 전에 무언가 배운 것 같았다. (검술 +${k.toFixed(1)})`;
    }
    const k = gainSkill(g, 'sword', 1.5, 'sen');
    return `아침마다 주막 뒤에서 ${J(w.name, '이/가')} 칼을 휘두르는 것을 멀찍이서 보았다. 같은 동작인데 매번 조금씩 달랐다. 그 다름을 따라 해 보았다. (검술 +${k.toFixed(1)})`;
  },
});

/* ---------- 모험가 길드 연락소 ---------- */
const POST_WORD = (g) => (isCity(here(g)) ? '길드 출장소' : '주막 한구석의 길드 연락소');
const ERRANDS = [
  { ok: ['잃어버린 염소 두 마리를 산에서 찾아 끌고 왔다. 의뢰인 할멈이 삶은 달걀을 쥐여 주었다.', '약초꾼을 숲 가장자리까지 데려다주고 데려왔다. 별일은 없었다.', '곳간의 들쥐를 소탕했다. 쥐는 많았고 고양이는 게을렀다.'], no: ['염소를 쫓다 비탈에서 굴렀다. 염소는 혼자 집에 와 있었다.'] },
  { ok: ['마을 양 우리를 노리던 늑대를 쫓아냈다. 횃불을 들고 밤을 새웠다.', '짐마차를 이웃 고장까지 호위했다. 길목의 수상한 사내들은 나를 보고 숲으로 들어갔다.', '고블린 셋이 뒤지던 헛간을 비웠다. 생각보다 빨랐고 생각보다 시끄러웠다.'], no: ['늑대가 생각보다 많았다. 우리 하나를 잃고 팔을 물렸다.'] },
  { ok: ['도적 떼가 숨은 골짜기를 정탐하고 길을 그려 왔다. 영주 병사들이 그 지도로 소굴을 쳤다.', '버려진 광산에 자리 잡은 고블린 굴을 쓸어 냈다. 굴 안쪽에 녹슨 칼이 쌓여 있었다.', '실종된 나무꾼을 사흘 만에 찾아 업고 왔다. 다리가 부러졌지만 살아 있었다.'], no: ['골짜기에서 도적에게 들켰다. 간신히 빠져나왔지만 정탐은 실패였다.'] },
  { ok: ['밤마다 묘지를 파헤치던 구울을 쓰러뜨렸다. 마을 사제가 묘지를 다시 축성했다.', '마석 광맥 근처를 어슬렁대던 붉은 눈 곰을 쫓아냈다. 발톱 자국이 방패에 남았다.', '산적 두목을 잡아 영주 앞에 끌고 갔다. 현상금 일부가 내 몫이었다.'], no: ['구울의 손톱이 갑옷 틈을 찢었다. 의뢰는 다음 사람에게 넘어갔다.'] },
  { ok: ['오크 척후대를 국경 숲에서 막았다. 마을 사람들이 나를 이름으로 부르기 시작했다.', '마신교도의 집회 장소를 찾아 기사단에 알렸다. 그날 밤 아이 둘이 집에 돌아왔다.'], no: ['오크 척후대가 매복해 있었다. 동료 하나를 업고 돌아왔다.'] },
  { ok: ['협곡의 와이번 둥지를 불태웠다. 상단 사람들이 술값을 대신 냈다.', '고대 유적에 들어간 파티를 구해 나왔다. 그 파티의 대장이 내게 고개를 숙였다.'], no: ['와이번의 꼬리에 맞아 쓰러졌다. 깨어 보니 연락소 침대였다.'] },
  { ok: ['연락소 사람들이 아무도 맡지 못하던 의뢰를 혼자 끝냈다. 이야기가 주막마다 돌았다.'], no: ['이번 의뢰는 무리였다. 살아 돌아온 것만으로 다행이었다.'] },
];
const NEED = [8, 16, 26, 38, 52, 68, 85];
const MERIT = [3, 4, 6, 9, 13, 18, 25];
const PAY = [2, 4, 7, 12, 20, 35, 60];
const member = (g) => !!fac(g, 'guild')?.member;
ACTIONS.push(
  {
    id: 'guild_post', name: '길드 연락소에 등록하기', icon: 'shield',
    desc: '지부가 없는 고장에도 모험가 길드 연락소가 있다. 은화 2닢을 내고 F급 패를 받는다.',
    available: (g) => playerAge(g) >= 15 && free(g) && !member(g) && !FACTIONS.guild.seats[here(g)],
    block: (g) => lacks(g, 2, '등록비'),
    run(g) {
      if (!spend(g, 2)) return '등록비 은화 2닢이 없었다. 연락관이 장부를 덮었다.';
      const prev = fac(g, 'guild');
      L(g).fac.guild = { member: true, rank: prev?.rank ?? 0, merit: prev?.merit ?? 0 };
      chron(g, `${g.player.name}, ${pname(here(g))}의 길드 연락소에서 모험가 길드에 이름을 올리다.`);
      return `${POST_WORD(g)}에서 연락관이 구리 패에 내 이름을 새겨 주었다. "지부까지 가지 않아도 작은 의뢰는 여기서 받을 수 있소. 공적이 쌓이면 등급 심사도 여기서 하오." ${prev?.rank ? `예전 ${FACTIONS.guild.ranks[prev.rank]}급 기록이 장부에 남아 있었다.` : 'F급 모험가가 되었다.'}`;
    },
  },
  {
    id: 'guild_errand', name: '연락소 의뢰 받기', icon: 'shield',
    desc: '등급에 맞는 작은 의뢰(짐승 쫓기·호위·정탐·토벌)를 받는다. 돈과 길드 공적이 된다. 실력이 모자라면 다친다.',
    available: (g) => playerAge(g) >= 15 && free(g) && member(g) && !sceneQueued(g, 'gd_first'),
    run(g, rng) {
      const S = W(g), f = fac(g, 'guild');
      tired(g, 18); stress(g, 3);
      S.n.errand++;
      if (!S.gd.first) { S.gd.first = true; firstQuest(g, '밭을 뒤집는 멧돼지'); queueScene(g, 'gd_first', {}); return '연락소 게시판에서 첫 의뢰서를 떼어 왔다.'; }
      const r = Math.min(6, f.rank);
      const pow = playerPower(g);
      const ok = pow + rng.int(0, 20) >= NEED[r] + 6;
      const E = ERRANDS[r];
      if (!ok) {
        f.merit += 1;
        let hurt = '';
        if (rng.chance(0.3)) { g.player.injuries.push({ name: rng.pick(['의뢰에서 다친 어깨', '긁히고 찢긴 팔', '접질린 발목']), months: 2 }); hurt = ' 몸을 다쳤다.'; }
        return `${turn(g, `gd:no:${r}`, E.no)}${hurt} (길드 공적 +1)`;
      }
      const pay = PAY[r] + rng.int(0, Math.ceil(PAY[r] / 3));
      f.merit += MERIT[r]; g.player.money += pay;
      gainSkill(g, 'sword', 1.1, 'agi'); gainStat(g, 'agi', 0.3); gainStat(g, 'str', 0.2);
      if (r >= 2) L(g).renown = (L(g).renown ?? 0) + 1;
      const next = FACTIONS.guild.merit[f.rank + 1];
      const hint = next != null && f.merit >= next && f.merit - MERIT[r] < next ? ` 연락관이 장부를 보더니 ${FACTIONS.guild.ranks[f.rank + 1]}급 심사를 받아 보라고 했다.` : '';
      return `${turn(g, `gd:ok:${r}`, E.ok)} 은화 ${pay}닢을 받았다. (길드 공적 +${MERIT[r]})${hint}`;
    },
  },
  {
    id: 'guild_review', name: '길드 등급 심사 받기', icon: 'shield',
    desc: '공적이 차면 다음 등급 심사를 받는다. 심사관과 대련해 실력도 본다.',
    available: (g) => {
      if (playerAge(g) < 15 || !free(g) || !member(g)) return false;
      const f = fac(g, 'guild'), F = FACTIONS.guild, n = f.rank + 1;
      return n < F.ranks.length && f.merit >= F.merit[n] && mi(g) - W(g).gd.reviewAt >= 4;
    },
    run(g) {
      const f = fac(g, 'guild'), F = FACTIONS.guild, n = f.rank + 1, S = W(g);
      S.gd.reviewAt = mi(g); S.n.review++;
      tired(g, 10);
      const pow = playerPower(g);
      if (pow < F.power[n]) { stress(g, 5); return `심사관과의 대련에서 밀렸다. "공적은 충분한데, 칼이 따라오지 못하는군." ${F.ranks[n]}급은 넉 달 뒤에 다시 보자고 했다.`; }
      f.rank = n;
      L(g).renown = (L(g).renown ?? 0) + n;
      note(g, `모험가 길드 ${F.ranks[n]}급이 되었다.`);
      if (n >= 3) chron(g, `${g.player.name}, 모험가 길드 ${F.ranks[n]}급에 오르다.`);
      const metal = ['구리', '철', '청동', '은', '금', '백금', '흑요석'][n];
      return `심사관의 목검을 세 번 받아 냈다. 길드 패가 ${J(metal, '으로/로')} 바뀌었다. ${F.ranks[n]}급 모험가. ${n >= 4 ? '연락소 주막이 잠시 조용해졌다. 다들 내 이름을 알고 있었다.' : n >= 2 ? '받을 수 있는 의뢰가 늘었다. 주막 사람들이 내 잔에 먼저 술을 따랐다.' : '받을 수 있는 의뢰가 늘었다.'}`;
    },
  },
);
ACTIONS.push({
  id: 'guild_drill', name: '길드 훈련장에서 몸 만들기', icon: 'shield',
  desc: '길드 패가 있으면 연락소 뒷마당 훈련장을 쓸 수 있다. 선배 모험가들과 칼과 몸을 단련한다.',
  available: (g) => playerAge(g) >= 15 && free(g) && member(g),
  run(g, rng) {
    tired(g, 16); stress(g, -1);
    const k = gainSkill(g, 'sword', 1.7, 'agi'), a = gainStat(g, 'agi', 0.6), s = gainStat(g, 'str', 0.5);
    return `${turn(g, 'gd:drill', DRILL_GD)} (검술 +${k.toFixed(1)}${a > 0.04 ? `, 민첩 +${a.toFixed(1)}` : ''}${s > 0.04 ? `, 힘 +${s.toFixed(1)}` : ''})`;
  },
});
const DRILL_GD = [
  '훈련장 허수아비를 상대로 방패와 칼을 번갈아 썼다. 옆에서 C급 선배가 방패 드는 각도를 고쳐 주었다.',
  '모래 자루를 지고 연락소 언덕을 다섯 번 올랐다. 의뢰에서 도망칠 때 필요한 다리라고 했다.',
  '선배 모험가 둘과 셋이서 합을 맞췄다. 혼자 싸울 때와는 칼 쓰는 법이 달랐다.',
  '활 쏘는 법을 조금 배웠다. 칼이 닿지 않는 놈도 있다고 했다.',
];
defineScene('gd_first', {
  title: () => '첫 의뢰',
  need: (g) => free(g) && member(g),
  text: (g) => `첫 의뢰서는 짧았다. "${pname(here(g))} 북쪽 밭에 멧돼지. 밤마다 고구마밭을 뒤집음. 은화 3닢." 연락관이 덧붙였다. "첫 의뢰에서 죽는 사람이 제일 많소. 멧돼지라고 얕보다가."`,
  choices: () => [
    { label: '밤에 밭고랑에 숨어 기다린다', key: 'wait' },
    { label: '덫을 놓고 몰아간다', key: 'trap' },
    { label: '밭 주인에게 길을 묻고 낮에 흔적부터 쫓는다', key: 'track' },
  ],
  resolve(g, rng, s, key) {
    const f = fac(g, 'guild');
    if (f) f.merit += 4;
    g.player.money += 3;
    const t = {
      wait: '자정이 지나 흙 파는 소리가 났다. 일어서자마자 멧돼지가 달려들었다. 창 자루가 부러졌지만 놈은 쓰러졌다. 밭 주인이 새벽에 나와 보고는 웃음을 터뜨렸다. 진흙투성이였다.',
      trap: '덫 셋을 놓고 횃불로 몰았다. 둘은 헛걸렸고 하나가 물었다. 놈이 덫을 끌고 달아나는 것을 밤새 쫓았다.',
      track: '발자국은 개울을 건너 덤불로 이어졌다. 낮잠 자던 멧돼지를 먼저 찾았다. 싸움은 짧았다. 밭 주인이 흔적 보는 눈이 좋다고 했다.',
    }[key] ?? '멧돼지는 잡았다.';
    gainSkill(g, 'sword', 0.8, 'agi');
    return `${t} 연락소에 돌아가 귀를 내밀자 연락관이 장부에 첫 줄을 적었다. 은화 3닢을 받았다. (길드 공적 +4)`;
  },
});

/* ---------- 달마다 ---------- */
HOOKS.afterMonth.push((g) => {
  if (!g?.player || g.over || !free(g) || playerAge(g) < 15 || playerAge(g) > 55) return;
  if (sword(g) < 10 || L(g).queue.length >= 2 || sceneQueued(g, 'sw_wander') || !rested(g, 'sw:wander', 30)) return;
  const r = ownRng(g, 5);
  if (!r.chance(0.12)) return;
  const v = seen(g, 'sw:wander');
  mark(g, 'sw:wander');
  queueScene(g, 'sw_wander', { v });
});
HOOKS.heir.push((g) => { if (g.swordway) { g.swordway.n = { vet: 0, hall: 0, drill: 0, wander: 0, errand: 0, review: 0 }; g.swordway.gd = { reviewAt: -99, errands: 0, first: false }; } });

/* ---------- 화면 ---------- */
export function swordwayInfo(g) {
  const t = teacher(g);
  const f = fac(g, 'guild'), F = FACTIONS.guild;
  const n = f?.member ? f.rank + 1 : null;
  return {
    teacher: t ? { kind: t.kind, name: t.name, who: t.who, school: SCHOOLS[t.school]?.name, cap: CAP[t.kind], capped: sword(g) >= CAP[t.kind] } : null,
    school: rankOf(g) >= 0 ? schoolName(g) : null,
    guild: f?.member ? { rank: guildRank(g), merit: f.merit, next: n < F.ranks.length ? { rank: F.ranks[n], merit: F.merit[n], power: F.power[n] } : null, post: !F.seats[here(g)] } : null,
    tally: { ...W(g).n },
  };
}
