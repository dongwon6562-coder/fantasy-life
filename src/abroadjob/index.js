// 그 나라 일자리 (60단계 도우미4): 다른 나라에 옮겨 가 사는 사람이 일을 얻고 이어 가게.
//  - 나라마다 고유한 일 두셋: 엘프 숲지기 일손·활 공방, 드워프 갱목 받침꾼·광석 고르기, 성도 수도원 일꾼·순례길 안내·경전 필사,
//    발하르트 군납 공방·역참·변경 경비, 자유도시 길드 심부름꾼·경매장 서기, 항구 그물 깁기·부두 하역, 수인 부족 사냥 몰이꾼·무두질, 세레니아 시약 빻기.
//    한 자리는 누구나 견습부터 들어갈 수 있고, 다른 자리는 그 나라 말(인사말 이상)이나 소개장이 있어야 한다.
//  - 이방인이 일을 얻는 길(fw_offer): 일 없이 다른 나라에 살면 몇 달마다 그 고장 사람이 자리를 일러 준다.
//    견습부터 들어가기, 소개장 부탁하기(돈이 들거나 그 사람 체면을 빌림), 말부터 익히며 허드렛일 하기, 사양하기.
//  - 일하는 동안: 말이 서툴면 품삯을 조금 덜 받고, 일하면서 그 나라 말이 는다(envoy 말 수준과 이음). 가끔 그 일터에서만 있는 일(fw_shift).
// 상태 g.ajob { letter:{realm:true}, shift:{} }. 화면 연결점 abroadJobInfo(g). 쉼·돌려 쓰기는 59단계 fresh를 쓴다.
// 주사위는 ownRng만 쓴다(세상의 큰 주사위 순서를 흔들지 않게).
import { J } from '../narrative/text.js';
import { HOOKS } from '../hooks.js';
import { playerAge } from '../game.js';
import { L, defineScene, queueScene, sceneQueued, traveling, stress, spend, canSpend } from '../adventure/core.js';
import { isJailed } from '../crime.js';
import { makeRng } from '../rng.js';
import { PLACES } from '../places.js';
import { WORK, registerJob, takeJob, doWork } from '../jobs.js';
import { realmOf, realmPlaces, isForeigner, realmPersonName } from '../realms/index.js';
import { envoyState, tongueLvl } from '../envoy/index.js';
import { seen, mark, rested, turn } from '../fresh/index.js';

const mi = (g) => g.date.year * 12 + g.date.month;
const ownRng = (g, salt = 0) => makeRng({ s: ((g.rngState?.s ?? 60) ^ Math.imul(mi(g) * 61 + salt + 23, 2654435761)) | 0 });
export function abroadJobState(g) {
  g.ajob ??= {};
  const a = g.ajob;
  a.letter ??= {};
  a.n ??= { offer: 0, took: 0, letters: 0, shifts: 0 };
  return a;
}
const A = abroadJobState;
const here = (g) => L(g).place ?? 'ern';
const free = (g) => !g.over && !!g.player && !L(g).heirPending && playerAge(g) >= 16 && !traveling(g) && !isJailed(g) && !g.bondage?.slave && !g.army?.campaign && !g.army?.captive;
const pname = (pl) => PLACES[pl]?.name ?? '먼 고장';

/* ---------- 말 ---------- */
const TONGUE = { valhart: 'imperial', elf: 'elvish', dwarf: 'dwarvish', beast: 'tribal' };
const TONGUE_NAME = { imperial: '제국어', elvish: '엘프 말', dwarvish: '드워프 말', tribal: '부족 말' };
const ownTongue = (realm) => !TONGUE[realm];
const tongue = (g, realm) => (ownTongue(realm) ? 100 : tongueLvl(g, realm));
function learn(g, realm, n) {
  const t = TONGUE[realm];
  if (!t || tongueLvl(g, realm) >= 100) return 0;
  const v = envoyState(g).tongues;
  const before = v[t] ?? 0;
  v[t] = Math.min(100, before + n);
  return v[t] - before;
}
const hasLetter = (g, realm) => !!A(g).letter[realm];

