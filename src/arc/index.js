// 어른 삶의 높낮이 (53단계 도우미4): 고비 철과 조용한 철.
// 어른(18살부터)의 삶에 몇 해마다 큰 고비(일터를 잃음·큰 기회·큰 병·이사할 까닭·집안 큰일·전쟁의 손)가 찾아와
// 서너 달 이어진다. 고비 철엔 달마다 그 고비 장면이 뜨고 고른 것이 무겁다. 그 사이는 조용한 철이라
// 화면이 '지난달 그대로'·'석 달 보내기'를 앞에 둔다(quietSuggest). 조용한 철에도 한 해 한 번쯤 작은 고비가 있다.
// 화면: arcInfo(g) 고비 띠, arcStop(g) 석 달 보내기를 멈출 달.
import { HOOKS } from '../hooks.js';
import { L, defineScene, queueScene, note, stress } from '../adventure/core.js';
import { gainStat } from '../game.js';
import { J } from '../narrative/text.js';
import { A, mi, busy, grown, ownRng } from './state.js';
import { KINDS } from './kinds.js';
import { SMALL } from './small.js';
import { QUIET, pickCalmLine, pickCrisisLine } from './calm.js';
import './vary.js';

export { KINDS, SMALL, QUIET };
export { catOf, tailFor, varyResults } from './vary.js';
const safe = (f, d = null) => { try { return f(); } catch { return d; } };

// 큰 고비 사이 간격(달), 작은 고비 간격(달)
export const GAP = [14, 24];
export const SMALL_GAP = [6, 10];

/* ---------- 장면: 큰 고비 ---------- */
for (const K of Object.values(KINDS)) {
  const part = (s) => (s.step === 'end' ? null : s.step === 0 ? K.open : K.mids.find((m) => m.id === s.mid));
  defineScene(`ar_${K.id}`, {
    keep: true,
    need: (g, s) => { const a = A(g); return s.step === 'end' ? !!a.out && a.kind === K.id && mi(g) - a.endAt <= 3 : a.phase === 'crisis' && a.kind === K.id && (!part(s)?.need || part(s).need(g, a)); },
    title: (g, s) => (s.step === 'end' ? A(g).out.end : part(s).title(g, s, A(g))),
    text: (g, s) => (s.step === 'end' ? A(g).out.text : part(s).text(g, s, A(g))),
    choices: (g, s) => (s.step === 'end' ? CLOSE : part(s).choices(g, s, A(g))),
    // 56단계: 걸린 것과 고르기마다 잃는 것 (화면이 '걸린 것' 띠와 '잃는다' 꼬리표로 보인다)
    extra: (g, s) => (s.step !== 'end' && part(s)?.extra ? part(s).extra(g, s, A(g)) : null),
    // 고비 장면은 저장된 난수 흐름을 쓰지 않는다(다른 갈래의 흐름을 흔들지 않게): 달과 장면으로 정한 제 난수
    resolve(g, _rng, s, key) {
      const a = A(g), rng = ownRng(g, 300 + (typeof s.step === 'number' ? s.step : 99));
      if (s.step === 'end') return closeResolve(g, rng, key);
      return part(s).resolve(g, rng, s, key, a) ?? '';
    },
  });
}
// 고비를 맺는 장면의 선택: 지나간 일을 어떻게 받아들일지 (가볍지만 마음에 남는다)
const CLOSE = [
  { label: '털고 다시 일어선다', key: 'rise' },
  { label: '식구나 동무와 저녁을 먹는다', key: 'meal' },
  { label: '혼자 오래 걷는다', key: 'walk' },
];
const CLOSE_TEXT = {
  rise: [
    '지나간 일은 지나간 일이다. 내일 할 일을 손가락으로 꼽아 보았다.',
    '세수를 하고 머리를 묶었다. 거울 속 얼굴이 조금 야위었지만 눈은 살아 있다.',
    '미뤄 둔 일을 하나 끝냈다. 손이 바쁘니 마음이 덜 바쁘다.',
    '새벽에 일어나 마당을 쓸었다. 쓸고 나니 하루가 시작된 것 같았다.',
    '잃은 것은 잃은 대로 두기로 했다. 남은 것으로 다시 짠다.',
    '장터에 나가 늘 하던 대로 값을 깎았다. 그게 이상하게 위로가 되었다.',
  ],
  meal: [
    '오랜만에 밥상에 둘러앉아 시시한 이야기를 했다. 웃음이 났다. 그게 신기했다.',
    '국 한 솥을 끓여 나눠 먹었다. 누가 먼저랄 것 없이 그 일 이야기는 꺼내지 않았다.',
    '주점 구석 자리에서 늦게까지 앉아 있었다. 술보다 말이 더 많았다.',
    '고기 한 근을 사서 구웠다. 연기가 자욱한 방에서 다들 손가락을 빨았다.',
    '빵을 뜯으며 옛날 이야기를 했다. 같은 이야기를 열 번째 들어도 웃겼다.',
    '말없이 밥만 먹었다. 그래도 혼자가 아니라서 목이 덜 메었다.',
  ],
  walk: [
    '고장 끝까지 걸었다가 돌아왔다. 돌아오는 길의 풍경이 갈 때와 달라 보였다.',
    '강둑을 따라 해 질 때까지 걸었다. 물은 그동안의 일을 모르는 얼굴로 흘렀다.',
    '언덕에 올라 고장을 내려다봤다. 그 작은 지붕들 아래에서 그 일을 다 겪었다.',
    '사원 뒤 묘지 길을 걸었다. 먼저 간 사람들 이름을 읽다 보니 마음이 가라앉았다.',
    '들길을 걷다 이름 모를 풀꽃을 꺾었다. 집에 와서 물컵에 꽂아 두었다.',
    '비를 맞으며 걸었다. 다 젖고 나니 오히려 개운했다.',
  ],
};
function closeResolve(g, rng, key) {
  const a = A(g), n = (a.lineN ??= {}), k = CLOSE_TEXT[key] ? key : 'walk';
  const pool = CLOSE_TEXT[k], least = Math.min(...pool.map((t) => n[t] ?? 0));
  const text = rng.pick(pool.filter((t) => (n[t] ?? 0) === least));
  n[text] = (n[text] ?? 0) + 1;
  if (k === 'rise') gainStat(g, 'wil', 0.8);
  else if (k === 'meal') stress(g, -12);
  else { gainStat(g, 'sen', 0.6); stress(g, -6); }
  return text;
}

