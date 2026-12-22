// 57단계 도우미3: 대를 넘어 달라진 세상. 상태는 g.aftergen 하나.
// - 대를 이으면 '아버지(어머니) 때와 달라진 것'을 몇 줄 보여 준다(장면 gen_world): 시대, 그사이 나온 것(이 고장에 들어온 것의 모습),
//   왕좌와 영주, 전쟁, 빵값, 고장 사람 수, 다 지은 큰 공사. 어린 상속자는 열다섯이 된 해에 본다.
// - 그사이 나온 기술이 내 일에 닿으면(일의 기술 갈래가 같으면) 한 줄 적는다(AFTER_TECH).
// - 가문이 세상에 남긴 흔적(큰 기부·머릿돌 이름·고장에 남은 좋은 이름과 나쁜 이름)을 대를 이을 때 적어 두고,
//   다음 대가 그 고장에 가면 그 흔적이 사건으로 돌아온다(장면 gen_mark). 사람에게 진 빚은 echo가, 고장이 기억하는 이름은 여기서.
// 화면용: genInfo(g) { gen, since, who, lines, marks }. 고르기 장면에는 pendingEvent.stake/loses.
// 공용 afterMonth rng는 쓰지 않는다(ownRng).
import { HOOKS } from '../hooks.js';
import { J } from '../narrative/text.js';
import { me, playerAge, gainStat } from '../game.js';
import { PLACES } from '../places.js';
import { makeRng } from '../rng.js';
import { L, isAdult, traveling, defineScene, queueScene, sceneQueued, note, stress, spend, canSpend } from '../adventure/core.js';
import { isJailed } from '../crime.js';
import { ERAS, rulerName, lordName, atWar, priceIndex } from '../world.js';
import { TECH } from '../techtree/nodes.js';
import { AFTER_TECH } from '../techtree/grow.js';
import { reachedAt } from '../techspread/state.js';
import { popOf } from '../migrate/state.js';
import { WORKS, doneWorks } from '../works/state.js';
import { WORK } from '../jobs.js';
import { deed, reputeState, goodness } from '../repute/index.js';
import { bigPrice } from '../spend/index.js';

const mi = (g) => g.date.year * 12 + g.date.month;
const placeName = (pl) => PLACES[pl]?.name ?? '먼 고장';
const ownRng = (g, salt = 0) => makeRng({ s: ((g.rngState?.s ?? 577) ^ Math.imul(mi(g) * 131 + salt + 57, 2654435761)) | 0 });
const free = (g) => isAdult(g) && !traveling(g) && !isJailed(g) && !g.over && !L(g).heirPending && !g.bondage?.slave && !g.explore?.exp && !g.army?.campaign && !g.army?.captive && !g.exile?.banish;
const inv = (g) => g.history?.inventions ?? [];
const MARK_MAX = 12;

export function AG(g) {
  g.aftergen ??= {};
  const s = g.aftergen;
  s.snap ??= null;      // 이 대가 집안을 맡았을 때의 세상
  s.lines ??= [];       // 지난번 대를 이을 때 본 '달라진 것'
  s.since ??= null;     // 그 비교의 앞 해
  s.who ??= null;       // 비교한 앞 사람 부르는 말
  s.pending ??= null;   // 어린 상속자: 열다섯에 보여 줄 앞 세상
  s.marks ??= [];       // [{ kind, place, what, who, name, gen, y, used }]
  s.markAt ??= -999;
  s.touched ??= [];     // 내 일에 닿았다고 적은 기술 id
  return s;
}

/* ---------- 세상 한 장 찍어 두기 ---------- */
function snapOf(g) {
  const pops = {};
  for (const pl of Object.keys(PLACES)) if (!PLACES[pl].hidden) pops[pl] = popOf(g, pl);
  return {
    y: g.date.year, era: g.realm?.era ?? 0, inv: [...inv(g)], ruler: rulerName(g), lord: lordName(g),
    war: atWar(g), bread: priceIndex(g), pops, works: doneWorks(g), name: g.player?.name ?? '', sex: me(g)?.sex ?? g.player?.sex ?? 'm',
  };
}