/* ---------- 나라마다 일 ---------- */
// open: 누구나 견습부터. gated: 그 나라 말 인사말(10) 이상이나 소개장, 또는 alt 조건.
const SETS = {
  elf: {
    who: '숲지기', title: '숲의 일손',
    jobs: [
      { id: 'elf_forester', open: true, name: '숲지기 일손', stat: 'sen', stat2: 'agi', wage: [2, 3, 5, 8], npcJob: 'hunter', ranks: ['나무 나르는 손', '숲지기 일손', '숲지기', '오래된 숲의 벗'],
        lines: ['쓰러진 나무만 골라 끌어냈다. 산 나무에 도끼를 대는 건 이 숲에서 죄다.', '엘프 숲지기가 이끼 낀 바위에 손을 대고 한참 서 있었다. 나도 따라 섰다. 무엇을 듣는지는 끝내 몰랐다.', '샘가에 쌓인 낙엽을 걷었다. 물은 다시 소리를 냈다.', '밤새 숲 가장자리 화톳불을 지켰다. 불씨 하나가 숲 하나를 삼킨다고 했다.'] },
      { id: 'elf_bowyer', name: '활 공방 견습', stat: 'agi', stat2: 'sen', wage: [2, 4, 7, 11], npcJob: 'craftsman', ranks: ['시위 꼬는 손', '활 공방 견습', '활장이', '은잎 활장이'],
        lines: ['주목 가지를 석 달째 말리는 중이다. 엘프 장인은 아직 이르다고만 했다.', '시위를 꼬다 손바닥이 갈라졌다. 장인은 말없이 연고를 내밀었다.', '내가 깎은 활대가 처음으로 휘지 않고 버텼다. 장인이 한 번 당겨 보고는 내려놓았다. 그게 칭찬이라는 걸 나중에 알았다.'] },
    ],
  },
  dwarf: {
    who: '갱도 반장', title: '갱도의 일손',
    jobs: [
      { id: 'shaft_shorer', open: true, name: '갱목 받침꾼', stat: 'str', stat2: 'wil', wage: [2, 4, 6, 9], npcJob: 'miner', ranks: ['갱목 나르는 손', '갱목 받침꾼', '갱도 목수', '깊은 갱도의 목수'],
        lines: ['갱목을 지고 깊은 굴을 내려갔다. 등잔 불빛 너머로 드워프들의 노래가 울렸다.', '반장이 기둥을 두드려 소리를 들어 보더니 하나를 갈라고 했다. 갈고 나니 천장에서 돌가루가 떨어졌다. 하루만 늦었어도.', '받침목 하나를 박을 때마다 반장이 조상 이름을 하나씩 불렀다. 기둥마다 이름이 있다.', '교대 종이 울릴 때까지 쐐기를 박았다. 위로 올라오니 해가 지고 있었다.'] },
      { id: 'ore_sorter', name: '광석 고르는 일', stat: 'sen', stat2: 'int', wage: [2, 4, 7, 11], npcJob: 'miner', ranks: ['돌 씻는 손', '광석 고르는 일꾼', '광석 감정꾼', '산의 눈'],
        lines: ['수레에서 쏟아진 돌을 하나씩 물에 씻어 결을 보았다. 쓸 돌은 열에 하나다.', '드워프 감정꾼이 돌을 혀에 대 보았다. 나도 따라 했다가 한참 웃음거리가 됐다.', '은줄이 박힌 돌을 내가 먼저 찾았다. 감정꾼이 수염을 쓸며 고개를 끄덕였다.'] },
    ],
  },
  holy: {
    who: '수도원 집사', title: '수도원의 일손',
    jobs: [
      { id: 'monastery_hand', open: true, name: '수도원 일꾼', stat: 'wil', wage: [2, 3, 4, 6], npcJob: 'laborer', ranks: ['문간 일꾼', '수도원 일꾼', '수도원 집사 보조', '수도원 집사'],
        lines: ['새벽 종보다 먼저 일어나 우물물을 길었다. 수사들은 말없이 그릇을 내밀었다.', '순례자 방의 짚을 갈았다. 먼 데서 온 사람일수록 짐이 가벼웠다.', '포도밭 돌담을 고쳤다. 수사 하나가 돌을 나르며 낮게 성가를 불렀다.', '빵 굽는 화덕 옆에서 하루를 보냈다. 저녁 기도 시간에 갓 구운 빵 한 덩이를 받았다.'] },
      { id: 'pilgrim_guide', name: '순례길 안내', stat: 'sen', stat2: 'cha', wage: [3, 4, 6, 9], npcJob: 'guide', ranks: ['짐 들어 주는 손', '순례길 안내', '순례길 길잡이', '성도의 길잡이'], alt: (g) => (g.player.stats.sen ?? 0) >= 25, altWord: '감각 25',
        lines: ['순례자 열둘을 이끌고 성문까지 걸었다. 맨발인 노인이 끝까지 쉬지 않았다.', '길가 성소마다 멈춰 섰다. 순례자들이 기도하는 동안 나는 물통을 채웠다.', '길을 잃은 순례자 하나를 해 지기 전에 찾아냈다. 그 사람은 내 손에 작은 나무 성표를 쥐여 주었다.'] },
      { id: 'relic_copyist', name: '경전 필사 견습', skill: 'letters', stat: 'int', wage: [2, 4, 7, 11], npcJob: 'scholar', ranks: ['먹 가는 손', '필사 견습', '필경사', '경전 필경사'], alt: (g) => (g.player.skills.letters ?? 0) >= 10, altWord: '글과 학문 10',
        lines: ['먹을 갈고 양피지 가장자리를 다듬었다. 글자는 아직 한 자도 못 썼다.', '시편 한 장을 옮겨 적었다. 늙은 수사가 틀린 곳 세 군데를 짚었다.', '첫 글자 장식에 금박을 올렸다. 숨을 참느라 머리가 어지러웠다.'] },
    ],
  },
  valhart: {
    who: '공방 감독관', title: '제국의 일자리',
    jobs: [
      { id: 'army_workshop', open: true, name: '군납 공방 일꾼', stat: 'str', stat2: 'wil', wage: [2, 3, 5, 8], npcJob: 'smith', ranks: ['짐 나르는 손', '군납 공방 일꾼', '공방 조장', '군납 공방장'],
        lines: ['창날 서른 개를 숫돌에 갈았다. 감독관이 하나하나 손톱으로 날을 튕겨 보았다.', '군화 밑창에 징을 박았다. 하루 할당을 못 채운 사람은 저녁을 못 먹는다.', '수레에 화살 다발을 실었다. 어느 전선으로 가는지는 아무도 말하지 않았다.', '검수에서 내가 만든 방패 테가 한 번에 통과했다. 감독관이 장부에 점 하나를 찍었다.'] },
      { id: 'post_rider', name: '역참 일꾼', stat: 'agi', stat2: 'sen', wage: [3, 4, 6, 9], npcJob: 'courier', ranks: ['마구간 일꾼', '역참 일꾼', '파발꾼', '제국 파발꾼'],
        lines: ['역참 말 여섯 마리의 편자를 살폈다. 제국 문서는 말보다 먼저 쉬지 않는다.', '봉인된 문서 꾸러미를 다음 역참까지 날랐다. 봉인이 깨지면 목이 날아간다고 들었다.', '밤길에 등불 하나로 역참 사이를 달렸다. 새벽에 받은 도장 하나가 하룻밤 값이다.'] },
      { id: 'border_watch', name: '변경 경비', skill: 'sword', stat: 'str', stat2: 'sen', wage: [3, 4, 6, 9], npcJob: 'guard', fightRisk: 0.04, ranks: ['망루 보초', '변경 경비', '변경 십인장', '변경 백인장'], alt: (g) => (g.player.stats.str ?? 0) >= 22, altWord: '힘 22',
        lines: ['망루에서 밤새 국경 쪽 들판을 보았다. 불빛 하나가 움직이다 멈췄다.', '국경 돌무더기 표지를 다시 쌓았다. 누가 밤사이 몇 걸음 옮겨 놓았다.', '넘어오던 밀수꾼 수레를 세웠다. 짐 밑에 소금이 가득했다.'] },
    ],
  },
  free: {
    who: '길드 서기', title: '길드의 일자리',
    jobs: [
      { id: 'guild_runner', open: true, name: '길드 심부름꾼', stat: 'agi', stat2: 'cha', wage: [2, 3, 5, 8], npcJob: 'courier', ranks: ['문간 심부름꾼', '길드 심부름꾼', '길드 연락책', '길드 연락관'],
        lines: ['길드 회관과 부두 사이를 하루에 열 번 오갔다. 쪽지 하나에 배 한 척 값이 오간다.', '경매 전날 밤, 값을 적은 봉투를 상인 집마다 돌렸다. 봉투는 열어 보지 않았다.', '두 길드 사이에서 말을 전하다 양쪽에서 욕을 먹었다. 그래도 삯은 양쪽에서 받았다.'] },
      { id: 'auction_clerk', name: '경매장 서기 견습', skill: 'letters', stat: 'int', stat2: 'cha', wage: [3, 4, 7, 11], npcJob: 'scholar', ranks: ['장부 나르는 손', '경매장 서기 견습', '경매장 서기', '경매장 수석 서기'], alt: (g) => (g.player.skills.letters ?? 0) >= 10, altWord: '글과 학문 10',
        lines: ['경매 망치가 떨어질 때마다 값과 이름을 받아 적었다. 손이 저렸다.', '낙찰 장부의 숫자 하나가 틀렸다. 찾느라 밤을 샜다. 찾고 나니 은화 이백 닢짜리였다.', '외치는 이가 목이 쉬어 내가 대신 값을 불렀다. 장터가 잠깐 웃었다.'] },
    ],
  },
  sea: {
    who: '부두 십장', title: '항구의 일자리',
    jobs: [
      { id: 'net_mender', open: true, name: '그물 깁는 일', stat: 'sen', stat2: 'agi', wage: [2, 3, 4, 7], npcJob: 'fisher', ranks: ['그물 너는 손', '그물 깁는 일꾼', '그물장이', '포구의 그물장이'],
        lines: ['찢어진 그물코를 하루 종일 기웠다. 할멈들은 노래 한 곡에 그물 한 폭을 기웠다.', '폭풍 뒤라 그물이 산더미였다. 손가락 끝이 소금물에 갈라졌다.', '내가 기운 그물로 배가 만선을 해 왔다. 선장이 생선 한 마리를 던져 주었다.'] },
      { id: 'dock_hand', name: '부두 하역꾼', stat: 'str', wage: [2, 3, 5, 7], npcJob: 'laborer', ranks: ['짐 지는 손', '부두 하역꾼', '하역 조장', '부두 십장'], alt: (g) => (g.player.stats.str ?? 0) >= 18, altWord: '힘 18',
        lines: ['남쪽 배에서 향신료 자루를 내렸다. 옷에 밴 냄새가 사흘을 갔다.', '물때를 맞추느라 밤새 짐을 옮겼다. 새벽에 받은 삯으로 국밥을 사 먹었다.', '줄이 끊어져 통 하나가 바다로 떨어졌다. 십장은 내 삯에서 반을 떼었다.'] },
    ],
  },
  beast: {
    who: '부족 사냥꾼', title: '부족의 일자리',
    jobs: [
      { id: 'hide_tanner', open: true, name: '무두질 일꾼', stat: 'str', stat2: 'wil', wage: [2, 3, 5, 8], npcJob: 'craftsman', ranks: ['가죽 씻는 손', '무두질 일꾼', '무두장이', '털가죽 시장의 무두장이'],
        lines: ['가죽을 나무껍질 물에 담그고 밟았다. 냄새에 익숙해지는 데 한 달이 걸렸다.', '수인 무두장이가 발톱으로 가죽 결을 쓸어 보더니 다시 하라고 했다.', '내가 무두질한 곰가죽이 장에서 제값을 받았다. 무두장이가 꼬리를 한 번 흔들었다.'] },
      { id: 'drive_beater', name: '부족 사냥 몰이꾼', stat: 'agi', stat2: 'sen', wage: [3, 4, 6, 9], npcJob: 'hunter', ranks: ['짐 지는 손', '사냥 몰이꾼', '사냥 길잡이', '부족의 사냥 동무'],
        lines: ['수인 사냥꾼들과 초원을 가로질러 들소 떼를 몰았다. 그들은 바람 냄새만으로 방향을 잡았다.', '몰이 대열 끝에서 북을 쳤다. 사냥이 끝나고 고기 한 덩이가 내 몫으로 왔다.', '덤불에 숨은 멧소를 내가 먼저 찾았다. 사냥꾼 하나가 내 어깨를 툭 쳤다. 그게 부족의 인사다.'] },
    ],
  },
  serenia: {
    who: '탑의 시약관', title: '탑 아래 일자리',
    jobs: [
      { id: 'reagent_grinder', open: true, name: '시약 빻는 일꾼', stat: 'int', stat2: 'sen', wage: [2, 3, 5, 8], npcJob: 'laborer', ranks: ['절구 찧는 손', '시약 빻는 일꾼', '시약 조수', '탑의 시약사'],
        lines: ['은빛 이끼를 절구에 빻았다. 마법사 견습들이 지나가며 코를 막았다.', '가루 하나를 잘못 섞어 연기가 났다. 시약관은 혀를 차고 창문을 열었다.', '저울 눈금을 읽는 법을 배웠다. 한 톨 차이로 약이 독이 된다고 했다.'] },
    ],
  },
};
const REALM_JOBS = {};
for (const [realm, set] of Object.entries(SETS)) {
  const places = realmPlaces(realm);
  if (!places.length) continue;
  REALM_JOBS[realm] = [];
  for (const j of set.jobs) {
    const { open, alt, altWord, ...rest } = j;
    const def = {
      ...rest, places: [...places], abroad: realm, open: !!open,
      lines: j.lines,
      req: open ? null : (g) => (tongue(g, realm) >= 10 && !ownTongue(realm)) || hasLetter(g, realm) || alt?.(g) ? null : [ownTongue(realm) ? null : `${TONGUE_NAME[TONGUE[realm]]} 인사말`, altWord, '소개장'].filter(Boolean).join(' 또는 '),
      work: (g, rng) => workAbroad(g, rng, WORK[j.id]),
    };
    if (!def.req) delete def.req;
    registerJob(j.id, def);
    REALM_JOBS[realm].push(j.id);
  }
}
export const abroadJobs = (realm) => REALM_JOBS[realm] ?? [];
const jobsHere = (g) => abroadJobs(realmOf(here(g))).filter((id) => WORK[id]?.places.includes(here(g)));

