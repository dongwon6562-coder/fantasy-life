// 57단계 도우미2: 물려받기와 이을 사람 (대를 잇는 삶).
// - 어른 상속자: 선대가 남긴 돈(장례비 한 할을 뗀 것)이 모두 제 손에 온다. 다 큰 형제가 있으면 유산을 어떻게 나눌지 고른다(inh_split):
//   유언대로 맏이가 쥔다(형제가 서운해하고 원한이 남을 수 있다) · 고루 나눈다 · 집과 가업은 내가, 돈은 형제에게.
// - 어린 상속자(열다섯 아래): 물려받은 돈은 후견인(남은 부모·조부모·삼촌고모·손위 형제·스승, 없으면 교구)이 맡아 두었다가 열여섯에 넘긴다.
//   남이 맡으면 품삯을 떼고, 마음이 굽은 후견인은 더 뗀다. 후견인 손에서 자라는 동안을 건너뛸지, 곁에서 지켜볼지 고른다(inh_ward).
// - 물려받은 것을 한 장으로 적는다(last): 돈·맡긴 돈·집·궤짝·밭과 가게 자리·빚·원수·맹세·이름값·형제 몫·후견인.
// 상태는 game.inherit. 화면 연결점: inheritInfo(g)
import { J } from '../narrative/text.js';
import { HOOKS } from '../hooks.js';
import { me, playerAge, endMonth, availableActions, slotsFor, rngOf } from '../game.js';
import { byId, ageYears } from '../npc.js';
import { PLACES } from '../places.js';
import { L, defineScene, queueScene, note, chron, stress } from '../adventure/core.js';
import { remember } from '../relations.js';
import { addGrudge } from '../feud/index.js';

const mi = (g) => g.date.year * 12 + g.date.month;
const placeName = (pl) => PLACES[pl]?.name ?? '먼 고장';
const alive = (p) => !!p && p.alive && !p.isPlayer;
function fresh() { return { trust: 0, guardian: null, gKind: null, fee: 0, greedy: false, since: null, last: null, log: [], tally: { split: 0, shared: 0, kept: 0, wards: 0, skipped: 0, released: 0 } }; }
export const IS = (g) => (g.inherit ??= fresh());
HOOKS.newGame.push((g) => { g.inherit = fresh(); });
HOOKS.migrate.push((g) => {
  g.inherit = Object.assign(fresh(), g.inherit && typeof g.inherit === 'object' ? g.inherit : {});
  const s = g.inherit;
  if (!Array.isArray(s.log)) s.log = [];
  s.tally = Object.assign(fresh().tally, s.tally ?? {});
  if (!Number.isFinite(s.trust)) s.trust = 0;
});
const logI = (g, text) => { const s = IS(g); s.log.unshift({ y: g.date.year, text }); if (s.log.length > 12) s.log.length = 12; };

/* ---------- 후견인 ---------- */
function pickGuardian(g, child, info) {
  const par = [child.fatherId, child.motherId].map((id) => byId(g, id)).filter((p) => alive(p) && p.id !== info.from);
  if (par.length) return { p: par[0], kind: 'parent' };
  const gp = [child.fatherId, child.motherId].map((id) => byId(g, id)).filter(Boolean).flatMap((p) => [p.fatherId, p.motherId]).map((id) => byId(g, id)).filter((p) => alive(p) && ageYears(p) < 75);
  if (gp.length) return { p: gp[0], kind: 'grand' };
  const parents = [child.fatherId, child.motherId].map((id) => byId(g, id)).filter(Boolean);
  const unc = [...new Set(parents.flatMap((p) => [p.fatherId, p.motherId]).map((id) => byId(g, id)).filter(Boolean).flatMap((x) => x.childIds ?? []))]
    .filter((id) => !parents.some((p) => p.id === id)).map((id) => byId(g, id)).filter((p) => alive(p) && ageYears(p) >= 20 && ageYears(p) < 70);
  if (unc.length) return { p: unc.sort((a, b) => (b.wealth ?? 0) - (a.wealth ?? 0))[0], kind: 'uncle' };
  const sib = (info.siblings ?? []).map((id) => byId(g, id)).filter((p) => alive(p) && ageYears(p) >= 18);
  if (sib.length) return { p: sib.sort((a, b) => b.ageMonths - a.ageMonths)[0], kind: 'sibling' };
  const master = Object.keys(g.mentor?.master ? { [g.mentor.master]: 1 } : {}).map((id) => byId(g, Number(id))).filter(alive);
  if (master.length) return { p: master[0], kind: 'master' };
  return { p: null, kind: 'parish' };
}
const G_WORD = { parent: '남은 부모', grand: '조부모', uncle: '삼촌·고모', sibling: '손위 형제', master: '스승', parish: '교구 고아원' };
const gName = (g, s = IS(g)) => (s.guardian ? byId(g, s.guardian)?.name ?? null : null);

