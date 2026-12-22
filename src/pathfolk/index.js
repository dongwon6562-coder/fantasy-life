// 61단계 도우미2: 길 위의 사람.
// 검·마법·모험의 길을 파는 삶에 사람을 세운다: 나를 받아 주는 스승(시험·가르침·떠나보내기·죽음), 같이 배우는 동문,
// 평생 부딪치는 맞수, 길 위의 동료, 다시 찾아오는 옛 스승, 내가 들이는 제자, 스승의 나이가 되는 날.
// 어느 길을 걷는지는 내가 고른 일(행동 id)로 센다 (pathwatch와 같은 갈래). 배울 곳·서클·유파·길드 등급은 다른 갈래 몫이고,
// 여기서는 그 길 위에서 만나는 사람만 맡는다. 기술은 장면마다 조금씩만 오른다.
// 상태 g.pathfolk = { path, tally{sword,magic,adventure}, sceneAt, ways{길: Way}, log }
//   Way = { master, since, tests, lessons, sent, mourned, apart, alone, fellows[], rival, rscore, rbouts, rend, mate, pupils, legacy, token, visits, n }
// 장면 이름은 길마다 앞머리가 다르다(sword_pf_ / mage_pf_ / party_pf_): take test lesson send visit death fellow news rival rivalend mate pupil legacy
// 화면 연결점: pathfolkInfo(g), pathfolkLine(g)
import { J } from '../narrative/text.js';
import { pupilOf } from '../narrative/bond.js';
import { HOOKS } from '../hooks.js';
import { me, playerAge, gainSkill, gainStat } from '../game.js';
import { JOBS } from '../data.js';
import { makePerson, byId, fullName, ageYears, living } from '../npc.js';
import { PLACES } from '../places.js';
import { L, defineScene, queueScene, sceneQueued, traveling, note, chron, stress, tired, spend, canSpend, check } from '../adventure/core.js';
import { remember } from '../relations.js';
import { isJailed } from '../crime.js';
import { makeRng } from '../rng.js';
import { mark, rested, turn } from '../fresh/index.js';
import { teachableArts, myDisciples, takeDiscipleFor } from '../mentor/index.js';
import * as T from './data.js';

const { PATHS, PATH_IDS } = T;
Object.assign(JOBS, T.PF_JOBS);

const mi = (g) => g.date.year * 12 + g.date.month;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const here = (g) => L(g).place ?? 'ern';
const placeNm = (pl) => PLACES[pl]?.name ?? '이 고장';
const ownRng = (g, salt = 0) => makeRng({ s: ((g.rngState?.s ?? 6101) ^ Math.imul(mi(g) * 433 + salt + 6113, 2654435761)) | 0 });
const free = (g) => !g.over && !L(g).heirPending && !traveling(g) && !isJailed(g);

// 내가 고른 일이 어느 길인지 (tools/pathwatch.js와 같은 갈래)
const ACT = {
  sword: /sword|duel|train_body|fencing|knight|sw_/,
  magic: /magic|spell|^sp_|circle|meditate|tower|mana|mg_|mage/,
  adventure: /guild|quest|dungeon|delve|dv_|explore|bounty|party|ruin|hunt/,
};

const freshWay = () => ({ master: null, since: 0, tests: 0, lessons: 0, sent: 0, mourned: false, apart: 0, alone: -999, fellows: [], rival: null, rscore: 0, rbouts: 0, rend: false, mate: null, pupils: 0, legacy: false, token: null, visits: 0, stayed: false, memories: 0, fails: 0, n: 0 });
const fresh = () => ({ path: null, tally: { sword: 0, magic: 0, adventure: 0 }, sceneAt: -99, ways: {}, log: [] });
export function pathfolkState(g) {
  g.pathfolk ??= fresh();
  const s = g.pathfolk;
  s.tally ??= {}; for (const p of PATH_IDS) if (!Number.isFinite(s.tally[p])) s.tally[p] = 0;
  s.ways ??= {}; s.log ??= [];
  if (!Number.isFinite(s.sceneAt)) s.sceneAt = -99;
  for (const w of Object.values(s.ways)) { const d = freshWay(); for (const k of Object.keys(d)) if (w[k] === undefined) w[k] = d[k]; }
  return s;
}
const S = pathfolkState;
const wayOf = (g, path) => (S(g).ways[path] ??= freshWay());
function log(g, text) { const s = S(g); s.log.push({ y: g.date.year, m: g.date.month, text }); if (s.log.length > 24) s.log.shift(); }
HOOKS.newGame.push((g) => { g.pathfolk = fresh(); });
HOOKS.migrate.push((g) => { S(g); });
// 대를 이으면 새 사람의 길이다. 선대의 스승·맞수는 선대의 사람으로 남는다
HOOKS.heir.push((g) => { g.pathfolk = { ...fresh(), sceneAt: mi(g) }; });

// 고른 일을 센다
HOOKS.afterActions.push((g, rng, results) => {
  const t = S(g).tally;
  for (const r of results ?? []) {
    if (!r?.id || r.skip) continue;
    for (const p of PATH_IDS) if (ACT[p].test(r.id)) t[p] += 1;
  }
});

const person = (g, id) => (id != null ? byId(g, id) : null);
const aliveP = (g, id) => { const p = person(g, id); return p?.alive ? p : null; };
const nearP = (g, id) => { const p = aliveP(g, id); return p && !p.away && (p.place ?? 'ern') === here(g) ? p : null; };
const under = (w) => w.master != null && !w.sent;
const monthsUnder = (g, w) => mi(g) - (w.since ?? mi(g));
const skillOf = (g, path) => g.player.skills[PATHS[path].skill] ?? 0;

