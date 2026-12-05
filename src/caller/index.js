// 54단계: 조용한 달에 가까운 사람이 먼저 찾아온다 (도우미스레드2).
// 고를 일 없는 달이 석 달 넘게 이어지면, 같은 고장에 사는 가까운 사람(식구·짝·연인·벗·제자·원수)이 먼저 문을 두드린다.
// - 부탁(cl_ask): 일손·돈·보증·아이 맡기기
// - 다툼(cl_quarrel): 찾아오지 않는다·내가 한 말·묵은 셈·잔소리, 원수면 시비 또는 화해 청함
// - 속마음(cl_confess): 숨긴 빚·떠날 생각·숨긴 병·묵은 후회
// - 도움 청함(cl_plea): 식구가 앓음·빚쟁이·싸움·아이를 잃음
// - 소식(cl_news): 먼 데 사는 식구·벗의 지금 형편(실제 그 사람), 그 사람 아기
// echo(빚이 돌아옴)와 겹치지 않는다: 빚 없이 오는 일이고, echo는 cl_ 장면을 빚으로 적지 않는다.
// relations·feud·friends·mentor는 읽기만 하고 호감·원한 숫자만 조금 민다. 고르기 전까지는 게임 난수를 건드리지 않는다(ownRng).
// 상태는 g.caller 하나. 화면 연결점: callerInfo(g).
import { J } from '../narrative/text.js';
import { HOOKS } from '../hooks.js';
import { CHOICE_HOOKS } from '../events/core.js';
import { me, playerAge } from '../game.js';
import { byId, ageYears, living } from '../npc.js';
import { PLACES } from '../places.js';
import { JOBS } from '../data.js';
import { L, defineScene, queueScene, traveling, stress, tired, spend, canSpend, check } from '../adventure/core.js';
import { rel, remember } from '../relations.js';
import { isJailed } from '../crime.js';
import { feudState } from '../feud/index.js';
import { friendsState } from '../friends/index.js';
import { myDisciples } from '../mentor/index.js';
import { deed } from '../repute/index.js';
import { makeRng } from '../rng.js';
import * as T from './data.js';

T.setJosa(J);
const mi = (g) => g.date.year * 12 + g.date.month;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ownRng = (g, salt = 0) => makeRng({ s: ((g.rngState?.s ?? 541) ^ Math.imul(mi(g) * 197 + salt + 53, 2654435761)) | 0 });
const free = (g) => !traveling(g) && !isJailed(g) && !g.over && !g.explore?.exp && !g.bondage?.slave && !g.exile?.banish && !g.army?.campaign && !g.army?.captive && !L(g).heirPending;
const placeName = (id) => PLACES[id]?.name ?? '먼 고장';
const here = (g) => L(g).place ?? 'ern';
const aff = (p, n) => { if (!p) return; rel(p); p.affection = clamp((p.affection ?? 0) + n, -100, 100); };
const QUIET = 3;     // 고를 일 없는 달이 이만큼 이어지면 누군가 찾아온다
const GAP = 4;       // 찾아오는 일 사이 적어도 이만큼
const SAME = 24;     // 같은 사람은 이만큼 지나야 다시 온다

export function callerState(g) {
  g.caller ??= {};
  const s = g.caller;
  s.pickAt ??= mi(g);   // 내가 마지막으로 고를 일이 있었던 달
  s.sceneAt ??= -99;
  s.who ??= {};         // 사람 id → 마지막으로 온 달
  s.rot ??= {};         // 글 묶음 → 마지막으로 쓴 자리
  s.log ??= [];         // [{ y, m, kind, who, text }]
  s.tally ??= { shown: 0, ask: 0, quarrel: 0, confess: 0, plea: 0, news: 0 };
  return s;
}
const S = callerState;

// 고를 일이 있었던 달을 적는다 (선택지가 둘 넘는 사건이나 장면)
CHOICE_HOOKS.push((g, { pe, phase }) => { if (phase === 'pre' && (pe?.choices?.length ?? 0) > 1 && g.caller) g.caller.pickAt = mi(g); });