// 일 → 기술 갈래 (일의 솜씨로 어림한다)
const SKILL_FIELD = { farming: 'farm', hunting: 'farm', herbs: 'heal', healing: 'heal', cooking: 'farm', trade: 'city', sailing: 'sea', letters: 'letters', music: 'letters', sword: 'war', smithing: 'craft', building: 'city', magic: 'magic', alchemy: 'magic' };
const fieldOfJob = (g) => { const j = L(g).job; const sk = j ? WORK[j.id]?.skill : null; return sk ? SKILL_FIELD[sk] ?? null : null; };
const FIELD_TAIL = {
  farm: '밭일과 들일이 그만큼 달라졌다.', craft: '공방에서 하는 일의 손놀림이 바뀌었다.', magic: '마법을 쓰는 일의 셈이 달라졌다.', letters: '글을 다루는 일의 품이 줄었다.',
  sea: '뱃일의 길이 달라졌다.', war: '칼과 창을 드는 일의 모양이 바뀌었다.', city: '거리에서 벌어먹는 일이 그만큼 달라졌다.', heal: '아픈 사람을 돌보는 일의 손이 바뀌었다.',
};

/* ---------- 달라진 것 몇 줄 ---------- */
const eraTail = (e) => (ERAS[e]?.desc ?? '').split('. ')[0].replace(/\.$/, '');
export function changedLines(g, s, who) {
  if (!s) return [];
  const out = [];
  const era = g.realm?.era ?? 0, here = L(g).place;
  if (era > s.era) out.push(`${who} 때는 ${ERAS[s.era]?.name ?? '옛 시대'}였다. 이제는 ${J(ERAS[era]?.name ?? '새 시대', '이다/다')}. ${eraTail(era)}.`);
  const fresh = inv(g).filter((id) => TECH[id] && !s.inv.includes(id));
  if (fresh.length) {
    const fld = fieldOfJob(g);
    const seen = fresh.filter((id) => reachedAt(g, id, here));
    const pick = [...seen.filter((id) => TECH[id].field === fld), ...seen.filter((id) => TECH[id].big), ...seen].filter((v, i, a) => a.indexOf(v) === i).slice(0, 2);
    out.push(`${J(who, '이/가')} 집안을 맡은 뒤로 세상에 새로 나온 것이 ${fresh.length}가지다.${seen.length < fresh.length ? (seen.length ? ` 그 가운데 ${seen.length}가지가 이 고장에 들어왔다.` : ' 이 고장에는 아직 하나도 들어오지 않았다.') : ''}`);
    for (const id of pick) out.push(`${TECH[id].look}${TECH[id].field === fld ? ` ${FIELD_TAIL[fld]}` : ''}`);
  }
  if (s.ruler && rulerName(g) !== s.ruler) out.push(`왕좌의 주인도 바뀌었다. ${s.ruler} 대신 이제 ${rulerName(g)}의 이름으로 세금을 걷는다.`);
  else if (s.lord && lordName(g) !== s.lord) out.push(`이 땅의 영주는 ${s.lord}에서 ${J(lordName(g), '으로/로')} 바뀌었다.`);
  const war = atWar(g);
  if (war !== s.war) out.push(war ? `${who} 때는 칼 소리가 멀었는데, 지금은 전쟁 중이다.` : `${who} 때 이어지던 전쟁은 끝났다.`);
  const br = priceIndex(g) / Math.max(0.3, s.bread);
  if (br >= 1.2 || br <= 0.83) out.push(`빵 한 덩이 값이 ${who} 때의 ${br >= 1 ? `${Math.round(br * 10) / 10}배다` : `${Math.round(br * 10)}할쯤이다`}.`);
  const p0 = s.pops?.[here], p1 = popOf(g, here);
  if (p0 > 0 && Math.abs(p1 - p0) / p0 >= 0.12) out.push(`${placeName(here)}에는 ${who} 때보다 사람이 ${p1 > p0 ? '훨씬 많다. 모르는 얼굴이 골목마다 있다' : '줄었다. 빈집이 눈에 띈다'}.`);
  const built = doneWorks(g).filter((id) => !(s.works ?? []).includes(id));
  if (built.length) { const nm = built.slice(0, 2).map((id) => WORKS[id].name).join(', '); out.push(`그사이 ${built.length > 2 ? `${nm} 들 ${built.length}곳이` : J(nm, '이/가')} 다 지어졌다.`); }
  if (!out.length) out.push(`${who} 때와 세상은 크게 다르지 않다. 그래도 장터의 얼굴들은 반쯤 바뀌었다.`);
  return out.slice(0, 6);
}

