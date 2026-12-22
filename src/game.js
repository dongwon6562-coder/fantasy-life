// 게임 상태와 한 달 진행.
import { J } from './narrative/text.js';
import { seenRecently, markSeen } from './rumor/seldom.js';
import { fixParents } from './narrative/parents.js';
import { fixSetting } from './narrative/setting.js';
import { makeRng } from './rng.js';
import { FAMILIES, START_YEAR, STATS, SKILLS, MONTHS, JOBS } from './data.js';
import {
  generateVillage, makePerson, simulateMonth, relevance, byId, living, ageYears, fullName,
  setNextId, getNextId, kill, bodyAgeOf,
} from './npc.js';
import { ACTIONS } from './actions.js';
import { pickEvent } from './events.js';
import { run as runHooks, HOOKS } from './hooks.js';
import { nextTurn } from './fit.js';

export function rngOf(game) { return makeRng(game.rngState); }

export function newGame({ name, sex, familyId, mode, seed, birth }) {
  const game = {
    version: 1,
    mode, // 'once' | 'free'
    rngState: { s: seed ?? Math.floor(Math.random() * 2 ** 31) },
    date: { year: START_YEAR, month: 3 },
    people: [],
    world: { famine: false, plague: false, famineMonths: 0, plagueMonths: 0 },
    news: [], // 이번 달 소식 (지난 달에 일어난 일 중 고른 것)
    chronicle: [], // 연대기: 모든 소식 { y, m, text, rel }
    lastResults: [], // 지난 달 내 행동 결과
    pendingEvent: null,
    over: false,
    birth: birth && typeof birth === 'object' ? birth : null, // 시작 때 고른 타고남 (src/heredity/가 읽고 지운다)
  };
  setNextId(1);
  const rng = rngOf(game);
  const fam = FAMILIES.find((f) => f.id === familyId);
  const lastName = rng.pick(fam.lastNames);

  game.people = generateVillage(rng);
  const fatherAge = rng.int(24, 34);
  const father = makePerson(rng, { sex: 'm', ageMonths: fatherAge * 12 + rng.int(0, 11), lastName, job: fam.fatherJob });
  const mother = makePerson(rng, { sex: 'f', ageMonths: (fatherAge - rng.int(0, 5)) * 12 + rng.int(0, 11), lastName, job: fam.motherJob });
  father.skill = rng.int(35, 65); mother.skill = rng.int(30, 60);
  father.spouseId = mother.id; mother.spouseId = father.id;
  father.known = mother.known = true;
  father.affection = mother.affection = 60;
  game.people.push(father, mother);
  const familyIds = [father.id, mother.id];

  if (rng.chance(0.55)) {
    const sib = makePerson(rng, { ageMonths: rng.int(2, 6) * 12 + rng.int(0, 11), lastName, fatherId: father.id, motherId: mother.id });
    sib.known = true; sib.affection = 40;
    father.childIds.push(sib.id); mother.childIds.push(sib.id);
    game.people.push(sib);
    familyIds.push(sib.id);
  }

  // 플레이어도 마을 사람 명단에 올린다 (시뮬레이션은 건너뛴다)
  const me = makePerson(rng, { sex, lastName, fatherId: father.id, motherId: mother.id });
  me.name = name;
  me.isPlayer = true;
  me.known = true;
  father.childIds.push(me.id); mother.childIds.push(me.id);
  game.people.push(me);

  // 모두가 아는 사람: 촌장, 사제
  for (const p of game.people) if (p.job === 'elder' || p.job === 'priest') p.known = true;

  // 재능: 능력치마다 성장 배율. 마력 잠재력은 대부분 낮고 드물게 높다.
  const talents = {};
  for (const s of STATS) talents[s.id] = Math.max(0.5, Math.min(1.8, rng.normal(1, 0.25)));
  // 마력을 느낄 만큼(0.18 이상)인 아이는 열에 넷쯤, 크게 될 재능(0.6 이상)은 스물에 하나쯤
  const manaPotential = Math.min(1, Math.pow(rng.next(), 3.5) * 1.15);

  const stats = {};
  for (const s of STATS) stats[s.id] = rng.int(1, 4) + (fam.statBias[s.id] ?? 0) * 0.3;
  const skills = {};
  for (const s of SKILLS) skills[s.id] = 0;

  game.player = {
    id: me.id,
    name, lastName, sex,
    familyId,
    familyIds,
    stats, skills, talents,
    manaPotential,
    manaAwakened: false,
    mana: 0,
    fatigue: 0,
    stress: 0,
    money: 0, // 내 주머니 (집안 돈과 별도)
    familyMoney: fam.money,
    injuries: [],
    alive: true,
  };
  runHooks('newGame', game, rng);
  game.nextId = getNextId();
  game.news = [{ text: `${J(fullName(father), '과/와')} ${mother.name}의 집에 아이가 태어났다. 이름은 ${name}.`, rel: 100 }];
  game.chronicle.push({ y: game.date.year, m: game.date.month, text: `${name}, ${fam.name}에서 태어나다.`, rel: 100 });
  me.history.push({ y: game.date.year, m: game.date.month, text: `${fam.name}에서 태어났다.` });
  return game;
}

