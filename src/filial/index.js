// 52단계 도우미2: 늙은 부모를 모시는 세월. 상태는 g.filial 하나.
// 화면 연결점: filialInfo(g) { line, parents, siblings, mine, news, past } / filialLines(g) / filialLine(g)
// - 부모의 몸 나이(bodyAgeOf)가 쉰다섯을 넘으면 기력(frail)이 기울기 시작한다. 타고나기를 잘 잊는 부모는 예순넷부터 기억(fog)이 흐려진다.
//   엘프·하프엘프·드워프 부모는 몸 나이로 늙으니 자식보다 오래 젊다. 내가 먼저 늙는 장면(fi_elf)이 있다.
// - 누가 모시나(fi_who): 나·형제·번갈아·사람을 사서·그냥 둠. 모시는 쪽이 정해지면 달마다 짐이 쌓인다.
//   병수발(fi_nurse), 흐려지는 기억(fi_fog), 형제 다툼(fi_quarrel), 멀리 사는 자식의 편지(fi_letter), 모시느라 놓친 것(fi_missed),
//   마지막 부탁(fi_wish), 묵은 말(fi_words), 유산 미리 나누기(fi_share), 오래 사는 부모(fi_elf).
// - 죽음은 npc.js가 맡는다. 여기서는 떠난 것을 알아채 담담한 한 줄과 지난 일(past)을 남긴다.
//   아무도 돌보지 않는 병석의 부모만 드물게 겨울을 넘기지 못한다(kill).
// - elder(내 늙음)·kin(내 자식)·siblings(형제와 유산)·health(병)는 읽기만 한다.
//   유산을 미리 나누면 부모 재산(wealth)이 줄어 siblings의 사후 나눔(sib_estate)은 저절로 건너뛴다.
// 세상 흐름과 장면 고르기는 게임 난수를 건드리지 않는다(ownRng).
import { J } from '../narrative/text.js';
import { ACTIONS } from '../actions.js';
import { HOOKS } from '../hooks.js';
import { me, playerAge } from '../game.js';
import { byId, ageYears, living, bodyAgeOf, kill } from '../npc.js';
import { PLACES } from '../places.js';
import { L, defineScene, queueScene, traveling, stress, tired, spend, canSpend, note } from '../adventure/core.js';
import { rel, remember } from '../relations.js';
import { isJailed } from '../crime.js';
import { siblingsOf, sibWord } from '../siblings/index.js';
import { healthState } from '../health/index.js';
import { deed } from '../repute/index.js';
import { seldom } from '../rumor/seldom.js';
import { makeRng } from '../rng.js';
import * as T from './data.js';

T.setJosa(J);
const mi = (g) => g.date.year * 12 + g.date.month;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ownRng = (g, salt = 0) => makeRng({ s: ((g.rngState?.s ?? 911) ^ Math.imul(mi(g) * 211 + salt + 97, 2654435761)) | 0 });
const free = (g) => !traveling(g) && !isJailed(g) && !g.over && !g.explore?.exp && !g.bondage?.slave && !g.exile?.banish && !g.army?.captive && !L(g).heirPending;
const myPlace = (g) => L(g).place ?? 'ern';
const placeOf = (p) => (p.away ? null : p.place ?? 'ern');
const placeName = (id) => (id ? PLACES[id]?.name ?? '먼 곳' : '먼 곳');
const pw = (p) => (p.sex === 'm' ? '아버지' : '어머니');
const near = (g, p) => !traveling(g) && placeOf(p) === myPlace(g);
const OLD_AT = 55;   // 몸 나이가 이만큼이면 기울기 시작한다
const NEED_AT = 40;  // 기력이 이만큼 기울면 누가 곁에 있어야 한다
const CRAFT = ['smith', 'carpenter', 'weaver', 'baker', 'cook', 'miller', 'innkeeper', 'shopkeeper', 'herbalist'];
// 여러 사람을 한 줄로 부르고 끝에 토씨: "형 하랄, 동생 미나는"
const listJ = (g, arr, js) => arr.map((x, i) => (i === arr.length - 1 ? `${call(g, x)} ${J(x.name, js)}` : `${call(g, x)} ${x.name}`)).join(', ');

// 글 틀: ${키} 와 ${키:이/가}
function fill(str, c) {
  return String(str).replace(/\$\{(\w+)(?::([^}]+))?\}/g, (_, k, js) => { const v = c[k] ?? ''; return js ? J(String(v), js) : String(v); });
}

/* ---------- 상태 ---------- */
export function filialState(g) {
  g.filial ??= {};
  const s = g.filial;
  s.parents ??= {};   // 부모 id → { frail, fog, prone, carer, turn, since, visit, asked, wish, words, shared, elfAt, stage, mind, closed }
  s.sibs ??= {};      // 형제 id → { sent, visit, grudge }
  s.me ??= { filial: 30, resent: 0, guilt: 0, burden: 0, missedPts: 0, missed: [] };
  s.seen ??= {};
  s.sceneAt ??= -99;
  s.month ??= [];
  s.news ??= [];
  s.past ??= [];
  s.tally ??= { scenes: 0, cared: 0, buried: 0, beside: 0, far: 0, neglect: 0, shared: 0, wishes: 0 };
  return s;
}
const S = filialState;

function myParents(g, { all = false } = {}) {
  const m = me(g);
  if (!m) return [];
  return [m.fatherId, m.motherId].map((id) => byId(g, id)).filter((p) => p && !p.isPlayer && !p.wasPlayer && (all || p.alive));
}
function rec(g, p) {
  const s = S(g);
  if (!s.parents[p.id]) {
    const r = ownRng(g, p.id * 7 + 3);
    // 이미 늙은 부모를 처음 보면(옛 저장, 늦둥이) 몸 나이만큼 기운 채로 시작한다
    const body = bodyAgeOf(p), pr0 = r.chance(0.35);
    s.parents[p.id] = { frail: clamp((body - OLD_AT) * 2.6, 0, 70), fog: pr0 ? clamp((body - 64) * 2.2, 0, 50) : 0, prone: pr0, carer: null, turn: null, since: 0, visit: mi(g), asked: -99, wish: null, words: false, shared: false, elfAt: -999, stage: 0, mind: 0, closed: false };
  }
  return s.parents[p.id];
}
function sibRec(g, p) { const s = S(g); s.sibs[p.id] ??= { sent: -99, visit: -99, grudge: 0 }; return s.sibs[p.id]; }
const adultSibs = (g) => siblingsOf(g).filter((p) => ageYears(p) >= 16);
const sickNow = (g, p) => (healthState(g).sick ?? []).some((x) => x.who === p.id);
const spouseOf = (g, p) => { const sp = byId(g, p.spouseId); return sp?.alive ? sp : null; };
const call = (g, p) => { const w = sibWord(g, p); return w.endsWith('동생') ? '동생' : w; };
const isMine = (r) => r.carer === 'me' || r.carer === 'turns';

function ctx(g, p, extra = {}) {
  const sp = byId(g, p.spouseId);
  return { pw: pw(p), pn: p.name, n: g.player.name, pl: placeName(placeOf(p)), race: p.race ?? 'human', spouse: sp && !sp.alive ? sp.name : null, ...extra };
}
function carerName(g, r, p) {
  if (r.carer === 'me') return '나';
  if (r.carer === 'turns') { const sb = byId(g, r.turn); return sb ? `나와 ${sb.name}` : '나'; }
  if (r.carer === 'hired') return '삯을 받는 사람';
  if (r.carer === 'spouse') return spouseOf(g, p)?.name ?? null;
  if (typeof r.carer === 'number') return byId(g, r.carer)?.name ?? null;
  return null;
}
const carerWord = (g, r, p) => { const n = carerName(g, r, p); return n === '나' || !n ? '이웃' : n; };

function push(g, text, kind = 'filial') {
  const s = S(g);
  s.month.unshift({ kind, text });
  s.news.unshift({ y: g.date.year, m: g.date.month, text });
  if (s.news.length > 12) s.news.length = 12;
}
function mlog(g, text) { const s = S(g); s.me.missed.push({ y: g.date.year, text }); if (s.me.missed.length > 8) s.me.missed.shift(); }