/* ---------- 사람 만들기 ---------- */
function taken(g) { return new Set(living(g).filter((q) => q.known).map((q) => q.name)); }
function newPerson(g, rng, { age, sex, job, role }) {
  const names = taken(g);
  let p = makePerson(rng, { sex, ageMonths: age * 12 + rng.int(0, 11), job });
  for (let i = 0; i < 6 && names.has(p.name); i++) p = makePerson(rng, { sex: p.sex, ageMonths: p.ageMonths, job });
  p.place = here(g); p.role = role; p.known = true;
  p.skill = job === 'pf_swordsman' || job === 'pf_mage' || job === 'pf_veteran' ? rng.int(60, 85) : rng.int(10, 30);
  g.people.push(p);
  return p;
}
// 스승: 이 고장에 이미 그 길의 이름난 사람이 있으면 그 사람, 없으면 은거한 사람 하나
const MASTER_JOBS = { sword: ['sword_master', 'old_knight', 'knight_captain'], magic: ['hedge_mage', 'court_mage'], adventure: ['guildmaster', 'adventurer'] };
function findMaster(g, path) {
  // 마법 길(도우미3 src/magic 쪽 g.mpath)에서 이미 모신 떠돌이 스승이 있으면 그 사람
  if (path === 'magic' && g.mpath?.teacher != null) { const t = byId(g, g.mpath.teacher); if (t?.alive && !t.away) return t; }
  const pl = here(g), fam = new Set([g.player.id, ...(g.player.familyIds ?? [])]);
  const c = living(g).filter((p) => !p.isPlayer && !fam.has(p.id) && (p.place ?? 'ern') === pl && MASTER_JOBS[path].includes(p.job) && ageYears(p) >= 35 && ageYears(p) <= 72 && (p.job !== 'adventurer' || (p.skill ?? 0) >= 40));
  c.sort((a, b) => (b.skill ?? 0) - (a.skill ?? 0) || a.id - b.id);
  return c[0] ?? null;
}
function fellowWord(g, path, p) {
  if (PATHS[path].fellowBy !== 'kin') return '동문';
  const older = ageYears(p) > playerAge(g);
  return older ? (p.sex === 'm' ? '사형' : '사저') : (p.sex === 'm' ? '사제' : '사매');
}
function ctx(g, path, extra = {}) {
  const w = wayOf(g, path), P = PATHS[path];
  const m = person(g, w.master), f = aliveP(g, w.fellows[0]), r = person(g, w.rival), mt = person(g, w.mate);
  return { me: g.player.name, m: m?.name ?? P.mw, mw: P.mw, who: P.who, f: f?.name ?? '동문', fw: f ? fellowWord(g, path, f) : '동문', r: r?.name ?? '맞수', mt: mt?.name ?? '길동무', pl: placeNm(here(g)), ...extra };
}
function bond(g, p, n, text, tone = 1, tag = 'path') {
  if (!p) return;
  if (!p.known) p.known = true;
  p.affection = clamp((p.affection ?? 0) + n, -100, 100);
  if (text) remember(g, p, text, tone, { tag });
}
const grow = (g, path, n) => {
  const P = PATHS[path];
  const sk = path === 'magic' && !g.player.manaAwakened ? 'letters' : P.skill;
  return gainSkill(g, sk, n, P.stat);
};

/* ---------- 달마다 ---------- */
HOOKS.afterMonth.push((g) => {
  if (g.over || !g.player || L(g).heirPending) return;
  const s = S(g);
  for (const p of PATH_IDS) s.tally[p] *= 0.95;
  // 지금 걷는 길: 꾸준히 고른 일이 가장 많은 길
  let best = null, bv = 6;
  for (const p of PATH_IDS) if (s.tally[p] > bv) { bv = s.tally[p]; best = p; }
  s.path = best;
  // 스승 곁을 오래 떠나 있으면 저절로 떠난 셈이 된다
  for (const [path, w] of Object.entries(s.ways)) {
    if (!under(w)) continue;
    const m = aliveP(g, w.master);
    if (!m) continue;
    // 61단계 도우미4: 스승이 먼 길(away)에 나가 있어도 곁을 떠난 셈이다. 전에는 스승이 몇 해씩 나가 있으면 배움도 하산도 없이 묶여 있었다
    if (((m.place ?? 'ern') !== here(g) || m.away) && !traveling(g)) { w.apart += 1; if (w.apart >= 18) { w.sent = mi(g); log(g, `길이 갈라져 ${PATHS[path].mw} ${m.name}의 곁을 떠났다.`); } }
    else w.apart = 0;
  }
  if (!best || playerAge(g) < 14) return;
  if (!free(g) || L(g).queue.length >= 2 || L(g).queue.some((q) => /_pf_/.test(q.kind)) || /_pf_/.test(L(g).scene?.kind ?? '')) return;
  if (mi(g) - s.sceneAt < 6) return;
  const rng = ownRng(g, 17);
  if (!rng.chance(0.5)) return;
  const kind = pickKind(g, ownRng(g, 29), best);
  if (!kind) return;
  const w = wayOf(g, best);
  s.sceneAt = mi(g); w.n += 1;
  mark(g, `pf:${best}:${kind}`); mark(g, `pf:${kind}`);
  queueScene(g, `${PATHS[best].pre}_${kind}`, { path: best });
});

export function pickKind(g, rng, path) {
  const w = wayOf(g, path), age = playerAge(g), o = [];
  const R = (k, months) => rested(g, `pf:${path}:${k}`, months);
  const m = person(g, w.master);
  if (w.master != null && m && !m.alive && !w.mourned) return 'death';
  // 스승이 없거나, 배움이 덜 끝났는데 스승을 잃었으면 새 스승을 찾는다
  const again = w.master != null && w.mourned && w.tests < 2 && !w.token && age <= 35;
  if ((w.master == null || again) && age <= 45 && mi(g) - w.alone >= 36 && R('take', again ? 24 : 8)) o.push(['take', 6]);
  if (under(w) && m?.alive && nearP(g, w.master)) {
    const mu = monthsUnder(g, w);
    if (mu >= 5 && w.tests < 3 && R('test', 12)) o.push(['test', 4]);
    if (mu >= 3 && R('lesson', 10)) o.push(['lesson', 2.5]);
    if (mu >= 36 && (w.tests >= 2 || mu >= 60) && R('send', 10)) o.push(['send', 5]);
  }
  if (w.sent && m?.alive && mi(g) - w.sent >= 18 && w.visits < 3 && R('visit', 30)) o.push(['visit', 2.5]);
  const fel = w.fellows.map((id) => aliveP(g, id)).filter(Boolean);
  if (fel.length && R('fellow', under(w) ? 14 : 26)) o.push(['fellow', 2.5]);
  if ((w.sent || age >= 30) && (w.fellows.length || w.rival != null) && R('news', 30)) o.push(['news', 2]);
  if (w.mourned && w.memories < 2 && R('memory', 40) && R('death', 30)) o.push(['memory', 2]);
  if (age >= 28 && R('junior', 30)) o.push(['junior', 2]);
  const rv = aliveP(g, w.rival);
  if (!w.rend && age >= 16 && age <= 60 && (rv || w.rival == null) && R('rival', 16)) o.push(['rival', 2.5]);
  if (rv && !w.rend && w.rbouts >= 3 && age >= 35) o.push(['rivalend', 3]);
  if (age >= 17 && age <= 58 && R('mate', 22)) o.push(['mate', path === 'adventure' ? 3 : 2]);
  if (age >= 28 && canPupil(g, path) && R('pupil', 36)) o.push(['pupil', 2]);
  if (age >= 45 && !w.legacy && w.master != null && (w.sent || w.mourned)) o.push(['legacy', 2]);
  if (!o.length) return null;
  let r = rng.next() * o.reduce((a, [, x]) => a + x, 0);
  for (const [k, x] of o) { r -= x; if (r <= 0) return k; }
  return o[o.length - 1][0];
}
const ART_OF = { sword: 'sword', magic: 'magic', adventure: 'sword' };
function canPupil(g, path) {
  const art = ART_OF[path];
  if (!teachableArts(g).includes(art)) return false;
  return myDisciples(g).length < 3;
}

/* ---------- 장면 정의 도우미 ---------- */
const SCN = {};
function scene(kind, def) {
  SCN[kind] = def;
  for (const path of PATH_IDS) {
    defineScene(`${PATHS[path].pre}_${kind}`, {
      need: def.need ? (g, s) => def.need(g, { ...s, path }) : undefined,
      title: (g, s) => def.title(g, path, s),
      text: (g, s) => def.text(g, path, s),
      choices: (g, s) => def.choices(g, path, s),
      resolve: (g, rng, s, key) => def.resolve(g, rng, path, s, key),
    });
  }
}
export const PF_KINDS = ['take', 'test', 'lesson', 'send', 'visit', 'death', 'fellow', 'news', 'rival', 'rivalend', 'mate', 'pupil', 'legacy', 'junior', 'memory'];
const opts = (arr) => arr.map(([key, label]) => ({ key, label }));