/* ---------- 대를 이을 때 ---------- */
HOOKS.heir.push((g, rng, old) => {
  const s = IS(g), life = L(g), info = life.heirInfo ?? {};
  const child = me(g), age = playerAge(g);
  const estate = info.estate ?? 0;
  s.trust = 0; s.guardian = null; s.gKind = null; s.fee = 0; s.greedy = false; s.since = null;
  const e = g.estate ?? {};
  const debt = (e.loans ?? []).reduce((a, l) => a + (l.amount ?? l.owed ?? 0), 0);
  const foes = Object.entries(g.feud?.grudges ?? {}).map(([id]) => byId(g, Number(id))).filter(alive).slice(0, 4).map((p) => p.name);
  const oaths = (g.oath?.bonds ?? []).length + (g.oath?.pacts ?? []).filter((x) => !x.done).length;
  const hearth = g.house?.hearth;
  s.last = {
    gen: life.gen, from: info.fromName ?? old?.name ?? '선대', word: info.word ?? '', age, estate,
    money: age >= 15 ? g.player.money : 0, own: info.own ?? 0, trust: 0,
    houses: life.houses.map((pl) => `${placeName(pl)}${g.house?.homes?.[pl]?.name ? `의 ${g.house.homes[pl].name}` : ''}`),
    land: (e.rentals ?? []).filter((r) => r.kind !== 'house').map((r) => `${placeName(r.place)}의 ${r.kind === 'land' ? '밭' : '가게 자리'}`),
    shop: g.craft?.shop ? `${placeName(g.craft.shop.place)}의 ${g.craft.shop.name ?? '가게'}` : null,
    farm: g.farm?.farm ? `${placeName(g.farm.farm.place)}의 ${g.farm.farm.name ?? '밭'}` : null,
    trade: hearth?.trade?.name ?? null,
    debt, foes, oaths, renown: Math.round(life.renown ?? 0), share: null, guardian: null,
  };
  // '가문' 보기용: 대마다 남긴 것 한 줄 (도우미1 부탁, 옛 저장엔 없음)
  const anc = life.ancestors?.[life.ancestors.length - 1];
  if (anc) anc.left = { money: estate, houses: s.last.houses.slice(), land: s.last.land.slice(), trade: s.last.trade, debt, to: child.name, word: s.last.word };
  if (age < 15) {
    // 어린 상속자: 돈은 후견인이 맡는다
    const gd = pickGuardian(g, child, info);
    s.guardian = gd.p?.id ?? null; s.gKind = gd.kind; s.since = mi(g);
    s.fee = gd.kind === 'parent' ? 0 : gd.kind === 'parish' ? 0.2 : 0.1;
    s.greedy = !!gd.p && gd.kind !== 'parent' && (gd.p.affection ?? 0) < 10 && rng.chance(0.3);
    s.trust = estate;
    s.last.trust = estate; s.last.guardian = gd.p ? `${G_WORD[gd.kind]} ${gd.p.name}` : G_WORD[gd.kind];
    s.tally.wards += 1;
    if (gd.p) { gd.p.known = true; gd.p.affection = Math.max(gd.p.affection ?? 0, 30); if (gd.kind !== 'parent') gd.p.place = life.place; }
    logI(g, `${age}살에 집안을 이었다. ${s.last.guardian}의 손에서 자란다.`);
    queueScene(g, 'inh_ward', {}, { first: true });
  } else {
    const sibs = (info.siblings ?? []).map((id) => byId(g, id)).filter((p) => alive(p) && ageYears(p) >= 16);
    if (sibs.length && (estate >= 30 || life.houses.length)) queueScene(g, 'inh_split', { sibs: sibs.slice(0, 4).map((p) => p.id), estate }, { first: true });
    logI(g, `${age}살에 집안을 이었다. 은화 ${estate}닢${life.houses.length ? `과 집 ${life.houses.length}채` : ''}를 받았다.`);
  }
  life.heirInfo = null;
});