/* ---------- 달마다 ---------- */
function monthTick(g) {
  const s = S(g);
  s.month = [];
  if (g.over || !g.player || L(g).heirPending || !me(g)) return;
  const now = mi(g);
  const r = ownRng(g, 41);
  const age = playerAge(g);
  // 떠난 부모를 알아챈다
  for (const p of myParents(g, { all: true })) {
    const pr = s.parents[p.id];
    if (!p.alive && pr && !pr.closed) farewell(g, p, pr);
  }
  const parents = myParents(g);
  for (const p of parents) {
    const pr = rec(g, p);
    const body = bodyAgeOf(p);
    // 기력
    if (body < OLD_AT) pr.frail = Math.max(0, pr.frail - 0.3);
    else {
      let d = 0.2 + (body - OLD_AT - 3) * 0.05;
      d = Math.max(0.12, d);
      const sp = spouseOf(g, p);
      const cared = pr.carer && pr.carer !== 'none';
      if (cared || (sp && (s.parents[sp.id]?.frail ?? 0) < 60)) d *= pr.carer === 'hired' ? 0.9 : 0.85; else if (pr.frail >= NEED_AT) d *= 1.25;
      if (sickNow(g, p)) d += 0.8;
      if (g.world?.famine) d += 0.3;
      pr.frail = clamp(pr.frail + d * (0.7 + r.next() * 0.6), 0, 100);
    }
    // 기억
    if (body >= 64 && pr.prone) pr.fog = clamp(pr.fog + 0.5 + (body - 64) * 0.04 + r.next() * 0.3, 0, 100);
    else if (body >= 74) pr.fog = clamp(pr.fog + 0.15, 0, 100);
    // 모시는 사람이 사라졌다
    if (pr.carer === 'spouse' && (!spouseOf(g, p) || (s.parents[p.spouseId]?.frail ?? 0) >= 60)) pr.carer = null;
    if (typeof pr.carer === 'number') { const c = byId(g, pr.carer); if (!c?.alive || placeOf(c) !== placeOf(p)) { pr.carer = null; push(g, `${pw(p)}를 모시던 ${c?.name ?? '형제'}의 손이 떠났다. 다시 누가 곁에 있을지 정해야 한다.`); } }
    if (isMine(pr) && placeOf(p) !== myPlace(g) && !traveling(g)) { pr.carer = null; push(g, `내가 ${placeName(myPlace(g))}에 와 있는 동안 ${pw(p)} 곁이 비었다.`); }
    if (pr.carer === 'hired') {
      const fee = hireFee(g, p);
      if (now % 3 === 0 && !spend(g, fee * 3)) { pr.carer = 'none'; push(g, `${pw(p)} 곁에 둔 사람에게 줄 삯이 떨어졌다. 그 사람은 미안하다며 짐을 쌌다.`); }
    }
    // 아직 정하지 않았으면, 내가 어리거나 바쁠 때는 집안에서 알아서 정한다
    if (pr.frail >= NEED_AT && !pr.carer) {
      const sp = spouseOf(g, p);
      if (sp && (s.parents[sp.id]?.frail ?? 0) < 50 && placeOf(sp) === placeOf(p)) pr.carer = 'spouse';
      else if (age < 18 || (pr.asked > -99 ? now - pr.asked > 8 : pr.frail >= 62)) {
        // 내가 어리거나, 물었는데 정하지 못했거나, 너무 오래 집을 비웠으면 집안에서 알아서 정한다
        const sb = adultSibs(g).filter((x) => placeOf(x) === placeOf(p)).sort((a, b) => (b.sex === 'f') - (a.sex === 'f') || b.ageMonths - a.ageMonths)[0];
        pr.carer = sb ? sb.id : 'none';
      }
    }
    // 내 짐
    if (isMine(pr) && pr.frail >= 30) {
      const half = pr.carer === 'turns' ? 0.5 : 1;
      s.me.burden += half; s.tally.cared += 1;
      s.me.filial = clamp(s.me.filial + 0.25 * half, 0, 100);
      s.me.missedPts += (pr.frail >= 55 ? 1.2 : 0.6) * half;
      if (pr.frail >= 55) { stress(g, 1 * half); if (now % 2 === 0) tired(g, 2 * half); }
      if (pr.frail >= 70 && now % 3 === 0) spend(g, 2);
    }
    // 멀리 있으면 마음이 무겁다
    if (pr.frail >= NEED_AT && !near(g, p) && age >= 16) s.me.guilt = clamp(s.me.guilt + (pr.frail >= 70 ? 0.7 : 0.35), 0, 100);
    // 형제들
    for (const sb of adultSibs(g)) {
      const sr = sibRec(g, sb);
      rel(sb);
      if (pr.frail < 30) continue;
      if (placeOf(sb) === placeOf(p) && r.chance(0.12 + (sb.affection ?? 0) / 600)) sr.visit = now;
      else if (placeOf(sb) !== placeOf(p) && (sb.wealth ?? 0) >= 30 && r.chance(0.03)) sr.sent = now;
      if (pr.carer === sb.id) {
        const helped = now - (sr.mineHelp ?? -99) <= 8 || (near(g, p) && now - pr.visit <= 4);
        sr.grudge = clamp(sr.grudge + (helped ? -0.5 : 0.8), 0, 100);
      } else sr.grudge = Math.max(0, sr.grudge - 0.2);
    }
    if (near(g, p)) pr.visit = L(g).home === 'family' || isMine(pr) ? now : pr.visit;
    // 아무도 돌보지 않는 병석의 부모는 드물게 겨울을 넘기지 못한다
    if (pr.carer === 'none' && pr.frail >= 88 && !spouseOf(g, p) && r.chance(0.01 + (g.date.month <= 2 || g.date.month === 12 ? 0.01 : 0))) {
      pr.neglect = true; s.tally.neglect += 1;
      kill(g, p, '노환');
      farewell(g, p, pr);
      continue;
    }
    // 몸과 기억이 한 칸 기울 때 한 줄
    const st = pr.frail >= 80 ? 3 : pr.frail >= 55 ? 2 : pr.frail >= 30 ? 1 : 0;
    if (st > pr.stage) {
      pr.stage = st;
      if (age >= 12) {
        const c = ctx(g, p);
        const raceLine = T.RACE_FRAIL[p.race];
        push(g, !near(g, p) && L(g).home !== 'family' ? T.FAR_FRAIL[st](c) : raceLine && r.chance(0.4) ? raceLine(c) : T.FRAIL_LINES[(p.id + st * 3) % T.FRAIL_LINES.length](c));
      }
    }
    const md = pr.fog >= 75 ? 3 : pr.fog >= 45 ? 2 : pr.fog >= 20 ? 1 : 0;
    if (md > pr.mind) { pr.mind = md; if (age >= 12) push(g, !near(g, p) && L(g).home !== 'family' ? T.FAR_FOG[md](ctx(g, p)) : T.FOG_LINES[(p.id + md) % T.FOG_LINES.length](ctx(g, p))); }
  }
  // 고장 사람들이 보는 눈
  const pl = myPlace(g);
  const focus = parents.map((p) => [p, S(g).parents[p.id]]).filter(([, pr]) => pr && pr.frail >= 55).sort((a, b) => b[1].frail - a[1].frail)[0];
  if (focus && age >= 20 && seldom(g, `filial:${pl}`, 36)) {
    const [p, pr] = focus;
    if (isMine(pr) && near(g, p) && s.me.burden >= 24) push(g, T.TOWN.filial({ pl: placeName(pl), n: g.player.name, pw: pw(p) }), 'town');
    else if (pr.carer === 'none' && placeOf(p) === pl) push(g, T.TOWN.away({ pl: placeName(pl), n: g.player.name, pw: pw(p) }), 'town');
  }
  scenes(g, r, parents);
}
const hireFee = (g, p) => clamp(Math.round(2 * (PLACES[placeOf(p)]?.wage ?? 1)), 2, 6);