/* ---------- 스승이 받아 주기 ---------- */
function masterFor(g, path, s) {
  if (s.mid != null && byId(g, s.mid)) return byId(g, s.mid);
  const rng = ownRng(g, 31);
  const old = wayOf(g, path).master;
  let m = findMaster(g, path);
  if (m && m.id === old) m = null;
  if (!m) m = newPerson(g, rng, { age: rng.int(50, 64), job: PATHS[path].job, role: 'pf_master' });
  s.mid = m.id;
  return m;
}
scene('take', {
  need: (g, s) => { const w = wayOf(g, s.path); return w.master == null || (w.mourned && !w.token) || s.mid != null; },
  title(g, path, s) {
    const m = masterFor(g, path, s);
    s.known ??= pupilOf(g, m); // 이미 배우던 사람이면 '만나다'가 아니다 (62단계)
    return s.known ? `${m.name}의 물음` : `${J(PATHS[path].mw, '을/를')} 만나다`;
  },
  text(g, path, s) {
    const m = masterFor(g, path, s);
    if (s.known) { const K = T.TAKE_KNOWN[path]; s.v ??= m.id % K.length; return K[s.v](ctx(g, path, { m: m.name })); }
    s.v ??= turn(g, `pf_take:${path}`, T.TAKE[path].map((_, i) => i));
    const who = m.role === 'pf_master' ? PATHS[path].who : (JOBS[m.job]?.name ?? PATHS[path].who);
    return T.TAKE[path][s.v](ctx(g, path, { m: m.name, who }));
  },
  choices: (g, path) => opts(T.TAKE_CHOICES[path]),
  resolve(g, rng, path, s, key) {
    const w = wayOf(g, path), P = PATHS[path];
    const m = masterFor(g, path, s);
    if (!m?.alive) return '그 사람은 이미 고장을 떠났다.';
    if (key === 'alone') { w.alone = mi(g); stress(g, 2); return `${J(m.name, '은/는')} 붙잡지 않았다. "혼자 가는 길도 길이지. 다만 넘어지면 일으켜 줄 사람이 없다."`; }
    if (key === 'kneel' && !check(rng, g.player.stats.wil * 0.6 + g.player.stats.cha * 0.4, 40)) {
      w.alone = mi(g) - 24; bond(g, m, 4, `${P.name}을 배우겠다고 찾아왔다`.replace(`${P.name}을`, J(P.name, '을/를')), 0);
      return `${J(m.name, '은/는')} 고개를 저었다. "말로 청하는 놈은 말로 그만둔다. 한 해 뒤에도 그 마음이면 다시 와라."`;
    }
    if (key === 'show' && !check(rng, skillOf(g, path) + g.player.stats[P.stat] / 2, 45)) {
      takeOn(g, path, m, rng);
      grow(g, path, 0.6);
      return `솜씨를 보이자 ${J(m.name, '이/가')} 코웃음을 쳤다. "그걸 솜씨라고." 그러더니 내일 해 뜨기 전에 오라고 했다. 처음부터 다시 배우라는 뜻이었다.`;
    }
    takeOn(g, path, m, rng);
    grow(g, path, 1);
    if (key === 'chore') { tired(g, 6); return `석 달 동안 ${path === 'magic' ? '책 먼지만 털었다' : path === 'adventure' ? '남의 짐만 졌다' : '마당만 쓸었다'}. 넉 달째 되던 날 ${J(m.name, '이/가')} 말했다. "내일부터 제대로 하자." ${J(m.name, '은/는')} 그날부터 내 ${P.mw}가 되었다.`.replace(`${P.mw}가`, J(P.mw, '이/가')); }
    if (key === 'show') return `${J(m.name, '이/가')} 한참 말없이 보더니 "버릇이 나쁘지만 바탕은 있다" 하고 돌아섰다. 다음 날부터 오라는 뜻이었다.`;
    return `${J(m.name, '은/는')} 한참 나를 내려다보다가 "도망가면 다시는 안 받는다" 하고 말했다. 그날부터 ${J(m.name, '은/는')} 내 ${P.mw}가 되었다.`.replace(`${P.mw}가`, J(P.mw, '이/가'));
  },
});
function takeOn(g, path, m, rng) {
  const w = wayOf(g, path), P = PATHS[path];
  w.master = m.id; w.since = mi(g); w.tests = 0; w.lessons = 0; w.fails = 0; w.sent = 0; w.mourned = false; w.apart = 0; w.stayed = false; w.memories = 0; w.visits = 0;
  bond(g, m, 20, `${J(P.name, '을/를')} 가르쳐 주기로 했다`, 1);
  m.history.push({ y: g.date.year, m: g.date.month, text: `${J(g.player.name, '을/를')} ${P.name} 제자로 받았다.` });
  log(g, `${J(m.name, '을/를')} ${P.mw}로 모셨다.`.replace(`${P.mw}로`, J(P.mw, '으로/로')));
  chron(g, `${J(m.name, '을/를')} ${P.name}의 ${P.mw}로 모셨다.`.replace(`${P.mw}로`, J(P.mw, '으로/로')));
  // 같이 배우는 사람 하나 (있던 동문이 없으면)
  if (!w.fellows.some((id) => aliveP(g, id))) {
    const f = newPerson(g, rng, { age: clamp(playerAge(g) + rng.int(-3, 4), 14, 50), job: path === 'magic' ? 'apprentice' : path === 'adventure' ? 'adventurer' : 'apprentice', role: 'pf_fellow' });
    f.history.push({ y: g.date.year, m: g.date.month, text: `${m.name}에게 ${J(P.name, '을/를')} 배우고 있다.` });
    w.fellows.push(f.id);
  }
}

/* ---------- 스승의 시험 ---------- */
scene('test', {
  need: (g, s) => under(wayOf(g, s.path)) && !!nearP(g, wayOf(g, s.path).master),
  title: (g, path) => `${PATHS[path].mw}의 시험`,
  text: (g, path) => T.TEST[path][Math.min(2, wayOf(g, path).tests)].t(ctx(g, path)),
  choices(g, path) { const t = T.TEST[path][Math.min(2, wayOf(g, path).tests)]; return [{ key: 'a', label: t.a }, { key: 'b', label: t.b }]; },
  resolve(g, rng, path, s, key) {
    const w = wayOf(g, path), P = PATHS[path], m = person(g, w.master);
    const t = T.TEST[path][Math.min(2, w.tests)];
    const stat = key === 'a' ? P.stat : t.s;
    const ok = check(rng, skillOf(g, path) * 0.5 + g.player.stats[stat] * 0.6 + Math.min(5, w.lessons) * 2 + Math.min(4, w.fails ?? 0) * 3, 32 + w.tests * 6);
    tired(g, 8);
    if (ok) {
      w.tests += 1; grow(g, path, 2); bond(g, m, 6, '시험을 넘었다', 1);
      return turn(g, `pf_test_ok:${path}`, [
        `해냈다. ${J(m.name, '은/는')} 아무 말 없이 돌아섰다. 그날 저녁상에 고기가 한 점 더 올라왔다.`,
        `끝나고 주저앉았다. ${J(m.name, '이/가')} 물 한 바가지를 건넸다. "다음 것은 더 어렵다." 그 말이 칭찬이라는 걸 나중에 알았다.`,
        `${J(m.name, '이/가')} 처음으로 웃었다. 아주 짧게. 동문들이 눈을 동그랗게 떴다.`,
      ]);
    }
    w.fails = (w.fails ?? 0) + 1; grow(g, path, 0.6); stress(g, 5);
    return turn(g, `pf_test_no:${path}`, [
      `실패했다. ${J(m.name, '은/는')} "다시" 한마디만 했다. 몇 달 뒤 같은 시험을 또 본다.`,
      `무너졌다. ${J(m.name, '이/가')} 내 어깨를 한 번 짚고 지나갔다. 그 손이 생각보다 무거웠다.`,
    ]);
  },
});