/* ---------- 열여섯이 되면 맡긴 돈을 받는다 ---------- */
function release(g) {
  const s = IS(g);
  if (!s.trust && !s.guardian && !s.gKind) return null;
  const p = byId(g, s.guardian), cut = Math.round(s.trust * (s.fee + (s.greedy ? 0.25 : 0)));
  const got = Math.max(0, s.trust - cut);
  g.player.money += got;
  if (p && cut > 0) p.wealth = (p.wealth ?? 0) + cut;
  s.tally.released += 1;
  const who = p ? `${G_WORD[s.gKind]} ${p.name}` : G_WORD[s.gKind] ?? '후견인';
  let line;
  if (!s.trust) line = `열여섯이 되었다. ${who}의 손을 떠난다. 맡겨 둔 돈은 없었다.`;
  else if (s.greedy && p) { line = `열여섯이 되었다. ${J(who, '이/가')} 장부를 내밀었다. 은화 ${s.trust}닢 가운데 내 손에 온 것은 ${got}닢. 나머지는 "키운 값"이라 했다. 장부의 글씨가 너무 깨끗했다.`; remember(g, p, '맡겨 둔 유산을 떼먹었다', -3, { tag: 'inherit' }); p.affection = Math.min(p.affection ?? 0, 0); }
  else if (cut > 0) line = `열여섯이 되었다. ${J(who, '이/가')} 맡아 두었던 은화 ${got}닢을 내주었다. 키운 품삯으로 ${cut}닢을 뗐다고, 장부를 보여 주며 말했다.`;
  else line = `열여섯이 되었다. ${J(who, '이/가')} 궤짝 열쇠를 내 손에 쥐여 주었다. 선대가 남긴 은화 ${got}닢이 그대로 있었다.`;
  note(g, line); logI(g, line);
  if (p && !s.greedy) { p.affection = Math.min(100, (p.affection ?? 0) + 10); remember(g, p, '어린 나를 맡아 키웠다', 3, { tag: 'inherit' }); }
  s.trust = 0; s.guardian = null; s.gKind = null; s.since = null; s.greedy = false;
  return line;
}
HOOKS.afterMonth.push((g) => {
  if (g.over || !g.player) return;
  const s = IS(g);
  if ((s.trust || s.guardian || s.gKind) && playerAge(g) >= 16) release(g);
  // 후견인이 먼저 죽으면 맡긴 돈은 교구 장부로 옮겨 간다
  if (s.guardian && !byId(g, s.guardian)?.alive && playerAge(g) < 16) { const nm = byId(g, s.guardian)?.name ?? '후견인'; s.guardian = null; s.gKind = 'parish'; s.fee = 0.2; s.greedy = false; note(g, `${J(nm, '이/가')} 세상을 떠났다. 맡겨 둔 돈은 교구 장부로 옮겨졌다.`); }
});