/* ---------- 떠난 부모 ---------- */
function farewell(g, p, pr) {
  const s = S(g);
  pr.closed = true;
  // 늙어 기울기 전에 갑자기 떠난 부모는 다른 글(장례·첫 죽음)이 맡는다. 여기서는 모시던 세월이 있던 부모만 적는다
  if (playerAge(g) < 16 || (pr.frail < 30 && !pr.carer)) return;
  const c = ctx(g, p, { pn: `${pw(p)} ${p.name}` });
  const nearNow = near(g, p) || isMine(pr) || L(g).home === 'family';
  let kind;
  if (pr.neglect) kind = 'alone';
  else if (nearNow) kind = 'beside';
  else if (typeof pr.carer === 'number' && byId(g, pr.carer)) { kind = 'sib'; c.sn = byId(g, pr.carer).name; }
  else if (pr.carer === 'hired') kind = 'hired';
  else if (pr.carer === 'none' && pr.frail >= 55) kind = 'alone';
  else kind = 'far';
  if (kind === 'far' && !p.away) c.pl = placeName(placeOf(p));
  const m = s.me;
  let tail;
  if (pr.wish && pr.wish.promised && !pr.wish.done) tail = T.AFTER_TAIL.wish[0];
  else if (kind === 'beside' && m.resent >= 40) tail = T.AFTER_TAIL.resent[p.id % 2];
  else if (kind === 'beside' && pr.frail >= 55 && isMine(pr)) tail = T.AFTER_TAIL.filial[p.id % 2];
  else if ((kind === 'far' || kind === 'alone') && m.guilt >= 25) tail = T.AFTER_TAIL.guilt[p.id % 2];
  else tail = T.AFTER_TAIL.plain[kind === 'beside' ? 1 : 0];
  const sp = spouseOf(g, p);
  const longLived = sp && bodyAgeOf(sp) < ageYears(sp) - 30 && bodyAgeOf(p) >= ageYears(p) - 5;
  const text = `${T.AFTER[kind](c)} ${tail}${longLived ? ` ${J(pw(sp), '은/는')} 무덤가에서 오래 서 있었다. ${pw(sp)}에게는 아직 긴 세월이 남아 있다.` : ''}`;
  push(g, text, 'farewell');
  s.tally.buried += 1;
  if (kind === 'beside') s.tally.beside += 1; else if (kind === 'far') s.tally.far += 1;
  const line = kind === 'beside' ? '곁에서 보냄' : kind === 'far' ? '임종을 지키지 못함' : kind === 'sib' ? `${c.sn}의 집에서` : kind === 'alone' ? '혼자 떠남' : '돌보던 사람 곁에서';
  s.past.push({ name: `${pw(p)} ${p.name}`, year: g.date.year, line, age: ageYears(p) });
  if (s.past.length > 8) s.past.shift();
  if (kind === 'far' || kind === 'alone') m.guilt = clamp(m.guilt + 10, 0, 100);
  if (kind === 'beside') m.guilt = Math.max(0, m.guilt - 15);
  note(g, `${pw(p)} ${J(p.name, '이/가')} 세상을 떠났다. ${line}.`);
}

/* ---------- 장면 고르기 ---------- */
function scenes(g, r, parents) {
  const s = S(g), now = mi(g);
  // 길 위에서도 편지는 닿는다 (다른 장면은 집에 있을 때만)
  const onRoad = traveling(g) && !isJailed(g) && !g.over && !g.bondage?.slave && !g.army?.captive && !L(g).heirPending && !g.explore?.exp;
  if ((!free(g) && !onRoad) || playerAge(g) < 18 || !parents.length) return;
  if (now - s.sceneAt < 5 || L(g).queue.length >= 3 || L(g).queue.some((z) => /^fi_/.test(z.kind)) || L(g).scene?.kind?.startsWith('fi_') || g.pendingEvent) return;
  const q = (kind, data, gap = 0) => {
    if (gap && now - (s.seen[kind] ?? -999) < gap) return false;
    s.seen[kind] = now; s.sceneAt = now; s.tally.scenes += 1; queueScene(g, kind, data); return true;
  };
  const sibs = adultSibs(g);
  const list = parents.map((p) => ({ p, pr: rec(g, p) })).sort((a, b) => b.pr.frail - a.pr.frail);
  for (const { p, pr } of list) {
    const id = p.id, nr = near(g, p);
    // 누가 모시나
    if (!onRoad && pr.frail >= NEED_AT && (!pr.carer || (pr.carer === 'none' && now - pr.asked >= 24)) && now - pr.asked >= 6) {
      pr.asked = now;
      if (q('fi_who', { pid: id })) return;
    }
    // 마지막 부탁
    if (!onRoad && pr.frail >= 78 && !pr.wish && (nr || isMine(pr)) && r.chance(0.3)) {
      const w = pickWish(g, p, r);
      if (w) { pr.wish = { id: w.id, promised: false, done: false, ...w.data }; if (q('fi_wish', { pid: id }, 12)) return; }
    }
    // 유산 미리 나누기
    if (!onRoad && pr.frail >= 55 && !pr.shared && (p.wealth ?? 0) >= 30 && sibs.length && !spouseOf(g, p) && r.chance(0.08)) {
      pr.shared = true;
      if (q('fi_share', { pid: id, pot: clamp(Math.round(p.wealth), 30, 240) }, 24)) return;
    }
    // 묵은 말
    if (!onRoad && pr.frail >= 60 && !pr.words && (nr || isMine(pr)) && r.chance(0.07)) {
      pr.words = true;
      if (q('fi_words', { pid: id, v: wordsIdx(g, p, sibs, r) }, 18)) return;
    }
    // 흐려지는 기억
    if (pr.fog >= 35 && nr && r.chance(0.16) && q('fi_fog', { pid: id, v: (s.tally.scenes + id) % T.FOG.length }, 10)) return;
    // 병수발
    if (isMine(pr) && pr.frail >= 50 && nr && r.chance(0.14)) {
      const race = T.NURSE_RACE[p.race] && r.chance(0.3) ? p.race : null;
      if (q('fi_nurse', { pid: id, race, v: (s.tally.scenes + id * 3) % T.NURSE.length }, 8)) return;
    }
    // 형제 다툼
    if (!onRoad && sibs.length && pr.frail >= 45 && r.chance(0.1)) {
      const carerSib = typeof pr.carer === 'number' ? sibs.find((x) => x.id === pr.carer) : null;
      if (carerSib && sibRec(g, carerSib).grudge >= 18 && q('fi_quarrel', { pid: id, sid: carerSib.id, who: 'sib', v: now % 2 }, 24)) return;
      const idle = sibs.filter((x) => placeOf(x) === placeOf(p) && now - sibRec(g, x).visit > 6)[0] ?? sibs.find((x) => now - sibRec(g, x).sent > 24);
      if (pr.carer === 'me' && s.me.burden >= 24 && idle && q('fi_quarrel', { pid: id, sid: idle.id, who: 'me', v: 2 + (now % 2) }, 24)) return;
    }
    // 멀리 사는 자식의 편지
    if (!nr && !isMine(pr) && pr.frail >= 45 && r.chance(0.16)) {
      const from = sibs.find((x) => placeOf(x) === placeOf(p));
      pr.letters = (pr.letters ?? 0) + 1;
      // 형제 편지 둘, 기억이 흐려졌다는 편지(한 번), 부모가 손수 쓴 편지(기억이 또렷할 때만)를 돌려 쓴다
      const vs = from ? [0, 1, ...(pr.fog < 45 ? [2] : [])] : [2];
      let v = from && pr.fog >= 45 && !pr.fogLetter ? 3 : vs[(pr.letters + id) % vs.length];
      if (v === pr.lastLetter && vs.length > 1) v = vs[(vs.indexOf(v) + 1) % vs.length];
      if (v === 3) pr.fogLetter = true;
      pr.lastLetter = v;
      if (q('fi_letter', { pid: id, from: from?.id ?? null, v }, 10)) return;
    }
    // 모시느라 놓친 것
    if (!onRoad && pr.carer === 'me' && s.me.missedPts >= 30 && r.chance(0.15)) {
      const used = new Set(s.me.missed.map((x) => x.kind));
      const opts = T.MISSED.filter((x) => !used.has(x.id) && (x.id !== 'love' || (!me(g).spouseId && playerAge(g) <= 40 && loveWho(g))));
      if (opts.length) {
        const k = opts[(now + id) % opts.length];
        if (q('fi_missed', { pid: id, k: k.id, who: k.id === 'love' ? loveWho(g)?.id : null, city: cityFar(g, r) }, 30)) { s.me.missedPts = 0; return; }
      }
    }
    // 오래 사는 부모
    const myBody = bodyAgeOf(me(g));
    const pb = bodyAgeOf(p);
    if (!onRoad && (myBody >= 50 || playerAge(g) >= 50) && pb <= 45 && pb < myBody && now - pr.elfAt >= 120 && r.chance(0.05)) {
      pr.elfAt = now;
      const young = myBody < 50;
      if (q('fi_elf', { pid: id, young, v: Math.floor(now / 120) % (young ? T.ELF_YOUNG : T.ELF_TEXT).length }, 60)) return;
    }
  }
}
function loveWho(g) {
  const m = me(g), sex = m.sex === 'm' ? 'f' : 'm';
  return living(g).find((x) => !x.isPlayer && x.sex === sex && !x.spouseId && placeOf(x) === myPlace(g) && Math.abs(ageYears(x) - playerAge(g)) <= 8 && ageYears(x) >= 18 && !(g.player.familyIds ?? []).includes(x.id) && (rel(x).affection ?? 0) >= 20) ?? null;
}
function cityFar(g, r) {
  const big = Object.entries(PLACES).filter(([id, P]) => id !== myPlace(g) && !P.hidden && (P.house ?? 0) >= 2).map(([id]) => id);
  return big.length ? placeName(r.pick(big)) : '왕도';
}
function wordsIdx(g, p, sibs, r) {
  const a = rel(p).affection ?? 0;
  if (a < 10 || S(g).me.resent >= 30) return 0;
  if (sibs.length && r.chance(0.3)) return 1;
  return [2, 3, 4][r.int(0, 2)];
}
function pickWish(g, p, r) {
  const opts = [];
  const sp = byId(g, p.spouseId);
  if (sp && !sp.alive) opts.push({ id: 'grave', data: {} });
  const sour = adultSibs(g).find((x) => (rel(x).affection ?? 0) < 5 || (x.rivalry ?? 0) >= 35);
  if (sour) opts.push({ id: 'sib', data: { sid: sour.id } });
  if (CRAFT.includes(p.job) || p.job === 'farmer' || p.job === 'hunter') opts.push({ id: 'tool', data: {} });
  const debtor = living(g).find((x) => !x.isPlayer && x.id !== p.id && ageYears(x) >= 40 && !(g.player.familyIds ?? []).includes(x.id));
  opts.push({ id: 'debt', data: { who: debtor ? debtor.name : '옛 이웃' } });
  opts.push({ id: 'chapel', data: {} }, { id: 'home', data: {} });
  return opts.length ? r.pick(opts) : null;
}