/* ---------- 스승의 가르침 ---------- */
scene('lesson', {
  need: (g, s) => under(wayOf(g, s.path)) && !!nearP(g, wayOf(g, s.path).master),
  title: (g, path) => `${PATHS[path].mw}의 말`,
  text(g, path, s) { s.v ??= turn(g, `pf_lesson:${path}`, T.LESSON[path].map((_, i) => i)); return T.LESSON[path][s.v](ctx(g, path)); },
  choices: () => opts(T.LESSON_CHOICES),
  resolve(g, rng, path, s, key) {
    const w = wayOf(g, path), m = person(g, w.master);
    w.lessons += 1;
    if (key === 'ask') { grow(g, path, 1); bond(g, m, 4, '밤늦도록 물었다', 1); return `더 물었다. ${J(m.name, '은/는')} 귀찮은 얼굴을 하면서도 촛불이 다 탈 때까지 대답했다.`; }
    if (key === 'argue') {
      if (check(rng, g.player.stats.int * 0.6 + g.player.stats.wil * 0.4, 42)) { grow(g, path, 1.4); bond(g, m, 6, '감히 내 말에 토를 달았다', 1); gainStat(g, 'wil', 0.3); return `다르게 생각한다고 하자 ${J(m.name, '이/가')} 눈썹을 올렸다. 한참 따지고 나서 ${J(m.name, '이/가')} 말했다. "반은 맞았다. 반을 맞히는 놈은 처음이다."`; }
      bond(g, m, -3, null); stress(g, 3); return `반박했다가 된통 혼났다. "열 해 뒤에 다시 말해라." 하지만 그날 밤 ${J(m.name, '이/가')} 혼자 내 말을 되뇌는 소리를 들었다.`;
    }
    grow(g, path, 0.8); bond(g, m, 3, null);
    return '말없이 들었다. 그 말은 몇 해가 지나서야 무슨 뜻이었는지 알게 될 것이다.';
  },
});

/* ---------- 떠나보내기 ---------- */
scene('send', {
  need: (g, s) => under(wayOf(g, s.path)) && !!nearP(g, wayOf(g, s.path).master),
  title: () => '하산',
  text: (g, path) => T.SEND[path](ctx(g, path)),
  choices: () => opts(T.SEND_CHOICES),
  resolve(g, rng, path, s, key) {
    const w = wayOf(g, path), P = PATHS[path], m = person(g, w.master);
    if (key === 'stay' && !w.stayed) {
      w.since = Math.min(w.since, mi(g) - 24); w.stayed = true; bond(g, m, 2, null);
      return `한 해만 더 있게 해 달라고 엎드렸다. ${J(m.name, '은/는')} 한숨을 쉬더니 "한 해다. 하루도 더는 안 된다" 하고 문을 닫았다.`;
    }
    w.sent = mi(g); w.token = T.TOKEN[path];
    grow(g, path, 1.5); gainStat(g, P.stat, 0.5);
    log(g, `${P.mw} ${m.name}의 곁을 떠났다. ${J(w.token, '을/를')} 받았다.`);
    chron(g, `${P.mw} ${m.name}에게서 하산했다.`);
    note(g, `${J(w.token, '을/를')} 받았다.`);
    if (key === 'bow') { bond(g, m, 8, '큰절을 받았다', 1); return `큰절을 올렸다. ${J(m.name, '은/는')} 끝내 돌아보지 않았다. 한참 걸어가서 돌아보니, 그 사람이 아직 그 자리에 서 있었다.`; }
    stress(g, -3); bond(g, m, 4, null);
    return `말없이 짐을 쌌다. 떠나는 아침, 문 앞에 주먹밥 두 덩이가 놓여 있었다. ${J(m.name, '은/는')} 끝내 나와 보지 않았다.`;
  },
});

/* ---------- 옛 스승이 찾아옴 ---------- */
const visitV = (g, path, s) => (s.v ??= turn(g, `pf_visit:${path}`, T.VISIT[path].map((_, i) => i)));
scene('visit', {
  need: (g, s) => !!aliveP(g, wayOf(g, s.path).master),
  title: (g, path) => `옛 ${PATHS[path].mw}`,
  text(g, path, s) { return T.VISIT[path][visitV(g, path, s)](ctx(g, path)); },
  choices(g, path, s) {
    const host = { key: 'host', label: canSpend(g, 4) ? '극진히 모신다' : '있는 것으로 정성껏 모신다' };
    // 그냥 들른 것이면 대접하거나 솜씨를 보이고, 부탁이 있으면 들어주거나 사정을 듣는다
    if (visitV(g, path, s) === 0) return [host, { key: 'spar', label: '그동안 익힌 것을 보여 드린다' }];
    return [{ key: 'help', label: '부탁을 들어준다' }, host];
  },
  resolve(g, rng, path, s, key) {
    const w = wayOf(g, path), P = PATHS[path], m = person(g, w.master);
    w.visits += 1;
    if (key === 'host') { if (canSpend(g, 4)) spend(g, 4); bond(g, m, 10, '찾아갔더니 극진히 대접했다', 1); stress(g, -6); return `밤새 술을 따랐다. ${J(m.name, '은/는')} 옛날 이야기만 했다. 내가 처음 왔을 때 얼마나 형편없었는지. 웃다가, 끝에 가서는 둘 다 말이 없었다.`; }
    if (key === 'help') {
      tired(g, 10);
      if (check(rng, skillOf(g, path) * 0.6 + g.player.stats.wil * 0.4, 45)) { grow(g, path, 1.2); bond(g, m, 14, '부탁을 들어주었다', 1); return `해냈다. 돌아와 고하자 ${J(m.name, '이/가')} 오래 내 얼굴을 보았다. "이제 네가 나보다 낫구나." 그 말을 듣자고 그 고생을 했나 보다.`; }
      bond(g, m, 6, '부탁을 들어주려 애썼다', 1); stress(g, 5);
      return `애썼지만 다 되지는 않았다. ${J(m.name, '은/는')} "그만하면 됐다" 하고 내 등을 두드렸다. 그 손이 많이 가벼워져 있었다.`;
    }
    grow(g, path, 1); bond(g, m, 8, '익힌 것을 보여 주었다', 1);
    return `그동안 익힌 것을 보여 드렸다. ${J(m.name, '은/는')} 끝까지 말없이 보더니 딱 한 군데를 짚었다. 열 해 동안 아무도 못 짚은 곳이었다.`;
  },
});