/* ---------- 대를 이을 때: 흔적 적기(평판이 옅어지기 전에) ---------- */
const relWord = (g, old) => {
  if (!old) return '앞 사람';
  const kids = me(g) ? [me(g).fatherId, me(g).motherId] : [];
  if (kids.includes(old.id)) return old.sex === 'm' ? '아버지' : '어머니';
  return old.name;
};
HOOKS.heir.unshift((g, rng, old) => {
  const S = AG(g);
  const who = relWord(g, old);
  const gen = L(g).gen ?? 1;
  // 흔적: 큰 기부, 머릿돌, 고장에 남은 이름
  const name = old?.name ?? L(g).ancestors?.at(-1)?.name ?? '앞 사람';
  const add = (m) => { if (!S.marks.some((x) => x.kind === m.kind && x.place === m.place && !x.used)) S.marks.push({ ...m, who, name, gen, y: g.date.year, used: false }); };
  for (const x of g.spend?.gifts ?? []) if (x.name && x.y) add({ kind: 'gift', place: x.place, what: x.kind, y0: x.y });
  for (const id of Object.keys(WORKS)) { const w = g.works?.w?.[id]; if (w?.carved && w.myGold > 0) add({ kind: 'stone', place: WORKS[id].place, what: id }); }
  const R = reputeState(g);
  // 이름이 널리 난 고장 가운데 가장 좋게, 가장 나쁘게 기억하는 곳 하나씩
  const known = Object.keys(R.fame ?? {}).filter((pl) => PLACES[pl] && (R.fame[pl] ?? 0) >= 25).map((pl) => [pl, goodness(g, pl)]).sort((a, b) => b[1] - a[1]);
  if (known.length && known[0][1] >= 8) add({ kind: 'good', place: known[0][0], what: null });
  if (known.length && known[known.length - 1][1] <= -12) add({ kind: 'bad', place: known[known.length - 1][0], what: null });
  // 두 대를 넘긴 흔적은 흐려진다
  S.marks = S.marks.filter((x) => !x.used && gen - x.gen <= 2).slice(-MARK_MAX);
  // 달라진 것: 어른이면 바로, 아이면 열다섯에
  const before = S.snap;
  S.pending = before ? { snap: before, who } : null;
});
HOOKS.heir.push((g) => {
  const S = AG(g);
  S.snap = snapOf(g);
  if (S.pending && playerAge(g) >= 15) showChange(g, false);
});
HOOKS.newGame.push((g) => { AG(g).snap = snapOf(g); });
HOOKS.migrate.push((g) => { const S = AG(g); if (!S.snap && g.player) S.snap = snapOf(g); });

function showChange(g, later) {
  const S = AG(g), p = S.pending;
  if (!p) return;
  S.lines = changedLines(g, p.snap, p.who);
  S.since = p.snap.y; S.who = p.who; S.pending = null;
  if (!sceneQueued(g, 'gen_world')) queueScene(g, 'gen_world', { who: p.who, y: p.snap.y, grown: later });
}