/* ---------- 누가 오나 ---------- */
function roleOf(g, p) {
  const m = me(g);
  if (p.id === m.spouseId) return { r: 'spouse', w: p.sex === 'm' ? '남편' : '아내', kin: true };
  if (m.fatherId === p.id) return { r: 'parent', w: '아버지', kin: true, bare: true };
  if (m.motherId === p.id) return { r: 'parent', w: '어머니', kin: true, bare: true };
  if (p.fatherId === m.id || p.motherId === m.id) return { r: 'child', w: p.sex === 'm' ? '아들' : '딸', kin: true };
  if ((p.fatherId && p.fatherId === m.fatherId) || (p.motherId && p.motherId === m.motherId)) {
    const older = p.ageMonths > m.ageMonths;
    return { r: 'sib', w: older ? (p.sex === 'm' ? (m.sex === 'm' ? '형' : '오빠') : (m.sex === 'm' ? '누나' : '언니')) : '동생', kin: true };
  }
  const gr = feudState(g).grudges[p.id];
  if ((gr && gr.heat >= 25) || p.bond === 'enemy' || (p.affection ?? 0) <= -40) return { r: 'foe', w: '원수' };
  if (p.bond === 'lover') return { r: 'lover', w: '연인' };
  if (myDisciples(g).some(([q]) => q.id === p.id)) return { r: 'disciple', w: '제자' };
  const fr = friendsState(g).list.find((f) => f.pid === p.id && ['close', 'sworn'].includes(f.state));
  if (fr || (p.affection ?? 0) >= 45) return { r: 'friend', w: '벗' };
  // 가까운 사람이 이 고장에 없으면 얼굴 아는 이웃이라도 (이사 온 고장)
  if (p.known && (p.affection ?? 0) >= 15 && ageYears(p) >= 18) return { r: 'friend', w: '이웃', far: true };
  return null;
}
function candidates(g) {
  const s = S(g), now = mi(g), pl = here(g);
  const out = [];
  for (const p of living(g)) {
    if (p.isPlayer || p.away || !p.known && !roleOf(g, p)?.kin) continue;
    if ((p.place ?? 'ern') !== pl || ageYears(p) < 14) continue;
    if (s.who[p.id] != null && now - s.who[p.id] < SAME) continue;
    const ro = roleOf(g, p);
    if (!ro) continue;
    out.push({ p, ...ro });
  }
  return out;
}
const youngest = (g, p) => (p.childIds ?? []).map((id) => byId(g, id)).filter((k) => k?.alive && !k.isPlayer).sort((a, b) => a.ageMonths - b.ageMonths)[0] ?? null;
// 먼 데 사는 식구나 벗: 그 사람의 지금 형편을 실제 값으로 적는다
function farOne(g, rng) {
  const m = me(g), pl = here(g);
  const pool = living(g).filter((p) => !p.isPlayer && !p.away && (p.place ?? 'ern') !== pl && PLACES[p.place] && ageYears(p) >= 16 && (roleOf(g, p)?.kin || roleOf(g, p)?.w === '벗') && p.id !== m.spouseId);
  if (!pool.length) return null;
  const p = rng.pick(pool), ro = roleOf(g, p);
  const job = JOBS[p.job]?.name;
  const kids = (p.childIds ?? []).filter((id) => byId(g, id)?.alive).length;
  const sp = p.spouseId != null && byId(g, p.spouseId)?.alive;
  const NUM = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱'];
  const kw = kids > 7 ? `${kids}` : NUM[kids];
  const fam = sp ? (kids ? `짝을 만나 아이 ${J(kw, '을/를')} 두었다고` : '짝을 만나 둘이 산다고') : kids ? `아이 ${J(kw, '을/를')} 혼자 키운다고` : '아직 혼자 산다고';
  const work = job && !['idle', 'child'].includes(p.job) ? `${job} 일을 하고, ` : '';
  const life = `${work}${fam} 했다.${ageYears(p) >= 60 ? ' 머리가 하얗게 셌더라고도 했다.' : ''}`;
  return { id: p.id, name: p.name, rw: ro.w, place: placeName(p.place), life };
}