/* ---------- 일하기: 말이 서툴면 덜 받고, 일하며 말이 는다 ---------- */
const FOREIGN_TAIL = [
  '말이 서툴러 시킨 일을 두 번 물었다. 품삯이 조금 깎였다.',
  '일꾼들 농담에 혼자 웃지 못했다. 그래도 낱말 몇 개는 귀에 남았다.',
  '반장이 손짓으로 일을 일러 주었다. 손짓이 줄어드는 만큼 말이 늘 것이다.',
  '저녁에 같이 일한 사람이 낱말 하나를 고쳐 주었다.',
];
const LEARNED_TAIL = [
  '이제 일터 말은 거의 알아듣는다.',
  '같이 일하는 사람들이 내 앞에서 말을 골라 하지 않게 되었다.',
];
function workAbroad(g, rng, def) {
  const realm = def.abroad;
  const t0 = tongue(g, realm);
  const stranger = isForeigner(g) && !ownTongue(realm) && t0 < 30;
  const out = doWork(g, rng, def, stranger ? { wageMul: 0.8 } : {});
  if (ownTongue(realm)) return out;
  const got = learn(g, realm, t0 < 30 ? 1.5 : 0.6);
  if (stranger) return `${out} ${turn(g, `ajob:tail:${realm}`, FOREIGN_TAIL)}`;
  if (got && t0 < 55 && tongue(g, realm) >= 55) return `${out} ${LEARNED_TAIL[mi(g) % 2]}`;
  return out;
}