defineScene('gen_world', {
  title: (g, s) => `${s.who} 때와 달라진 것`,
  text: (g, s) => {
    const S = AG(g);
    const head = s.grown ? `어른이 되어 돌아보니, ${J(s.who, '이/가')} 집안을 맡았던 ${s.y}년과는 세상이 다르다.` : `${J(s.who, '이/가')} 집안을 맡았던 ${s.y}년에서 ${g.date.year - s.y}해가 흘렀다. 장례를 치르고 나서야 그동안 세상이 바뀐 것이 눈에 들어온다.`;
    return [head, ...S.lines].join('\n');
  },
  choices: (g, s) => [
    { label: `${s.who}의 무덤에 가서 달라진 세상을 일러 준다`, key: 'grave' },
    { label: '장터와 공방 거리를 돌며 새것을 구경한다', key: 'look' },
    { label: '하던 대로 하루를 보낸다', key: 'on' },
  ],
  resolve(g, rng, s, key) {
    if (key === 'grave') { stress(g, -6); note(g, `${s.who}의 무덤 앞에서 달라진 세상 이야기를 했다.`); return `풀을 뜯고 앉아 하나씩 일러 주었다. ${J(s.who, '이/가')} 들었으면 혀를 찼을 것도, 웃었을 것도 있었다.`; }
    if (key === 'look') { const v = gainStat(g, 'int', 0.4); stress(g, -2); return `처음 보는 물건 앞에서 한참 서 있었다. 장사꾼이 쓰는 법을 보여 주었다.${v > 0.04 ? ` (지능 +${v.toFixed(1)})` : ''}`; }
    return '세상이 바뀌어도 아침은 아침이다. 할 일을 했다.';
  },
});

// 어린 상속자는 열다섯이 된 해에 본다
HOOKS.afterMonth.push((g) => {
  const S = g.aftergen;
  if (!S || g.over) return;
  if (S.pending && playerAge(g) >= 15 && free(g)) showChange(g, true);
  // 흔적이 돌아온다: 그 고장에 있을 때, 한 해 반에 한 번 남짓
  if (!S.marks?.length || !free(g) || mi(g) - S.markAt < 18 || sceneQueued(g, 'gen_mark')) return;
  const i = S.marks.findIndex((x) => !x.used && x.place === L(g).place);
  if (i < 0 || !ownRng(g, 3).chance(0.35)) return;
  S.markAt = mi(g);
  S.marks[i].used = true;
  queueScene(g, 'gen_mark', { m: { ...S.marks[i] } });
});