// 무엇으로 오나: 사람과 형편에 맞는 것만
function pickKind(g, rng, c) {
  const p = c.p, opts = [];
  if (c.r === 'foe') return { kind: 'cl_quarrel', topic: 'foe' };
  const kid = youngest(g, p);
  opts.push(['cl_ask', 'hands', 3]);
  if (ageYears(p) >= 18) opts.push(['cl_ask', 'money', 2]);
  if (ageYears(p) >= 18 && c.r !== 'parent') opts.push(['cl_ask', 'word', 1]);
  if (kid && ageYears(kid) <= 8 && c.r !== 'child') opts.push(['cl_ask', 'child', 2]);
  if (c.kin || c.r === 'lover' || c.r === 'friend') opts.push(['cl_quarrel', !c.far && p.lastSeen != null && mi(g) - p.lastSeen > 10 ? 'neglect' : 'words', c.far ? 1 : 2]);
  if (c.r === 'sib' || (c.r === 'friend' && !c.far)) opts.push(['cl_quarrel', 'money', 1]);
  if (c.r === 'parent') opts.push(['cl_quarrel', 'meddle', 3]);
  if (!c.far && (c.r !== 'child' || ageYears(p) >= 18)) {
    opts.push(['cl_confess', 'regret', ageYears(p) >= 40 ? 2 : 1]);
    if (ageYears(p) >= 18) opts.push(['cl_confess', 'debt', 1]);
    if (ageYears(p) <= 40) opts.push(['cl_confess', 'leave', 1]);
    if (ageYears(p) >= 30) opts.push(['cl_confess', 'sick', 1]);
  }
  opts.push(['cl_plea', 'sick', 2]);
  if (ageYears(p) >= 18) opts.push(['cl_plea', 'creditor', 1]);
  opts.push(['cl_plea', 'brawl', 1]);
  if (kid && ageYears(kid) >= 6 && ageYears(kid) <= 16) opts.push(['cl_plea', 'lost', 2]);
  if (kid && kid.ageMonths <= 10) opts.push(['cl_news', 'baby', 6]);
  if (freshTurn(g, p)) opts.push(['cl_news', 'turn', 6]); // 58단계: 이웃의 삶 굽이를 제 입으로
  if (farOne(g, rng)) opts.push(['cl_news', 'far', 3]);
  // 같은 꼴이 줄지어 오지 않게: 지난 두 번과 같은 것은 무게를 줄인다
  const last = S(g).log.slice(-2).map((x) => `${x.kind}/${x.topic}`);
  const w = opts.map(([k, t, n]) => (last.includes(`${k}/${t}`) ? n * 0.2 : n));
  let r = rng.next() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < opts.length; i++) { r -= w[i]; if (r <= 0) return { kind: opts[i][0], topic: opts[i][1] }; }
  return { kind: opts[0][0], topic: opts[0][1] };
}

// 58단계: 열 달 안에 겪은, 아직 내게 말하지 않은 굽이 (neighbor 갈래가 p.turns에 적는다)
const freshTurn = (g, p) => { const t = p.turns?.[p.turns.length - 1]; return t && !p.turnTold && t.visit && mi(g) - (t.y * 12 + t.m) <= 10 ? t : null; };
function monthTick(g) {
  if (g.over || !g.player || !me(g)) return;
  const s = S(g), now = mi(g);
  if (playerAge(g) < 16 || !free(g)) return;
  if (now - s.pickAt < QUIET || now - s.sceneAt < GAP) return;
  if (L(g).queue.length || L(g).scene || g.pendingEvent) return;
  const rng = ownRng(g, 7);
  const cs = candidates(g);
  if (!cs.length) return;
  // 가까운 사람일수록 먼저: 식구·짝·연인 > 벗·제자 > 원수
  const wt = (c) => (c.kin ? 3 : c.r === 'lover' ? 3 : c.r === 'foe' ? 1 : c.far ? 0.4 : 2);
  let r = rng.next() * cs.reduce((a, c) => a + wt(c), 0), c = cs[0];
  for (const x of cs) { r -= wt(x); if (r <= 0) { c = x; break; } }
  const { kind, topic } = pickKind(g, rng, c);
  const kid = youngest(g, c.p);
  const data = { pid: c.p.id, topic, rw: c.w, bare: !!c.bare, kidId: kid?.id ?? null, kid: kid?.name ?? '', seed: rng.int(0, 9999) };
  if (kind === 'cl_ask' && topic === 'money') data.amt = rng.int(3, 8) * 5;
  if (kind === 'cl_plea') { data.amt = rng.int(2, 6) * 5; data.ill = rng.pick(T.ILL); }
  if (kind === 'cl_news' && topic === 'far') data.far = farOne(g, rng);
  if (kind === 'cl_news' && topic === 'turn') { data.turn = freshTurn(g, c.p).visit; c.p.turnTold = true; }
  s.sceneAt = now; s.who[c.p.id] = now;
  queueScene(g, kind, data);
}
HOOKS.afterMonth.push((g) => monthTick(g));
HOOKS.newGame.push((g) => { g.caller = null; S(g); });
HOOKS.migrate.push((g) => { S(g); });
HOOKS.heir.push((g) => { const s = S(g); s.pickAt = mi(g); s.who = {}; });