/* ---------- 스승의 죽음 ---------- */
scene('death', {
  need: (g, s) => { const m = person(g, wayOf(g, s.path).master); return !!m && !m.alive && !wayOf(g, s.path).mourned; },
  title: (g, path) => `${PATHS[path].mw}의 죽음`,
  text: (g, path) => T.DEATH[path](ctx(g, path)),
  choices(g, path) {
    const o = opts(T.DEATH_CHOICES[path]);
    if (path === 'adventure' && !canSpend(g, 6)) o[1].label = '길드에 이름을 새기자고 사람들을 모은다';
    return o;
  },
  resolve(g, rng, path, s, key) {
    const w = wayOf(g, path), P = PATHS[path], m = person(g, w.master);
    w.mourned = true; if (!w.sent) w.sent = mi(g);
    stress(g, 10);
    log(g, `${P.mw} ${J(m.name, '이/가')} 세상을 떠났다.`);
    chron(g, `${P.mw} ${J(m.name, '이/가')} 세상을 떠났다.`);
    if (key === 'grave') { tired(g, 8); stress(g, -4); return `장례를 치렀다. 조문 온 사람이 생각보다 많았다. 다들 한 번쯤 ${m.name}에게 혼난 적이 있다고 했다. 무덤 앞에서 처음으로 ${J(P.mw, '이라고/라고')} 소리 내 불렀다.`; }
    if (key === 'blade') {
      if (path === 'adventure' && canSpend(g, 6)) spend(g, 6);
      grow(g, path, 1.5); gainStat(g, 'wil', 0.6);
      return path === 'sword' ? `무덤 앞에 칼을 꽂았다. 이 칼로 부끄러운 일은 하지 않겠다고. 바람이 불자 칼날이 낮게 울었다.`
        : path === 'magic' ? `끝맺지 못한 술식을 베껴 왔다. 언젠가 마지막 줄을 채우겠다. 그 줄을 쓰는 날이 ${J(m.name, '을/를')} 정말 보내는 날이다.`
          : `길드 벽에 ${m.name}의 이름이 새겨졌다. 젊은 것들이 저 사람이 누구냐고 물으면, 나는 처음부터 이야기할 것이다.`;
    }
    return `먼 데서 ${path === 'magic' ? '촛불을 켰다' : '술잔을 올렸다'}. 가 보지 못했다. 그날 밤 꿈에 ${J(m.name, '이/가')} 나와서, 늘 그랬듯 "다시" 하고 말했다.`;
  },
});

/* ---------- 동문 ---------- */
scene('fellow', {
  need: (g, s) => !!aliveP(g, wayOf(g, s.path).fellows[0]),
  title: (g, path, s) => (laterOf(g, path, s) ? '옛 동문' : PATHS[path].fellowBy === 'kin' ? '같은 문하' : '같이 배우는 사람'),
  text(g, path, s) {
    const arr = laterOf(g, path, s) ? T.FELLOW_LATER[path] : T.FELLOW[path];
    s.v ??= turn(g, `pf_fellow:${path}:${s.later ? 'l' : 'y'}`, arr.map((_, i) => i));
    return arr[s.v](ctx(g, path));
  },
  choices: (g, path, s) => opts(laterOf(g, path, s) ? T.FELLOW_LATER_CHOICES : T.FELLOW_CHOICES),
  resolve(g, rng, path, s, key) {
    const w = wayOf(g, path), f = aliveP(g, w.fellows[0]);
    if (!f) return '그 사람은 이미 떠났다.';
    if (laterOf(g, path, s)) return fellowLater(g, rng, path, s, key, f);
    if (key === 'help') { tired(g, 4); bond(g, f, 14, '힘들 때 곁에 있어 주었다', 1); grow(g, path, 0.6); return turn(g, `pf_fellow_help:${path}`, [`곁에서 도왔다. ${J(f.name, '은/는')} 고맙다는 말 대신 다음 날 내 몫까지 물을 길어 왔다.`, `밤새 붙어 앉아 있었다. 새벽에 ${J(f.name, '이/가')} 말했다. "너 없었으면 그만뒀을 거야."`]); }
    if (key === 'push') {
      if (check(rng, g.player.stats.cha * 0.6 + g.player.stats.wil * 0.4, 38)) { bond(g, f, 8, '정신 차리라고 다그쳤다', 1); return `정신 차리라고 다그쳤다. ${J(f.name, '은/는')} 얼굴이 붉어지더니, 이를 악물고 다시 일어섰다.`; }
      bond(g, f, -8, '아픈 데를 찔렀다', -1); return `다그쳤더니 ${J(f.name, '이/가')} 화를 냈다. "넌 재주가 있으니 그런 소리를 하지." 며칠 말을 섞지 않았다.`;
    }
    bond(g, f, -2, null);
    return `모른 척했다. 내 수련도 버거웠다. ${J(f.name, '은/는')} 혼자 견뎠다. 견딘 건지, 견디는 척한 건지는 모르겠다.`;
  },
});

const laterOf = (g, path, s) => (s.later ??= !under(wayOf(g, path)));
function fellowLater(g, rng, path, s, key, f) {
  const v = s.v ?? 0;
  if (key === 'help') {
    tired(g, 6);
    if (v === 0 && canSpend(g, 8)) spend(g, 8);
    bond(g, f, 14, '어려울 때 힘을 보탰다', 1);
    return v === 0 ? `힘을 보탰다. ${J(f.name, '은/는')} 고개를 숙이고 한참 있다가 "옛날에도 너는 그랬지" 하고 웃었다.` : `곁을 지켰다. 일이 어떻게 끝나든, 그 사람 혼자 두지는 않았다. ${J(f.name, '은/는')} 그걸로 됐다고 했다.`;
  }
  if (key === 'push') {
    if (check(rng, g.player.stats.cha * 0.6 + g.player.stats.int * 0.4, 40)) { bond(g, f, 6, '내 말을 듣고 멈췄다', 1); return `말렸다. ${J(f.name, '은/는')} 한참 화를 내다가, 새벽녘에 "네 말이 맞다" 하고 돌아갔다.`; }
    bond(g, f, -6, '내 앞길을 막았다', -1); return `말렸지만 ${J(f.name, '은/는')} 듣지 않았다. "너는 늘 옳은 소리만 하지." 문이 세게 닫혔다.`;
  }
  bond(g, f, -3, null);
  return `거리를 두었다. 옛 동문이라고 다 짊어질 수는 없다. 그래도 그 뒤로 ${f.name}의 소식이 들리면 귀를 기울이게 되었다.`;
}