/* ---------- 이방인이 일을 얻는 길 ---------- */
const NAMES = {
  elf: ['엘리안', '셀레스'], dwarf: ['브로킨', '두라'], holy: ['베네딕트 수사', '아녜스 수녀'], valhart: ['오토 감독관', '헬가 감독관'],
  free: ['마테오', '리비아'], sea: ['고랑 영감', '네라'], beast: ['그르하', '타르'], serenia: ['시약관 펠릭스', '시약관 오렐리'],
};
function localName(g, realm) {
  const r = ownRng(g, 7);
  const rn = realmPersonName(r, realm, r.chance(0.5) ? 'm' : 'f');
  const base = NAMES[realm] ?? ['그 고장 사람', '그 고장 사람'];
  if (rn?.name && !['holy', 'valhart', 'serenia'].includes(realm)) return rn.name;
  return base[mi(g) % base.length];
}
const letterCost = (g) => Math.max(4, Math.round(6 * (PLACES[here(g)]?.wage ?? 1)));
const OPEN_TEXT = {
  elf: (c) => `${c.pl}의 ${c.who} ${J(c.n, '이/가')} 숲 가장자리에서 나를 불러 세웠다. 쓰러진 나무를 끌어낼 손이 모자란다고 했다. ${c.stranger ? '"인간 손이라도 괜찮소. 산 나무에만 손대지 않으면."' : '"올해는 바람이 거칠었소."'}`,
  dwarf: (c) => `갱도 입구에서 ${c.who} ${J(c.n, '이/가')} 내 손바닥을 뒤집어 보았다. ${c.stranger ? '"굳은살이 모자라군. 그래도 갱목은 질 수 있겠지. 산은 손을 가리지 않는다."' : '"교대 하나가 비었다. 내일 새벽 종에 내려와."'}`,
  holy: (c) => `${c.pl} 수도원 문간에서 ${J(c.n, '이/가')} 순례자들 사이에 선 나를 알아보았다. ${c.stranger ? '"먼 데서 오셨구려. 여기선 손이 기도요. 일할 자리는 늘 있소."' : '"우물 긷고 짚 갈 사람이 필요하오."'}`,
  valhart: (c) => `${c.pl} 광장 게시판 앞에서 ${J(c.n, '이/가')} 사람을 모으고 있었다. 군납 할당이 올라 손이 모자란다고 했다. ${c.stranger ? '"이방인도 받는다. 제국은 손을 묻지 국적을 묻지 않는다. 대신 장부에 이름은 적는다."' : '"내일 아침 종 치기 전까지 공방으로."'}`,
  free: (c) => `${c.pl} 길드 회관 계단에서 ${J(c.n, '이/가')} 쪽지 다발을 든 채 나를 붙잡았다. ${c.stranger ? '"발 빠르게 생겼군. 이 도시에선 어디서 왔는지보다 얼마나 빨리 오가는지가 중요하지."' : '"심부름꾼 하나가 배를 타고 떠났소."'}`,
  sea: (c) => `포구에서 ${J(c.n, '이/가')} 그물을 펼쳐 놓고 혀를 찼다. 폭풍 뒤라 손이 모자란다고 했다. ${c.stranger ? '"뭍사람이로군. 그물코는 뭍사람 손으로도 기울 수 있소."' : '"앉아서 하는 일이오. 손만 빠르면 되오."'}`,
  beast: (c) => `털가죽 시장 끝에서 ${J(c.n, '이/가')} 코를 킁킁거리며 다가왔다. ${c.stranger ? '"털 없는 이방인. 무두질 냄새를 견디면 일거리가 있다."' : '"가죽이 밀렸다. 손이 필요하다."'}`,
  serenia: (c) => `탑 아래 시약 창고에서 ${J(c.n, '이/가')} 나를 불렀다. 견습 마법사들이 절구질을 싫어해 사람을 산다고 했다. ${c.stranger ? '"마법은 못 해도 절구는 찧을 수 있겠지."' : '"한 달 품삯은 미리 주지 않소."'}`,
};
const SHORT_TEXT = [
  (c) => `${J(c.n, '이/가')} 다시 일자리 이야기를 꺼냈다. "아직 쉬고 있소?"`,
  (c) => `${c.pl}에서 놀고 있는 걸 본 ${J(c.n, '이/가')} 혀를 찼다. "자리가 하나 났소."`,
  (c) => `일 없이 한 철을 보낸 걸 ${J(c.n, '이/가')} 알았다. 자리 하나를 일러 주었다.`,
];
const ctx = (g, realm) => ({ pl: pname(here(g)), n: localName(g, realm), who: SETS[realm]?.who ?? '그 고장 사람', stranger: isForeigner(g) });