/* ---------- 장면: 작은 고비 ---------- */
defineScene('ar_small', {
  need: (g, s) => !!SMALL.find((x) => x.id === s.which) && (!SMALL.find((x) => x.id === s.which).need || SMALL.find((x) => x.id === s.which).need(g)),
  title: (g, s) => SMALL.find((x) => x.id === s.which).title(g, s),
  text: (g, s) => SMALL.find((x) => x.id === s.which).text(g, s),
  choices: (g, s) => SMALL.find((x) => x.id === s.which).choices(g, s),
  resolve: (g, _rng, s, key) => SMALL.find((x) => x.id === s.which).resolve(g, ownRng(g, 211), s, key) ?? '',
});

/* ---------- 장면: 오래 조용할 때 오는 작은 일 (54단계) ---------- */
const QF = (s) => QUIET.find((x) => x.id === s.which);
defineScene('ar_calm', {
  need: (g, s) => !!QF(s) && (!QF(s).need || safe(() => QF(s).need(g), false)),
  title: (g, s) => QF(s).title(g, s),
  text: (g, s) => QF(s).text(g, s),
  choices: (g, s) => QF(s).choices(g, s),
  resolve: (g, _rng, s, key) => QF(s).resolve(g, ownRng(g, 223), s, key) ?? '',
});
// 석 달 내리 고를 일이 없으면 하나 띄운다. 같은 갈래(일터·살림·이웃·몸)가 이어지지 않게, 덜 본 것부터.
export const QUIET_AFTER = 3;
function quietPick(g, rng, a) {
  const used = (a.calmUsed ??= {});
  const ok = QUIET.filter((x) => x.theme !== a.lastTheme && (!x.need || safe(() => x.need(g), false)));
  if (!ok.length) return null;
  const least = Math.min(...ok.map((x) => used[x.id] ?? 0));
  const x = rng.pick(ok.filter((y) => (used[y.id] ?? 0) === least));
  used[x.id] = (used[x.id] ?? 0) + 1;
  a.lastTheme = x.theme;
  return x;
}

