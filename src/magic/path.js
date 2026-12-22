// 61단계 도우미3: 마법을 배우는 길.
// 마력이 깨어나도 에른 밖에서 태어나면 배울 곳이 없었다 (magic_lesson은 에른 떠돌이 마법사, 독학은 글을 알아야 함).
// 명상으로 마력은 수백까지 차는데 마법 기술이 0~5에 머물러 서클 문턱(기술 15)을 못 넘었다.
// 어디서 태어나도 찾아갈 수 있는 길 넷과, 서클 문턱 앞 장면, 마력이 기술을 앞설 때의 정체 풀기를 얹는다.
//  - magic_seek  스승 찾아 묻고 다니기: 몇 달 묻고 다니면 떠돌이 마법사가 그 고장에 머문다. 떠돌이는 몇 해 뒤 떠난다.
//  - magic_teacher 스승에게 배우기: 수업료(없으면 장작 패기로 덜 배움). 떠돌이는 3서클 너머는 잘 못 가르친다.
//  - magic_tower 마탑 입문 시험: 탑이 있는 도시에서. 붙으면 그 탑의 견습(magic_towerwork), 떨어지면 한 해 뒤 다시.
//  - magic_bookshop / magic_book 헌책 마법서: 사서 혼자 읽는다. 책마다 얻을 수 있는 데까지만.
//  - magic_alone 혼자 마력 길 더듬기 (독학의 위험): 느리고, 가끔 마력에 덴다. 1서클 언저리까지만.
//  - 정체 풀기: 마력이 다음 서클 문턱을 넘쳐 있으면, 이 길들에서 배우는 것이 조금 빨라진다(넘치는 마력이 술식을 밀어 올림, press).
//  - magic_gate 서클 문턱 장면: 기술이 문턱 바로 아래면 돌파·스승 손 빌리기·기다리기. 실패하면 다치고, 크게 실패하면 폭주.
//  - magic_stuck 정체 장면: 마력은 넘치는데 술식이 오래 그대로일 때.
// 상태 g.mpath { teacher:id, until, tower:{place,since}, towerTry, book:{name,cap}, seek, gateAt, stuckAt, skillAt:{v,at}, log[] }
// 화면용 magicPathInfo(g): 지금 배우는 곳, 다음 서클 문턱(마력·기술), 막혔으면 왜.
import { ACTIONS } from '../actions.js';
import { EVENTS, stress, injure } from '../events/core.js';
import { HOOKS } from '../hooks.js';
import { playerAge, gainSkill, gainStat, circleOf, CIRCLE_MANA, CIRCLE_SKILL } from '../game.js';
import { L, tired, up, gains } from '../adventure/core.js';
import { makePerson, byId, fullName } from '../npc.js';
import { PLACES } from '../places.js';
import { realmPersonName } from '../realms/index.js';
import { remember } from '../relations.js';
import { isJailed } from '../crime.js';
import { J, join } from '../narrative/text.js';
import { turn, mark, seen, rested } from '../fresh/index.js';
import { strainUp } from './spells.js';
import { bigMoment } from '../fit.js';
import { isTown } from '../narrative/setting.js';

const here = (g) => L(g).place ?? 'ern';
const mi = (g) => g.date.year * 12 + g.date.month;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const MP = (g) => (g.mpath ??= { teacher: null, until: 0, tower: null, towerTry: -99, book: null, seek: 0, gateAt: -99, stuckAt: -99, skillAt: null, log: [] });
const free = (g) => !!g.player.manaAwakened && playerAge(g) >= 12 && !L(g).travel && !isJailed(g) && !g.over && !g.bondage?.slave;
const age = (g) => playerAge(g);
const skillOf = (g) => g.player.skills.magic ?? 0;

// 탑이 있는 도시와 그 탑 이름 (입문 견습을 받는 작은 탑). 하르펜은 협회 지부(승급 시험)만 있고 견습은 받지 않는다.
// 세레니아 본 탑은 src/tower(tower_join)가 따로 받는다
export const TOWERS = { leocast: '왕도 마탑', scholae: '깃펜거리 학당 탑', eisen: '제국 마도원', iela: '세계수 아래 학당', barka: '자유도시 마도 길드' };
// 헌책방이 있는 고장 (성광교 땅은 마법서를 팔지 않는다)
const BOOK_TOWNS = new Set(['harfen', 'verden', 'leocast', 'eisen', 'serenia', 'scholae', 'luen', 'barka', 'portel', 'krossen', 'libera', 'roten', 'rosen', 'stein', 'grondar', 'iela', 'saltmare', 'klein', 'milles']);
const BOOKS = [
  { name: '표지가 떨어진 서클 입문서', price: 12, cap: 22 },
  { name: '누군가 여백에 답을 적어 둔 술식 문제집', price: 20, cap: 30 },
  { name: '세레니아 이 학년 교본 사본', price: 32, cap: 40 },
];

