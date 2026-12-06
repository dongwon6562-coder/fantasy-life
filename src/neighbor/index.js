// 58단계 도우미2: 이웃의 삶 굴곡 (스스로 사는 이웃).
// 마을 어른들이 해마다 한 번(사람마다 다른 달) 제 삶의 굽이를 맞는다. 플레이어가 없어도 일어난다.
// - 일: 날품팔이가 견습에 들고, 견습이 장인이 되고, 사냥꾼이 다리를 다쳐 약초를 캐고, 모험가가 돌아와 밭을 간다
// - 가게: 돈을 모은 이웃이 가게를 내고, 장사가 크게 일어나거나 문을 닫고 날품으로 돌아간다
// - 형편: 빚을 지거나 뜻밖의 돈이 들어온다
// - 사람 사이: 이웃끼리 다투고 몇 해 뒤 화해한다. 홀로 된 사람이 재혼한다
// - 떠남과 돌아옴: 일을 찾아 떠났다가 몇 해 뒤 돌아온다(잘 되어서, 빈손으로)
// - 늙으면 일을 자식에게 넘기고 가산을 나눈다
// 모든 굽이는 그 사람 수첩(history)에 남고, 소식(sim)으로 퍼지고, p.turns에 최근 다섯이 남는다.
// 아는 사람이면 찾아와 제 입으로 전한다(caller 'cl_news' turn, caller가 읽는다).
// 난수는 게임 난수가 아닌 제 난수(ownRng). 화면 연결점: neighborTurns(g, p), villageTurns(g)
import { J } from '../narrative/text.js';
import { HOOKS } from '../hooks.js';
import { JOBS } from '../data.js';
import { byId, ageYears, living, fullName } from '../npc.js';
import { makeRng } from '../rng.js';

const mi = (g) => g.date.year * 12 + g.date.month;
const ownRng = (g, salt = 0) => makeRng({ s: ((g.rngState?.s ?? 977) ^ Math.imul(mi(g) * 211 + salt + 71, 2654435761)) | 0 });
const has = (p, t) => p.traits?.includes(t);
const jobName = (id) => JOBS[id]?.name ?? '일꾼';
const SHOP = { shopkeeper: '잡화점', baker: '빵집', innkeeper: '여관', merchant: '행상' };
const CRAFT = ['smith', 'carpenter', 'baker', 'weaver', 'miller'];
const SWITCH = {
  hunter: ['herbalist', 'farmer', 'laborer'], guard: ['farmer', 'carpenter', 'hunter'], adventurer: ['guard', 'hunter', 'farmer'],
  farmer: ['carpenter', 'laborer', 'hunter', 'miller'], weaver: ['merchant', 'farmer'], cook: ['baker', 'farmer'],
  laborer: ['farmer', 'hunter', 'guard'], herbalist: ['farmer'], carpenter: ['farmer'], smith: ['farmer'], miller: ['farmer'],
};
const WHY_SWITCH = {
  hunter: '사냥하다 다리를 다친 뒤로', guard: '경비 일에 지쳐', adventurer: '함께 다니던 동료를 잃고', farmer: '밭이 해마다 작게 느껴져',
  weaver: '베틀 삯이 떨어져', cook: '남의 부엌이 답답해서', laborer: '날품이 지긋지긋해서', herbalist: '약초 값이 떨어져',
  carpenter: '손목이 상해서', smith: '불 앞의 일이 버거워져서', miller: '방앗간 세가 올라서',
};

function fresh() { return { log: [], tally: {} }; }
export const NS = (g) => (g.neighbor ??= fresh());
HOOKS.newGame.push((g) => { g.neighbor = fresh(); });
HOOKS.migrate.push((g) => {
  g.neighbor = Object.assign(fresh(), g.neighbor && typeof g.neighbor === 'object' ? g.neighbor : {});
  if (!Array.isArray(g.neighbor.log)) g.neighbor.log = [];
  if (!g.neighbor.tally || typeof g.neighbor.tally !== 'object') g.neighbor.tally = {};
});