/* ---------- 흔적이 돌아오는 장면 ---------- */
const GIFT_WORD = { alms: '구호소 곡식 창고', bell: '신전 종', school: '학당 장학금' };
const ago = (g, m) => `${m.who}${m.who === m.name ? '' : ` ${m.name}`}`;
const giveCost = (g) => bigPrice(g, 60);
const MARK = {
  gift: {
    text: (g, m) => m.what === 'school'
      ? `학당 앞에서 서기 옷을 입은 사람이 나를 불러 세웠다. "${ago(g, m)}의 장학금으로 글을 배운 사람입니다. 그 돈이 없었으면 지금도 창밖에서 듣고 있었겠지요." 현판 아래 집안 이름이 그대로다.`
      : m.what === 'bell'
        ? `신전 종지기가 나를 알아보고 종탑으로 데려갔다. 종 허리에 ${m.name}의 이름이 새겨져 있다. "이 종이 울릴 때마다 노인들이 그 집안 얘기를 하지요. 종 줄이 닳았는데, 갈 돈이 없답니다."`
        : `구호소 노파가 문설주의 이름을 손가락으로 짚었다. "${m.y0 ?? m.y}년 무렵이던가, 흉년에 ${J(ago(g, m), '이/가')} 창고를 채웠지. 우리 식구가 그 곡식으로 겨울을 났어." 창고는 지금 반쯤 비어 있다.`,
    choices: (g) => [
      ...(canSpend(g, giveCost(g)) ? [{ label: `집안이 하던 일을 이어 은화 ${giveCost(g)}닢을 보탠다`, key: 'give', loses: `은화 ${giveCost(g)}닢` }] : []),
      { label: '고맙다는 말과 대접을 받는다', key: 'take', loses: null },
      { label: '조용히 듣고 나온다', key: 'leave', loses: null },
    ],
    resolve(g, rng, s, key) {
      const m = s.m;
      if (key === 'give') { if (!spend(g, giveCost(g))) return '돈이 모자랐다.'; deed(g, 'generous', 6, `${J(g.player.name, '이/가')} ${m.name} 집안이 하던 일을 이었다더라`, m.place); L(g).renown = (L(g).renown ?? 0) + 3; return `${GIFT_WORD[m.what] ?? '그 일'}에 내 이름이 하나 더 붙었다. 두 대째 같은 집안이다.`; }
      if (key === 'take') { stress(g, -8); deed(g, 'kind', 2, null, m.place); return m.what === 'school' ? '그 사람이 저녁을 샀다. 장부 보는 법을 몇 가지 일러 주며, 일이 필요하면 찾아오라고 했다.' : '따뜻한 국과 빵을 내왔다. 받는 쪽이 되니 낯설었다.'; }
      return '이름 앞에 잠깐 섰다가 나왔다.';
    },
  },
  stone: {
    text: (g, m) => `${WORKS[m.what]?.name ?? '큰 공사'} 머릿돌 앞에서 늙은 석공이 이끼를 긁고 있었다. "${J(m.name, '이/가')} 돈을 대서 이게 섰지. 그 집안 사람이오?" 글자 몇 개가 비바람에 닳았다.`,
    choices: (g) => [
      ...(canSpend(g, giveCost(g)) ? [{ label: `머릿돌을 다시 새길 돈을 낸다 (은화 ${giveCost(g)}닢)`, key: 'give', loses: `은화 ${giveCost(g)}닢` }] : []),
      { label: '석공에게 그때 이야기를 듣는다', key: 'story', loses: null },
      { label: '고개만 끄덕이고 지나간다', key: 'leave', loses: null },
    ],
    resolve(g, rng, s, key) {
      const m = s.m;
      if (key === 'give') { if (!spend(g, giveCost(g))) return '돈이 모자랐다.'; deed(g, 'generous', 4, null, m.place); L(g).renown = (L(g).renown ?? 0) + 2; return `석공이 정을 들었다. 닳은 글자가 다시 또렷해졌다. ${m.name}의 이름은 몇 대는 더 간다.`; }
      if (key === 'story') { stress(g, -5); return `${J(m.name, '이/가')} 공사판에 와서 일꾼들 품삯이 밀리지 않게 했다는 이야기, 회계와 언성을 높였다는 이야기. 내가 모르던 ${m.who === m.name ? '그 사람' : m.who}였다.`; }
      return '돌은 말이 없다. 이름만 있다.';
    },
  },
  good: {
    text: (g, m) => (m.y % 2 ? `${placeName(m.place)} 대장간 앞을 지나는데 주인이 나를 불러 세웠다. "${m.name}네 사람이지? 그 양반이 우리 아버지 빚을 대신 갚아 줬어. 이 고장엔 그런 집이 여럿이야." 근처 사람들이 고개를 끄덕였다.` : `${placeName(m.place)} 주점에서 늙은이 하나가 내 얼굴을 한참 보더니 잔을 내밀었다. "${m.name}네 집안이지? 눈매가 똑같구먼. 그 양반한테 신세 안 진 집이 이 고장에 몇 없어." 다들 나를 그 이름으로 본다.`),
    choices: () => [
      { label: '그 이름에 걸맞게 살겠다고 잔을 든다', key: 'claim', loses: '이 고장에서 내 이름' },
      { label: '나는 나대로 살겠다고 웃으며 말한다', key: 'own', loses: '앞 사람의 덕' },
      { label: '잔만 받고 듣는다', key: 'leave', loses: null },
    ],
    resolve(g, rng, s, key) {
      const m = s.m;
      if (key === 'claim') { deed(g, 'loyal', 5, `${m.name}의 집안 사람이 돌아왔다더라`, m.place); L(g).renown = (L(g).renown ?? 0) + 3; return '사람들이 잔을 부딪쳤다. 그날부터 이 고장에서 나는 내 이름보다 집안 이름으로 불린다. 무게도 같이 왔다.'; }
      if (key === 'own') { stress(g, -3); return '늙은이가 껄껄 웃었다. "그 말도 그 양반이 하던 말이야."'; }
      stress(g, -4); return '그날 밤 앞 사람 이야기를 셋이나 들었다. 하나는 처음 듣는 것이었다.';
    },
  },
  bad: {
    text: (g, m) => [
      `${placeName(m.place)} 장터에서 물건을 고르는데, 가게 주인이 손을 거두었다. "${m.name}네 핏줄이지. 이 고장은 그 집안이 한 일을 안 잊었소." 뒤에서 누가 침을 뱉었다.`,
      `${placeName(m.place)} 여관 주인이 장부에서 내 성을 보더니 방이 없다고 했다. 빈방 열쇠가 벽에 줄줄이 걸려 있었다. "${m.name} 일은 여기 사람들이 다 알아요. 다른 데 알아보시오."`,
      `${placeName(m.place)} 우물가에서 아이들이 나를 보고 노래를 불렀다. ${J(m.name, "을/를")} 놀리는 옛 노래였다. 어른들은 말리지 않았다. ${m.who === m.name ? '' : `${J(m.who, "이/가")} 무슨 일을 했는지, 나는 다 알지 못한다.`}`,
    ][m.y % 3],
    choices: (g) => [
      ...(canSpend(g, giveCost(g)) ? [{ label: `집안을 대신해 사과하고 은화 ${giveCost(g)}닢을 내놓는다`, key: 'amend', loses: `은화 ${giveCost(g)}닢` }] : []),
      { label: '그건 내가 한 일이 아니라고 맞선다', key: 'stand', loses: '이 고장 사람들 눈' },
      { label: '고개를 숙이고 그냥 지나간다', key: 'leave', loses: null },
    ],
    resolve(g, rng, s, key) {
      const m = s.m;
      if (key === 'amend') { if (!spend(g, giveCost(g))) return '돈이 모자랐다.'; deed(g, 'honest', 6, `${m.name}네 핏줄이 와서 집안 대신 고개를 숙였다더라`, m.place); deed(g, 'kind', 4, null, m.place); return '가게 주인이 한참 말이 없다가, 돈은 받지 않고 물건을 싸 주었다. "앞사람 죄를 뒷사람이 다 지는 건 아니지."'; }
      if (key === 'stand') { stress(g, 6); deed(g, 'brave', 3, null, m.place); deed(g, 'kind', -2, null, m.place); return '목소리가 커졌다. 아무도 물러서지 않았다. 이 고장에서 그 이름을 벗으려면 오래 걸릴 것이다.'; }
      stress(g, 4); return '등 뒤로 수군거림이 따라왔다. 이름은 죽은 사람보다 오래 산다.';
    },
  },
};
defineScene('gen_mark', {
  need: (g, s) => free(g) && L(g).place === s.m?.place,
  title: (g, s) => ({ gift: '집안 이름이 남은 곳', stone: '머릿돌의 이름', good: '앞 사람의 덕', bad: '앞 사람의 이름' }[s.m?.kind] ?? '집안의 흔적'),
  text: (g, s) => MARK[s.m.kind].text(g, s.m),
  choices: (g, s) => MARK[s.m.kind].choices(g, s.m),
  extra: (g, s) => ({ stake: [s.m.kind === 'bad' ? '집안 이름' : '앞 사람이 남긴 이름', ...(s.m.kind === 'gift' || s.m.kind === 'stone' ? ['돈'] : [])], loses: (s.choices ?? []).map((c) => c.loses ?? null) }),
  resolve(g, rng, s, key) {
    const out = MARK[s.m.kind].resolve(g, rng, s, key);
    note(g, `${placeName(s.m.place)}에서 ${J(s.m.name, '이/가')} 남긴 이름을 만났다.`);
    return out;
  },
});

/* ---------- 새 기술이 내 일에 닿을 때 ---------- */
AFTER_TECH.push((g, t) => {
  if (!g.player || !g.life || !isAdult(g)) return;
  const fld = fieldOfJob(g);
  const S = AG(g);
  if (!fld || t.field !== fld || S.touched.includes(t.id)) return;
  S.touched.push(t.id);
  if (S.touched.length > 40) S.touched.splice(0, S.touched.length - 40);
  note(g, `${J(t.name, '이/가')} 나왔다. ${FIELD_TAIL[fld]}`);
});

/* ---------- 화면용 ---------- */
export function genInfo(g) {
  const S = g?.aftergen;
  if (!S) return { gen: L(g)?.gen ?? 1, since: null, who: null, lines: [], marks: [] };
  return {
    gen: L(g).gen ?? 1, since: S.since, who: S.who, lines: S.lines.slice(),
    marks: S.marks.map((m) => ({ kind: m.kind, place: placeName(m.place), who: m.who, name: m.name, used: !!m.used })),
  };
}