// 지금 기술로 닿은 서클(마력과 상관없이)과 그 다음 문턱
function nextGate(g) {
  const s = skillOf(g);
  let n = 1;
  while (n < CIRCLE_SKILL.length - 1 && s >= CIRCLE_SKILL[n]) n++;
  return n;
}
// 넘치는 마력이 술식을 밀어 올린다: 다음 기술 문턱의 마력이 이미 차 있으면 배움이 빨라진다 (정체 풀기)
export function press(g) {
  const n = nextGate(g), need = CIRCLE_MANA[n];
  const mana = g.player.mana ?? 0;
  if (mana < need) return 1;
  return clamp(1 + (mana / need - 1) * 0.15, 1, 1.35);
}
const pressLine = (g) => (press(g) >= 1.3 ? turn(g, 'mp_press', [
  '몸속에 고여 있던 마력이 새로 배운 술식을 따라 흘렀다. 막혀 있던 둑이 조금 터진 느낌이었다.',
  '넘치던 마력이 이번에는 길을 찾았다. 그릇에 비해 손이 늦었던 것을 조금 따라잡았다.',
  '마력은 오래전부터 차 있었다. 모자랐던 것은 다루는 손이었다. 오늘 그 손이 조금 늘었다.',
]) : '');
const teacherOf = (g) => { const t = MP(g).teacher; const p = t != null ? byId(g, t) : null; return p?.alive && !p.away ? p : null; };
const teacherHere = (g) => { const p = teacherOf(g); return p && (p.place ?? 'ern') === here(g) ? p : null; };
const hedgeHere = (g) => g.people.some((p) => p.alive && !p.away && !p.isPlayer && p.job === 'hedge_mage' && (p.place ?? 'ern') === here(g));
const towerHere = (g) => { const t = MP(g).tower; return t && t.place === here(g) ? t : null; };
const log = (g, text) => { const s = MP(g); s.log.push({ y: g.date.year, m: g.date.month, text }); if (s.log.length > 12) s.log.shift(); };

// 배운 뒤 서클이 올랐는지 보고 한 줄
function circleUpLine(g, before, who) {
  const after = circleOf(g);
  if (after <= before) return '';
  log(g, `${after}서클에 올랐다${who ? ` (${who})` : ''}`);
  return turn(g, 'mp_up', [
    `마력이 몸속에서 한 바퀴 원을 그리더니 그 자리에 굳었다. ${after}서클.`,
    `손끝에서 흩어지던 흐름이 어느 순간 고리가 되어 닫혔다. ${after}서클에 닿았다.`,
    `숨을 내쉬자 가슴속 원이 하나 더 늘어 있었다. ${after}서클. 한동안 손이 떨렸다.`,
  ]);
}
function teach(g, base, statId = 'int') { return gainSkill(g, 'magic', base * press(g), statId); }

// 떠돌이 마법사 만들기 (그 고장 이름으로)
function makeWanderer(g, rng) {
  const p = makePerson(rng, { sex: rng.chance(0.5) ? 'm' : 'f', ageMonths: rng.int(38, 66) * 12, job: 'hedge_mage', traits: ['reserved', rng.pick(['kind', 'greedy', 'ambitious', 'kind'])] });
  const realm = PLACES[here(g)]?.realm;
  const nm = realm && realm !== 'leonia' ? realmPersonName(rng, realm, p.sex) : null;
  if (nm) Object.assign(p, nm);
  p.place = here(g); p.role = 'mp_wanderer'; p.known = true; p.affection = 12;
  p.history.push({ y: g.date.year, m: g.date.month, text: `떠돌다 ${PLACES[here(g)]?.name ?? '이 고장'}에 머물렀다. ${J(g.player.name, '을/를')} 제자로 받았다.` });
  g.people.push(p);
  return p;
}