/* ---------- 후배 ---------- */
scene('junior', {
  title: () => '길을 묻는 젊은이',
  text(g, path, s) { s.v ??= turn(g, `pf_junior:${path}`, T.JUNIOR[path].map((_, i) => i)); return T.JUNIOR[path][s.v](ctx(g, path)); },
  choices: () => opts(T.JUNIOR_CHOICES),
  resolve(g, rng, path, s, key) {
    const w = wayOf(g, path), m = person(g, w.master), P = PATHS[path];
    if (key === 'teach') { grow(g, path, 0.5); stress(g, -3); return m ? `${P.mw} ${J(m.name, '이/가')} 내게 해 준 말을 그대로 했다. 말하다 보니 그 말이 이제야 무슨 뜻인지 알 것 같았다.` : '내가 혼자 깨친 것을 일러 주었다. 남에게 말해 보니 내가 무엇을 아는지가 보였다.'; }
    if (key === 'story') { stress(g, -5); gainStat(g, 'cha', 0.3); return '내가 가장 크게 넘어졌던 이야기를 했다. 젊은이는 처음엔 놀라더니, 끝에는 웃었다. 넘어진 사람도 여기까지 온다는 게 위로가 되는 모양이었다.'; }
    gainStat(g, 'wil', 0.2);
    return '스스로 찾으라고 했다. 젊은이는 서운한 얼굴로 돌아갔다. 몇 해 뒤 그 사람이 이름을 얻었다는 말을 들으면, 그날 내가 옳았는지 알게 될 것이다.';
  },
});

/* ---------- 스승의 기일 ---------- */
scene('memory', {
  need: (g, s) => { const w = wayOf(g, s.path); return w.mourned && !!person(g, w.master); },
  title: () => '기일',
  text: (g, path) => T.MEMORY[path](ctx(g, path)),
  choices: () => opts(T.MEMORY_CHOICES),
  resolve(g, rng, path, s, key) {
    const w = wayOf(g, path), m = person(g, w.master);
    w.memories += 1;
    if (key === 'visit') { tired(g, 4); stress(g, -6); return turn(g, `pf_memory_visit:${path}`, [`무덤에 풀이 자라 있었다. 뽑고, 술을 붓고, 한참 앉아 있었다. 할 말이 많았는데 막상 앉으니 "잘 지냅니다" 한마디였다.`, `무덤 앞에 누군가 먼저 다녀간 흔적이 있었다. ${m.name}에게 배운 사람이 나만은 아니었다.`]); }
    if (key === 'train') { grow(g, path, 1); tired(g, 6); return `그날 배운 대로 처음부터 끝까지 홀로 해 보았다. 손이 기억하고 있었다. 마지막 동작에서 누가 "다시" 하고 말하는 것 같았다.`; }
    stress(g, -4); gainStat(g, 'cha', 0.2);
    return `젊은 사람들에게 ${m.name} 이야기를 했다. 얼마나 무서웠는지, 얼마나 모질었는지. 다들 웃었다. 이야기하는 동안은 그 사람이 아직 어딘가 살아 있는 것 같았다.`;
  },
});

/* ---------- 동문·맞수 소식 ---------- */
function newsOf(g, path, s) {
  if (s.pid != null) return s;
  const w = wayOf(g, path);
  const cands = [...w.fellows, w.rival].filter((id) => id != null && person(g, id));
  const rng = ownRng(g, 41);
  const id = cands.length ? cands[(mi(g) + w.n) % cands.length] : null;
  const p = person(g, id);
  s.pid = id;
  s.dead = p ? !p.alive : false;
  s.up = p?.alive ? rng.chance(0.6) : false;
  s.v ??= turn(g, `pf_news:${path}:${s.dead ? 'd' : s.up ? 'u' : 'n'}`, [0, 1]);
  return s;
}
const whoWord = (g, path, id) => (id === wayOf(g, path).rival ? PATHS[path].rivalWord : (PATHS[path].fellowBy === 'kin' ? '옛 동문' : '같이 배우던'));
scene('news', {
  need: (g, s) => [...wayOf(g, s.path).fellows, wayOf(g, s.path).rival].some((id) => id != null && person(g, id)),
  title: () => '옛사람 소식',
  text(g, path, s) {
    newsOf(g, path, s);
    const p = person(g, s.pid), w = whoWord(g, path, s.pid);
    if (s.dead) return `${w} ${J(p.name, '이/가')} 세상을 떠났다는 소식을 늦게 들었다. ${p.deathCause ? `${p.deathCause}였다고 한다. ` : ''}함께 땀 흘리던 날들이 한꺼번에 떠올랐다.`;
    return (s.up ? T.NEWS_UP : T.NEWS_DOWN)[s.v ?? 0](p.name, w);
  },
  choices(g, path, s) {
    newsOf(g, path, s);
    const o = opts(T.NEWS_CHOICES);
    if (s.dead) { o[0].label = '유족에게 편지를 쓴다'; o[1].label = '무덤을 찾아간다'; }
    return o;
  },
  resolve(g, rng, path, s, key) {
    newsOf(g, path, s);
    const p = person(g, s.pid);
    if (!p) return '소식은 거기서 끊겼다.';
    if (key === 'keep') { stress(g, s.dead || !s.up ? 3 : -1); return s.dead ? '마음에만 묻었다. 사람은 그렇게 하나씩 소식으로만 남는다.' : '마음에만 담아 두었다. 언젠가 어디서 마주치겠지.'; }
    if (key === 'go') {
      tired(g, 6);
      if (s.dead) { stress(g, -4); return `무덤을 찾아갔다. 이름 석 자 옆에 ${path === 'magic' ? '깃펜' : path === 'adventure' ? '낡은 칼' : '목검'}이 하나 꽂혀 있었다. 누가 꽂아 두었는지 알 것 같았다.`; }
      bond(g, p, 10, '먼 길을 찾아왔다', 1);
      return s.up ? `찾아가니 ${J(p.name, '이/가')} 버선발로 뛰어나왔다. 사람들 앞에서는 점잖더니, 둘만 남자 옛날처럼 욕을 섞어 웃었다.` : `찾아가니 ${J(p.name, '이/가')} 처음엔 얼굴을 돌렸다. 저녁을 같이 먹고 나서야 겨우 옛날 얘기를 했다. 떠날 때 문 앞까지 따라 나왔다.`;
    }
    if (s.dead) return '유족에게 편지를 썼다. 그 사람이 젊을 때 얼마나 독했는지, 얼마나 잘 웃었는지 적었다.';
    bond(g, p, 5, '편지를 보냈다', 1);
    return s.up ? `축하한다고 편지를 썼다. 답장이 왔다. "네 덕에 버텼다. 그건 평생 안 잊는다."` : `편지를 썼다. 답장은 오지 않았다. 그래도 받기는 했을 것이다.`;
  },
});