/* ---------- 어린 상속자: 건너뛸지 지켜볼지 ---------- */
defineScene('inh_ward', {
  need: (g) => playerAge(g) < 15 && !g.over,
  title: () => '후견',
  text: (g) => {
    const s = IS(g), p = byId(g, s.guardian), age = playerAge(g);
    const who = p ? `${G_WORD[s.gKind]} ${J(p.name, '이/가')}` : '교구 사제들이';
    const keep = s.trust ? ` 선대가 남긴 은화 ${s.trust}닢은 ${p ? p.name : '교구'}의 장부에 적혀, 열여섯이 되는 날 내게 온다.` : '';
    return `이제 ${age}살. ${who} 나를 맡는다.${keep} 열여섯까지 ${16 - age}해. 그 세월을 하루하루 살아 볼 수도 있고, 어른이 된 날로 건너갈 수도 있다.`;
  },
  choices: (g) => [
    { label: `후견인 손에서 자라는 동안을 건너뛴다 (열여섯까지 ${16 - playerAge(g)}해)`, key: 'skip' },
    { label: '곁에서 지켜보며 아이로 산다', key: 'watch' },
  ],
  resolve(g, rng, sc, key) {
    if (key !== 'skip') return '아이의 하루는 길다. 그 하루를 하나씩 살아 보기로 했다.';
    return skipToAdult(g);
  },
});
const KID_ACTS = ['help_home', 'play', 'train_body', 'herbs', 'pray', 'rest', 'study', 'help_family'];
export function skipToAdult(g) {
  const s = IS(g), y0 = g.date.year, a0 = playerAge(g), st0 = { ...g.player.stats };
  s.tally.skipped += 1;
  g.pendingEvent = null; L(g).scene = null; L(g).queue = [];
  let months = 0;
  for (; months < 12 * 17 && playerAge(g) < 16; months++) {
    const r = rngOf(g), acts = availableActions(g).filter((a) => KID_ACTS.includes(a.id) && !a.needsTarget);
    const ch = [];
    for (let i = 0; i < slotsFor(g); i++) { const a = acts.length ? r.pick(acts) : null; if (a) ch.push({ id: a.id }); }
    endMonth(g, ch);
    if (g.over || g.player.alive === false || L(g).heirPending) break;
    // 그 사이의 일은 고를 수 없다 (races driftYears와 같은 방식)
    g.pendingEvent = null; L(g).scene = null; L(g).queue = [];
  }
  if (g.over || L(g).heirPending) return '어른이 되기 전에 끝이 왔다.';
  const grew = Object.entries(g.player.stats).map(([k, v]) => [k, v - (st0[k] ?? 0)]).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => ({ str: '힘', agi: '민첩', int: '지능', cha: '매력', wil: '의지', sen: '감각' })[k] ?? k);
  const rel = (IS(g).log[0]?.text ?? '');
  chron(g, `${g.player.name}, 후견인 손에서 자라 열여섯이 되다.`, 5);
  const grewW = grew.length > 1 ? `${J(grew[0], '과/와')} ${J(grew[1], '이/가')}` : J(grew[0] ?? '키', '이/가');
  const yrs = playerAge(g) - a0;
  return `${({ 1: '한', 2: '두', 3: '세', 4: '네', 5: '다섯', 6: '여섯', 7: '일곱', 8: '여덟', 9: '아홉', 10: '열' })[yrs] ?? yrs} 해가 흘렀다. 용사력 ${y0}년이 ${g.date.year}년이 되었다. 그 사이 ${grewW} 가장 많이 자랐다. ${/열여섯/.test(rel) ? rel : '이제 내 발로 선다.'}`;
}