/* ---------- 장면 ---------- */
const parentOf = (g, s) => { const p = byId(g, s.pid); return p?.alive ? p : null; };
const needP = (g, s) => !!parentOf(g, s) && !!S(g).parents[s.pid];

defineScene('fi_who', {
  need: (g, s) => needP(g, s) && (!S(g).parents[s.pid].carer || S(g).parents[s.pid].carer === 'none'),
  title: (g, s) => `${pw(parentOf(g, s))} 곁을 누가 지킬까`,
  text: (g, s) => {
    const p = parentOf(g, s), pr = S(g).parents[s.pid];
    const sibs = adultSibs(g);
    const c = ctx(g, p, { near: near(g, p) });
    let sibLine = '';
    if (sibs.length) {
      const nearS = sibs.filter((x) => placeOf(x) === placeOf(p));
      const farS = sibs.filter((x) => placeOf(x) !== placeOf(p));
      sibLine = [nearS.length ? `${listJ(g, nearS, '은/는')} 같은 고장에 산다.` : '', farS.length ? `${listJ(g, farS, '은/는')} 멀리 산다.` : ''].filter(Boolean).join(' ');
    }
    const fog = pr.fog >= 45 ? ` ${J(c.pw, '은/는')} 요즘 사람을 자주 헷갈린다.` : '';
    return `${T.WHO_TEXT[(s.pid + (pr.asked % 3)) % T.WHO_TEXT.length](c)}${fog}${T.WHO_SIBS({ sibs: sibLine })}`;
  },
  choices: (g, s) => {
    const p = parentOf(g, s), nr = near(g, p);
    const out = nr ? [{ label: '내가 모신다', key: 'me' }] : canSpend(g, 10) ? [{ label: '내 집으로 모셔 온다 (은화 10닢)', key: 'me' }] : [];
    const sibs = adultSibs(g).sort((a, b) => (placeOf(b) === placeOf(p)) - (placeOf(a) === placeOf(p))).slice(0, 2);
    for (const sb of sibs) out.push({ label: `${call(g, sb)} ${sb.name}에게 부탁한다`, key: `s${sb.id}` });
    const nearSib = sibs.find((x) => placeOf(x) === placeOf(p));
    if (nr && nearSib) out.push({ label: `${call(g, nearSib)} ${J(nearSib.name, '과/와')} 번갈아 모신다`, key: `t${nearSib.id}` });
    const fee = hireFee(g, p);
    if (canSpend(g, fee * 3)) out.push({ label: `사람을 사서 맡긴다 (달마다 은화 ${fee}닢)`, key: 'hire' });
    out.push({ label: '아직은 혼자 지내시게 둔다', key: 'none' });
    return out;
  },
  resolve(g, rng, s, key) {
    const st = S(g), p = parentOf(g, s), pr = st.parents[s.pid], c = ctx(g, p), now = mi(g);
    pr.since = now;
    if (key === 'me') {
      if (!near(g, p)) {
        if (!spend(g, 10)) { pr.carer = 'none'; return '수레 삯도 모자랐다. 다음 달을 기약했다.'; }
        p.place = myPlace(g); p.away = false;
        const sp = spouseOf(g, p); if (sp && !sp.isPlayer && !sp.wasPlayer) { sp.place = myPlace(g); sp.away = false; }
        pr.carer = 'me'; pr.visit = now; st.me.filial = clamp(st.me.filial + 6, 0, 100);
        return `${c.pl}에서 ${J(c.pw, '을/를')} 수레에 태워 모셔 왔다. 오는 길 내내 ${J(c.pw, '은/는')} 두고 온 장독 걱정을 했다. 내 집 구석방에 ${c.pw}의 이불을 깔았다. 그 방이 이제 집에서 가장 따뜻한 방이다.`;
      }
      pr.carer = 'me'; pr.visit = now; st.me.filial = clamp(st.me.filial + 5, 0, 100);
      deed(g, 'kind', 3, null);
      return `${c.pw}의 짐을 내 쪽 방으로 옮겼다. ${J(c.pw, '은/는')} 짐이 되기 싫다고 했다. 짐이 아니라고 말했다. 둘 다 그 말이 반만 맞는다는 걸 알았다.`;
    }
    if (key === 'hire') {
      const fee = hireFee(g, p);
      if (!spend(g, fee)) { pr.carer = 'none'; return '은화가 모자랐다.'; }
      pr.carer = 'hired';
      return `이웃 고장에서 과부 하나를 구해 ${c.pw} 곁에 두었다. 달마다 은화 ${fee}닢. ${J(c.pw, '은/는')} 처음 며칠 그 사람을 손님처럼 대하다가 곧 이름을 불렀다.`;
    }
    if (key === 'none') {
      pr.carer = 'none';
      st.me.resent = clamp(st.me.resent + 1, 0, 100);
      return `${J(c.pw, '은/는')} 혼자서도 괜찮다고 했다. 그 말을 믿기로 했다. 믿고 싶었다.`;
    }
    const sb = byId(g, +key.slice(1));
    if (!sb?.alive) { pr.carer = 'none'; return '그 일은 흐지부지 끝났다.'; }
    rel(sb);
    if (key[0] === 't') {
      pr.carer = 'turns'; pr.turn = sb.id;
      sb.affection = clamp((sb.affection ?? 0) + 6, -100, 100);
      remember(g, sb, `${pw(p)}를 번갈아 모시자고 했다`, 1, { tag: 'fi_turn' });
      return `${call(g, sb)} ${J(sb.name, '과/와')} 달을 나누었다. 홀수 달은 내가, 짝수 달은 ${J(call(g, sb), '이/가')}. 셈은 정확했고 마음은 그렇게 나눠지지 않았다. 그래도 둘이 하니 숨 쉴 틈이 생겼다.`;
    }
    const nearS = placeOf(sb) === placeOf(p);
    const ok = (sb.affection ?? 0) + (nearS ? 25 : -10) + rng.int(-15, 15) >= 15;
    if (ok) {
      pr.carer = nearS ? sb.id : 'none';
      if (!nearS) { sb.place = placeOf(p) ?? sb.place; pr.carer = sb.id; }
      sibRec(g, sb).grudge += 4;
      remember(g, sb, `${pw(p)}를 맡아 달라는 부탁을 받았다`, 0, { tag: 'fi_ask' });
      return nearS
        ? `${call(g, sb)} ${J(sb.name, '은/는')} 한참 말이 없다가 그러마고 했다. "대신 너도 자주 와." 그 말에 날이 서 있지는 않았다. 아직은.`
        : `${call(g, sb)} ${J(sb.name, '이/가')} 살던 집을 정리하고 ${c.pl}로 돌아가겠다고 했다. 무엇을 두고 오는지는 말하지 않았다.`;
    }
    pr.carer = 'none';
    sb.affection = clamp((sb.affection ?? 0) - 5, -100, 100);
    return `${call(g, sb)} ${J(sb.name, '은/는')} 고개를 저었다. "나도 사는 게 빠듯해. 왜 늘 나야?" 그날 우리는 ${c.pw} 일로 처음 언성을 높였다. ${J(c.pw, '은/는')} 혼자 지내게 되었다.`;
  },
});