/* ---------- 장면 ---------- */
function rot(g, key, arr) {
  const r = S(g).rot;
  r[key] = ((r[key] ?? -1) + 1);
  return arr[r[key] % arr.length];
}
const rotIx = (g, s, key, arr) => (s[`_${key}`] ??= Math.max(0, arr.indexOf(rot(g, key, arr))));
const fillT = (str, c) => String(str).replace(/\$\{(\w+)(?::([^}]+))?\}/g, (_, k, js) => { const v = String(c[k] ?? ''); return js ? (js.includes('/') ? J(v, js) : v + js) : v; });
const personOf = (g, s) => { const p = byId(g, s.pid); return p?.alive ? p : null; };
const need = (g, s) => !!personOf(g, s) && free(g) && (s.topic !== 'far' || !!s.far) && (s.topic !== 'turn' || !!s.turn) && (!['child', 'lost', 'baby'].includes(s.topic) || !!byId(g, s.kidId)?.alive);
function cOf(g, s) {
  const p = personOf(g, s);
  const n = s.bare ? s.rw : p?.name ?? '그 사람';
  const k = byId(g, s.kidId), ka = k?.alive ? ageYears(k) : 0;
  const kidW = ka >= 12 ? `${s.rw === '아버지' || s.rw === '어머니' ? '동생' : k.sex === 'm' ? '아들' : '딸'} ${J(k.name, '이/가')}` : '집안 젊은 애가';
  return { who: s.bare ? s.rw : `${s.rw} ${p?.name ?? ''}`.trim(), n, kid: s.kid, kidW, amt: s.amt ?? 0, ill: s.ill ?? '', far: s.far ?? null, turn: s.turn ?? '' };
}
const titleOf = (g, s, key) => T.TITLES[key][rotIx(g, s, `t_${key}`, T.TITLES[key])];
const openOf = (g, s, key, arr) => arr[rotIx(g, s, `o_${key}`, arr)](cOf(g, s));
function done(g, s, kind, text, d = {}) {
  const st = S(g), p = personOf(g, s);
  st.tally.shown += 1; st.tally[kind] = (st.tally[kind] ?? 0) + 1;
  const out = fillT(text, cOf(g, s));
  st.log.push({ y: g.date.year, m: g.date.month, kind: `cl_${kind}`, topic: s.topic, who: p?.id ?? null, text: out });
  if (st.log.length > 12) st.log.shift();
  if (p) { p.lastSeen = mi(g); aff(p, d.aff ?? 0); if (d.mem) remember(g, p, d.mem, d.tone ?? 0, { tag: `cl_${kind}` }); }
  return out;
}
const statOf = (g, id) => me(g)?.stats?.[id] ?? g.player.stats?.[id] ?? 30;

defineScene('cl_ask', {
  need,
  title: (g, s) => titleOf(g, s, 'ask'),
  text: (g, s) => openOf(g, s, `ask_${s.topic}`, T.ASK[s.topic].open),
  choices: (g, s) => {
    const L3 = T.ASK_LABEL[s.topic];
    const labels = typeof L3 === 'function' ? L3(cOf(g, s)) : L3;
    const out = [{ label: labels[0], key: 'yes' }, { label: labels[1], key: 'half' }, { label: labels[2], key: 'no' }];
    if (s.topic === 'money' && !canSpend(g, s.amt)) out.shift();
    if (s.topic === 'money' && !canSpend(g, Math.ceil(s.amt / 2))) return out.filter((x) => x.key === 'no');
    return out;
  },
  resolve(g, rng, s, key) {
    const t = T.ASK[s.topic];
    if (key === 'yes') {
      if (s.topic === 'money') spend(g, s.amt); else tired(g, s.topic === 'word' ? 3 : 8);
      deed(g, 'kind', 2, null);
      return done(g, s, 'ask', rot(g, `ask_${s.topic}_yes`, t.yes), { aff: 12, mem: s.topic === 'money' ? '어려울 때 돈을 빌려주었다' : '부탁을 들어주었다', tone: 1 });
    }
    if (key === 'half') {
      if (s.topic === 'money') spend(g, Math.ceil(s.amt / 2)); else tired(g, 3);
      return done(g, s, 'ask', rot(g, `ask_${s.topic}_half`, t.half), { aff: 5 });
    }
    stress(g, 2);
    return done(g, s, 'ask', rot(g, `ask_${s.topic}_no`, t.no), { aff: -6, mem: '부탁했다가 거절당했다', tone: -1 });
  },
});

