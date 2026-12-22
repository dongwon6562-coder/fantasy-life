// 62단계 도우미2: 내 식구의 큰일(옥살이·병·죽음·혼인·태어남)을 다달이 견주어 보고 bigMoment(src/fit.js)로 한 번 크게 적는다.
// 어느 갈래가 일으킨 일이든 결과만 보므로 갈래마다 손대지 않아도 된다. 상태는 g.fit.kin = { owner, who: { 사람 id: { a 살아 있음, sp 짝, j 옥살이, s 병 id } }, me: { j, s } }.
import { J } from './text.js';
import { HOOKS } from '../hooks.js';
import { bigMoment } from '../fit.js';
import { kinWord } from './bond.js';
import { PLACES } from '../places.js';
import { KINDS } from '../health/state.js';

const placeName = (id) => PLACES[id]?.name ?? '먼 고장';
const SICK_AT = 70; // 위중할 때만: 큰일은 '석 달 보내기'를 멈춘다
const LINES = {
  // 까닭(deathCause)은 '노환'·'사고'·'호위하던 상단이 습격당해'처럼 꼴이 제각각이라 조사를 붙이지 않고 그대로 적는다
  death: [
    (c) => `${c.age}살, ${c.cause}. 그 자리는 아직 아무도 치우지 않았다.`,
    (c) => `${c.age}살, ${c.cause}. 집 안에서 소리 하나가 빠졌다.`,
    (c) => `${c.age}살, ${c.cause}. 신발이 문간에 그대로 놓여 있다.`,
  ],
  jail: [(c) => `${c.place} 감옥이다. 형기는 ${c.left}달. 그동안 상에 자리 하나가 빈다.`, (c) => `${c.place}에서 붙잡혔다. ${c.left}달은 돌아오지 못한다.`],
  sick: [(c) => `${c.ill}. 약이든 사람이든 손을 써야 한다.`, (c) => `${c.ill}. 밤마다 앓는 소리가 난다.`],
  mine: [(c) => `${c.ill}. 천장만 보며 누워 있다. 약이든 사람이든 손을 써야 한다.`, (c) => `${c.ill}. 일어서면 바닥이 기운다. 버틸 일이 아니다.`],
  wed: [(c) => `상대는 ${J(c.mate, '이다/다')}. 집안 상에 자리가 하나 늘었다.`, (c) => `${J(c.mate, '과/와')} 한 지붕 아래 살게 되었다.`],
  birth: [(c) => `이름은 ${c.name}. 집에 울음소리가 하나 늘었다.`, (c) => `이름은 ${c.name}. 주먹을 꼭 쥐고 나왔다.`],
};
const say = (kind, id, c) => LINES[kind][id % LINES[kind].length](c);

function kinList(g, m) {
  const by = (id) => (id == null ? null : g.people.find((p) => p.id === id) ?? null);
  const ids = new Set([m.fatherId, m.motherId, m.spouseId, ...(m.childIds ?? [])]);
  for (const k of ['fatherId', 'motherId']) for (const id of by(m[k])?.childIds ?? []) ids.add(id);
  if (g.origins?.id === 'slum_orphan' && !g.origins.past) ids.add(g.origins.ties?.fence);
  ids.delete(m.id); ids.delete(null); ids.delete(undefined);
  return [...ids].map(by).filter(Boolean);
}
const jailOf = (g, id) => (g.prison?.npc ?? []).find((x) => x.id === id && !x.end) ?? null;
// 한 번 크게 적은 병은 나을 때까지 그대로 들고 있는다 (깊어졌다 얕아졌다 할 때마다 다시 적지 않게)
const sickId = (g, who, was) => (was != null && (g.health?.sick ?? []).some((x) => x.who === who && x.id === was) ? was : sickOf(g, who)?.id ?? null);
const sickOf = (g, who) => (g.health?.sick ?? []).filter((x) => x.who === who && x.sev >= SICK_AT).sort((a, b) => b.sev - a.sev)[0] ?? null;