export const me = (game) => byId(game, game.player.id);
// 몸에 지닌 돈: 모은 돈을 다 들고 다니지는 않는다. 강도·소매치기·도망칠 때 잃는 건 이만큼이다 (헤드, 15단계)
export const purse = (game) => Math.min(game.player.money, Math.round(30 + game.player.money * 0.12));
export const playerAgeMonths = (game) => me(game).ageMonths;
export const playerAge = (game) => Math.floor(playerAgeMonths(game) / 12);
export const family = (game) => FAMILIES.find((f) => f.id === game.player.familyId);
export const monthInfo = (game) => MONTHS[game.date.month - 1];

// 나이에 따른 한 달 행동 칸 수
export function slotsFor(game) {
  const a = playerAge(game);
  if (a < 3) return 0;
  if (a < 7) return 2;
  if (a < 12) return 3;
  return 4;
}

// 성장 배율: 어릴수록 빨리 큰다. 피로하면 덜 큰다.
export function growthFactor(game) {
  const a = bodyAgeOf(me(game));
  const age = a < 12 ? 1.25 : a < 18 ? 1.0 : a < 30 ? 0.7 : a < 45 ? 0.45 : 0.25;
  const f = game.player.fatigue;
  const fat = f > 80 ? 0.4 : f > 60 ? 0.7 : 1;
  return age * fat;
}

export function gainStat(game, id, base) {
  const p = game.player;
  // 높을수록 오르기 어렵다. 0.3: 한 달 행동 하나의 기본 성장 폭
  const g = 0.3 * base * p.talents[id] * growthFactor(game) * (1 - p.stats[id] / 125);
  p.stats[id] = Math.min(100, p.stats[id] + g);
  return g;
}
// 타고난 큰 재능이 그 기술을 빨리 늘게 한다 (src/heredity/가 바꾼다)
let skillBoost = () => 1;
export function setSkillBoost(fn) { skillBoost = typeof fn === 'function' ? fn : () => 1; }
export function gainSkill(game, id, base, statId) {
  const p = game.player;
  const helper = statId ? 0.7 + p.stats[statId] / 100 : 1;
  const g = 0.3 * base * helper * growthFactor(game) * skillBoost(game, id) * (1 - p.skills[id] / 120);
  p.skills[id] = Math.min(100, p.skills[id] + g);
  return g;
}

// 서클: 마력량과 마법 기술 둘 다 필요
export const CIRCLE_MANA = [0, 15, 40, 80, 140, 230, 360, 540, 800, 1200];
export const CIRCLE_SKILL = [0, 15, 30, 45, 60, 72, 84, 93, 98, 100];
export function circleOf(game) {
  const p = game.player;
  if (!p.manaAwakened) return 0;
  let c = 0;
  for (let i = 1; i < CIRCLE_MANA.length; i++) {
    if (p.mana >= CIRCLE_MANA[i] && p.skills.magic >= CIRCLE_SKILL[i]) c = i;
  }
  return c;
}