defineScene('cl_quarrel', {
  need,
  title: (g, s) => titleOf(g, s, s.topic === 'foe' ? 'foe' : 'quarrel'),
  text: (g, s) => openOf(g, s, `q_${s.topic}`, T.QUARREL[s.topic].open),
  choices: (g, s) => {
    const l = T.QUARREL_LABEL[s.topic === 'foe' ? 'foe' : 'kin'];
    return s.topic === 'foe'
      ? [{ label: l[0], key: 'truce' }, { label: l[1], key: 'stand' }, { label: l[2], key: 'pass' }]
      : [{ label: l[0], key: 'sorry' }, { label: l[1], key: 'speak' }, { label: l[2], key: 'wait' }];
  },
  resolve(g, rng, s, key) {
    const R = T.QUARREL_RES, p = personOf(g, s);
    const gr = p ? feudState(g).grudges[p.id] : null;
    if (key === 'sorry') { stress(g, -3); return done(g, s, 'quarrel', rot(g, 'q_sorry', R.sorry), { aff: 8, mem: '다툰 뒤 먼저 사과를 받았다', tone: 1 }); }
    if (key === 'speak') {
      if (check(rng, statOf(g, 'cha'), 35)) { stress(g, -2); return done(g, s, 'quarrel', rot(g, 'q_speak', R.speak), { aff: 3 }); }
      stress(g, 5); return done(g, s, 'quarrel', rot(g, 'q_speakBad', R.speakBad), { aff: -10, mem: '크게 다투었다', tone: -1 });
    }
    if (key === 'wait') return done(g, s, 'quarrel', rot(g, 'q_wait', R.wait), { aff: 0 });
    if (key === 'truce') {
      if (check(rng, statOf(g, 'cha') + ((p?.affection ?? -40) + 40) / 2, 40)) {
        if (gr) gr.heat = Math.max(0, gr.heat - 35);
        if (p && p.bond === 'enemy' && (p.affection ?? 0) > -60) p.bond = null;
        deed(g, 'kind', 2, null);
        return done(g, s, 'quarrel', rot(g, 'q_truce', R.truce), { aff: 20, mem: '오랜 원한 끝에 손을 맞잡았다', tone: 1 });
      }
      stress(g, 4); return done(g, s, 'quarrel', rot(g, 'q_truceBad', R.truceBad), { aff: -3 });
    }
    if (key === 'stand') {
      if (check(rng, statOf(g, 'wil') + statOf(g, 'cha') / 2, 40)) { deed(g, 'brave', 2, null); return done(g, s, 'quarrel', rot(g, 'q_standWin', R.standWin), { aff: -4 }); }
      stress(g, 6); if (gr) gr.heat = Math.min(100, gr.heat + 10);
      return done(g, s, 'quarrel', rot(g, 'q_standBad', R.standBad), { aff: -8, mem: '사람들 앞에서 맞붙었다', tone: -1 });
    }
    return done(g, s, 'quarrel', rot(g, 'q_pass', R.pass), { aff: 0 });
  },
});

defineScene('cl_confess', {
  need,
  title: (g, s) => titleOf(g, s, 'confess'),
  text: (g, s) => openOf(g, s, `c_${s.topic}`, T.CONFESS[s.topic]),
  choices: (g, s) => {
    const l = T.CONFESS_LABEL[s.topic];
    const out = [{ label: l[0], key: 'a' }, { label: l[1], key: 'b' }, { label: l[2], key: 'c' }];
    return s.topic === 'sick' && !canSpend(g, 6) ? out.slice(1) : out;
  },
  resolve(g, rng, s, key) {
    if (key === 'a' && s.topic === 'sick') spend(g, 6);
    if (key === 'a') tired(g, 4);
    const R = T.CONFESS_RES;
    return done(g, s, 'confess', key === 'c' ? rot(g, 'c_c', R.c) : rot(g, `c_${s.topic}_${key}`, R[s.topic][key]), { aff: key === 'c' ? 6 : 9, mem: '속에 묻어 둔 이야기를 털어놓았다', tone: 1 });
  },
});