const SEEK_TRY = [
  '주점 구석에서 마법을 아는 사람이 있느냐고 물었다. 다들 고개를 저었다. 누군가 "산 너머에 하나 있었는데 죽었지" 했다.',
  '약초상, 대장장이, 늙은 사제에게까지 물었다. 마법사 이야기를 꺼내자 사람들이 한 발씩 물러섰다.',
  '시장 게시판에 "마법을 가르칠 분을 찾습니다"라고 써 붙였다. 사흘 뒤 누군가 그 밑에 "미친놈"이라고 적어 놓았다.',
  '지나가는 행상마다 붙잡고 물었다. 한 사람이 남쪽 길에서 지팡이 짚은 마법사를 봤다고 했다. 언제였는지는 기억 못 했다.',
];
const SEEK_FOUND = [
  (p, g) => `소문을 따라간 끝에 ${isTown(g) ? '변두리 마구간 다락' : '마을 외곽 헛간'}에 묵고 있는 떠돌이 마법사 ${J(p.name, '을/를')} 찾았다. "제자? 장작은 팰 줄 알겠지." 그날부터 배우기로 했다.`,
  (p) => `몇 달을 묻고 다닌 끝에, 여관 뒷방에 묵는 ${J(p.name, '이/가')} 먼저 나를 불렀다. "네가 마법사를 찾는다던 애냐. 손 내밀어 봐." 흐름을 짚어 보더니 고개를 끄덕였다.`,
  (p) => `빗속에 길을 잃은 노인을 집에 들였더니, 아침에 그가 찻잔 위로 김을 꽃 모양으로 띄웠다. 떠돌이 마법사 ${p.name}였다. 겨울을 나는 동안 가르쳐 주겠다고 했다.`,
];
const LESSON = [
  (p) => `${J(p.name, '은/는')} 내 손바닥 위에 마력의 실을 꼬아 보이고, 똑같이 해 보라고 했다. 열 번에 두 번 비슷했다.`,
  (p) => `"술식은 외우는 게 아니라 몸에 새기는 거다." ${J(p.name, '이/가')} 같은 도형을 백 번 그리게 했다.`,
  (p) => `${J(p.name, '은/는')} 떠돌며 본 마법사들 이야기를 했다. 이야기 사이사이에 술식 하나씩을 끼워 넣었다.`,
  (p) => `${J(p.name, '이/가')} 촛불 셋을 켜 놓고, 가운데 것만 끄라고 했다. 해가 질 때까지 세 개를 다 껐다.`,
];
const LESSON_POOR = [
  (p) => `수업료 대신 ${p.name}의 장작을 팼다. 남은 시간에 조금 배웠다.`,
  (p) => `은화가 없어 ${p.name}의 빨래와 물 긷기를 했다. 마법은 저녁 무렵에야 잠깐 배웠다.`,
];
const TOWER_PASS = [
  (t) => `${t}의 입문 시험. 수정판에 마력을 흘리자 판이 고르게 빛났다. 시험관이 서류에 도장을 찍었다. "견습으로 받겠다. 내일부터 바닥 청소다."`,
  (t) => `${t} 입문 시험에서 술식 문제를 반쯤 틀렸지만, 마력 제어에서 시험관이 눈썹을 올렸다. 견습 명단 맨 끝에 내 이름이 적혔다.`,
];
const TOWER_FAIL = [
  (t) => `${t} 입문 시험. 수정판이 희미하게 깜빡이다 꺼졌다. "그릇은 있는데 다루는 법을 모르는군. 한 해 뒤에 다시 와라."`,
  (t) => `${t}의 시험관은 질문 셋을 던졌고 나는 하나밖에 답하지 못했다. 돌아오는 길에 응시료가 아까워 한참 걸었다.`,
  (t) => `${t} 입문 시험장에는 귀족 자제들이 줄을 서 있었다. 내 차례에 마력이 손끝에서 흩어졌다. 떨어졌다.`,
];
const TOWER_WORK = [
  (t) => `${t}의 견습들 틈에서 마법진 베끼기를 했다. 선배가 틀린 곳을 붉은 잉크로 고쳐 주었다.`,
  (t) => `${t} 지하 서고를 정리하다 쉬는 틈에 입문서를 읽었다. 견습의 하루는 대개 그렇다.`,
  (t) => `${t}의 공개 실습에서 마력 고리를 둘로 나누는 연습을 했다. 셋 중 하나는 터졌다.`,
  (t) => `${t}의 늙은 교수가 견습들에게 "서두르면 손가락을 잃는다"고 했다. 그리고 하루 종일 같은 술식만 시켰다.`,
];
const BOOK_READ = [
  (b) => `${J(b, '을/를')} 펴 놓고 도형을 따라 그렸다. 모르는 낱말은 앞뒤를 보고 짐작했다.`,
  (b) => `${b}의 셋째 장을 사흘째 붙들고 있다. 오늘 밤 비로소 무슨 말인지 알았다.`,
  (b) => `${b}에 적힌 대로 마력을 손끝에 모았다. 책에는 '쉽다'고 적혀 있었다. 쉽지 않았다.`,
];
const BOOK_DONE = (b) => `${J(b, '은/는')} 이제 다 외웠다. 책에서 더 얻을 것이 없다. 다음 걸음은 사람에게서 배워야 할 것 같다.`;
const ALONE = [
  '아무도 가르쳐 주지 않는 마력을 혼자 더듬었다. 몸속 흐름을 손끝으로 끌어내려다 몇 번이나 놓쳤다.',
  '어릴 때 본 마법사의 손짓을 기억나는 대로 따라 했다. 맞는지 틀린지 알려 줄 사람이 없었다.',
  '흙바닥에 원을 그리고 그 안에 마력을 흘려 보았다. 원은 매번 조금씩 다른 데서 끊어졌다.',
  '밤새 촛불 하나를 마력으로 흔들려고 애썼다. 새벽녘 한 번, 불꽃이 내 쪽으로 기울었다.',
];
const ALONE_HURT = [
  '혼자 끌어올린 마력이 손목에서 엉켰다. 손바닥이 데인 것처럼 부풀었다. 가르쳐 줄 사람이 있었다면 이러지 않았을 것이다.',
  '흐름을 잘못 돌렸다. 눈앞이 하얘지고 코피가 쏟아졌다. 한동안 마력을 건드리기가 무서웠다.',
];