/* ---------- 기록 ---------- */
// visit: 그 사람이 찾아와 제 입으로 전할 때 쓰는 줄 ("~했다고 했다")
function turn(g, sim, p, kind, note, news, visit, weight = 2) {
  const s = NS(g), y = g.date.year, m = g.date.month;
  p.history.push({ y, m, text: note });
  p.turns = [...(p.turns ?? []), { y, m, kind, text: note, visit }].slice(-5);
  p.turnTold = false;
  // 59단계: 모르는 이웃의 굽이는 작은 소문으로만(한 달에 소문 한 줄 자리를 다툰다). 아는 사람 굽이만 소식 칸에 오른다
  const close = p.known || (g.player?.familyIds ?? []).includes(p.id);
  sim.push(close ? { text: news, who: [p.id], weight } : { text: news, who: [p.id], weight: 1, small: true });
  s.log.unshift({ y, m, kind, who: p.id, text: news });
  if (s.log.length > 16) s.log.length = 16;
  s.tally[kind] = (s.tally[kind] ?? 0) + 1;
}
const setJob = (p, job, skill) => { p.job = job; if (skill != null) p.skill = Math.max(p.skill ?? 0, skill); };

/* ---------- 한 해 한 번, 한 사람의 굽이 ---------- */
function options(g, p, rng) {
  const age = ageYears(p), w = p.wealth ?? 0, o = [];
  const nb = (p.nb ??= {});
  const place = p.place ?? 'ern';
  const near = (q) => q && q.alive && !q.away && !q.isPlayer && (q.place ?? 'ern') === place;
  if (!nb.retired) {
    if (p.job === 'apprentice' && (p.skill ?? 0) >= 22) o.push(['craft_up', 4]);
    if (p.job === 'laborer' && age <= 35) o.push(['apprentice', 0.8 + (has(p, 'diligent') ? 1 : 0)]);
    if (!SHOP[p.job] && w >= 90 && age >= 22 && age <= 55) o.push(['open_shop', 0.9 + (has(p, 'ambitious') ? 1.5 : 0) + (has(p, 'content') ? -0.6 : 0)]);
    if (SHOP[p.job]) o.push(['shop_fail', w < 30 ? 2.5 : w < 150 ? 0.9 : w < 400 ? 0.6 : 0.3]);
    if (SHOP[p.job] || (CRAFT.includes(p.job) && (p.skill ?? 0) >= 30)) o.push(['shop_boom', ((p.skill ?? 0) >= 30 ? 1.2 : 0.7) + (has(p, 'ambitious') ? 1 : 0) + (w >= 150 && w < 600 ? 1 : 0)]); // 그럭저럭 되는 가게가 몇 해째 그대로이던 것
    if (SWITCH[p.job] && age <= 55) o.push(['switch', 0.4]);
    if (w >= 400) o.push(['big_loss', 2.5]);
  }
  if (w >= -10 && w < 80) o.push(['debt', 1.6 * (g.world?.famine ? 2 : 1) + (has(p, 'drunkard') ? 1 : 0)]);
  if (w > -100 && w < 150) o.push(['windfall', 1.1]);
  if (w < -30) o.push(['debt_clear', 2]);
  const foe = byId(g, nb.foe);
  if (foe?.alive && mi(g) - (nb.foeAt ?? 0) >= 18) o.push(['reconcile', 1.5]);
  else if (!nb.foe && age >= 18) o.push(['quarrel', has(p, 'cruel') || has(p, 'greedy') ? 1 : 0.5]);
  if (!p.spouseId && age >= 25 && age <= 62 && (nb.wed || age >= 36) && singlesFor(g, p).length) o.push(['remarry', nb.wed ? 5 : 2]);
  // 가까운 사람(정 40 넘음, 후견인)은 훌쩍 떠나지 않는다: 벗·스승 갈래가 그 사람을 붙들고 있다
  if (!p.spouseId && age >= 18 && age <= 45 && !nb.left && !(p.known && (p.affection ?? 0) >= 40) && g.inherit?.guardian !== p.id && !(g.player?.familyIds ?? []).some((id) => id === p.fatherId || id === p.motherId)) o.push(['leave', has(p, 'ambitious') ? 0.7 : 0.25]); // 조카(내 형제의 아이)는 집안을 이을 수도 있어 붙든다
  if (age >= 56 && !nb.retired && heirKid(g, p, near)) o.push(['hand_down', 5]);
  if (age >= 60 && nb.retired && w >= 150) o.push(['give_away', 3]);
  return o;
}
function singlesFor(g, p) {
  const place = p.place ?? 'ern', a = ageYears(p);
  return living(g).filter((q) => !q.isPlayer && !q.away && !(g.player?.familyIds ?? []).includes(q.id) && q.id !== p.id && q.sex !== p.sex && !q.spouseId && q.job !== 'child'
    && (q.place ?? 'ern') === place && Math.abs(ageYears(q) - a) <= 12 && (ageYears(q) >= 36 || (q.nb?.wedBefore && ageYears(q) >= 25)) // 젊은 혼처는 마을 혼인 쪽 몫으로 남긴다
    && !(q.fatherId != null && q.fatherId === p.fatherId) && !(p.childIds ?? []).includes(q.id) && !(q.childIds ?? []).includes(p.id));
}
function heirKid(g, p, near) {
  return (p.childIds ?? []).map((id) => byId(g, id)).filter((k) => near(k) && ageYears(k) >= 18 && k.job !== 'child' && !k.isPlayer)
    .sort((a, b) => b.ageMonths - a.ageMonths)[0] ?? null;
}