defineScene('cl_plea', {
  need,
  title: (g, s) => titleOf(g, s, 'plea'),
  text: (g, s) => openOf(g, s, `p_${s.topic}`, T.PLEA[s.topic]),
  choices: (g, s) => {
    const l = T.PLEA_LABEL[s.topic](cOf(g, s));
    const out = [{ label: l[0], key: 'a' }, { label: l[1], key: 'b' }, { label: l[2], key: 'no' }];
    return (s.topic === 'sick' || s.topic === 'creditor') && !canSpend(g, s.amt) ? out.slice(1) : out;
  },
  resolve(g, rng, s, key) {
    const R = T.PLEA_RES;
    if (key === 'no') { stress(g, 4); return done(g, s, 'plea', rot(g, 'p_no', R.no), { aff: -12, mem: '급할 때 도와 달라 했는데 외면당했다', tone: -1 }); }
    deed(g, 'kind', 3, null);
    if (key === 'a' && (s.topic === 'sick' || s.topic === 'creditor')) { spend(g, s.amt); return done(g, s, 'plea', rot(g, 'p_pay', R.pay), { aff: 16, mem: '급할 때 돈을 대 주었다', tone: 1 }); }
    tired(g, 8);
    const st = s.topic === 'brawl' && key === 'a' ? statOf(g, 'str') : statOf(g, s.topic === 'sick' ? 'int' : 'cha');
    if (check(rng, st, 35)) return done(g, s, 'plea', rot(g, 'p_goOk', R.goOk), { aff: 15, mem: '급할 때 달려와 주었다', tone: 1 });
    stress(g, 3); return done(g, s, 'plea', rot(g, 'p_goBad', R.goBad), { aff: 8, mem: '급할 때 달려와 주었다', tone: 1 });
  },
});

defineScene('cl_news', {
  need,
  title: (g, s) => titleOf(g, s, 'news'),
  text: (g, s) => openOf(g, s, `n_${s.topic}`, T.NEWS[s.topic]),
  choices: (g, s) => {
    const l = T.NEWS_LABEL[s.topic];
    const out = [{ label: l[0], key: 'a' }, { label: l[1], key: 'b' }, { label: l[2], key: 'c' }];
    return !canSpend(g, s.topic === 'far' ? 4 : 5) ? out.filter((x) => x.key !== 'b') : out;
  },
  resolve(g, rng, s, key) {
    const R = T.NEWS_RES;
    if (s.topic === 'turn') {
      if (key === 'b') spend(g, 5);
      return done(g, s, 'news', rot(g, `n_turn_${key}`, key === 'a' ? R.listen : key === 'b' ? R.token : R.nod), { aff: key === 'c' ? 1 : key === 'b' ? 7 : 5, mem: key === 'c' ? null : '제 사정을 찾아와 털어놓았을 때 들어 주었다', tone: 1 });
    }
    if (s.topic === 'far') {
      const fp = byId(g, s.far?.id);
      if (key === 'b') spend(g, 4);
      if (fp?.alive) aff(fp, key === 'c' ? 2 : 6);
      return done(g, s, 'news', rot(g, `n_far_${key}`, key === 'a' ? R.letter : key === 'b' ? R.gift : R.regards), { aff: 3 });
    }
    if (key === 'b') spend(g, 5);
    return done(g, s, 'news', rot(g, `n_baby_${key}`, key === 'a' ? R.hold : key === 'b' ? R.present : R.congrats), { aff: key === 'c' ? 4 : 8, mem: '아이가 태어난 것을 함께 기뻐해 주었다', tone: 1 });
  },
});

/* ---------- 화면 연결점 ---------- */
export function callerInfo(g) {
  const s = S(g);
  return { quiet: Math.max(0, mi(g) - s.pickAt), recent: s.log.slice(-6).reverse().map((x) => ({ ...x, name: byId(g, x.who)?.name ?? null })), tally: { ...s.tally } };
}