defineScene('fi_nurse', {
  need: (g, s) => needP(g, s) && isMine(S(g).parents[s.pid]),
  title: (g, s) => `${pw(parentOf(g, s))}의 병수발`,
  text: (g, s) => { const N = s.race ? T.NURSE_RACE[s.race] : T.NURSE[s.v]; return N.t(ctx(g, parentOf(g, s))); },
  choices: (g) => [
    { label: '묵묵히 한다', key: 'ok' },
    ...(canSpend(g, 5) ? [{ label: '하루만 남의 손을 빌린다 (은화 5닢)', key: 'hire' }] : []),
    { label: '참았던 짜증이 터진다', key: 'snap' },
  ],
  resolve(g, rng, s, key) {
    const st = S(g), p = parentOf(g, s), pr = st.parents[s.pid];
    const N = s.race ? T.NURSE_RACE[s.race] : T.NURSE[s.v];
    const c = ctx(g, p);
    if (key === 'hire' && !spend(g, 5)) key = 'ok';
    if (key === 'ok') { st.me.filial = clamp(st.me.filial + 3, 0, 100); stress(g, 4); tired(g, 6); pr.frail = Math.max(0, pr.frail - 1); }
    if (key === 'hire') { stress(g, -3); st.me.filial = clamp(st.me.filial + 1, 0, 100); }
    if (key === 'snap') { stress(g, -5); st.me.resent = clamp(st.me.resent + 4, 0, 100); st.me.guilt = clamp(st.me.guilt + 6, 0, 100); }
    return fill(N[key], c);
  },
});

defineScene('fi_fog', {
  need: (g, s) => needP(g, s) && S(g).parents[s.pid].fog >= 30,
  title: (g, s) => `${pw(parentOf(g, s))}의 흐려지는 기억`,
  text: (g, s) => T.FOG[s.v].t(fogCtx(g, parentOf(g, s))),
  choices: (g, s) => s.v === 3
    ? [{ label: '하루를 비워 곁에 있는다', key: 'play' }, { label: '하고 싶던 말을 서둘러 한다', key: 'fix' }, { label: '여느 날처럼 지낸다', key: 'sit' }]
    : [{ label: '맞춰 드린다', key: 'play' }, { label: '바로잡아 드린다', key: 'fix' }, { label: '말없이 곁에 앉는다', key: 'sit' }],
  resolve(g, rng, s, key) {
    const st = S(g), c = fogCtx(g, parentOf(g, s));
    if (key === 'play') { st.me.filial = clamp(st.me.filial + 2, 0, 100); stress(g, 2); }
    if (key === 'fix') stress(g, 4);
    if (key === 'sit') stress(g, -1);
    return fill(T.FOG[s.v][key], c);
  },
});
function fogCtx(g, p) {
  const sp = byId(g, p.spouseId);
  const deadKid = (p.childIds ?? []).map((id) => byId(g, id)).find((x) => x && !x.alive && !x.isPlayer);
  let other = null, otherWho = null, dead = null;
  if (deadKid) { other = deadKid.name; otherWho = '일찍 떠난 내 형제의 이름이다.'; }
  else if (sp && !sp.alive) { other = sp.name; otherWho = `먼저 간 ${sp.sex === 'm' ? '아버지' : '어머니'}의 이름이다.`; }
  if (sp && !sp.alive) dead = `${sp.sex === 'm' ? '아버지' : '어머니'}`;
  else if (deadKid) dead = deadKid.name;
  return ctx(g, p, { other, otherWho, dead: dead ?? (p.sex === 'm' ? '할머니' : '외할머니') });
}

defineScene('fi_letter', {
  need: (g, s) => needP(g, s) && !near(g, parentOf(g, s)),
  title: (g, s) => `${placeName(placeOf(parentOf(g, s)))}에서 온 편지`,
  text: (g, s) => { const p = parentOf(g, s), from = byId(g, s.from); return T.LETTER[s.v](ctx(g, p, { from: from ? `${call(g, from)} ${from.name}` : pw(p) })); },
  choices: (g) => [
    ...(canSpend(g, 10) ? [{ label: '길을 나서 뵙고 온다 (은화 10닢)', key: 'visit' }] : []),
    ...(canSpend(g, 20) ? [{ label: '은화를 보낸다 (20닢)', key: 'money' }] : []),
    { label: '답장을 쓴다', key: 'write' },
    { label: '편지를 접어 둔다', key: 'none' },
  ],
  resolve(g, rng, s, key) {
    const st = S(g), p = parentOf(g, s), pr = st.parents[s.pid], now = mi(g);
    const from = byId(g, s.from);
    const c = ctx(g, p, { from: from ? from.name : pw(p) });
    const i = (pr.letters ?? 0) + s.pid;
    if (key === 'visit') { if (!spend(g, 10)) key = 'write'; else { tired(g, 12); pr.visit = now; st.me.guilt = Math.max(0, st.me.guilt - 18); st.me.filial = clamp(st.me.filial + 3, 0, 100); if (from) sibRec(g, from).mineHelp = now; wishDone(g, p, pr); } }
    if (key === 'money') { if (!spend(g, 20)) key = 'write'; else { st.me.guilt = Math.max(0, st.me.guilt - 8); if (from) { sibRec(g, from).mineHelp = now; sibRec(g, from).grudge = Math.max(0, sibRec(g, from).grudge - 8); } } }
    if (key === 'write') st.me.guilt = Math.max(0, st.me.guilt - 2);
    if (key === 'none') st.me.guilt = clamp(st.me.guilt + 6, 0, 100);
    const arr = T.LETTER_OK[key];
    return fill(arr[i % arr.length], c);
  },
});

defineScene('fi_quarrel', {
  need: (g, s) => needP(g, s) && !!byId(g, s.sid)?.alive,
  title: (g, s) => `${pw(parentOf(g, s))} 일로 ${J(call(g, byId(g, s.sid)), '과/와')} 다투다`,
  text: (g, s) => { const sb = byId(g, s.sid); return T.QUARREL[s.v].t(ctx(g, parentOf(g, s), { sw: call(g, sb), sn: sb.name })); },
  choices: (g, s) => s.who === 'sib'
    ? [
      { label: `내가 ${pw(parentOf(g, s))}를 모셔 오겠다고 한다`, key: 'take' },
      ...(canSpend(g, 30) ? [{ label: '은화 30닢을 보탠다', key: 'money' }] : []),
      ...(near(g, parentOf(g, s)) ? [{ label: '번갈아 모시자고 한다', key: 'turns' }] : []),
      { label: '맞받아친다', key: 'argue' },
    ]
    : [
      { label: '번갈아 모시자고 청한다', key: 'ask' },
      { label: '돈이라도 보태라고 한다', key: 'pay' },
      { label: '말을 삼킨다', key: 'hold' },
    ],
  resolve(g, rng, s, key) {
    const st = S(g), p = parentOf(g, s), pr = st.parents[s.pid], sb = byId(g, s.sid), sr = sibRec(g, sb), now = mi(g);
    rel(sb);
    const w = call(g, sb), c = ctx(g, p);
    const aff = (d) => { sb.affection = clamp((sb.affection ?? 0) + d, -100, 100); };
    if (key === 'take') {
      if (!near(g, p)) { if (!spend(g, 10)) return '모셔 올 수레 삯도 없었다. 말이 먼저 나간 것이 부끄러웠다.'; p.place = myPlace(g); p.away = false; }
      pr.carer = 'me'; pr.visit = now; sr.grudge = 0; aff(4);
      return `"그럼 내가 모실게." ${J(w, '은/는')} 놀란 얼굴이었다가 이내 고개를 돌렸다. 몇 해 동안 혼자 진 짐이 내려가는 얼굴이었다. 고맙다는 말은 끝내 하지 않았다. 나도 바라지 않았다.`;
    }
    if (key === 'money') { if (!spend(g, 30)) return '은화가 모자랐다.'; sr.grudge = Math.max(0, sr.grudge - 20); sr.mineHelp = now; aff(3); return `은화 주머니를 내밀었다. ${J(w, '은/는')} 받기는 했다. "돈으로 되는 일이었으면 내가 이러지도 않아." 그래도 그 겨울 약값은 모자라지 않았다.`; }
    if (key === 'turns') { pr.carer = 'turns'; pr.turn = sb.id; sr.grudge = Math.max(0, sr.grudge - 25); aff(6); return `달을 나누기로 했다. ${J(w, '은/는')} 처음으로 오래 웃었다. 그 웃음에 몇 해치 피로가 묻어 있었다.`; }
    if (key === 'argue') { sr.grudge = clamp(sr.grudge + 10, 0, 100); aff(-12); st.me.resent = clamp(st.me.resent + 3, 0, 100); remember(g, sb, `${pw(p)} 일로 크게 다퉜다`, -1, { tag: 'fi_quarrel' }); return `"누가 모시라고 했어? 네가 자처한 거잖아." 말을 뱉고 나서야 그 말의 무게를 알았다. ${J(w, '은/는')} 대답 없이 돌아갔다. ${J(c.pw, '은/는')} 그날 저녁 두 자식 이름을 번갈아 불렀다고 한다.`; }
    if (key === 'ask') {
      if ((sb.affection ?? 0) + rng.int(-10, 25) >= 15 && placeOf(sb) === placeOf(p)) { pr.carer = 'turns'; pr.turn = sb.id; aff(3); st.me.burden = Math.max(0, st.me.burden - 12); return `${J(w, '은/는')} 한참 말이 없다가 미안하다고 했다. 몰라서가 아니라 모른 척했다고. 다음 달부터 ${w}네 집에서 ${J(c.pw, '을/를')} 번갈아 모시기로 했다.`; }
      aff(-6); stress(g, 5); return `${J(w, '은/는')} 바쁘다고 했다. 아이들 일이며 장사며. 나도 바쁘다는 말은 하지 않았다. 해 봐야 소용없는 말이다.`;
    }
    if (key === 'pay') {
      if ((sb.wealth ?? 0) >= 20 && rng.chance(0.6)) { const n = rng.int(10, 25); g.player.money += n; sb.wealth = Math.max(0, (sb.wealth ?? 0) - n); aff(-3); return `한 달 뒤 ${w}에게서 은화 ${n}닢이 왔다. 편지는 없었다. 받기는 받았다. 이걸로 됐다는 뜻인지 생각하다 그만두었다.`; }
      aff(-8); return `${J(w, '은/는')} 형편이 어렵다며 얼굴을 붉혔다. 그 뒤로 명절에도 오지 않았다.`;
    }
    stress(g, 6); st.me.filial = clamp(st.me.filial + 2, 0, 100); st.me.resent = clamp(st.me.resent + 2, 0, 100);
    return `하려던 말을 삼켰다. ${J(w, '은/는')} 밥을 먹고 ${c.pw} 손을 한 번 잡아 보고 돌아갔다. 설거지는 내가 했다.`;
  },
});