defineScene('fw_offer', {
  title: (g) => SETS[realmOf(here(g))]?.title ?? '일자리',
  need: (g) => free(g) && !L(g).job && jobsHere(g).length > 0,
  text: (g, s) => {
    const realm = realmOf(here(g)), c = ctx(g, realm);
    if (s) { s.n ??= c.n; c.n = s.n; } // 말을 꺼낸 사람이 고른 뒤에도 같은 사람이어야 한다
    if (s && s.__fw == null) s.__fw = seen(g, `ajob:offer:${realm}`);
    const n = s?.__fw ?? 0;
    const head = n === 0 ? OPEN_TEXT[realm]?.(c) ?? SHORT_TEXT[0](c) : SHORT_TEXT[(n - 1) % SHORT_TEXT.length](c);
    if (n > 0 || !c.stranger) return head;
    const t = ownTongue(realm) ? '' : tongue(g, realm) < 10 ? ` 나는 ${J(TONGUE_NAME[TONGUE[realm]], '을/를')} 거의 모른다. 손짓과 낱말 몇 개로 겨우 알아들었다.` : '';
    return `${head}${t}`;
  },
  choices: (g) => {
    const realm = realmOf(here(g));
    const ids = jobsHere(g);
    const open = ids.find((id) => WORK[id].open);
    const gated = ids.filter((id) => !WORK[id].open);
    const out = [];
    if (open) out.push({ label: `견습부터 시작한다 (${WORK[open].name})`, key: `take:${open}` });
    for (const id of gated) {
      if (!WORK[id].req?.(g)) out.push({ label: `${WORK[id].name} 자리에 들어간다`, key: `take:${id}` });
    }
    const shut = gated.find((id) => WORK[id].req?.(g));
    if (shut && !hasLetter(g, realm)) out.push({ label: `소개장을 부탁한다 (${WORK[shut].name}, 은화 ${letterCost(g)}닢)`, key: `letter:${shut}` });
    if (open && !ownTongue(realm) && tongue(g, realm) < 30) out.push({ label: '말부터 익히며 허드렛일을 한다', key: `tongue:${open}` });
    out.push({ label: '지금은 사양한다', key: 'no' });
    return out.slice(0, 8);
  },
  resolve(g, rng, s, key) {
    const realm = realmOf(here(g)), c = ctx(g, realm), st = A(g);
    if (s.n) c.n = s.n;
    if (key === 'no') return `${J(c.n, '은/는')} 어깨를 으쓱했다. "자리는 오래 비어 있지 않소."`;
    const [how, id] = key.split(':');
    const d = WORK[id];
    if (!d || !d.places.includes(here(g))) return '그 자리는 그 사이 다른 사람이 채웠다.';
    if (L(g).job) return '이미 일하는 곳이 있어 정중히 사양했다.';
    if (how === 'letter') {
      const cost = letterCost(g);
      if (!canSpend(g, cost)) { stress(g, 3); return `소개장 한 장에 은화 ${cost}닢이라고 했다. 주머니를 뒤졌지만 모자랐다. ${J(c.n, '은/는')} 다음에 오라고 했다.`; }
      spend(g, cost);
      st.letter[realm] = true; st.n.letters++;
      takeJob(g, id, { abroad: realm, way: 'letter' });
      st.n.took++;
      return `은화 ${cost}닢을 치르고 ${c.n}의 이름이 적힌 소개장을 받았다. 소개장을 내밀자 문이 열렸다. ${d.name} 일을 얻었다. 이제 "일하러 가기"로 일할 수 있다. 이 나라에서는 이 소개장이 한동안 내 얼굴 노릇을 할 것이다.`;
    }
    if (how === 'tongue') {
      const got = learn(g, realm, 8);
      takeJob(g, id, { abroad: realm, way: 'tongue' });
      st.n.took++;
      return `처음 몇 달은 허드렛일만 했다. 대신 쉬는 참마다 일꾼들에게 낱말을 물었다.${got ? ` ${J(TONGUE_NAME[TONGUE[realm]], '이/가')} 조금 늘었다.` : ''} ${d.name} 일을 얻었다. 이제 "일하러 가기"로 일할 수 있다.`;
    }
    takeJob(g, id, { abroad: realm, way: d.open ? 'start' : 'direct' });
    st.n.took++;
    if (d.open) return `${d.name} 일을 견습부터 시작했다. 맨 아래 자리지만 이 나라에 내 이름이 적힌 첫 장부다. 이제 "일하러 가기"로 일할 수 있다.`;
    return `${d.name} 자리에 들어갔다. ${hasLetter(g, realm) ? '예전에 받은 소개장이 이번에도 통했다.' : '말이 통하니 이야기가 쉬웠다.'} 이제 "일하러 가기"로 일할 수 있다.`;
  },
});