/* ---------- 한 달 ---------- */
function startCrisis(g, rng, a, t) {
  // 바로 앞 고비와 같은 갈래는 드물게, 그 앞 것도 조금 덜
  const last = a.past.at(-1)?.kind, prev = a.past.at(-2)?.kind;
  const list = Object.values(KINDS).map((K) => [K, safe(() => K.weight(g), 0) * (K.id === last ? 0.15 : K.id === prev ? 0.5 : 1)]).filter(([, w]) => w > 0);
  if (!list.length) return false;
  const [K] = rng.weighted(list, ([, w]) => w);
  Object.assign(a, { phase: 'crisis', kind: K.id, sub: null, flags: {}, score: 0, start: t, step: 0, out: null, startedAt: t, len: rng.int(K.len[0], K.len[1]) });
  try { K.begin(g, rng, a); } catch (e) { a.phase = 'calm'; a.kind = null; return false; }
  queueScene(g, `ar_${K.id}`, { step: 0, keep: true });
  note(g, `${J(K.name(a), '이/가')} 시작되었다.`);
  return true;
}
function finish(g, rng, a, t, out, show) {
  const K = KINDS[a.kind], name = safe(() => K.name(a), '고비');
  a.out = out;
  a.past.push({ name, kind: a.kind, sub: a.sub, y: g.date.year, end: out.end });
  if (a.past.length > 12) a.past.shift();
  Object.assign(a, { phase: 'after', endAt: t, endName: name, endLine: out.end, nextAt: t + rng.int(GAP[0], GAP[1]) });
  a.smallAt = Math.max(a.smallAt ?? 0, t + rng.int(4, 8));
  note(g, `${name}: ${out.end}.`);
  if (show) queueScene(g, `ar_${a.kind}`, { step: 'end', keep: true });
  // 떠나기로 했으면 맺는 장면 다음에 길 고르기 장면을 띄운다
  if (a.flags.travelTo) queueScene(g, 'travel', { to: a.flags.travelTo });
}
function stepCrisis(g, rng, a, t) {
  const K = KINDS[a.kind];
  if (!K) { a.phase = 'calm'; return; }
  a.step = t - a.start;
  // 길 위·감옥 같은 처지면 고비는 멈춰 기다린다. 반년을 넘기면 흐지부지된다.
  if (busy(g)) { a.start += 1; a.step = t - a.start; a.flags.paused = (a.flags.paused ?? 0) + 1; if (a.flags.paused > 6) finish(g, rng, a, t, { end: '먼 데 있는 사이 흐지부지되었다', text: '' }, false); return; }
  if (a.step >= a.len - 1) { finish(g, rng, a, t, safe(() => K.outcome(g, rng, a), { end: '그럭저럭 지나갔다', text: '고비는 그럭저럭 지나갔다.' }), true); return; }
  const used = (a.flags.used ??= []);
  const ok = K.mids.filter((m) => !m.need || safe(() => m.need(g, a), false));
  const fresh = ok.filter((m) => !used.includes(m.id));
  const m = fresh.length ? rng.pick(fresh) : ok.length ? rng.pick(ok) : null;
  if (m) { used.push(m.id); queueScene(g, `ar_${K.id}`, { step: a.step, mid: m.id, keep: true }); }
}

HOOKS.afterMonth.push((g) => {
  if (!g?.player || g.over || !grown(g)) return;
  const a = A(g), t = mi(g), rng = ownRng(g, 17);
  if (a.nextAt == null) { a.nextAt = t + rng.int(8, 26); a.smallAt = t + rng.int(4, 12); a.calmFrom = t; }
  if (a.phase === 'crisis') { stepCrisis(g, rng, a, t); return; }
  if (a.phase === 'after' && t - a.endAt >= 2) { a.phase = 'calm'; a.calmFrom = t; }
  if (busy(g)) return;
  // 고비는 다른 일이 밀려 있지 않은 달에 찾아온다 (다른 갈래 장면을 밀어내지 않게)
  const q = L(g).queue.length;
  if (q >= 2) return;
  if (a.phase === 'calm' && t >= a.nextAt) { if (startCrisis(g, rng, a, t)) return; a.nextAt = t + 3; }
  if (a.phase === 'calm' && t >= a.smallAt && !q) {
    if (a.nextAt - t <= 3) { a.smallAt = a.nextAt + rng.int(5, 9); return; }
    const ok = SMALL.filter((x) => x.id !== a.lastSmall && (!x.need || safe(() => x.need(g), false)));
    if (ok.length) { const x = rng.pick(ok); a.lastSmall = x.id; a.smalls = (a.smalls ?? 0) + 1; a.smallShown = t; queueScene(g, 'ar_small', { which: x.id }); }
    a.smallAt = t + rng.int(SMALL_GAP[0], SMALL_GAP[1]);
  }
  if (a.phase !== 'crisis' && (a.quietN ?? 0) >= QUIET_AFTER && !L(g).queue.length && a.smallShown !== t) {
    const x = quietPick(g, rng, a);
    if (x) { queueScene(g, 'ar_calm', { which: x.id }); a.quietN = 0; a.calmShown = t; }
  }
});
// 한 달 끝: 고를 일이 있었는지 세고(조용한 달 수), 조용한 철 띠 글을 이번 달 것으로 정한다
HOOKS.endOfMonth.push((g) => {
  if (!g?.player || g.over || !grown(g)) return;
  const a = A(g);
  const choice = (g.pendingEvent?.choices?.length ?? 0) > 1;
  a.quietN = choice ? 0 : (a.quietN ?? 0) + 1;
  if (a.phase !== 'crisis' && a.calmAt !== mi(g)) pickCalmLine(g, a, ownRng(g, 19));
  if (a.phase === 'crisis' && KINDS[a.kind] && a.crisisAt !== mi(g)) { a.crisisText = pickCrisisLine(g, a, ownRng(g, 29), safe(() => KINDS[a.kind].line(g, a), '')); a.crisisAt = mi(g); }
});