/* ---------- 맞수 ---------- */
// 고르기가 글보다 먼저 만들어지므로, 처음 만나는 맞수인지는 여기서 한 번만 정한다
function rivalOf(g, path, s) {
  const w = wayOf(g, path);
  s.fresh ??= !(w.rival != null && person(g, w.rival));
  if (w.rival != null && person(g, w.rival)) return person(g, w.rival);
  const rng = ownRng(g, 53);
  const p = newPerson(g, rng, { age: clamp(playerAge(g) + rng.int(-2, 3), 15, 60), job: path === 'magic' ? 'apprentice' : path === 'adventure' ? 'adventurer' : 'guard', role: 'pf_rival' });
  p.traits = [...new Set([...(p.traits ?? []).filter((t) => t !== 'timid' && t !== 'content'), 'ambitious'])];
  w.rival = p.id; s.fresh = true;
  return p;
}
scene('rival', {
  need: (g, s) => !wayOf(g, s.path).rend,
  title: (g, path) => (wayOf(g, path).rival == null ? '맞수' : `맞수 ${person(g, wayOf(g, path).rival)?.name ?? ''}`.trim()),
  text(g, path, s) {
    const r = rivalOf(g, path, s), fresh = s.fresh;
    const c = ctx(g, path, { r: r.name });
    if (fresh) return T.RIVAL_MEET[path](c);
    s.v ??= turn(g, `pf_rival:${path}`, T.RIVAL_BOUT[path].map((_, i) => i));
    const w = wayOf(g, path);
    const tail = w.rscore > 1 ? ' 지금까지는 내가 앞선다.' : w.rscore < -1 ? ' 지금까지는 그 사람이 앞선다.' : ' 지금까지는 엎치락뒤치락이다.';
    return T.RIVAL_BOUT[path][s.v](c) + tail;
  },
  choices: (g, path, s) => {
    const o = opts(T.RIVAL_CHOICES);
    rivalOf(g, path, s);
    if (s.fresh) return [{ key: 'face', label: '언제든 오라고 한다' }, { key: 'nod', label: '웃어넘긴다' }];
    return o;
  },
  resolve(g, rng, path, s, key) {
    const w = wayOf(g, path), r = person(g, w.rival);
    if (!r?.alive) return '그 사람은 이제 없다.';
    if (s.fresh) {
      bond(g, r, key === 'face' ? 4 : 1, '처음 맞붙었다', 0, 'rival');
      log(g, `${J(r.name, '과/와')} 맞수가 되었다.`);
      gainStat(g, 'wil', 0.2);
      return key === 'face' ? `"언제든." 그 말에 ${J(r.name, '이/가')} 씩 웃었다. 그날부터 그 이름이 머리에서 떠나지 않았다.` : `웃어넘겼지만, 그날 밤 연습을 두 배로 했다.`;
    }
    w.rbouts += 1; r.skill = Math.min(100, (r.skill ?? 20) + rng.int(1, 4));
    if (key === 'nod') { bond(g, r, 4, '나에게 한 번 져 주었다', 0, 'rival'); w.rscore -= 1; stress(g, 2); return `웃으며 비켜 주었다. ${J(r.name, '은/는')} 이긴 얼굴이 아니었다. "다음엔 제대로 해." 그 말이 오래 남았다.`; }
    const mine = skillOf(g, path) + g.player.stats[PATHS[path].stat] / 3 + (key === 'trick' ? g.player.stats.int / 6 : 0);
    const theirs = 20 + (r.skill ?? 30) * 0.6;
    tired(g, 6); grow(g, path, 1);
    if (check(rng, mine - theirs + 50, 50)) {
      w.rscore += 1; bond(g, r, 2, '나에게 졌다', 0, 'rival');
      return key === 'trick' ? `꾀를 썼다. ${J(r.name, '이/가')} 걸려들었다. 이겼지만 ${J(r.name, '은/는')} "그건 네 실력이 아니야" 하고 이를 갈았다.` : T.RIVAL_WIN[path].face(r.name);
    }
    w.rscore -= 1; stress(g, 4);
    return `졌다. ${J(r.name, '은/는')} 이기고도 웃지 않았다. "넌 아직 멀었어. 그래서 재미있지." 그 말이 분해서 잠이 오지 않았다.`;
  },
});
scene('rivalend', {
  need: (g, s) => !!aliveP(g, wayOf(g, s.path).rival) && !wayOf(g, s.path).rend,
  title: () => '오랜 맞수',
  text: (g, path) => T.RIVAL_END[path](ctx(g, path)),
  choices: (g, path) => opts(T.RIVAL_END_CHOICES[path]),
  resolve(g, rng, path, s, key) {
    const w = wayOf(g, path), r = person(g, w.rival);
    w.rend = true;
    bond(g, r, 20, '평생 겨룬 끝에 술을 나눴다', 1, 'rival');
    log(g, `오랜 맞수 ${J(r.name, '과/와')} 겨루기를 끝냈다.`);
    chron(g, `오랜 맞수 ${J(r.name, '과/와')} 겨루기를 끝냈다.`);
    if (key === 'last') {
      grow(g, path, 1.2); tired(g, 8);
      const win = check(rng, skillOf(g, path) + 10 - (r.skill ?? 30) * 0.6 + 40, 50);
      w.rscore += win ? 1 : -1;
      return `${T.RIVAL_WIN[path].last[win ? 0 : 1]}. 끝나고 나니 누가 이겼는지는 아무래도 좋았다. 둘이 나란히 앉아 숨을 골랐다. ${J(r.name, '이/가')} 말했다. "네가 없었으면 여기까지 못 왔다."`;
    }
    stress(g, -8);
    return `겨루지 않았다. 술만 나눴다. 이십 년 치 이야기를 하는데 반은 서로 흉이었고 반은 자랑이었다. ${J(r.name, '이/가')} 취해서 말했다. "그래도 네가 제일 무서웠다."`;
  },
});

/* ---------- 길동무·파티 동료 ---------- */
function mateOf(g, path, s) {
  if (s.pid != null && aliveP(g, s.pid)) return aliveP(g, s.pid);
  const w = wayOf(g, path);
  const party = (g.party?.members ?? []).map((id) => aliveP(g, id)).filter(Boolean);
  let p = party.length ? party[(mi(g) + w.n) % party.length] : aliveP(g, w.mate);
  if (!p) { const rng = ownRng(g, 61); p = newPerson(g, rng, { age: clamp(playerAge(g) + rng.int(-6, 6), 16, 60), job: path === 'adventure' ? 'adventurer' : rng.pick(['hunter', 'merchant', 'laborer']), role: 'pf_mate' }); w.mate = p.id; }
  s.pid = p.id;
  return p;
}
scene('mate', {
  title: (g, path) => (path === 'adventure' ? '동료' : '길동무'),
  text(g, path, s) {
    const p = mateOf(g, path, s);
    s.v ??= turn(g, `pf_mate:${path}`, T.MATE[path].map((_, i) => i));
    return T.MATE[path][s.v](ctx(g, path, { mt: p.name }));
  },
  choices(g, path, s) {
    const o = opts(T.MATE_CHOICES);
    if (!canSpend(g, 3)) o[1].label = '내 몫의 식량을 내준다';
    return o;
  },
  resolve(g, rng, path, s, key) {
    const p = mateOf(g, path, s);
    if (key === 'share') { bond(g, p, 10, '모닥불 앞에서 속을 털어놓았다', 1); stress(g, -5); return turn(g, `pf_mate_share:${path}`, [`밤늦도록 이야기했다. 길 위에서 만난 사람과는 십 년 이웃보다 빨리 가까워진다.`, `내 이야기도 했다. 누구에게도 안 한 이야기였다. ${J(p.name, '은/는')} 끝까지 들어 주었다.`, `둘 다 말이 없어졌을 때 ${J(p.name, '이/가')} 말했다. "살아서 또 보자." 길 위에서는 그게 제일 큰 인사다.`]); }
    if (key === 'give') { if (canSpend(g, 3)) spend(g, 3); else tired(g, 6); bond(g, p, 14, '자기 것을 내주었다', 1); return `내 것을 내주었다. ${J(p.name, '은/는')} 한사코 사양하다가 받았다. "이건 꼭 갚는다." 길 위의 빚은 대개 목숨으로 갚는다.`; }
    bond(g, p, -4, null); gainStat(g, 'wil', 0.2);
    return `선을 그었다. 길 위에서는 정이 칼보다 먼저 사람을 죽인다. ${J(p.name, '은/는')} 서운한 얼굴이었지만 고개를 끄덕였다.`;
  },
});