/* ---------- 어른 상속자: 형제 몫 ---------- */
defineScene('inh_split', {
  need: (g, sc) => (sc.sibs ?? []).some((id) => alive(byId(g, id))),
  title: () => '유산 나누기',
  text: (g, sc) => {
    const sibs = sc.sibs.map((id) => byId(g, id)).filter(alive), last = IS(g).last ?? {};
    const house = L(g).houses.length ? ` 집 ${L(g).houses.length}채(${L(g).houses.map(placeName).join(', ')})` : '';
    return `장례가 끝난 밤, ${J(sibs.map((p) => p.name).join(', '), '과/와')} 마주 앉았다. 선대가 남긴 것은 은화 ${sc.estate}닢${house}.${last.debt ? ` 빚도 은화 ${last.debt}닢 있다.` : ''} 유언은 "집안을 잇는 사람이 집을 지켜라"뿐이었다. 돈 이야기는 없었다.`;
  },
  choices: (g, sc) => [
    { label: '집안을 잇는 사람이 다 쥔다', key: 'keep' },
    { label: `고루 나눈다 (한 사람에 은화 ${Math.floor(sc.estate / (sc.sibs.length + 1))}닢)`, key: 'even' },
    ...(L(g).houses.length ? [{ label: '집과 가업은 내가, 돈은 형제들에게', key: 'house' }] : []),
  ],
  resolve(g, rng, sc, key) {
    const s = IS(g), sibs = sc.sibs.map((id) => byId(g, id)).filter(alive), n = sibs.length;
    s.tally.split += 1;
    if (key === 'keep') {
      s.tally.kept += 1;
      let hurt = null;
      for (const p of sibs) { p.affection = Math.max(-100, (p.affection ?? 0) - 20); remember(g, p, '유산을 혼자 다 쥐었다', -3, { tag: 'inherit' }); if (!hurt || (p.affection ?? 0) < (hurt.affection ?? 0)) hurt = p; }
      if (hurt && sc.estate >= 80 && rng.chance(0.4)) addGrudge(g, hurt, 30, '유산을 혼자 다 쥐었다');
      if (s.last) s.last.share = '혼자 다 쥠';
      return `"선대가 집을 맡겼으니." 아무도 대꾸하지 않았다. ${hurt ? `${J(hurt.name, '이/가')} 먼저 일어나 나갔다. 문이 세게 닫혔다.` : ''} 돈궤는 내 방에 남았다.`;
    }
    const pot = key === 'even' ? Math.floor(sc.estate * n / (n + 1)) : Math.floor(sc.estate * 0.8);
    const each = Math.floor(Math.min(pot, g.player.money) / n);
    for (const p of sibs) { g.player.money -= each; p.wealth = (p.wealth ?? 0) + each; p.affection = Math.min(100, (p.affection ?? 0) + (key === 'house' ? 8 : 12)); remember(g, p, '유산을 고루 나눴다', 2, { tag: 'inherit' }); }
    s.tally.shared += 1;
    if (s.last) { s.last.share = key === 'even' ? `형제 ${n}명과 고루(${each}닢씩)` : `집은 내가, 돈은 형제에게(${each}닢씩)`; s.last.money = g.player.money; }
    return key === 'even' ? `돈궤를 열어 ${n + 1}몫으로 나눴다. 한 사람에 은화 ${each}닢. 셈은 금방 끝났다. 그날 밤 형제들과 오래 옛이야기를 했다.` : `"집은 내가 지키겠다. 돈은 너희가 가져가라." 형제들은 은화 ${each}닢씩을 받았다. 대문 열쇠는 내 허리에 남았다.`;
  },
});

/* ---------- 화면 연결점 ---------- */
export function inheritInfo(g) {
  const s = IS(g), p = byId(g, s.guardian);
  return {
    last: s.last ? { ...s.last } : null,
    ward: s.trust || s.guardian || s.gKind ? { guardian: p?.name ?? null, kind: G_WORD[s.gKind] ?? null, trust: s.trust, fee: Math.round(s.trust * s.fee), yearsLeft: Math.max(0, 16 - playerAge(g)) } : null,
    log: s.log.slice(0, 8), tally: { ...s.tally },
  };
}