function snap(g, m, list, old) {
  const who = {};
  for (const p of list) who[p.id] = { a: p.alive ? 1 : 0, sp: p.spouseId ?? null, j: jailOf(g, p.id) ? 1 : 0, s: sickId(g, p.id, old?.who?.[p.id]?.s) };
  return { owner: m.id, who, me: { j: g.crime?.jailed ? 1 : 0, s: sickId(g, 'me', old?.me?.s), sp: m.spouseId ?? null } };
}
export function kinMoments(g) {
  const m = g.people.find((p) => p.id === g.player?.id);
  if (!m || g.over || g.life?.heirPending) return;
  const list = kinList(g, m), st = (g.fit ??= {}), old = st.kin, now = snap(g, m, list, st.kin?.owner === m.id ? st.kin : null);
  st.kin = now;
  if (!old || old.owner !== m.id) return; // 새 삶의 첫 달은 적어 두기만 한다
  const now0 = g.date.year * 12 + g.date.month;
  for (const p of list) {
    const b = old.who[p.id], a = now.who[p.id], w = kinWord(g, p) ?? '식구', name = p.name;
    if (!b) {
      // 갓 태어난 아이만 (거둔 아이·뒤늦게 안 형제는 다른 장면이 말한다)
      if (p.alive && p.ageMonths <= 2 && !p.adopted) {
        const mine = p.fatherId === m.id || p.motherId === m.id;
        bigMoment(g, { kind: 'birth', title: mine ? `${J(w, '이/가')} 태어났다` : '동생이 태어났다', text: say('birth', p.id, { name }), who: p.id, tone: 'good' });
      }
      continue;
    }
    if (b.a && !a.a) {
      const cause = (p.deathCause || '갑작스러운 일').replace(/\.$/, '').replace(/([해아어])$/, '$1 숨졌다');
      bigMoment(g, { kind: 'death', title: `${w} ${J(name, '이/가')} 세상을 떠났다`, text: say('death', p.id, { cause, age: Math.floor(p.ageMonths / 12) }), who: p.id, tone: 'grave' });
      continue;
    }
    if (!a.a) continue;
    if (!b.j && a.j) { const x = jailOf(g, p.id); bigMoment(g, { kind: 'jail', title: `${w} ${J(name, '이/가')} 옥에 갇혔다`, text: say('jail', p.id, { place: placeName(x.place), left: Math.max(1, x.until - now0) }), who: p.id, tone: 'bad' }); }
    if (a.s != null && a.s !== b.s && b.s == null) { const x = sickOf(g, p.id); bigMoment(g, { kind: 'sick', title: `${w} ${J(name, '이/가')} 위중하다`, text: say('sick', p.id, { ill: KINDS[x.kind]?.name ?? '병' }), who: p.id, tone: 'bad', todo: 'health_tend' }); }
    if (a.sp != null && a.sp !== b.sp && a.sp !== m.id) { const q = g.people.find((x) => x.id === a.sp); if (q?.alive) bigMoment(g, { kind: 'wed', title: `${w} ${J(name, '이/가')} 혼인했다`, text: say('wed', p.id, { mate: q.name }), who: p.id, tone: 'good' }); }
  }
  if (!old.me.j && now.me.j) bigMoment(g, { kind: 'jail', title: '옥에 갇혔다', text: `${placeName(g.crime.jailed.place)} 감옥이다. 문이 닫히는 소리를 등 뒤로 들었다.`, tone: 'bad' });
  if (now.me.s != null && old.me.s == null) bigMoment(g, { kind: 'sick', title: '병이 위중하다', text: say('mine', m.id, { ill: KINDS[sickOf(g, 'me').kind]?.name ?? '병' }), tone: 'bad', todo: 'health_seek' });
  if (now.me.sp != null && now.me.sp !== old.me.sp) { const q = g.people.find((x) => x.id === now.me.sp); if (q) bigMoment(g, { kind: 'wed', title: `${J(q.name, '과/와')} 혼인했다`, text: '한 사람의 살림이 두 사람의 살림이 되었다. 그릇이 하나씩 더 필요해졌다.', who: q.id, tone: 'good' }); }
}
HOOKS.afterMonth.push((g) => kinMoments(g));
HOOKS.heir.push((g) => { if (g.fit) g.fit.kin = null; });
