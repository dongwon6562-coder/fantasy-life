// 53단계 도우미2: 선택이 돌아온다. 상태는 g.echo 하나.
// 화면 연결점: echoInfo(g) { owed, back, tally } / 돌아온 장면이 뜨면 g.pendingEvent.echo = { what, who, kind: 'repay'|'reckon', ago }
// - 사건과 장면에서 고른 것 가운데 무게 있는 것(살려 줌·도움·돈 빌려줌·약속·배신·거짓말·모욕·내침·눈감아 줌)을 '빚'으로 적어 둔다.
//   고른 글과 장면 id를 읽어 갈래를 정한다(RULES 표가 먼저, 없으면 낱말로 어림, 스스로 돌려주는 갈래 DENY는 건너뛴다).
//   상대는 장면 자료의 사람 id에서 찾고, 없으면 이름 모를 사람에게 이름을 하나 지어 둔다.
// - 몇 달에서 몇십 년 뒤(due) 그 사람이, 그 사람이 죽었으면 그 식구가 갚으러/따지러 온다(장면 ec_).
//   대를 이으면 남은 빚은 자식에게 넘어간다(inh). 그때 글은 "어머니 아무개의 일이다"로 시작한다.
// - feud(원한)·repute(평판)·relations(기억)에는 이어 쓰기만 한다: 따지러 온 사람을 돌려보내면 원한(addGrudge), 돌아온 일마다 평판 한 줄(deed).
// 세상 흐름과 고르기는 게임 난수를 건드리지 않는다(ownRng).
import { J } from '../narrative/text.js';
import { HOOKS } from '../hooks.js';
import { CHOICE_HOOKS } from '../events/core.js';
import { me, playerAge, monthInfo } from '../game.js';
import { byId, ageYears, living } from '../npc.js';
import { PLACES } from '../places.js';
import { MALE_NAMES, FEMALE_NAMES, LAST_NAMES } from '../data.js';
import { L, SCENE_ID, defineScene, queueScene, traveling, stress, tired, spend, canSpend, check } from '../adventure/core.js';
import { rel, remember } from '../relations.js';
import { isJailed } from '../crime.js';
import { addGrudge } from '../feud/index.js';
import { deed } from '../repute/index.js';
import { makeRng } from '../rng.js';
import * as T from './data.js';

T.setJosa(J);
const mi = (g) => g.date.year * 12 + g.date.month;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ownRng = (g, salt = 0) => makeRng({ s: ((g.rngState?.s ?? 911) ^ Math.imul(mi(g) * 211 + salt + 97, 2654435761)) | 0 });
const free = (g) => !traveling(g) && !isJailed(g) && !g.over && !g.explore?.exp && !g.bondage?.slave && !g.exile?.banish && !g.army?.captive && !L(g).heirPending;
const placeName = (id) => PLACES[id]?.name ?? '먼 곳';
const SEASON = (m) => (m <= 2 || m === 12 ? '겨울' : m <= 5 ? '봄' : m <= 8 ? '여름' : '가을');
const WHO_KEYS = ['id', 'pid', 'whoId', 'who', 'foe', 'target', 'rival', 'bid', 'other', 'victim', 'friend', 'sib', 'tid'];
const OWED_MAX = 40;

/* ---------- 상태 ---------- */
export function echoState(g) {
  g.echo ??= {};
  const s = g.echo;
  s.owed ??= [];      // [{ id, kind, bad, what, title, label, y, m, place, pid, name, sex, due, inh, gen, pw, pn, tries }]
  s.back ??= [];      // [{ what, who, kind, y, m, text }]
  s.seq ??= 1;
  s.sceneAt ??= -99;
  s.recentAt ??= {};  // 같은 장면에서 빚이 몰리지 않게: 장면 id → 달
  s.came ??= {};      // 온 사람 → { at 달, n 번 }: 한 사람이 줄지어 오지 않게
  s.rot ??= {};       // 글 묶음 → 마지막으로 쓴 자리 (돌려 쓰기)
  s.returned ??= 0;
  s.tally ??= { returned: 0, mine: 0, inherited: 0, recorded: 0, repay: 0, reckon: 0, due: 0, faded: 0 };
  return s;
}
const S = echoState;