/* ---------- 그 일터에서만 있는 일 ---------- */
const SHIFT = {
  elf_forester: [
    { t: '숲지기가 나를 오래된 나무 앞에 세웠다. "이 나무 나이를 맞혀 보시오." 껍질을 만져 보아도 알 수 없었다.', c: [['나이테 대신 둘레를 재어 어림한다', 'int', '셈으로 어림한 답에 숲지기가 웃었다. "인간다운 답이오. 틀렸지만." 그래도 그 뒤로 일을 하나 더 맡겼다.'], ['모르겠다고 솔직히 말한다', null, '"모른다는 걸 아는 인간은 드물지." 숲지기는 나무가 자기보다 세 배 늙었다고 일러 주었다.']] },
    { t: '숲 가장자리에서 누가 산 나무를 베어 간 흔적을 찾았다. 도끼 자국이 인간의 것이다.', c: [['숲지기에게 알린다', null, '숲지기는 한동안 말이 없었다. 그날부터 인간인 나를 보는 엘프들 눈이 조금 차가워졌다. 숲지기만은 고개를 끄덕여 주었다.'], ['흔적을 쫓아가 본다', 'sen', '발자국은 국경 쪽 길로 이어졌다. 나무꾼 둘이 수레를 끌고 있었다. 숲지기들이 뒤를 맡았다. 그 일로 품삯 몇 닢이 더 나왔다.']] },
  ],
  elf_bowyer: [
    { t: '장인이 백 년 된 활 하나를 보여 주었다. 시위만 갈면 다시 쓸 수 있다고 했다. "네가 갈아 보겠느냐."', c: [['떨리는 손으로 시위를 간다', 'agi', '시위를 걸고 당기자 활이 노래하듯 울었다. 장인이 눈을 감고 그 소리를 들었다.'], ['아직 이르다며 사양한다', null, '"아는 게 먼저지." 장인은 직접 시위를 갈며 손 모양을 하나하나 보여 주었다.']] },
  ],
  shaft_shorer: [
    { t: '깊은 굴에서 천장이 우는 소리가 났다. 드워프들이 일제히 손을 멈췄다. 반장이 나를 보았다. "인간, 너는 올라가도 된다."', c: [['남아서 받침목을 박는다', 'wil', '이를 악물고 받침목을 박았다. 천장 울음이 멎었다. 반장이 내 이름을 처음으로 드워프 식으로 불렀다.'], ['반장 말대로 올라간다', null, '올라와서 기다렸다. 한 시진 뒤 다들 무사히 올라왔다. 아무도 나를 탓하지 않았다. 그래도 그날 밤 술자리에는 끼지 못했다.']] },
    { t: '갱도 붕괴로 묻힌 드워프들의 이름을 새기는 날이다. 반장이 망치를 내밀었다. "산에서 같이 땀 흘렸으면 같이 새긴다."', c: [['망치를 받아 이름 하나를 새긴다', null, '모르는 이름을 한 획씩 새겼다. 다 새기자 드워프들이 낮게 노래했다. 나도 뜻 모를 그 노래를 따라 웅얼거렸다.'], ['뒤에서 고개만 숙인다', null, '뒤에서 고개를 숙였다. 노래가 길었다.']] },
  ],
  ore_sorter: [
    { t: '돌무더기에서 낯선 푸른 결이 박힌 돌을 찾았다. 감정꾼도 처음 보는 것이라 했다.', c: [['길드 감정소에 가져가자고 한다', 'int', '감정소에서 귀한 광맥의 실마리라는 말이 나왔다. 감정꾼은 내 몫으로 은화 몇 닢을 챙겨 주었다.'], ['감정꾼에게 맡긴다', null, '감정꾼은 돌을 품에 넣고 고맙다고만 했다. 며칠 뒤 갱도 하나가 새로 뚫렸다.']] },
  ],
  monastery_hand: [
    { t: '한밤에 수도원 문을 두드리는 소리가 났다. 문밖에 아이를 안은 여인이 서 있었다. 집사는 이미 잠들었다.', c: [['문을 열고 들인다', null, '여인을 순례자 방에 들였다. 아침에 집사는 아무 말 없이 빵을 하나 더 내놓았다.'], ['집사를 깨운다', null, '집사가 졸린 눈으로 나와 문을 열었다. "잘했소. 문은 늘 열려 있어야 하오."']] },
    { t: '수사 하나가 몰래 금서를 읽는 것을 보았다. 그 수사는 나를 보고 책을 덮었다.', c: [['못 본 척한다', null, '못 본 척했다. 며칠 뒤 그 수사가 내게 글자 몇 개를 가르쳐 주었다. 아무것도 묻지 않았다.'], ['집사에게 알린다', null, '집사에게 알렸다. 그 수사는 다음 날 먼 수도원으로 보내졌다. 집사는 내게 고맙다고 했다. 마음이 개운치 않았다.']] },
  ],
  pilgrim_guide: [
    { t: '순례자 하나가 길에서 쓰러졌다. 성도까지는 이틀이 남았다. 다른 순례자들은 서두르자고 했다.', c: [['쓰러진 이를 업고 간다', 'str', '이틀을 업고 걸었다. 성문 앞에서 그 사람은 제 발로 섰다. 순례자들이 나를 위해 기도해 주었다.'], ['가까운 마을에 맡기고 간다', null, '마을 사제에게 맡기고 길을 재촉했다. 나중에 그 사람이 무사히 성도에 왔다는 소식을 들었다.']] },
  ],
  relic_copyist: [
    { t: '옮겨 적던 경전에서 앞뒤가 맞지 않는 구절을 찾았다. 오래전 필경사가 틀린 것 같다.', c: [['늙은 수사에게 여쭌다', 'int', '수사는 한참 들여다보더니 내 말이 맞다고 했다. 그 장은 내 손으로 다시 쓰게 되었다.'], ['그대로 옮겨 적는다', null, '그대로 옮겼다. 필사는 고치는 일이 아니라고 배웠다.']] },
  ],
  army_workshop: [
    { t: '감독관이 할당을 채우려고 검수를 건너뛰자고 했다. 금 간 창날이 한 다발 섞여 있다.', c: [['금 간 것을 골라낸다', null, '밤을 새워 금 간 창날을 골라냈다. 할당은 못 채웠다. 감독관이 이를 갈았다. 그 창을 받을 병사들 얼굴은 모른다.'], ['시키는 대로 한다', null, '시키는 대로 실었다. 감독관이 내 삯에 한 닢을 얹었다. 그 한 닢이 손에서 무거웠다.']] },
  ],
  post_rider: [
    { t: '역참 사이 숲길에서 누가 말 앞을 가로막았다. 봉인된 꾸러미를 내놓으라고 했다.', c: [['말에 박차를 가해 뚫고 간다', 'agi', '말이 뛰어오르고 사내가 굴렀다. 다음 역참에 도착하니 손이 떨렸다. 역참장이 내 이름을 장부 맨 위에 적었다.'], ['꾸러미를 내주고 목숨을 건진다', null, '꾸러미를 내주었다. 역참장은 아무 말 없이 장부에 줄을 그었다. 삯도 그 달은 반이었다.']] },
  ],
  border_watch: [
    { t: '국경 너머에서 아이 둘이 굶주린 얼굴로 넘어왔다. 규정은 돌려보내는 것이다.', c: [['못 본 척 들여보낸다', null, '못 본 척했다. 십인장도 못 본 척했다. 그날 밤 망루는 조용했다.'], ['규정대로 돌려보낸다', null, '규정대로 돌려보냈다. 아이들은 돌아보지 않았다. 십인장이 내 어깨를 한 번 쳤다.']] },
  ],
  guild_runner: [
    { t: '전하라는 쪽지가 반쯤 열려 있었다. 내일 소금 값이 오른다는 내용이다.', c: [['읽지 않고 전한다', null, '읽지 않은 셈 치고 전했다. 길드 서기가 봉투를 보고 나를 한 번 더 보았다. 다음 달부터 큰 심부름이 내게 왔다.'], ['소금을 조금 사 둔다', 'cha', '소금 몇 자루를 사 두었다. 다음 날 값이 올랐다. 몇 닢을 벌었다. 이 도시 사람들은 이런 걸 재주라 부른다.']] },
  ],
  auction_clerk: [
    { t: '경매에서 두 상인이 같은 값을 불렀다고 우긴다. 망치는 이미 떨어졌다. 다들 서기인 나를 본다.', c: [['장부에 먼저 적힌 쪽을 편든다', 'int', '장부를 펴 보였다. 진 쪽은 침을 뱉고 나갔다. 경매장 주인은 그 장부를 금고에 넣었다.'], ['다시 경매하자고 한다', 'cha', '다시 경매를 붙였다. 값이 두 배로 뛰었다. 주인이 웃음을 참느라 기침을 했다.']] },
  ],
  net_mender: [
    { t: '포구 할멈들이 내 그물코를 보고 웃었다. "뭍사람 매듭이로군. 물고기가 웃다 빠져나가겠어."', c: [['할멈들 매듭을 배운다', 'agi', '할멈 하나가 내 손을 잡고 매듭을 열 번 지었다. 열한 번째에 혼자 지었다.'], ['내 매듭으로 버틴다', null, '내 매듭으로 그물 한 폭을 기웠다. 다음 날 그 폭만 찢어져 왔다.']] },
  ],
  dock_hand: [
    { t: '하역하던 상자 하나가 깨져 안에서 은그릇이 쏟아졌다. 장부에는 "말린 생선"이라 적혀 있다.', c: [['십장에게 알린다', null, '십장은 상자를 다시 못질하고 말했다. "넌 아무것도 못 봤다." 그 달 삯이 조금 많았다.'], ['못 본 척 다시 담는다', null, '못 본 척 다시 담았다. 배는 다음 물때에 떠났다.']] },
  ],
  hide_tanner: [
    { t: '늙은 무두장이 하나가 부족 문양을 가죽에 새기는 일을 맡겼다. 이방인에게는 맡기지 않는 일이다.', c: [['정성껏 새긴다', 'sen', '사흘 걸려 문양을 새겼다. 무두장이는 그 가죽을 부족 장로에게 가져갔다. 장로가 내 손을 한 번 만졌다.'], ['감당하지 못하겠다고 한다', null, '"아직은 그렇지." 무두장이는 문양 새기는 법을 처음부터 보여 주었다.']] },
  ],
  drive_beater: [
    { t: '사냥 몰이 중에 새끼 딸린 어미 들소가 대열 앞으로 뛰어들었다. 사냥꾼들은 어미는 쏘지 않는다.', c: [['북을 멈추고 길을 터 준다', null, '북을 멈추었다. 어미와 새끼가 빠져나갔다. 사냥꾼 하나가 나를 보고 이를 드러냈다. 웃음이었다.'], ['계속 몬다', null, '북을 계속 쳤다. 사냥꾼이 내 북채를 잡아 내렸다. 그날 밤 내 몫의 고기는 작았다.']] },
  ],
  reagent_grinder: [
    { t: '시약관이 잠깐 자리를 비운 사이 끓던 플라스크가 거품을 냈다.', c: [['불을 끄고 창문을 연다', 'int', '불을 끄고 창문을 열었다. 돌아온 시약관이 플라스크를 들여다보더니 내 이름을 처음으로 불렀다.'], ['밖으로 뛰어나간다', null, '밖으로 뛰어나갔다. 안에서 퍽 소리가 났다. 시약관이 그을린 얼굴로 나와 나를 노려보았다.']] },
  ],
};
defineScene('fw_shift', {
  title: (g) => `${WORK[L(g).job?.id]?.name ?? '일터'}의 하루`,
  need: (g, s) => free(g) && L(g).job?.id === s.job && !!SHIFT[s.job]?.[s.v],
  text: (g, s) => SHIFT[s.job][s.v].t,
  choices: (g, s) => SHIFT[s.job][s.v].c.map((c, i) => ({ label: c[0], key: String(i) })),
  resolve(g, rng, s, key) {
    const c = SHIFT[s.job]?.[s.v]?.c[+key];
    if (!c) return '그날 일은 그렇게 지나갔다.';
    const job = L(g).job;
    const [, stat, text] = c;
    let tail = '';
    if (stat && (g.player.stats[stat] ?? 0) + rng.int(0, 30) >= 40) { if (job) job.merit = (job.merit ?? 0) + 4; g.player.money += 3; tail = ' 은화 3닢을 더 받았다.'; }
    else if (job) job.merit = (job.merit ?? 0) + 1;
    const realm = WORK[s.job]?.abroad;
    const got = realm ? learn(g, realm, 2) : 0;
    A(g).n.shifts++;
    return `${text}${tail}${got ? ' 일터 말이 조금 더 귀에 익었다.' : ''}`;
  },
});