function act(g, sim, p, kind, rng) {
  const nb = (p.nb ??= {}), n = fullName(p), place = p.place ?? 'ern';
  const near = (q) => q && q.alive && !q.away && !q.isPlayer && (q.place ?? 'ern') === place;
  switch (kind) {
    case 'craft_up': {
      const to = rng.pick(['smith', 'carpenter', 'weaver', 'baker']);
      setJob(p, to, 30);
      return turn(g, sim, p, kind, `견습을 마치고 ${J(jobName(to), '으로/로')} 홀로 섰다.`, `${J(n, '이/가')} 견습을 마치고 ${J(jobName(to), '으로/로')} 홀로 섰다. 첫 일감은 이웃들이 앞다투어 맡겼다.`, `견습을 마치고 ${jobName(to)} 간판을 걸었다고 했다. 손바닥 굳은살을 보여 주었다.`, 2);
    }
    case 'apprentice': {
      setJob(p, 'apprentice', 8);
      return turn(g, sim, p, kind, '날품을 그만두고 공방 견습으로 들어갔다.', `날품을 팔던 ${J(n, '이/가')} 공방 견습으로 들어갔다. 나이 먹고 무슨 견습이냐는 말도 들었다.`, '날품을 그만두고 공방 견습으로 들어갔다고 했다. 나이 먹고 빗자루질부터 다시 한다며 웃었다.', 1);
    }
    case 'open_shop': {
      const to = (p.wealth ?? 0) >= 220 && rng.chance(0.4) ? 'innkeeper' : rng.pick(['shopkeeper', 'baker', 'merchant']);
      const cost = Math.min(p.wealth - 10, rng.int(60, 120));
      p.wealth -= cost; setJob(p, to, 15);
      nb.shop = { kind: to, since: g.date.year, from: nb.shop?.from ?? null };
      const what = SHOP[to];
      return turn(g, sim, p, kind, `모은 돈 은화 ${cost}닢으로 ${to === 'merchant' ? '나귀와 짐을 사 행상을 나섰다' : `${what}을 열었다`}.`,
        to === 'merchant' ? `${J(n, '이/가')} 모은 돈으로 나귀를 사서 행상을 나섰다.` : `${J(n, '이/가')} 마을 어귀에 ${J(what, '을/를')} 열었다. 문 앞에 새 간판이 걸렸다.`,
        to === 'merchant' ? '모은 돈을 털어 나귀 한 마리를 샀다고 했다. 이제 고개 너머 장까지 다닌다고.' : `모은 돈을 털어 ${J(what, '을/를')} 열었다고 했다. 한번 들르라고, 첫 손님은 깎아 주겠다고.`, 3);
    }
    case 'shop_fail': {
      const what = SHOP[p.job] ?? '가게', loss = rng.int(30, 80);
      p.wealth -= loss; setJob(p, 'laborer'); nb.shop = null;
      return turn(g, sim, p, kind, `${J(what, '이/가')} 기울어 문을 닫았다. 빚 은화 ${loss}닢을 지고 날품을 판다.`,
        `${n}의 ${J(what, '이/가')} 끝내 문을 닫았다. 빚쟁이가 집 앞을 서성인다는 말이 돈다.`, `${J(what, '을/를')} 닫았다고 했다. 빚이 남아 요새는 남의 밭에서 날품을 판다고. 눈을 잘 마주치지 못했다.`, 3);
    }
    case 'shop_boom': {
      const gain = rng.int(220, 520);
      p.wealth += gain;
      return turn(g, sim, p, kind, `장사가 크게 일어 은화 ${gain}닢을 벌었다.`, `${n}의 ${SHOP[p.job] ?? jobName(p.job)} 일이 크게 일어났다. 하르펜 상인과 큰 거래를 텄다고 한다.`, '하르펜 상인과 큰 거래를 텄다고 했다. 새 외투를 입고 왔다.', 3);
    }
    case 'big_loss': {
      const loss = Math.floor((p.wealth ?? 0) * rng.float(0.35, 0.6)), why = rng.pick(['짐을 실은 마차가 산적에게 털려', '창고에 불이 나', '믿고 맡긴 동업자가 돈을 들고 사라져', '하르펜 상회가 망하며 외상값을 떼여']);
      p.wealth -= loss;
      return turn(g, sim, p, kind, `${why} 은화 ${loss}닢을 잃었다.`, `${n}에게 큰 손해가 났다. ${why} 목돈이 날아갔다고.`, `${why} 크게 손해를 봤다고 했다. 그래도 가게 문은 연다고.`, 2);
    }
    case 'switch': {
      const why = WHY_SWITCH[p.job] ?? '', from = jobName(p.job), to = rng.pick(SWITCH[p.job]);
      setJob(p, to, 6);
      return turn(g, sim, p, kind, `${why} ${from} 일을 접고 ${J(jobName(to), '이/가')} 되었다.`, `${J(n, '이/가')} ${from} 일을 접고 ${jobName(to)} 일을 시작했다.`, `${why} ${from} 일을 그만두었다고 했다. 이제 ${jobName(to)} 일을 배운다고.`, 2);
    }
    case 'debt': {
      const loss = rng.int(50, 100), why = rng.pick(['아이가 앓아 약값을 대느라', '빌려준 돈을 떼여', '소가 죽어', '노름판에서', '지붕이 무너져']);
      p.wealth -= loss;
      return turn(g, sim, p, kind, `${why} 빚을 졌다.`, `${J(n, '이/가')} ${why} 빚을 졌다고 한다.`, `${why} 빚을 졌다고 했다. 갚을 길을 찾는 중이라고.`, 1);
    }
    case 'debt_clear': {
      p.wealth = Math.max(p.wealth, 0) + rng.int(5, 30);
      return turn(g, sim, p, kind, '몇 해 걸려 빚을 다 갚았다.', `${J(n, '이/가')} 마침내 빚을 다 갚았다. 빚쟁이 집 문을 제 발로 두드려 마지막 돈을 내밀었다고.`, '마침내 빚을 다 갚았다고 했다. 어깨가 한결 가벼워 보였다.', 1);
    }
    case 'windfall': {
      const gain = rng.int(140, 260), why = rng.pick(['먼 친척이 남긴 유산으로', '밭을 갈다 옛 은화 항아리를 캐내', '풍년에 곡식을 제값에 팔아', '하르펜 상인에게 땅을 비싸게 넘겨']);
      p.wealth += gain;
      return turn(g, sim, p, kind, `${why} 은화 ${gain}닢이 생겼다.`, `${J(n, '이/가')} ${why} 목돈을 쥐었다는 소문이다.`, `${why} 목돈이 생겼다고 했다. 무엇에 쓸지 아직 못 정했다고.`, 2);
    }
    case 'quarrel': {
      const fam = new Set(g.player?.familyIds ?? []);
      const pool = living(g).filter((q) => near(q) && !fam.has(q.id) && q.id !== p.id && q.job !== 'child' && !q.nb?.foe && q.id !== p.spouseId && !(p.childIds ?? []).includes(q.id) && ageYears(q) >= 18);
      if (!pool.length) return;
      const q = rng.pick(pool), why = rng.pick(['밭 경계 돌을 두고', '물길을 두고', '빌린 돈을 두고', '아이들 싸움 끝에', '혼담이 깨진 일로', '술자리 말 한마디로']);
      nb.foe = q.id; nb.foeAt = mi(g); (q.nb ??= {}).foe = p.id; q.nb.foeAt = mi(g);
      q.history.push({ y: g.date.year, m: g.date.month, text: `${why} ${J(p.name, '과/와')} 크게 다투었다.` });
      return turn(g, sim, p, kind, `${why} ${J(q.name, '과/와')} 크게 다투었다. 서로 말을 끊었다.`, `${J(n, '과/와')} ${J(fullName(q), '이/가')} ${why} 크게 다투었다. 장터에서 멱살까지 잡았다고.`, `${why} ${J(q.name, '과/와')} 크게 다투었다고 했다. 다시는 안 본다고, 몇 번이나 말했다.`, 2);
    }
    case 'reconcile': {
      const q = byId(g, nb.foe);
      nb.foe = null; if (q?.nb) q.nb.foe = null;
      const how = rng.pick(['장례 자리에서 먼저 손을 내밀어', '흉년에 곡식을 나누며', '아이들 혼사 이야기가 오가며', '사제가 사이에 서서']);
      if (q) q.history.push({ y: g.date.year, m: g.date.month, text: `${J(p.name, '과/와')} 화해했다.` });
      return turn(g, sim, p, kind, `${how} ${J(q?.name ?? '그 사람', '과/와')} 화해했다.`, `오래 말을 끊었던 ${J(n, '과/와')} ${J(q?.name ?? '이웃', '이/가')} ${how} 화해했다.`, `${how} ${J(q?.name ?? '그 사람', '과/와')} 화해했다고 했다. 몇 해를 왜 그랬나 싶다고.`, 1);
    }
    case 'remarry': {
      const q = rng.pick(singlesFor(g, p));
      if (!q) return;
      p.spouseId = q.id; q.spouseId = p.id; nb.wed = true; (q.nb ??= {}).wed = true;
      const wife = p.sex === 'f' ? p : q, hus = p.sex === 'f' ? q : p;
      wife.lastName = hus.lastName;
      const again = nb.wedBefore || q.nb?.wedBefore;
      q.history.push({ y: g.date.year, m: g.date.month, text: `${J(p.name, '과/와')} 혼인했다.` });
      return turn(g, sim, p, kind, `${again ? '홀로 된 지 몇 해 만에 ' : '늦은 나이에 '}${J(q.name, '과/와')} 혼인했다.`, `${J(n, '이/가')} ${again ? '홀로 된 지 몇 해 만에 ' : '늦은 나이에 '}${J(q.name, '과/와')} 조촐한 혼례를 올렸다.`, `${J(q.name, '과/와')} 혼인하기로 했다고 했다. 쑥스러운지 자꾸 딴 데를 보았다.`, 3);
    }
    case 'leave': {
      const to = rng.pick(['하르펜', '왕도', '항구', '광산 마을']);
      p.away = true; nb.left = { at: mi(g), to };
      return turn(g, sim, p, kind, `일거리를 찾아 ${J(to, '으로/로')} 떠났다.`, `${J(n, '이/가')} 일거리를 찾아 ${J(to, '으로/로')} 떠났다. 몇 해 안에 돌아오겠다고 했다.`, `${J(to, '으로/로')} 떠난다고 했다. 몇 해 안에 꼭 돌아오겠다고.`, 2);
    }
    case 'hand_down': {
      const k = heirKid(g, p, near);
      if (!k) return;
      const from = jobName(p.job), took = k.job !== p.job && p.job !== 'laborer' && p.job !== 'apprentice';
      if (took) { if (SHOP[p.job]) k.nb = { ...(k.nb ?? {}), shop: { kind: p.job, since: g.date.year, from: p.id } }; setJob(k, p.job, Math.min(60, (p.skill ?? 20) * 0.6)); }
      const kids = (p.childIds ?? []).map((id) => byId(g, id)).filter((c) => c?.alive && !c.isPlayer && c.job !== 'child');
      const share = Math.max(0, Math.floor((p.wealth ?? 0) * 0.6));
      if (share > 0 && kids.length) { p.wealth -= share; for (const c of kids) c.wealth = (c.wealth ?? 0) + Math.floor(share / kids.length); }
      nb.retired = true; nb.shop = null;
      k.history.push({ y: g.date.year, m: g.date.month, text: took ? `${p.sex === 'f' ? '어머니' : '아버지'}의 ${from} 일을 물려받았다.` : '늙은 부모의 살림을 넘겨받았다.' });
      return turn(g, sim, p, kind, took ? `${from} 일을 ${k.name}에게 넘기고 물러났다.` : `살림을 ${k.name}에게 넘기고 물러났다.`,
        took ? `${J(n, '이/가')} ${from} 일을 ${k.name}에게 물려주고 물러났다.` : `늙은 ${J(n, '이/가')} 살림을 자식들에게 나눠 주고 물러났다.`, `이제 ${from} 일은 ${J(k.name, '이/가')} 한다고 했다. 할 일이 없으니 하루가 길다고.`, 2);
    }
    case 'give_away': {
      const gift = Math.floor((p.wealth ?? 0) * 0.7);
      p.wealth -= gift;
      return turn(g, sim, p, kind, `모은 돈 은화 ${gift}닢을 예배당과 손주들에게 나눠 주었다.`, `늙은 ${J(n, '이/가')} 모은 돈을 예배당과 손주들에게 나눠 주었다.`, '모은 돈을 다 나눠 주었다고 했다. 가지고 갈 것도 아니라며.', 1);
    }
    default: return;
  }
}