defineScene('fi_missed', {
  need: (g, s) => needP(g, s) && S(g).parents[s.pid].carer === 'me',
  title: () => '모시느라 놓친 것',
  text: (g, s) => { const k = T.MISSED.find((x) => x.id === s.k); const who = byId(g, s.who); return k.t(ctx(g, parentOf(g, s), { city: s.city, who: who?.name ?? '그 사람' })); },
  choices: (g, s) => [{ label: '곁에 남는다', key: 'keep' }, { label: s.k === 'love' ? '기다려 달라고 한다' : '잡는다', key: 'go' }],
  resolve(g, rng, s, key) {
    const st = S(g), p = parentOf(g, s), pr = st.parents[s.pid], k = T.MISSED.find((x) => x.id === s.k);
    const who = byId(g, s.who);
    if (key === 'keep') {
      st.me.missed.push({ y: g.date.year, kind: k.id, text: fill(k.keep, { city: s.city }) }); if (st.me.missed.length > 8) st.me.missed.shift();
      st.me.filial = clamp(st.me.filial + 5, 0, 100); st.me.resent = clamp(st.me.resent + 3, 0, 100);
      deed(g, 'kind', 3, null);
      return fill(T.MISSED_KEEP[(st.me.missed.length + s.pid) % T.MISSED_KEEP.length], ctx(g, p));
    }
    st.me.missed.push({ y: g.date.year, kind: k.id, text: fill(k.keep, { city: s.city }).replace(/사양했다|보냈다|넘겼다|거절했다/, '잡으려 했다') }); if (st.me.missed.length > 8) st.me.missed.shift();
    // 비우는 동안 누가 곁에 있나
    const sb = adultSibs(g).find((x) => placeOf(x) === placeOf(p));
    let carer;
    if (k.id === 'love') carer = '나';
    else if (sb) { carer = sb.name; pr.carer = 'turns'; pr.turn = sb.id; }
    else if (canSpend(g, hireFee(g, p))) { carer = '삯을 받는 사람'; pr.carer = 'hired'; }
    else carer = '이웃';
    st.me.guilt = clamp(st.me.guilt + 12, 0, 100);
    if (k.gain) g.player.money += k.gain;
    if (k.skill) { const top = Object.entries(g.player.skills ?? {}).sort((a, b) => b[1] - a[1])[0]; if (top) g.player.skills[top[0]] = top[1] + k.skill; }
    if (k.id === 'love' && who) rel(who).affection = clamp((who.affection ?? 0) - 10, -100, 100);
    return fill(k.go, ctx(g, p, { city: s.city, carer, who: who?.name ?? '그 사람' }));
  },
});

defineScene('fi_wish', {
  need: (g, s) => needP(g, s) && !!S(g).parents[s.pid].wish,
  title: (g, s) => `${pw(parentOf(g, s))}의 마지막 부탁`,
  text: (g, s) => { const p = parentOf(g, s), w = S(g).parents[s.pid].wish, sb = byId(g, w.sid); return T.WISH[w.id].ask(ctx(g, p, { sn: sb?.name ?? '네 형제', who: w.who ?? '옛 이웃' })); },
  choices: (g, s) => {
    const w = S(g).parents[s.pid].wish, cost = T.WISH[w.id].cost;
    return [
      ...(cost === 0 || canSpend(g, cost) ? [{ label: cost ? `그러겠다고 하고 곧 들어 드린다 (은화 ${cost}닢)` : '그러겠다고 하고 곧 들어 드린다', key: 'do' }] : []),
      { label: '꼭 그러겠다고 약속한다', key: 'promise' },
      { label: '못 할 것 같다고 솔직히 말한다', key: 'honest' },
    ];
  },
  resolve(g, rng, s, key) {
    const st = S(g), p = parentOf(g, s), pr = st.parents[s.pid], w = pr.wish, W = T.WISH[w.id], sb = byId(g, w.sid);
    const c = ctx(g, p, { sn: sb?.name ?? '형제', who: w.who ?? '옛 이웃' });
    if (key === 'do') {
      if (W.cost && !spend(g, W.cost)) key = 'promise';
      else {
        w.promised = true; w.done = true; st.tally.wishes += 1; st.me.filial = clamp(st.me.filial + 6, 0, 100);
        if (w.id === 'sib' && sb?.alive) { rel(sb).affection = clamp((sb.affection ?? 0) + 15, -100, 100); sb.rivalry = Math.max(0, (sb.rivalry ?? 0) - 15); remember(g, sb, `${pw(p)} 앞에서 한 상에 앉았다`, 1, { tag: 'fi_wish' }); }
        if (w.id === 'sib' && !sb?.alive) return `${J(c.pw, '은/는')} 그 형제가 이미 세상을 떠난 것을 잊고 있었다. 나는 그냥 그러겠다고 했다.`;
        return fill(W.done, c);
      }
    }
    if (key === 'promise') { w.promised = true; st.me.filial = clamp(st.me.filial + 2, 0, 100); return `"꼭 그럴게요." ${J(c.pw, '은/는')} 고개를 끄덕이고 눈을 감았다. 약속 하나가 내 앞에 놓였다. 곁에 있을 때 들어 드릴 수 있을 것이다.`; }
    w.promised = false; w.done = false; w.refused = true;
    return `"그건 못 할 것 같아요." ${J(c.pw, '은/는')} 한참 나를 보다가 "그래, 네 말이 맞다" 했다. 거짓 약속보다는 나았을 것이다. 그렇게 믿기로 했다.`;
  },
});
// 곁에 있을 때 약속을 들어준다 (행동·편지로 다녀올 때)
function wishDone(g, p, pr) {
  const w = pr.wish;
  if (!w || !w.promised || w.done) return '';
  const W = T.WISH[w.id];
  if (W.cost && !spend(g, W.cost)) return '';
  w.done = true; S(g).tally.wishes += 1;
  const sb = byId(g, w.sid);
  if (w.id === 'sib' && sb?.alive) rel(sb).affection = clamp((sb.affection ?? 0) + 15, -100, 100);
  return ' ' + fill(W.done, ctx(g, p, { sn: sb?.name ?? '형제', who: w.who ?? '옛 이웃' }));
}

defineScene('fi_words', {
  need: (g, s) => needP(g, s),
  title: (g, s) => `${pw(parentOf(g, s))}의 묵은 말`,
  text: (g, s) => { const p = parentOf(g, s); const sb = adultSibs(g)[0]; return T.WORDS[s.v].t(ctx(g, p, { sw: sb ? call(g, sb) : '형제' })); },
  choices: (g, s) => s.v === 2
    ? [{ label: '받아 들고 오래 앉아 있는다', key: 'forgive' }, { label: '말없이 받는다', key: 'hold' }, { label: '나도 간직한 것을 꺼낸다', key: 'mine' }]
    : [{ label: '괜찮다고 한다', key: 'forgive' }, { label: '아무 말 하지 않는다', key: 'hold' }, { label: '나도 묵은 말을 꺼낸다', key: 'mine' }],
  resolve(g, rng, s, key) {
    const st = S(g), p = parentOf(g, s);
    if (key === 'forgive') { st.me.resent = Math.max(0, st.me.resent - 20); st.me.filial = clamp(st.me.filial + 3, 0, 100); rel(p).affection = clamp((p.affection ?? 0) + 10, -100, 100); }
    if (key === 'hold') st.me.resent = clamp(st.me.resent + 5, 0, 100);
    if (key === 'mine') { st.me.resent = Math.max(0, st.me.resent - 12); stress(g, -6); rel(p).affection = clamp((p.affection ?? 0) + 6, -100, 100); }
    return fill(T.WORDS[s.v][key], ctx(g, p));
  },
});