// 행동 고르기 → 이 달 보내기
export function endMonth(game, choices) {
  nextTurn(game);
  const rng = rngOf(game);
  const p = game.player;
  const results = [];
  const done = new Set();

  for (const c of choices) {
    const act = ACTIONS.find((a) => a.id === c.id);
    if (!act) continue;
    // 앞 칸에서 처지가 바뀌었으면(일자리를 잃었다, 끌려갔다, 갇혔다) 이 칸은 하지 못한다 (헤드: 갈래가 많아 생긴 오류 묶음)
    // 같은 일을 이미 이 달에 했으면 조용히 넘어가고, 다른 까닭이면 한 줄 남긴다.
    if (game.player.alive !== false && act.available && (!act.available(game) || blockOf(game, act))) {
      // 53단계 도우미3: 늘 같은 한 줄이라 한 삶에 백 번 넘게 떴다. 무엇이 바뀌었는지 짧게 말한다
      if (!done.has(act.id)) {
        const why = act.available(game) && blockOf(game, act) ? blockOf(game, act) : game.crime?.jailed ? '갇힌 몸이라 하지 못했다.' : game.life?.travel ? '길 위에 있어 하지 못했다.' : (game.player.fatigue ?? 0) > 85 ? '몸이 따라 주지 않아 하지 못했다.'
          : ['사정이 바뀌어 하지 못했다.', '앞의 일에 매여 손을 대지 못했다.', '마음먹었지만 이번 달엔 그럴 형편이 못 되었다.', '때를 놓쳤다. 다음 달로 미뤘다.'][(game.date.year * 12 + game.date.month + results.length) % 4];
        results.push({ name: act.name, text: why, skip: true });
      }
      continue;
    }
    done.add(act.id);
    const text = fixSetting(game, fixParents(game, act.run(game, rng, c)));
    if (text) results.push({ name: act.name, text, id: act.id }); // id: 화면 맨 위 그림을 고를 때 (art/sceneInterior.js sceneFor)
  }

  runHooks('afterActions', game, rng, results);

  const meP = me(game);
  meP.ageMonths += 1;

  // 아기 시절엔 행동 없이 자란다
  if (slotsFor(game) === 0) {
    for (const s of STATS) gainStat(game, s.id, 0.12);
  }

  // 마력: 15살 전엔 빠르게, 이후엔 느리게 계속 자란다
  const age = playerAge(game);
  if (p.manaAwakened) {
    const rate = age < 15 ? 0.9 : 0.12;
    p.mana += p.manaPotential * rate * (0.7 + rng.next() * 0.6);
  }

  // 부상: 시간이 지나면 낫지만 깊은 상처는 흉터로 남는다
  for (const inj of p.injuries) {
    inj.months -= 1;
    p.fatigue += 4;
    if (inj.months <= 0 && /물린|베인/.test(inj.name)) {
      me(game).history.push({ y: game.date.year, m: game.date.month, text: `${J(inj.name, '이/가')} 아물었지만 흉터가 남았다.` });
      (p.scars ??= []).push(inj.name);
    }
  }
  p.injuries = p.injuries.filter((i) => i.months > 0);

  // 피로와 스트레스 자연 회복
  p.fatigue = Math.max(0, p.fatigue - 12);
  p.stress = Math.max(0, p.stress - 6);

  // 과로하면 병이 난다
  if (p.fatigue > 85 && rng.chance(0.25)) {
    p.fatigue = 50;
    p.stress += 10;
    results.push({ name: '몸살', text: [ // 48단계: 한 줄뿐이라 오래 살면 수백 번 같은 줄이 떴다
      '무리한 탓에 앓아누웠다. 한동안 아무것도 못 했다.',
      '열이 올라 사흘을 끙끙 앓았다. 일어나니 다리에 힘이 하나도 없었다.',
      '온몸이 쑤시고 목이 부었다. 따뜻한 국물만 겨우 넘겼다.',
      '아침에 눈을 떴는데 몸이 말을 듣지 않았다. 쉬지 않고 달려온 값이었다.',
      '오한이 들어 이불을 두 겹 덮고도 떨었다. 며칠 동안 바깥을 보지 못했다.',
    ][(game.date.year * 12 + game.date.month) % 5] });
  }

  // 집안 살림: 가족의 벌이가 집안 돈이 된다
  const fam = game.player.familyIds.map((id) => byId(game, id)).filter((x) => x && x.alive && !x.away && x.job !== 'child');
  const income = fam.reduce((s, x) => s + (JOBS[x.job]?.income ?? 2), 0);
  // 살림이 넉넉할수록 씀씀이와 세금도 커진다 (집안 돈이 끝없이 쌓이지 않게)
  const upkeep = 2 + game.player.familyIds.length + (game.world.famine ? 4 : 0) + Math.floor(game.player.familyMoney * 0.03);
  p.familyMoney = Math.max(0, p.familyMoney + income - upkeep);

  // 세계 흐름
  worldTick(game, rng);

  // NPC 한 달
  const sim = simulateMonth(game, rng);
  runHooks('afterNpc', game, rng, sim);
  // 새로 태어난 동생은 가족에 넣는다
  for (const x of game.people) {
    if (!x.isPlayer && x.ageMonths === 0 && x.alive && (x.fatherId === game.player.familyIds[0])) {
      if (!game.player.familyIds.includes(x.id)) { game.player.familyIds.push(x.id); x.known = true; x.affection = 30; }
    }
  }

  // 날짜 넘기기
  game.date.month += 1;
  if (game.date.month > 12) { game.date.month = 1; game.date.year += 1; }

  // 이번 달 소식 고르기: 관계 × 사건 크기
  const scored = sim.map((e) => {
    const rel = Math.max(...e.who.map((id) => relevance(game, byId(game, id))));
    return { text: e.text, rel, score: rel * e.weight, small: !!e.small };
  });
  // 48단계: 'OO이 OO 일로 솜씨를 인정받는다는 말이 돈다' 같은 작은 소문(무게 1)은 아는 사람 것만 연대기에 남긴다 (한 달에 몇 줄씩 쌓여 큰 일을 덮었다)
  for (const e of scored) if (!e.small || e.rel >= 40) game.chronicle.push({ y: game.date.year, m: game.date.month, text: e.text, rel: e.rel });
  scored.sort((a, b) => b.score - a.score);
  const news = scored.filter((e) => e.rel >= 40 || e.score >= 16).slice(0, 4);
  // 소문으로 모르는 사람 이야기도 하나쯤
  const rumor = scored.find((e) => !news.includes(e) && rng.chance(0.5));
  if (rumor && news.length < 4) news.push(rumor);
  for (const w of game.worldNews ?? []) news.unshift(typeof w === 'string' ? { text: w, rel: 60 } : { ...w, rel: Math.max(60, w.rel ?? 0) }); // 53단계: 세상 소식은 {text, big, pl}로도 온다
  game.worldNews = [];
  // 53단계 도우미3: 내 사람 일·크게 터진 일이 아닌 소식은 두 해 안에 똑같이 들은 것이면 뺀다 (돌림병 돈다/잦아들었다, 이 달 마상 시합…)
  game.news = news.filter((n) => n.big || (n.rel >= 40 && n.rel !== 60) || !seenRecently(game, n.text, 24));
  for (const n of game.news) markSeen(game, n.text);
  game.lastResults = results;

  runHooks('afterMonth', game, rng);

  // 사건
  game.pendingEvent = pickEvent(game, rng);

  // 가족이 다 죽으면 고아
  checkPlayerState(game, rng);
  runHooks('endOfMonth', game, rng, results);
  game.nextId = getNextId();
  return results;
}