/* ---------- 달마다 ---------- */
HOOKS.afterMonth.push((g) => {
  if (!g?.player || g.over || !free(g)) return;
  const realm = realmOf(here(g));
  if (!REALM_JOBS[realm] || L(g).queue.length >= 3) return;
  const r = ownRng(g, 3);
  const job = L(g).job;
  if (!job) {
    if (!jobsHere(g).length || sceneQueued(g, 'fw_offer') || !rested(g, 'ajob:offer', 2) || !r.chance(0.7)) return;
    mark(g, 'ajob:offer');
    A(g).n.offer++;
    // 일 없는 이방인에게는 살림이 걸린 일이라 다른 장면보다 먼저 보인다
    queueScene(g, 'fw_offer', {}, { first: true });
    // 첫 글/짧은 글을 고르려 고장 나라마다 본 수를 센다 (그리기에서 세면 다시 그릴 때 늘어난다)
    mark(g, `ajob:offer:${realm}`);
    return;
  }
  const list = SHIFT[job.id];
  if (!list || L(g).queue.length >= 2 || job.place !== here(g) || sceneQueued(g, 'fw_shift') || !rested(g, `ajob:shift:${job.id}`, 9) || !r.chance(0.25)) return;
  const v = seen(g, `ajob:shift:${job.id}`) % list.length;
  mark(g, `ajob:shift:${job.id}`);
  queueScene(g, 'fw_shift', { job: job.id, v });
});
HOOKS.heir.push((g) => { if (g.ajob) g.ajob.letter = {}; });

/* ---------- 화면 ---------- */
export function abroadJobInfo(g) {
  const realm = realmOf(here(g));
  const ids = jobsHere(g);
  const st = A(g);
  return {
    realm, place: here(g),
    tongue: TONGUE[realm] ? { name: TONGUE_NAME[TONGUE[realm]], level: tongue(g, realm) } : null,
    letter: hasLetter(g, realm),
    foreigner: isForeigner(g),
    jobs: ids.map((id) => ({ id, name: WORK[id].name, open: !!WORK[id].open, why: WORK[id].req?.(g) ?? null })),
    tally: { ...st.n },
  };
}