/* ---------- 고른 것을 읽는다 ---------- */
let pre = null;
CHOICE_HOOKS.push((g, { pe, label, phase }) => {
  if (!g.player || g.over) return;
  if (phase === 'pre') {
    const sc = pe.id === SCENE_ID ? L(g).scene : null;
    pre = { kind: sc?.kind ?? pe.id, data: sc ?? pe.ctx ?? {}, title: pe.title, label, place: sc?.at ?? L(g).place ?? 'ern' };
    return;
  }
  const p = pre; pre = null;
  if (!p || p.label !== label) return;
  try { record(g, p); } catch (e) { /* 빚 적기는 사건을 막지 않는다 */ }
});

export function classify(kind, label) {
  const lab = String(label ?? '').replace(/\(.*?\)/g, '').trim();
  if (!lab) return null;
  for (const r of T.RULES) if (r.k.test(kind) && r.m.test(lab)) return { as: r.as, anon: r.anon ?? null, bad: !!r.bad };
  if (T.DENY.test(kind)) return null;
  if (T.NEG.test(lab)) return null;
  for (const [as, re] of T.WORDS) if (re.test(lab)) return { as, anon: null, bad: false };
  return null;
}
function whoOf(g, data) {
  for (const k of WHO_KEYS) {
    const v = data?.[k];
    const p = typeof v === 'number' ? byId(g, v) : v && typeof v === 'object' && Number.isFinite(v.id) && v.ageMonths != null ? byId(g, v.id) : null;
    if (p && !p.isPlayer && p.id !== g.player.id) return p;
  }
  return null;
}
// "넘긴다" → "넘긴", "받는다" → "받은", "모른 척한다" → "모른 척한" (안 되면 따옴표로)
export function pastOf(label) {
  let s = String(label).replace(/\(.*?\)/g, '').replace(/["“”]/g, '').trim().replace(/[.!]$/, '');
  const IRR = [['돕는다', '도운'], ['걷는다', '걸은'], ['눕는다', '누운'], ['굽는다', '구운'], ['줍는다', '주운'], ['듣는다', '들은'], ['싣는다', '실은']];
  for (const [a, b] of IRR) if (s.endsWith(a)) return s.slice(0, -a.length) + b;
  if (/는다$/.test(s)) return s.replace(/는다$/, '은');
  if (/다$/.test(s)) {
    const last = s.slice(-2, -1);
    const code = last.charCodeAt(0) - 0xac00;
    if (code >= 0 && code < 11172 && code % 28 === 4) return s.slice(0, -1); // 받침 ㄴ + 다 → 그대로 매김꼴
  }
  return `"${s}" 하고 고른`;
}
function anonName(g, r, sex) {
  return `${r.pick(sex === 'm' ? MALE_NAMES : FEMALE_NAMES)} ${r.pick(LAST_NAMES)}`;
}
function record(g, p) {
  const c = classify(p.kind, p.label);
  if (!c) return;
  const s = S(g), now = mi(g);
  if (playerAge(g) < 8) return;
  if (now - (s.recentAt[p.kind] ?? -99) < 8) return; // 같은 장면에서 몰리지 않게
  const K = T.KINDS[c.as];
  const r = ownRng(g, s.seq * 13 + 5);
  const who = whoOf(g, p.data);
  if (!who && !c.anon && !/road|sea|wounded|slum|trade|realm|aftermath|merch|party|letters/.test(p.kind) && c.as !== 'help' && c.as !== 'mercy') return; // 상대가 없는 막연한 일은 적지 않는다
  s.recentAt[p.kind] = now;
  const sex = who?.sex ?? (r.chance(0.6) ? 'm' : 'f');
  const realName = who ? `${who.name} ${who.lastName ?? ''}`.trim() : anonName(g, r, sex);
  const name = who ? realName : c.anon ?? realName;
  const bad = K.tone === 'bad' || (K.tone === 'either' && c.bad);
  const toneEither = K.tone === 'either' && !c.bad;
  const what = `${g.date.year}년 ${SEASON(g.date.month)}, ${placeName(p.place)}에서 ${pastOf(p.label)} 일`;
  // 언제 돌아오나: 몇 달 ~ 몇십 년
  const roll = r.next();
  const delay = roll < 0.45 ? r.int(6, 36) : roll < 0.88 ? r.int(36, 144) : r.int(144, 360);
  const willBack = r.chance(K.back);
  const o = {
    id: s.seq++, kind: c.as, bad, either: toneEither, what, title: p.title, label: String(p.label).replace(/\(.*?\)/g, '').trim(),
    y: g.date.year, m: g.date.month, place: p.place, pid: who?.id ?? null, name, realName, sex,
    due: willBack ? now + delay : null, inh: false, gen: 0, tries: 0,
    pw: me(g)?.sex === 'm' ? '아버지' : '어머니', pn: me(g)?.name ?? g.player.name, // 대를 이은 뒤 "어머니 아무개의 일"로 부른다
  };
  s.owed.push(o); s.tally.recorded += 1;
  if (who) remember(g, who, bad ? `${J(g.player.name, '이/가')} 그때 한 일을 잊지 않는다` : `${g.player.name}에게 받은 은혜를 잊지 않는다`, bad ? -1 : 1, { tag: `echo${o.id}` });
  if (s.owed.length > OWED_MAX) {
    // 돌아올 날이 없는 것부터, 그다음 오래된 것부터 버린다
    const i = s.owed.findIndex((x) => x.due == null);
    s.owed.splice(i >= 0 ? i : 0, 1);
  }
}

/* ---------- 할 일로 한 일: 그 사람의 기억에서 읽는다 ---------- */
function memScan(g) {
  const s = S(g), now = mi(g);
  for (const p of g.people) {
    if (!p.alive || p.isPlayer || !p.memories?.length) continue;
    for (const x of p.memories) {
      if (x.echo || !x.tone || !T.MEM[x.tag]) continue;
      x.echo = true;
      const M = T.MEM[x.tag];
      // 한 사람에게서는 한 번에 하나, 같은 일은 열 해에 한 번만
      const key = `${p.id}:${x.tag}`;
      if ((s.memSeen ??= {})[key] != null && now - s.memSeen[key] < 120) continue;
      if (s.owed.some((z) => z.pid === p.id)) continue;
      s.memSeen[key] = now;
      if (now - (x.y * 12 + (x.m ?? 1)) > 24) continue; // 이번 판에 처음 읽는 옛 기억은 건너뛴다
      const did = M.f(`${p.name} ${p.lastName ?? ''}`.trim(), x.text ?? '', x.tone);
      if (!did) continue; // 내가 한 일이 아니다
      // 그 일이 있던 곳: 이번 달 일이면 내가 있던 고장, 아니면 그 사람이 사는 곳
      const at = now - (x.y * 12 + (x.m ?? 1)) <= 1 && !L(g).travel ? L(g).place : p.place ?? 'ern';
      const as = x.tone < 0 && M.neg ? M.neg : M.as;
      const K = T.KINDS[as];
      const r = ownRng(g, s.seq * 17 + p.id);
      const name = `${p.name} ${p.lastName ?? ''}`.trim();
      const roll = r.next();
      const delay = roll < 0.45 ? r.int(6, 36) : roll < 0.88 ? r.int(36, 144) : r.int(144, 360);
      const willBack = r.chance(M.back ?? K.back);
      const o = {
        id: s.seq++, kind: as, bad: K.tone === 'bad', either: false,
        what: `${x.y}년 ${SEASON(x.m ?? 1)}, ${placeName(at)}에서 ${did}`,
        title: '', label: x.text ?? '', y: x.y, m: x.m ?? 1, place: at, pid: p.id, name, realName: name, sex: p.sex,
        due: willBack ? now + delay : null, inh: false, gen: 0, tries: 0, mem: x.tag,
        pw: me(g)?.sex === 'm' ? '아버지' : '어머니', pn: me(g)?.name ?? g.player.name,
      };
      s.owed.push(o); s.tally.recorded += 1;
      if (s.owed.length > OWED_MAX) { const i = s.owed.findIndex((z) => z.due == null); s.owed.splice(i >= 0 ? i : 0, 1); }
    }
  }
}

/* ---------- 달마다: 돌아올 때가 된 빚 ---------- */
function monthTick(g) {
  const s = S(g);
  if (g.over || !g.player || L(g).heirPending || !me(g)) return;
  const now = mi(g);
  if (now % 3 === 0) memScan(g);
  // 오래 묵어 흐려진 빚 (돌아올 날 없이 쉰 해)
  for (const o of s.owed) if (o.due == null && now - (o.y * 12 + o.m) > 600) o.faded = true;
  const faded = s.owed.filter((o) => o.faded).length;
  if (faded) { s.owed = s.owed.filter((o) => !o.faded); s.tally.faded += faded; }
  if (!free(g) || playerAge(g) < 16) return;
  // 59단계: 따지러 온 일 뒤에는 반년을 쉰다 (한 삶에 묵은 셈 장면이 33번, 많으면 49번 줄지어 오던 것)
  if (now - s.sceneAt < (s.lastBad ? 6 : 3) || L(g).queue.length >= 3 || L(g).queue.some((z) => /^ec_/.test(z.kind)) || L(g).scene?.kind?.startsWith('ec_') || g.pendingEvent) return;
  const due = s.owed.filter((o) => o.due != null && o.due <= now).sort((a, b) => a.due - b.due)[0];
  if (!due) return;
  const comer = comerOf(g, due);
  if (!comer) { // 갚을 사람도 따질 사람도 남지 않았다
    s.owed = s.owed.filter((x) => x !== due); s.tally.faded += 1; return;
  }
  // 한 사람이 줄지어 오지 않게: 열 해 안에 왔던 사람의 다른 빚은 뒤로 미루고, 두 번 온 사람의 빚은 흐려진다
  const wk = comer.byId ?? `n:${comer.by}`, seen = (s.came ??= {})[wk];
  if (seen && seen.n >= 2) { s.owed = s.owed.filter((x) => x !== due); s.tally.faded += 1; return; }
  if (seen && now - seen.at < 120) { due.due = seen.at + 120 + (due.id % 24); return; }
  s.sceneAt = now; s.lastBad = !!due.bad;
  queueScene(g, due.kind === 'promise' ? 'ec_due' : (due.bad ? 'ec_reckon' : 'ec_repay'), { oid: due.id, ...comer });
}
// 누가 오나: 본인 → 그 식구 → 이름 모를 사람은 본인으로
function comerOf(g, o) {
  if (o.pid == null) return { by: o.realName, by1: o.name !== o.realName ? `${o.name}, ${o.realName}` : o.realName, dead: false, orig: o.sex === 'm' ? '아버지' : '어머니' };
  const p = byId(g, o.pid);
  if (p?.alive) return { by: o.name, by1: o.name, byId: p.id, dead: false, orig: p.sex === 'm' ? '아버지' : '어머니' };
  if (!p) return null;
  const kin = [...(p.childIds ?? []).map((id) => byId(g, id)), byId(g, p.spouseId)].find((x) => x?.alive && !x.isPlayer && ageYears(x) >= 16);
  if (!kin) return null;
  const relw = (p.childIds ?? []).includes(kin.id) ? (kin.sex === 'm' ? '아들' : '딸') : (kin.sex === 'm' ? '남편' : '아내');
  return { by: kin.name, by1: `${p.name}의 ${relw} ${kin.name}`, byId: kin.id, dead: true, orig: p.sex === 'm' ? '아버지' : '어머니' };
}

/* ---------- 돌아온 장면 ---------- */
const owedOf = (g, s) => S(g).owed.find((o) => o.id === s.oid) ?? null;
const HAE = [null, '한 해', '두 해', '세 해', '네 해', '다섯 해', '여섯 해', '일곱 해', '여덟 해', '아홉 해', '열 해', '열한 해', '열두 해', '열세 해', '열네 해', '열다섯 해', '열여섯 해', '열일곱 해', '열여덟 해', '열아홉 해'];
function agoWord(g, o) {
  const n = mi(g) - (o.y * 12 + o.m);
  if (n < 12) return '몇 달 전';
  const y = Math.round(n / 12);
  return y < 20 ? `${HAE[y]} 전` : `${y}년 전`;
}
function cOf(g, s, o) {
  return { by: s.by, by1: s.by1 ?? s.by, here: o.place === (L(g).place ?? 'ern'), dead: s.dead, orig: s.orig, what: o.what, ago: agoWord(g, o), place: placeName(o.place), inh: o.inh, pw: o.pw ?? '', pn: o.pn ?? '', gift: s.gift ?? 0, fine: s.fine ?? 0 };
}
const fillT = (str, c) => String(str).replace(/\$\{(\w+)(?::([^}]+))?\}/g, (_, k, js) => { const v = String(c[k] ?? ''); return js ? J(v, js) : v; });
// 돌려 쓰기: 같은 글 묶음에서 바로 앞에 쓴 것을 다시 쓰지 않는다 (한 삶에 스무 번 돌아와도 글이 줄지어 되풀이되지 않게)
function rot(g, key, arr) {
  const r = (S(g).rot ??= {});
  const i = (r[key] = ((r[key] ?? -1) + 1)) % arr.length;
  return arr[i];
}
const rotIx = (g, s, key, arr) => (s[`_${key}`] ??= Math.max(0, arr.indexOf(rot(g, key, arr))));
function openText(g, s, o) {
  const c = cOf(g, s, o);
  const key = o.kind === 'blind' ? (o.bad ? 'blindBad' : 'blindGood') : o.kind;
  const arr = T.OPEN[key] ?? T.OPEN.help;
  // 무슨 일이었는지는 늘 한 줄로 밝힌다 ("그때 그 일, 529년 가을, 바르카에서 … 일이었다.")
  return `${arr[rotIx(g, s, `o_${key}`, arr)](c)} 그때 그 일, ${J(o.what, '이었/였')}다.`;
}
const tagOf = (g, s, o, kind) => ({ echo: { what: o.inh ? `${o.pw} ${o.pn}: ${o.what}` : o.what, who: s.by1 ?? s.by ?? null, kind, ago: Math.max(0, Math.round((mi(g) - (o.y * 12 + o.m)) / 12)), inherited: !!o.inh } });
const need = (g, s) => !!owedOf(g, s);
const titleOf = (g, s, key) => T.TITLES[key][rotIx(g, s, `t_${key}`, T.TITLES[key])];
function closeOut(g, s, o, kind, text) {
  const st = S(g);
  st.owed = st.owed.filter((x) => x !== o);
  st.returned += 1; st.tally.returned += 1; st.tally[kind] = (st.tally[kind] ?? 0) + 1;
  if (o.inh) st.tally.inherited += 1; else st.tally.mine += 1;
  const wk = s.byId ?? `n:${s.by}`, seen = (st.came ??= {})[wk];
  st.came[wk] = { at: mi(g), n: (seen?.n ?? 0) + 1 };
  st.back.unshift({ what: o.what, who: s.by1 ?? s.by ?? null, kind, y: g.date.year, m: g.date.month, text, inherited: !!o.inh });
  if (st.back.length > 16) st.back.length = 16;
}
const giftOf = (g, o) => clamp(Math.round(10 + (mi(g) - (o.y * 12 + o.m)) / 12 * 2 + (o.kind === 'lend' ? 20 : o.kind === 'mercy' ? 15 : 0)), 10, 80);
const fineOf = (g, o) => clamp(Math.round(15 + (o.kind === 'betray' ? 25 : 10) + (mi(g) - (o.y * 12 + o.m)) / 24), 15, 70);
const statOf = (g, id) => me(g)?.stats?.[id] ?? g.player.stats?.[id] ?? 10;
const deedAx = (o) => T.KINDS[o.kind]?.deed ?? 'kind';

defineScene('ec_repay', {
  need,
  title: (g, s) => titleOf(g, s, owedOf(g, s).inh ? 'repayInh' : 'repay'),
  text: (g, s) => { const o = owedOf(g, s); s.gift ??= giftOf(g, o); return `${openText(g, s, o)} ${T.REPAY_OFFER[rotIx(g, s, 'offer', T.REPAY_OFFER)](cOf(g, s, o))}`; },
  extra: (g, s) => tagOf(g, s, owedOf(g, s), 'repay'),
  choices: () => [
    { label: '고맙게 받는다', key: 'take' },
    { label: '갚을 것 없다며 사양한다', key: 'refuse' },
    { label: '돈 대신 다른 부탁을 한다', key: 'favor' },
  ],
  resolve(g, rng, s, key) {
    const o = owedOf(g, s), c = cOf(g, s, o), p = byId(g, s.byId);
    let t;
    if (key === 'take') { g.player.money += c.gift; t = rot(g, 'takeGift', T.RESULT.takeGift); }
    else if (key === 'refuse') { deed(g, 'generous', 4, `${g.player.name}에게 은혜를 갚으러 갔더니 받지 않더라는 이야기가 돈다.`); if (p) rel(p).affection = clamp((p.affection ?? 0) + 15, -100, 100); t = rot(g, 'refuse', T.RESULT.refuse); }
    else { g.player.money += Math.round(c.gift / 2); stress(g, -6); if (p) rel(p).affection = clamp((p.affection ?? 0) + 10, -100, 100); t = rot(g, 'favor', T.RESULT.favor); }
    deed(g, deedAx(o), 2, null);
    if (p) remember(g, p, `${g.player.name}에게 그때의 빚을 갚았다`, 1, { tag: `echo${o.id}` });
    const out = fillT(t, { by: s.by });
    closeOut(g, s, o, 'repay', out);
    return out;
  },
});

defineScene('ec_reckon', {
  need,
  title: (g, s) => { const o = owedOf(g, s); return titleOf(g, s, o.inh ? 'reckonInh' : o.kind === 'witness' ? 'witness' : 'reckon'); },
  text: (g, s) => { const o = owedOf(g, s); s.fine ??= fineOf(g, o); return `${openText(g, s, o)} ${T.RECKON_ASK[rotIx(g, s, 'ask', T.RECKON_ASK)](cOf(g, s, o))}`; },
  extra: (g, s) => tagOf(g, s, owedOf(g, s), 'reckon'),
  choices: (g, s) => [
    { label: o_inh(g, s) ? '집안을 대신해 고개를 숙인다' : '고개를 숙이고 사과한다', key: 'sorry' },
    ...(canSpend(g, s.fine ?? fineOf(g, owedOf(g, s))) ? [{ label: `은화로 셈한다 (은화 ${s.fine ?? fineOf(g, owedOf(g, s))}닢)`, key: 'pay' }] : []),
    { label: '지난 일이라며 맞선다', key: 'stand' },
  ],
  resolve(g, rng, s, key) {
    const o = owedOf(g, s), p = byId(g, s.byId);
    let t;
    if (key === 'pay' && !spend(g, s.fine)) key = 'sorry';
    if (key === 'pay') { t = rot(g, 'pay', T.RESULT.pay); if (p) rel(p).affection = clamp((p.affection ?? 0) + 5, -100, 100); }
    else if (key === 'sorry') {
      if (check(rng, statOf(g, 'cha') + (o.inh ? 10 : 0) + (o.kind === 'snub' || o.kind === 'insult' ? 6 : 0), 30)) { t = (o.inh ? rot(g, 'sorryInh', T.RESULT.sorryInh) : rot(g, 'sorryOk', T.RESULT.sorryOk)); deed(g, 'honest', 3, null); if (p) rel(p).affection = clamp((p.affection ?? 0) + 10, -100, 100); }
      else { t = rot(g, 'sorryBad', T.RESULT.sorryBad); stress(g, 6); deed(g, deedAx(o), -5, `${o.inh ? `${g.player.name}네 집안이` : J(g.player.name, '이/가')} 예전에 한 일이 들춰졌다.`); if (p) addGrudge(g, p, 15, o.kind === 'betray' ? '배신' : '묵은 일'); }
    } else {
      if (check(rng, statOf(g, 'wil') + statOf(g, 'cha') / 2, 42)) { t = rot(g, 'standWin', T.RESULT.standWin); deed(g, 'brave', 3, null); }
      else { t = rot(g, 'stand', T.RESULT.stand); stress(g, 4); deed(g, deedAx(o), -6, `${o.inh ? `${g.player.name}네 집안이` : J(g.player.name, '이/가')} 예전에 한 일을 두고 말이 많다.`); if (p) addGrudge(g, p, 25, o.kind === 'betray' ? '배신' : '묵은 일'); }
    }
    const out = fillT(t, { by: s.by, pw: o.pw ?? '부모' });
    closeOut(g, s, o, 'reckon', out);
    return out;
  },
});
const o_inh = (g, s) => !!owedOf(g, s)?.inh;

defineScene('ec_due', {
  need,
  title: (g, s) => titleOf(g, s, 'due'),
  text: (g, s) => { const o = owedOf(g, s); s.fine ??= clamp(fineOf(g, o) - 10, 10, 50); return `${openText(g, s, o)} ${T.DUE_ASK[rotIx(g, s, 'dueask', T.DUE_ASK)](cOf(g, s, o))}`; },
  extra: (g, s) => tagOf(g, s, owedOf(g, s), 'reckon'),
  choices: (g, s) => [
    ...(canSpend(g, s.fine ?? 10) ? [{ label: `약속을 지킨다 (은화 ${s.fine ?? 10}닢)`, key: 'keep' }] : []),
    ...((owedOf(g, s)?.tries ?? 0) < 1 ? [{ label: '조금만 더 기다려 달라고 한다', key: 'delay' }] : []),
    { label: '못 지키겠다고 한다', key: 'break' },
  ],
  resolve(g, rng, s, key) {
    const o = owedOf(g, s), p = byId(g, s.byId);
    if (key === 'keep' && !spend(g, s.fine)) key = 'break';
    if (key === 'delay') { o.tries += 1; o.due = mi(g) + 12; return fillT(rot(g, 'delay', T.RESULT.delay), { by: s.by }); }
    let t;
    if (key === 'keep') { tired(g, 15); deed(g, 'honest', 5, `${J(g.player.name, '은/는')} 한 번 한 약속은 지킨다는 말이 돈다.`); if (p) rel(p).affection = clamp((p.affection ?? 0) + 15, -100, 100); t = rot(g, 'keep', T.RESULT.keep); }
    else { deed(g, 'honest', -6, `${J(g.player.name, '이/가')} 오래전 약속을 저버렸다는 말이 돈다.`); if (p) addGrudge(g, p, 12, '저버린 약속'); t = rot(g, 'breakIt', T.RESULT.breakIt); }
    const out = fillT(t, { by: s.by });
    closeOut(g, s, o, key === 'keep' ? 'repay' : 'reckon', out);
    S(g).tally.due += 1;
    return out;
  },
});

/* ---------- 화면 ---------- */
export function echoInfo(g) {
  const s = S(g);
  return {
    owed: s.owed.map((o) => ({ id: o.id, what: o.inh ? `${o.pw} ${o.pn}: ${o.what}` : o.what, who: o.name, kind: o.bad ? 'bad' : 'good', type: T.KINDS[o.kind]?.name ?? o.kind, y: o.y, m: o.m, inherited: !!o.inh })),
    back: s.back.map((x) => ({ ...x })),
    tally: { ...s.tally },
  };
}

/* ---------- 훅 ---------- */
HOOKS.afterMonth.push((g) => monthTick(g));
HOOKS.newGame.push((g) => { g.echo = null; S(g); });
HOOKS.migrate.push((g) => {
  const s = S(g);
  // 62단계: 하지 않은 일로 갚으러 올 빚을 옛 저장에서 걷는다 (전쟁에서 다친 기억이 '지붕을 고쳐 준 일'로 적힌 것 등)
  s.owed = s.owed.filter((o) => !['aftermath', 'household', 'bondage'].includes(o.mem) || !!T.MEM[o.mem].f(o.name, o.label ?? '', 1));
});
// 대를 이으면 남은 빚은 자식에게 넘어간다. 두 대를 넘긴 빚은 흐려진다.
HOOKS.heir.push((g) => {
  const s = S(g), now = mi(g);
  const kept = [];
  for (const o of s.owed) {
    if (o.gen >= 1 && o.inh) continue;
    if (o.due == null) continue;
    const r = ownRng(g, o.id * 7);
    if (!r.chance(0.6)) continue;
    o.inh = true; o.gen += 1;
    kept.push(o);
  }
  s.owed = kept;
  s.inheritAt = now;
  s.sceneAt = now;
});