function worldTick(game, rng) {
  const w = game.world;
  game.worldNews = game.worldNews ?? [];
  if (w.famine) {
    w.famineMonths -= 1;
    if (w.famineMonths <= 0) { w.famine = false; game.worldNews.push(['흉년이 끝나 간다. 올해 밀은 제대로 여물었다.', '흉년이 끝나 간다. 들판에 다시 이삭이 고개를 숙인다.', '흉년이 끝나 간다. 곳간 바닥이 다시 보이지 않게 되었다.'][game.date.year % 3]); }
  } else if (game.date.month === 8 && rng.chance(0.12)) {
    w.famine = true; w.famineMonths = 10;
    game.worldNews.push(['여름 가뭄으로 밀이 말라 죽고 있다. 흉년이 들 것 같다.', '비 없는 여름이다. 밀 이삭이 여물기도 전에 하얗게 마른다. 흉년이 들 것 같다.', '밀밭에 깜부기병이 번졌다. 거둘 것이 반도 안 된다. 흉년이 들 것 같다.'][game.date.year % 3]);
  }
  if (w.plague) {
    w.plagueMonths -= 1;
    if (w.plagueMonths <= 0) { w.plague = false; game.worldNews.push('돌림병이 잦아들었다.'); }
  } else if (rng.chance(0.004)) {
    w.plague = true; w.plagueMonths = 4;
    game.worldNews.push('하르펜에서 돌림병이 돌기 시작했다는 소식이 들려온다.');
  }
}

function checkPlayerState(game, rng) {
  const p = game.player;
  // 아주 드물게 어른이 병으로 갑자기 죽는다 (한 번뿐인 삶의 무게).
  // 아이는 죽지 않는다: 이을 자식이 없을 때라 삶 전체가 바로 끝나 버려서, 처음 몇 분 만에 게임이 끝나는 일이 있었다.
  const age = playerAge(game);
  if (age < 16) return;
  let risk = 0.0002;
  if (game.world.plague) risk *= 4;
  if (p.fatigue > 90) risk *= 3;
  if (rng.chance(risk)) {
    p.alive = false;
    kill(game, me(game), '병');
    game.over = true;
  }
}

// 62단계 헤드: 지금 조건은 닿지만 돈·쉼 같은 까닭으로 해도 헛걸음일 일은 목록에서 빼고, 까닭과 함께 따로 보여 준다 (act.block: (g) => 까닭 | null)
const blockOf = (g, a) => { try { return a.block?.(g) || null; } catch { return null; } };
export function blockedActions(game) {
  return ACTIONS.filter((a) => a.block && a.available(game) && HOOKS.actionFilter.every((f) => f(game, a) !== false)).map((a) => ({ action: a, why: blockOf(game, a) })).filter((x) => x.why);
}
export function availableActions(game) {
  const list = ACTIONS.filter((a) => a.available(game) && !blockOf(game, a) && HOOKS.actionFilter.every((f) => f(game, a) !== false));
  // 여러 갈래의 잠금(감옥, 포로, 원정 등)이 겹쳐 할 일이 하나도 남지 않으면, 적어도 쉬기는 할 수 있게 (헤드)
  if (!list.length && slotsFor(game) > 0) return ACTIONS.filter((a) => a.id === 'rest');
  return list;
}

export function knownPeople(game) {
  return game.people.filter((x) => x.known && !x.isPlayer);
}

export { living, byId, ageYears, fullName };