// 떠난 사람이 돌아온다 (이 갈래가 떠나보낸 사람만: 다른 떠남·돌아옴은 마을 갈래 몫)
function comeBack(g, sim, p, rng) {
  const nb = (p.nb ??= {}), n = fullName(p), to = nb.left?.to ?? '먼 곳';
  p.away = false; nb.left = { ...nb.left, back: mi(g) };
  if (rng.chance(0.45)) {
    const gain = rng.int(150, 380);
    p.wealth = Math.max(p.wealth ?? 0, 0) + gain;
    if (rng.chance(0.5)) setJob(p, rng.pick(['merchant', 'shopkeeper', 'carpenter', 'smith']), 25);
    return turn(g, sim, p, 'back_rich', `${to}에서 돈을 벌어 돌아왔다. ${jobName(p.job)} 일을 한다.`, `${J(to, '으로/로')} 떠났던 ${J(n, '이/가')} 돌아왔다. 좋은 옷에 은화 주머니가 묵직하다.`, `${to}에서 돌아왔다고 했다. 고생은 했어도 손해 본 장사는 아니었다고.`, 3);
  }
  p.wealth = Math.min(p.wealth ?? 0, 10) - rng.int(0, 30);
  setJob(p, rng.chance(0.5) ? 'laborer' : 'farmer');
  return turn(g, sim, p, 'back_poor', `${to}에서 빈손으로 돌아왔다.`, `${J(to, '으로/로')} 떠났던 ${J(n, '이/가')} 빈손으로 돌아왔다. 말수가 줄었다.`, `${to}에서 돌아왔다고 했다. 거기서 있었던 일은 말하고 싶지 않다고.`, 2);
}