ACTIONS.push(
  {
    id: 'magic_seek', name: '마법 스승 찾기', icon: 'magic',
    desc: '마법을 가르칠 사람을 찾아 묻고 다닌다. 몇 달 걸릴 수 있다. 떠돌이 마법사는 오래 머물지 않는다.',
    available: (g) => free(g) && !teacherHere(g) && !hedgeHere(g) && !towerHere(g),
    run(g, rng) {
      tired(g, 8);
      const s = MP(g);
      s.seek += 1 + (g.player.stats.cha ?? 0) / 60;
      const big = !!PLACES[here(g)] && !/^fr_/.test(here(g));
      if (s.seek >= (big ? 2.5 : 3.5) + 2 * seen(g, 'mp_found') && rng.chance(0.55)) {
        const p = makeWanderer(g, rng);
        s.teacher = p.id; s.until = mi(g) + rng.int(36, 72); s.seek = 0;
        remember(g, p, '묻고 다니던 끝에 찾아와 제자가 되었다', 1, { tag: 'pupil' });
        log(g, `떠돌이 마법사 ${p.name}의 제자가 되었다`);
        bigMoment(g, { kind: 'teacher', title: '마법 스승을 만나다', who: p.id, tone: 'good', todo: 'magic_teacher', text: `${age(g)}살의 ${J(g.player.name, '이/가')} 떠돌이 마법사 ${fullName(p)}의 제자가 되었다. 오래 머물지는 않는다고 했다.` });
        const n = mark(g, 'mp_found');
        return SEEK_FOUND[(n - 1) % SEEK_FOUND.length](p, g);
      }
      const c = gainStat(g, 'cha', 0.2);
      return join(turn(g, 'mp_seek', SEEK_TRY), gains([up('매력', c)]));
    },
  },
  {
    id: 'magic_teacher', name: '스승에게 마법 배우기', icon: 'magic',
    desc: '찾아낸 떠돌이 마법사에게 배운다. 한 달에 은화 2닢, 없으면 일을 해 주고 조금 배운다. 떠돌이는 3서클 너머는 잘 가르치지 못한다.',
    available: (g) => free(g) && !!teacherHere(g),
    run(g, rng) {
      const p = teacherHere(g); if (!p) return '스승의 거처는 비어 있었다.';
      const paid = g.player.money >= 2;
      if (paid) g.player.money -= 2;
      tired(g, paid ? 12 : 18); stress(g, 4);
      const before = circleOf(g);
      const cap = skillOf(g) >= 45 ? 0.15 : skillOf(g) >= 30 ? 0.4 : 1;
      const k = teach(g, (paid ? 1.3 : 0.9) * cap), i = gainStat(g, 'int', 0.4);
      p.affection += 1;
      remember(g, p, '마법을 가르쳤다', 1, { tag: 'pupil' });
      const scene = circleUpLine(g, before, p.name) || (paid ? turn(g, 'mp_lesson', LESSON.map((f) => f(p))) : turn(g, 'mp_poor', LESSON_POOR.map((f) => f(p))));
      const capLine = cap < 1 && rng.chance(0.3) ? `${J(p.name, '은/는')} "내가 아는 건 거의 다 가르쳤다. 더 위는 탑에 가서 배워라" 하고 말했다.` : '';
      return join(scene, capLine, pressLine(g), gains([up('마법', k), up('지능', i)]));
    },
  },
  {
    id: 'magic_tower', name: '마탑 입문 시험', icon: 'scroll',
    desc: '이 도시 마탑의 견습 입문 시험을 본다. 응시료 은화 5닢. 마력과 머리, 마법 솜씨를 본다. 떨어지면 한 해 뒤에 다시 볼 수 있다.',
    available: (g) => free(g) && !!TOWERS[here(g)] && !towerHere(g) && playerAge(g) <= 45,
    block: (g) => (mi(g) - MP(g).towerTry < 12 ? `지난번 시험에 떨어져 ${12 - (mi(g) - MP(g).towerTry)}달 더 기다려야 한다` : g.player.money < 5 ? '응시료 은화 5닢이 없다' : g.player.mana < 15 ? '수정판을 밝힐 만큼 마력이 차지 않았다' : null),
    run(g, rng) {
      const s = MP(g), t = TOWERS[here(g)], p = g.player;
      p.money -= 5; s.towerTry = mi(g); tired(g, 10); stress(g, 8);
      const score = (p.stats.int ?? 0) * 0.6 + (p.stats.wil ?? 0) * 0.3 + skillOf(g) * 1.2 + (p.manaPotential ?? 0) * 40 + Math.min(20, (p.mana ?? 0) / 10);
      const n = mark(g, 'mp_tower_try');
      if (p.mana >= 15 && rng.chance(clamp(0.15 + (score - 30) / 60 + (n - 1) * 0.1, 0.1, 0.9))) {
        s.tower = { place: here(g), since: mi(g) };
        log(g, `${t}의 견습이 되었다`);
        bigMoment(g, { kind: 'teacher', title: `${t}에 들어가다`, tone: 'good', todo: 'magic_towerwork', text: `${age(g)}살의 ${J(g.player.name, '이/가')} 입문 시험을 넘고 ${t}의 견습이 되었다. 명단 맨 끝에서 시작한다.` });
        return turn(g, 'mp_tower_pass', TOWER_PASS.map((f) => f(t)));
      }
      gainSkill(g, 'magic', 0.5, 'int');
      return turn(g, 'mp_tower_fail', TOWER_FAIL.map((f) => f(t)));
    },
  },
  {
    id: 'magic_towerwork', name: '마탑 견습 수업', icon: 'magic',
    desc: '견습으로 들어간 탑에서 잡일을 하며 배운다. 수업료는 없지만 고되다.',
    available: (g) => free(g) && !!towerHere(g),
    run(g, rng) {
      const t = TOWERS[here(g)];
      tired(g, 16); stress(g, 6);
      const before = circleOf(g);
      const k = teach(g, 1.4), i = gainStat(g, 'int', 0.5);
      let pay = '';
      if (circleOf(g) >= 2 && rng.chance(0.3)) { const w = 2 + circleOf(g); g.player.money += w; pay = `견습 몫으로 은화 ${w}닢을 받았다.`; }
      const scene = circleUpLine(g, before, t) || turn(g, 'mp_towerwork', TOWER_WORK.map((f) => f(t)));
      return join(scene, pay, pressLine(g), gains([up('마법', k), up('지능', i)]));
    },
  },
  {
    id: 'magic_bookshop', name: '헌책방에서 마법서 사기', icon: 'book',
    desc: '헌책방 구석에 마법서가 있을지 모른다. 값은 책마다 다르다.',
    available: (g) => free(g) && BOOK_TOWNS.has(here(g)) && nextBook(g) && g.player.money >= nextBook(g).price,
    run(g) {
      const b = nextBook(g), s = MP(g);
      g.player.money -= b.price; s.book = { name: b.name, cap: b.cap };
      log(g, `헌책방에서 ${J(b.name, '을/를')} 샀다`);
      return `헌책방 맨 아래 칸, 먼지 쌓인 더미에서 ${J(b.name, '을/를')} 찾았다. 은화 ${b.price}닢. 주인은 "그거 산 사람치고 마법사 된 사람 못 봤소" 하며 웃었다.`;
    },
  },
  {
    id: 'magic_book', name: '마법서 읽기', icon: 'book',
    desc: '사 둔 마법서를 혼자 읽는다. 글을 알면 더 빨리 늘지만, 책에 적힌 데까지만 배울 수 있다.',
    available: (g) => free(g) && !!MP(g).book,
    run(g) {
      const b = MP(g).book;
      tired(g, 8);
      if (skillOf(g) >= b.cap) { const k = gainSkill(g, 'magic', 0.2, 'int'); return join(BOOK_DONE(b.name), gains([up('마법', k)])); }
      const before = circleOf(g);
      const k = teach(g, 0.8 + Math.min(0.6, (g.player.skills.letters ?? 0) / 60)), l = gainSkill(g, 'letters', 0.4, 'int');
      return join(circleUpLine(g, before, b.name) || turn(g, 'mp_book', BOOK_READ.map((f) => f(b.name))), pressLine(g), gains([up('마법', k), up('글과 학문', l)]));
    },
  },
  {
    id: 'magic_alone', name: '혼자 마력 길 더듬기', icon: 'meditate',
    desc: '스승도 책도 없이 혼자 마력을 다뤄 본다. 아주 느리고, 가끔 마력에 덴다. 1서클 언저리까지가 혼자 갈 수 있는 끝이다.',
    available: (g) => free(g) && !teacherHere(g) && !towerHere(g) && !MP(g).book && !hedgeHere(g),
    run(g, rng) {
      tired(g, 10);
      const before = circleOf(g);
      if (rng.chance(skillOf(g) < 8 ? 0.08 : 0.05)) {
        injure(g, '마력에 덴 손', rng.int(1, 2)); stress(g, 10); strainUp(g, 8);
        const k = gainSkill(g, 'magic', 0.3, 'wil');
        return join(turn(g, 'mp_alone_hurt', ALONE_HURT), gains([up('마법', k)]));
      }
      const k = teach(g, skillOf(g) < 18 ? 0.9 : 0.3, 'wil'), w = gainStat(g, 'wil', 0.3);
      return join(circleUpLine(g, before, '혼자') || turn(g, 'mp_alone', ALONE), gains([up('마법', k), up('의지', w)]));
    },
  },
);
function nextBook(g) { const cur = MP(g).book?.cap ?? 0; return BOOKS.find((b) => b.cap > cur && b.cap > skillOf(g) + 3) ?? null; }