/* ---------- 제자를 들임 ---------- */
function pupilCand(g, path, s) {
  if (s.cand) return s.cand;
  const rng = ownRng(g, 71);
  const tmp = makePerson(rng, { ageMonths: rng.int(12, 18) * 12 });
  s.cand = { name: tmp.name, lastName: tmp.lastName, sex: tmp.sex, age: Math.floor(tmp.ageMonths / 12), traits: tmp.traits, talent: Math.max(0.6, Math.min(1.6, rng.normal(1, 0.25))) };
  return s.cand;
}
scene('pupil', {
  need: (g, s) => canPupil(g, s.path),
  title: () => '배우겠다는 아이',
  text(g, path, s) { const c = pupilCand(g, path, s); return T.PUPIL[path](ctx(g, path), c.name, c.age); },
  choices: () => opts(T.PUPIL_CHOICES),
  resolve(g, rng, path, s, key) {
    const w = wayOf(g, path), c = pupilCand(g, path, s);
    if (key === 'no') { stress(g, 1); return `돌려보냈다. 아이는 고개를 숙이고 돌아섰다. 다음 날 아침, 문 앞에 아무도 없는 것을 보고 조금 서운했다.`; }
    if (key === 'test' && !check(rng, c.talent * 50, 45)) { return `시험을 보았다. 아이는 사흘을 못 버텼다. 울면서 돌아가는 뒷모습을 보며, 나는 ${PATHS[path].mw}보다 너그러운지 모질었는지 생각했다.`; }
    const p = makePerson(rng, { sex: c.sex, ageMonths: c.age * 12 + rng.int(0, 11), lastName: c.lastName, traits: c.traits });
    p.name = c.name; p.place = here(g); p.known = true; p.role = 'pf_pupil';
    g.people.push(p);
    takeDiscipleFor(g, p, ART_OF[path], c.talent);
    w.pupils += 1;
    return key === 'test' ? `시험을 보았다. 아이는 끝까지 버텼다. 쓰러지면서도 손에 쥔 것을 놓지 않았다. 그날 ${J(p.name, '을/를')} 받았다. 이제 나도 누군가의 ${J(PATHS[path].mw, '이다/다')}.` : `받아들였다. ${J(p.name, '이/가')} 바닥에 이마를 댔다. 오래전 내가 그랬던 것처럼. 이제 나도 누군가의 ${J(PATHS[path].mw, '이다/다')}.`;
  },
});

/* ---------- 스승의 나이 ---------- */
scene('legacy', {
  need: (g, s) => wayOf(g, s.path).master != null,
  title: (g, path) => `${PATHS[path].mw}의 나이`,
  text: (g, path) => T.LEGACY[path](ctx(g, path)),
  choices: () => opts(T.LEGACY_CHOICES),
  resolve(g, rng, path, s, key) {
    const w = wayOf(g, path), P = PATHS[path];
    w.legacy = true;
    stress(g, -6);
    log(g, `${P.mw}의 나이가 되었다.`);
    if (key === 'pass') {
      const kids = myDisciples(g).map(([p]) => p);
      const heir = kids[0] ?? (me(g).childIds ?? []).map((id) => aliveP(g, id)).find(Boolean);
      if (heir && w.token) { bond(g, heir, 10, `${J(w.token, '을/를')} 물려받았다`, 1); return `${J(w.token, '을/를')} 꺼내 ${heir.name}에게 주었다. "언젠가 너도 누군가에게 줘라. 그때 내 얘기를 해 다오." 받는 손이 떨렸다. 내 손도 그랬을 것이다.`; }
      return `${w.token ? `${J(w.token, '을/를')} 꺼내 닦았다. ` : ''}아직 물려줄 사람이 없다. 언젠가 문 앞에 서는 사람이 있으면, 그 사람에게 줄 것이다.`;
    }
    if (key === 'write') { gainStat(g, 'int', 0.4); grow(g, path, 0.6); return `배운 것을 적었다. ${P.mw}에게 들은 말과 내가 덧붙인 것을 나란히. 적고 보니 내 것이 생각보다 많았다.`; }
    tired(g, 4);
    return `옛 수련터를 걸었다. 기둥은 없어지고 그 자리에 집이 섰다. 그래도 땅을 밟으니 발이 기억했다. 여기서 몇 번을 넘어졌는지.`;
  },
});

/* ---------- 화면 ---------- */
const PATH_NAME = { sword: '검의 길', magic: '마법의 길', adventure: '모험의 길' };
export function pathfolkInfo(g) {
  const s = S(g);
  const ways = Object.entries(s.ways).filter(([, w]) => w.master != null || w.rival != null || w.fellows.length).map(([path, w]) => {
    const P = PATHS[path], m = person(g, w.master), r = person(g, w.rival), f = person(g, w.fellows[0]);
    return {
      path, pathName: PATH_NAME[path], masterWord: P.mw,
      master: m ? { name: fullName(m), alive: !!m.alive, state: !m.alive ? '세상을 떠남' : w.sent ? '하산함' : '배우는 중', months: w.sent ? null : mi(g) - w.since, tests: w.tests } : null,
      fellow: f ? { name: fullName(f), alive: !!f.alive, word: f.alive ? fellowWord(g, path, f) : '동문' } : null,
      rival: r ? { name: fullName(r), alive: !!r.alive, bouts: w.rbouts, lead: w.rscore > 0 ? '내가 앞섬' : w.rscore < 0 ? '그쪽이 앞섬' : '팽팽함', done: !!w.rend } : null,
      token: w.token, pupils: w.pupils,
    };
  });
  return { path: s.path, pathName: s.path ? PATH_NAME[s.path] : null, ways, log: s.log.slice(-8).map((x) => ({ ...x })) };
}
export function pathfolkLine(g) {
  const s = S(g);
  if (!s.path) return null;
  const w = s.ways[s.path], P = PATHS[s.path];
  if (!w) return null;
  const m = person(g, w.master);
  if (m && under(w) && m.alive) return `${P.mw} ${m.name} 밑에서 ${Math.max(1, Math.floor((mi(g) - w.since) / 12))}해째`;
  const r = aliveP(g, w.rival);
  if (r && !w.rend) return `맞수 ${r.name} (${w.rscore > 0 ? '내가 앞섬' : w.rscore < 0 ? '그쪽이 앞섬' : '팽팽함'})`;
  return null;
}
export const _test = { pickKind, wayOf, ctx, SCN };