HOOKS.afterNpc.push((g, _rng, sim) => {
  if (!sim) return;
  const m = g.date.month, rng = ownRng(g, 3);
  const fam = new Set([...(g.player?.familyIds ?? []), byId(g, g.player?.id)?.spouseId].filter((x) => x != null));
  for (const p of living(g)) {
    // 내 식구는 식구 갈래(kin·filial·stepfamily)가 맡는다
    if (p.isPlayer || p.job === 'child' || (p.id % 12) + 1 !== m || fam.has(p.id)) continue;
    if (p.employer != null && p.employer === g.player?.id) continue; // 내가 부리는 사람은 일손 갈래(hire)가 맡는다
    if (p.spouseId) (p.nb ??= {}).wed = true;
    if (p.nb?.wed && !p.spouseId) p.nb.wedBefore = true;
    if (p.away) {
      if (p.nb?.left && !p.nb.left.back && mi(g) - p.nb.left.at >= 24 && ageYears(p) < 65 && rng.chance(0.3)) comeBack(g, sim, p, rng);
      continue;
    }
    const age = ageYears(p);
    if (age < 16 || age > 78) continue;
    const base = 0.34 + (has(p, 'ambitious') ? 0.08 : 0) - (has(p, 'content') ? 0.06 : 0);
    if (!rng.chance(base)) continue;
    const o = options(g, p, rng).filter(([, w]) => w > 0);
    if (!o.length) continue;
    let r = rng.next() * o.reduce((a, [, w]) => a + w, 0), pick = o[0][0];
    for (const [k, w] of o) { r -= w; if (r <= 0) { pick = k; break; } }
    act(g, sim, p, pick, rng);
  }
});

/* ---------- 화면 연결점 ---------- */
// 한 사람의 최근 굽이 (새것 먼저)
export function neighborTurns(g, p) {
  return (p?.turns ?? []).slice().reverse().map((t) => ({ y: t.y, m: t.m, kind: t.kind, text: t.text }));
}
// 마을의 최근 굽이 (새것 먼저, 아는 사람 것에 known 표시)
export function villageTurns(g, n = 8) {
  return NS(g).log.slice(0, n).map((x) => ({ ...x, known: !!byId(g, x.who)?.known }));
}
// 점검용
export const _test = { act, comeBack, options, singlesFor };