/* ---------- 화면 ---------- */
const CALM = [
  ['별일 없는 철이다. 하던 일을 하던 대로 하면 된다.', '하루하루가 비슷하게 흘러간다. 그게 고마운 철이다.', '큰일 없이 계절이 바뀐다. 손에 익은 일이 손을 덜어 준다.'],
  ['지난 고비가 아직 몸에 남아 있다. 숨을 고르는 철이다.', '고비를 넘긴 뒤라 조용한 날이 낯설다.'],
  ['오래 조용했다. 이럴 때 무언가 준비해 두면 좋다는 말이 있다.', '조용한 날이 길다. 모아 둔 돈을 한 번 세어 본다.'],
];
function calmLine(g, a, t) {
  if (a.calmText && t - (a.calmAt ?? -99) <= 1) return a.calmText;
  const since = t - (a.endAt > -99 ? a.endAt : a.calmFrom ?? t);
  const set = a.past.length && since <= 6 ? CALM[1] : since >= 18 ? CALM[2] : CALM[0];
  return set[(g.date.year * 12 + g.date.month) % set.length];
}

/** 고비 띠: 어른이 아니면 null */
export function arcInfo(g) {
  if (!g?.player || !grown(g)) return null;
  const a = A(g), t = mi(g), K = KINDS[a.kind];
  const past = a.past.slice(-6).reverse().map(({ name, y, end }) => ({ name, y, end }));
  if (a.phase === 'crisis' && K) {
    return { phase: 'crisis', kind: a.kind, name: safe(() => K.name(a), '고비'), line: a.crisisAt === t && a.crisisText ? a.crisisText : safe(() => K.line(g, a), ''), monthsIn: Math.max(1, t - a.start + 1), monthsLeft: Math.max(1, a.len - (t - a.start)), stakes: safe(() => K.stakes(g, a), []) ?? [], quietSuggest: false, past };
  }
  if (a.phase === 'after') return { phase: 'after', kind: a.kind, name: a.endName, line: t === a.endAt ? a.endLine : (a.calmAt === t && a.calmText) || a.endLine, monthsIn: t - a.endAt + 1, monthsLeft: null, stakes: [], quietSuggest: true, past };
  return { phase: 'calm', kind: null, name: null, line: calmLine(g, a, t), monthsIn: Math.max(1, t - (a.endAt > -99 ? a.endAt : a.calmFrom ?? t)), monthsLeft: null, stakes: [], quietSuggest: true, past };
}
/** 석 달 보내기를 멈출 달: 큰 고비가 이번 달 막 시작했으면 참 */
export const arcStop = (g) => !!g?.arc && g.arc.phase === 'crisis' && g.arc.startedAt === mi(g);
/** 이번 달이 손에 땀 쥐는 달인가 (점검·재기용): 고비 철이거나 작은 고비가 뜬 달 */
export const tenseMonth = (g) => !!g?.arc && (g.arc.phase === 'crisis' || g.arc.smallShown === mi(g) || (g.arc.phase === 'after' && g.arc.endAt === mi(g)));