// ── 서클 문턱 장면: 기술이 문턱 바로 아래, 마력은 차 있다 ──
const gateN = (g) => { const n = circleOf(g) + 1; return n <= 6 && g.player.mana >= CIRCLE_MANA[n] && skillOf(g) >= CIRCLE_SKILL[n] - 3 && skillOf(g) < CIRCLE_SKILL[n] ? n : 0; };
const GATE_TEXT = [
  (n) => `요 며칠, 가슴속 원이 하나 더 그려지려다 끊어지기를 되풀이한다. ${n}서클의 문턱이다. 밀어 보면 열릴 것 같고, 잘못 밀면 무언가 터질 것 같다.`,
  (n) => `명상을 할 때마다 마력이 한 곳에서 맴돌다 흩어진다. 마법사들이 '문턱'이라고 부르는 그것, ${n}서클 앞이다.`,
  (n) => `손끝까지 차오른 마력이 고리를 이루려다 멈춘다. ${n}서클이 손 닿을 데 있다. 서두를지, 기다릴지.`,
];
const GATE_AGAIN = (n) => `또 ${n}서클의 문턱 앞이다. 지난번에 무엇이 모자랐는지는 몸이 기억한다.`;
EVENTS.push({
  id: 'magic_gate', weight: 40, cooldown: 6,
  cond: (g) => free(g) && playerAge(g) >= 12 && gateN(g) > 0 && mi(g) - MP(g).gateAt >= 8,
  prepare: (g) => { MP(g).gateAt = mi(g); const n = gateN(g); return { n, again: seen(g, `mp_gate_${n}`) > 0, t: !!teacherHere(g) || !!towerHere(g) }; },
  title: '서클의 문턱',
  text: (g, d) => { const n = d.n; if (d.__t) return d.__t; mark(g, `mp_gate_${n}`); d.__t = d.again ? GATE_AGAIN(n) : GATE_TEXT[(n - 1) % GATE_TEXT.length](n); return d.__t; },
  choices: [
    { label: '문을 민다', run: (g2, rng, d) => gatePush(g2, rng, d.n, false) },
    { label: '스승의 손을 빌린다', show: (g2, d) => d.t, run: (g2, rng, d) => gatePush(g2, rng, d.n, true) },
    { label: '서두르지 않는다', run: (g2) => { gainSkill(g2, 'magic', 0.6, 'wil'); gainStat(g2, 'wil', 0.4); return turn(g2, 'mp_gate_wait', ['문턱 앞에서 물러나 숨을 골랐다. 문은 거기 그대로 있을 것이다.', '억지로 밀지 않고 흐름을 다시 다듬었다. 다음에는 더 단단한 손으로 밀 것이다.']); } },
  ],
});
function gatePush(g, rng, n, helped) {
  const p = g.player;
  const ch = clamp((helped ? 0.6 : 0.4) + (p.stats.wil ?? 0) / 200 - (n - 1) * 0.06, 0.12, 0.85);
  if (rng.chance(ch)) {
    p.skills.magic = Math.max(skillOf(g), CIRCLE_SKILL[n] + 0.1);
    log(g, `문턱을 밀어 ${n}서클에 올랐다`);
    return turn(g, 'mp_gate_ok', [
      `숨을 멈추고 마력을 한 점에 모았다. 무언가 맑은 소리를 내며 맞물렸다. ${n}서클.`,
      `가슴속 원이 떨리다가, 하나 더 그려졌다. 땀이 등을 타고 흘렀다. ${n}서클에 올랐다.`,
    ]) + (helped ? ' 곁에서 지켜보던 스승이 고개를 끄덕였다.' : '');
  }
  p.skills.magic = Math.max(0, skillOf(g) - 1.5);
  if (!helped && n >= 2 && rng.chance(0.25)) {
    strainUp(g, 30); p.mana = Math.round(p.mana * 0.95); injure(g, '마력 폭주로 터진 핏줄', 3); stress(g, 20);
    log(g, `${n}서클 문턱에서 마력이 폭주했다`);
    return '밀어 넣은 마력이 고리를 이루지 못하고 거꾸로 쏟아졌다. 방 안의 촛불이 한꺼번에 터지고, 팔의 핏줄이 검게 부풀었다. 마력 폭주. 석 달은 마력을 건드리지 말라는 말을 들었다.';
  }
  injure(g, '마력에 덴 손', 1); stress(g, 8);
  return turn(g, 'mp_gate_fail', ['고리가 닫히기 직전에 흩어졌다. 손끝이 타는 듯 아팠다. 아직은 아니었다.', '문턱이 꿈쩍도 하지 않았다. 마력만 헛되이 흩어지고 머리가 깨질 듯 아팠다.']);
}