defineScene('fi_share', {
  need: (g, s) => needP(g, s) && (parentOf(g, s).wealth ?? 0) >= 20 && adultSibs(g).length > 0,
  title: (g, s) => `${pw(parentOf(g, s))}가 살아서 나누는 몫`,
  text: (g, s) => {
    const p = parentOf(g, s), pr = S(g).parents[s.pid];
    const cn = carerName(g, pr, p);
    return T.SHARE_TEXT(ctx(g, p, { pot: s.pot, carer: cn && cn !== '삯을 받는 사람' ? (cn === '나' ? '내' : cn) : null }));
  },
  choices: (g, s) => {
    const pr = S(g).parents[s.pid];
    return [
      { label: '똑같이 나누자고 한다', key: 'equal' },
      ...(pr.carer && pr.carer !== 'none' && pr.carer !== 'hired' && pr.carer !== 'spouse' ? [{ label: '모신 사람 몫을 더 얹자고 한다', key: 'carer' }] : []),
      { label: '내 몫은 형제들에게 돌린다', key: 'give' },
      { label: '아직은 가지고 계시라고 한다', key: 'keep' },
    ];
  },
  resolve(g, rng, s, key) {
    const st = S(g), p = parentOf(g, s), pr = st.parents[s.pid];
    const sibs = adultSibs(g);
    const pot = Math.min(s.pot, Math.round(p.wealth ?? 0));
    const c = ctx(g, p);
    if (key === 'keep') { pr.shared = true; st.me.filial = clamp(st.me.filial + 2, 0, 100); return `"아직 정신 멀쩡하신데요." ${J(c.pw, '은/는')} 웃으며 주머니를 다시 넣었다. 형제 하나가 내 쪽을 보며 무언가 말하려다 그만두었다.`; }
    const heads = sibs.length + 1;
    let mine = Math.floor(pot / heads), out;
    const carerSib = typeof pr.carer === 'number' ? byId(g, pr.carer) : pr.carer === 'turns' ? byId(g, pr.turn) : null;
    if (key === 'equal') out = `똑같이 ${heads}몫으로 나눴다. 한 사람에 은화 ${mine}닢쯤. 셈은 깔끔했다.${carerSib ? ` ${call(g, carerSib)} ${J(carerSib.name, '은/는')} 아무 말도 하지 않았다. 그 침묵이 가장 큰 소리였다.` : ''}`;
    if (key === 'carer') {
      if (isMine(pr) && pr.carer === 'me') { mine = Math.floor(pot * 0.4); for (const sb of sibs) rel(sb).affection = clamp((sb.affection ?? 0) - 6, -100, 100); out = `모신 몫을 얹자고 하니 형제들 얼굴이 굳었다. 그래도 아무도 아니라고는 못 했다. 은화 ${mine}닢이 내 앞에 놓였다. 그 은화가 몇 해 밤잠 값인지 셈해 본 적은 없다.`; }
      else { mine = Math.floor(pot * 0.6 / heads); if (carerSib) { rel(carerSib).affection = clamp((carerSib.affection ?? 0) + 12, -100, 100); sibRec(g, carerSib).grudge = Math.max(0, sibRec(g, carerSib).grudge - 20); remember(g, carerSib, `${pw(p)} 몫을 나눌 때 내 편을 들어 주었다`, 1, { tag: 'fi_share' }); } out = `"모신 사람이 더 가져야지." 내가 먼저 말했다. ${carerSib ? `${call(g, carerSib)} ${J(carerSib.name, '이/가')} 고개를 숙였다.` : ''} 내 몫은 은화 ${mine}닢으로 줄었다. 아깝지 않았다.`; }
    }
    if (key === 'give') { mine = 0; for (const sb of sibs) rel(sb).affection = clamp((sb.affection ?? 0) + 8, -100, 100); st.me.filial = clamp(st.me.filial + 3, 0, 100); out = `내 몫은 형제들에게 돌렸다. ${J(c.pw, '은/는')} 나를 오래 보았다. 잘했다는 눈인지 서운하다는 눈인지는 모르겠다.`; }
    g.player.money += mine;
    p.wealth = Math.min(8, Math.max(0, (p.wealth ?? 0) - pot)); // 남은 살림은 부모가 쓴다 (사후 나눔은 건너뛴다)
    pr.shared = true; st.tally.shared += 1;
    return out;
  },
});

defineScene('fi_elf', {
  need: (g, s) => needP(g, s),
  title: (g, s) => `늙지 않는 ${pw(parentOf(g, s))}`,
  text: (g, s) => (s.young ? T.ELF_YOUNG : T.ELF_TEXT)[s.v](ctx(g, parentOf(g, s))),
  choices: (g) => [
    { label: '그 이야기를 꺼낸다', key: 'talk' },
    { label: '나를 잊지 말아 달라고 한다', key: 'keep' },
    ...((me(g).childIds ?? []).some((id) => byId(g, id)?.alive) ? [{ label: '내 아이들을 부탁한다', key: 'kids' }] : []),
  ],
  resolve(g, rng, s, key) { stress(g, key === 'talk' ? -4 : -2); return fill(T.ELF_OK[key], ctx(g, parentOf(g, s))); },
});