// ── 정체 장면: 마력은 다음 문턱의 두 배가 넘게 찼는데 기술이 두 해 넘게 그대로 ──
EVENTS.push({
  id: 'magic_stuck', weight: 18, cooldown: 24,
  cond: (g) => {
    if (!free(g) || playerAge(g) < 15) return false;
    const s = MP(g), n = nextGate(g);
    return g.player.mana >= CIRCLE_MANA[n] * 2 && s.skillAt && mi(g) - s.skillAt.at >= 24 && mi(g) - s.stuckAt >= 30;
  },
  prepare: (g) => { MP(g).stuckAt = mi(g); return { n: nextGate(g), where: !!teacherHere(g) || !!towerHere(g) || !!MP(g).book }; },
  title: '넘치는 마력, 따라오지 않는 손',
  text: (g, d) => d.__t ??= turn(g, 'mp_stuck', [
    `마력은 오래전에 ${d.n}서클의 그릇만큼 찼다. 그런데 술식을 다루는 손은 몇 해째 그대로다. 밤이면 몸속에서 갈 데 없는 마력이 웅웅거린다.`,
    '또 마력만 넘친다. 쓸 줄 모르는 힘은 무게일 뿐이다. 잠이 얕아지고, 가끔 손끝에서 불티가 튄다.',
  ]),
  choices: [
    { label: '넘치는 마력을 억지로 원에 밀어 넣는다', run: (g2, rng) => {
      if (rng.chance(0.6)) { const k = gainSkill(g2, 'magic', 4, 'wil'); return `며칠 밤을 새워 마력을 원 모양으로 짓눌렀다. 무언가 조금 길이 났다.${gains([up('마법', k)])}`; }
      strainUp(g2, 25); injure(g2, '마력에 덴 손', 2); stress(g2, 12); return '억지로 밀어 넣은 마력이 손바닥으로 터져 나왔다. 피부가 그을렸다. 혼자서는 안 되는 일이었다.';
    } },
    { label: '배울 곳을 찾아 나서기로 한다', show: (g2, d) => !d.where, run: (g2) => { MP(g2).seek += 2; return '이대로는 안 되겠다. 다음 달부터 마법을 아는 사람을 찾아 묻고 다니기로 했다.'; } },
    { label: '그냥 둔다', run: (g2) => { gainStat(g2, 'wil', 0.3); stress(g2, 3); return '넘치는 마력을 명상으로 가라앉혔다. 언젠가 길이 날 것이다. 아마도.'; } },
  ],
});

// 달마다: 떠돌이 스승이 떠날 때, 기술이 움직인 때 적기
HOOKS.endOfMonth.push((g) => {
  if (!g.player?.manaAwakened || !g.mpath) return;
  const s = g.mpath;
  const v = Math.floor(skillOf(g));
  if (!s.skillAt || v > s.skillAt.v) s.skillAt = { v, at: mi(g) };
  const p = s.teacher != null ? byId(g, s.teacher) : null;
  if (s.teacher != null && (!p || !p.alive)) { s.teacher = null; return; }
  if (p && p.role === 'mp_wanderer' && mi(g) >= s.until) {
    p.away = true;
    p.history.push({ y: g.date.year, m: g.date.month, text: '다시 길을 떠났다.' });
    s.teacher = null; s.seek = 0;
    log(g, `스승 ${J(p.name, '이/가')} 길을 떠났다`);
    g.news?.unshift?.({ text: `떠돌이 마법사 ${J(p.name, '이/가')} 다시 길을 떠났다. 떠나며 "배운 건 네 안에 있다"고만 했다.`, rel: 100 });
  }
});
HOOKS.heir.push((g) => { if (g.mpath) g.mpath = { ...MP({}), log: [] }; });

/** 화면용: 지금 배우는 곳, 다음 서클 문턱, 막혔으면 왜 */
export function magicPathInfo(g) {
  const p = g.player, s = MP(g);
  if (!p.manaAwakened) return { awakened: false, where: null, next: null, blocked: '마력이 아직 깨어나지 않았다.' };
  const c = circleOf(g), n = Math.min(9, c + 1);
  const t = teacherOf(g), tw = s.tower;
  const where = towerHere(g) ? { kind: 'tower', name: TOWERS[tw.place] }
    : teacherHere(g) ? { kind: 'teacher', name: t.name, until: s.until }
    : hedgeHere(g) ? { kind: 'hedge', name: '이 고장의 떠돌이 마법사' }
    : s.book ? { kind: 'book', name: s.book.name, cap: s.book.cap }
    : null;
  const needMana = CIRCLE_MANA[n], needSkill = CIRCLE_SKILL[n];
  const manaOk = p.mana >= needMana, skillOk = skillOf(g) >= needSkill;
  let blocked = null;
  if (!manaOk && !skillOk) blocked = '마력도 술식도 다음 문턱에 모자라다.';
  else if (!skillOk) blocked = where ? '마력은 찼다. 술식을 다루는 솜씨가 모자라다.' : '마력은 찼는데 가르쳐 줄 사람이 없다. 스승을 찾거나, 탑의 시험을 보거나, 헌책방을 뒤져 볼 것.';
  else if (!manaOk) blocked = '솜씨는 됐다. 마력이 더 자라야 한다 (명상).';
  return {
    awakened: true, circle: c, where, towerPlace: tw?.place ?? null, teacher: t ? fullName(t) : null,
    next: { circle: n, mana: Math.round(p.mana), needMana, skill: Math.round(skillOf(g) * 10) / 10, needSkill },
    press: Math.round(press(g) * 100) / 100, blocked, log: s.log.slice(-5),
  };
}