/* ---------- 행동 ---------- */
const farParent = (g) => myParents(g).find((p) => { const pr = S(g).parents[p.id]; return pr && pr.frail >= 30 && !near(g, p) && !p.away; });
const nearParent = (g) => myParents(g).find((p) => { const pr = S(g).parents[p.id]; return pr && pr.frail >= 30 && near(g, p); });
const VISIT_FEE = 8;
ACTIONS.push({
  id: 'filial_visit', name: '늙은 부모 뵈러 가기', icon: 'visit',
  desc: '멀리 사는 늙은 부모를 며칠 뵙고 온다. 은화와 기운이 든다.',
  available: (g) => free(g) && playerAge(g) >= 18 && !!farParent(g) && canSpend(g, VISIT_FEE) && mi(g) - (S(g).seen.visit ?? -99) >= 4,
  run(g) {
    const st = S(g), p = farParent(g), pr = st.parents[p.id], now = mi(g);
    st.seen.visit = now; spend(g, VISIT_FEE); tired(g, 10);
    pr.visit = now; st.me.guilt = Math.max(0, st.me.guilt - 15); st.me.filial = clamp(st.me.filial + 3, 0, 100);
    for (const sb of adultSibs(g)) if (pr.carer === sb.id || (pr.carer === 'turns' && pr.turn === sb.id)) sibRec(g, sb).mineHelp = now;
    const c = ctx(g, p);
    const lines = [
      `${c.pl}에 다녀왔다. ${J(c.pw, '은/는')} 내가 온 줄 알고 아침부터 대문 앞에 나와 있었다고 한다.`,
      `${c.pl}에서 사흘을 묵었다. ${c.pw}의 밥상에 반찬이 하나뿐이었다. 장을 봐서 부엌을 채워 두고 왔다.`,
      `${c.pw}를 뵙고 왔다. 지난번보다 작아 보였다. 돌아오는 길이 갈 때보다 길었다.`,
      `${c.pl}에 다녀왔다. ${J(c.pw, '은/는')} 내 이름을 몇 번이고 불렀다. 확인하듯이.`,
    ];
    const fogNote = pr.fog >= 60 ? ` ${J(c.pw, '은/는')} 내가 누구인지 끝내 알아보지 못했다. 그래도 손님 대접은 극진했다.` : '';
    return lines[(now + p.id) % lines.length] + fogNote + wishDone(g, p, pr);
  },
});
ACTIONS.push({
  id: 'filial_care', name: '늙은 부모 곁 지키기', icon: 'bowl',
  desc: '하루를 비워 늙은 부모 곁에 있는다. 몸은 고되지만 부모의 기력이 덜 기운다.',
  available: (g) => free(g) && playerAge(g) >= 16 && !!nearParent(g) && mi(g) - (S(g).seen.care ?? -99) >= 1,
  run(g) {
    const st = S(g), p = nearParent(g), pr = st.parents[p.id], now = mi(g);
    st.seen.care = now; tired(g, 6);
    pr.frail = Math.max(0, pr.frail - 0.6); pr.visit = now; st.me.filial = clamp(st.me.filial + 2, 0, 100); st.me.guilt = Math.max(0, st.me.guilt - 4);
    const c = ctx(g, p);
    const lines = pr.fog >= 45 ? [
      `${c.pw} 곁에 앉아 옛 노래를 불렀다. 내 이름은 몰라도 그 노래 가사는 다 알았다.`,
      `${J(c.pw, '은/는')} 오늘 나를 이웃집 아이로 알았다. 이웃집 아이답게 굴었다. 저녁에 사탕 한 알을 받았다.`,
      `${c.pw}와 마당에서 콩을 깠다. ${J(c.pw, '은/는')} 같은 꼬투리를 세 번 깠다. 나도 모른 척 같이 깠다.`,
    ] : pr.frail >= 70 ? [
      `${c.pw}의 다리를 주물렀다. 뼈만 남은 다리였다. ${J(c.pw, '은/는')} 시원하다며 눈을 감았다.`,
      `하루 종일 ${c.pw} 곁에서 바느질을 했다. 서로 말은 몇 마디 안 했다. 그래도 ${J(c.pw, '은/는')} 내가 일어설 때마다 어디 가느냐고 물었다.`,
      `${J(c.pw, '을/를')} 업고 볕 드는 툇마루에 앉혔다. 가벼웠다. 그게 제일 무거웠다.`,
    ] : [
      `${c.pw}와 장에 다녀왔다. ${J(c.pw, '은/는')} 이 값에 이걸 사느냐고 장꾼과 한참 다퉜다. 아직 정정하다.`,
      `${c.pw}의 지붕을 손봤다. ${J(c.pw, '은/는')} 아래서 그게 아니라고 훈수를 두었다.`,
      `${c.pw}와 저녁을 먹었다. ${J(c.pw, '은/는')} 옛날 이야기를 했다. 처음 듣는 이야기도 하나 있었다.`,
    ];
    return lines[(now + p.id) % lines.length] + wishDone(g, p, pr);
  },
});
ACTIONS.push({
  id: 'filial_send', name: '늙은 부모께 은화 보내기', icon: 'coin',
  desc: '은화 20닢을 늙은 부모 쪽으로 보낸다. 모시는 형제의 짐이 조금 던다.',
  available: (g) => playerAge(g) >= 18 && !g.over && canSpend(g, 20) && mi(g) - (S(g).seen.send ?? -99) >= 4 && myParents(g).some((p) => { const pr = S(g).parents[p.id]; return pr && pr.frail >= 30 && (!near(g, p) || typeof pr.carer === 'number' || pr.carer === 'turns' || pr.carer === 'hired'); }),
  run(g) {
    const st = S(g), now = mi(g);
    const p = myParents(g).filter((x) => st.parents[x.id]?.frail >= 30).sort((a, b) => st.parents[b.id].frail - st.parents[a.id].frail)[0];
    const pr = st.parents[p.id];
    st.seen.send = now; spend(g, 20);
    p.wealth = (p.wealth ?? 0) + 6;
    st.me.guilt = Math.max(0, st.me.guilt - 6);
    const sbId = typeof pr.carer === 'number' ? pr.carer : pr.carer === 'turns' ? pr.turn : null;
    const sb = sbId ? byId(g, sbId) : null;
    if (sb) { const sr = sibRec(g, sb); sr.mineHelp = now; sr.grudge = Math.max(0, sr.grudge - 10); return `은화 20닢을 ${call(g, sb)} ${sb.name}에게 보냈다. ${pw(p)} 약값에 보태라고 적었다. 받았다는 답이 짧게 왔다.`; }
    return `은화 20닢을 ${pw(p)}께 보냈다. ${placeName(placeOf(p))}까지 가는 상단 편에 맡겼다. 받으셨는지는 다음 소식을 기다려야 안다.`;
  },
});

/* ---------- 화면 ---------- */
export function filialLines(g) { return (g.filial?.month ?? []).slice(0, 1).map((x) => ({ ...x })); }
export function filialLine(g) { return filialLines(g)[0]?.text ?? null; }
export function filialInfo(g) {
  const s = S(g), now = mi(g);
  const ps = myParents(g).filter((p) => s.parents[p.id]);
  const parents = ps.map((p) => {
    const pr = s.parents[p.id];
    const cn = carerName(g, pr, p);
    const sp = spouseOf(g, p);
    const lives = cn && cn !== '삯을 받는 사람' ? cn : pr.carer === 'hired' ? '삯을 받는 사람과' : sp ? sp.name : '혼자';
    return {
      id: p.id, name: p.name, rel: pw(p), age: ageYears(p), race: p.race ?? 'human',
      health: T.healthWord(pr.frail, sickNow(g, p)), mind: T.mindWord(pr.fog),
      livesWith: lives, carerId: typeof pr.carer === 'number' ? pr.carer : pr.carer === 'turns' ? pr.turn : null,
      wish: pr.wish && !pr.refused ? `${T.WISH[pr.wish.id].name}${pr.wish.done ? ' (들어 드림)' : pr.wish.promised ? ' (약속함)' : ''}` : null,
      place: placeName(placeOf(p)), far: !near(g, p),
      lastVisit: near(g, p) ? 0 : Math.max(0, now - pr.visit),
      ageless: bodyAgeOf(p) < ageYears(p) - 15,
    };
  });
  const focus = ps.slice().sort((a, b) => s.parents[b.id].frail - s.parents[a.id].frail)[0];
  const fr = focus ? s.parents[focus.id] : null;
  const siblings = adultSibs(g).map((sb) => {
    const sr = sibRec(g, sb);
    let stance = '외면', share = 0;
    if (fr && (fr.carer === sb.id)) { stance = '모심'; share = 70; }
    else if (fr && fr.carer === 'turns' && fr.turn === sb.id) { stance = '번갈아 모심'; share = 45; }
    else if (now - sr.sent <= 12) { stance = '돈만 보냄'; share = 15; }
    else if (focus && placeOf(sb) !== placeOf(focus)) { stance = '멀리 삶'; share = 0; }
    else if (now - sr.visit <= 6) { stance = '가끔 들여다봄'; share = 10; }
    return { id: sb.id, name: sb.name, call: call(g, sb), stance, share, lastVisit: sr.visit > -99 ? now - sr.visit : null, grudge: sr.grudge >= 40 ? '서운함이 쌓였다' : sr.grudge >= 18 ? '말에 날이 섰다' : null };
  });
  let myStance = '아직 정정하시다', myShare = 0;
  if (fr) {
    if (fr.carer === 'me') { myStance = '모심'; myShare = 70; }
    else if (fr.carer === 'turns') { myStance = '번갈아 모심'; myShare = 45; }
    else if (now - (s.seen.send ?? -99) <= 12) { myStance = '돈만 보냄'; myShare = 15; }
    else if (!near(g, focus)) { myStance = '멀리 삶'; myShare = 0; }
    else if (fr.frail >= NEED_AT) { myStance = '가끔 들여다봄'; myShare = 10; }
  }
  const m = s.me;
  const mine = {
    stance: myStance, share: myShare, filial: Math.round(m.filial), resent: Math.round(m.resent), guilt: Math.round(m.guilt),
    guiltWord: m.guilt >= 50 ? '마음이 무겁다' : m.guilt >= 20 ? '마음 한쪽이 걸린다' : null,
    burden: Math.floor(m.burden / 12), missed: m.missed.map((x) => x.text),
  };
  let line = filialLine(g);
  if (!line && focus && fr) {
    const p = focus, c = pw(p);
    const h = T.healthWord(fr.frail, sickNow(g, p)), md = T.mindWord(fr.fog);
    const cn = carerName(g, fr, p);
    line = `${c} ${p.name} (${ageYears(p)}살): ${h}${md !== '또렷' ? `, ${md}` : ''}. ${cn ? `${cn === '나' ? '내가 모신다' : `${cn} 곁에 있다`}` : fr.frail >= NEED_AT ? '곁을 지킬 사람이 아직 없다' : near(g, p) ? '가까이 산다' : `${placeName(placeOf(p))}에 산다`}.`;
  }
  return { line, parents, siblings, mine, news: s.news.map((x) => ({ ...x })), past: s.past.map((x) => ({ ...x })), tally: { ...s.tally } };
}
export const filialView = filialInfo;

/* ---------- 훅 ---------- */
HOOKS.afterMonth.push((g) => monthTick(g));
HOOKS.newGame.push((g) => { g.filial = null; S(g); });
HOOKS.migrate.push((g) => { S(g); });
HOOKS.heir.push((g) => {
  const s = S(g);
  s.parents = {}; s.sibs = {}; s.month = []; s.sceneAt = mi(g);
  s.me = { filial: 30, resent: 0, guilt: 0, burden: 0, missedPts: 0, missed: [] };
});
