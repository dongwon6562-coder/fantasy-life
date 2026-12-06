import '../src/content.js';
// 59단계 도우미2: 같은 사람·이야기 장면 덜 보기.
// 1) again: 처음 글과 두 번째부터 짧은 글, 같은 달엔 같은 글, 대가 바뀌면 처음부터
// 2) 체포: 달아나거나 풀려난 뒤 경비대가 한동안 뒤를 놓친다. 새 죄를 지으면 다시 쫓는다
// 3) 서원·의형제·국경·관청·편지 쓰기·보내기: 두 번째 첫 글은 처음과 다르다. 물린 뒤 쉼
// 4) 같은 사람의 안부 편지가 열 달 안에 또 오면 소식 한 줄
// 5) 모르는 이웃의 굽이는 작은 소문(small), 아는 사람 굽이는 소식
// 6) 법정 사건(고발·억울한 일·증인)은 서로 두 해를 띄운다
// 7) 짧은 삶 셋: 체포 장면과 같은 첫 글 되풀이
import { newGame, endMonth, availableActions, slotsFor, rngOf, me } from '../src/game.js';
import { resolveEvent, EVENTS } from '../src/events.js';
import { run as runHooks } from '../src/hooks.js';
import { L, SCENES } from '../src/adventure/core.js';
import { ACTIONS } from '../src/actions.js';
import { makePerson } from '../src/npc.js';
import { makeRng } from '../src/rng.js';
import { again, seenSoFar } from '../src/narrative/again.js';
import { crimeState, loseTrail, trailLost, reportCrime } from '../src/crime.js';
import { oathState } from '../src/oath/index.js';
import { faithState } from '../src/faith/index.js';
import { lettersState } from '../src/letters/index.js';
import { _test as NB } from '../src/neighbor/index.js';
import { LS } from '../src/law/state.js';

let problems = 0;
const fail = (...a) => { problems++; console.log('FAIL', ...a); };
const ok = (c, ...a) => { if (!c) fail(...a); };
const bad = (t) => typeof t !== 'string' || /undefined|NaN|\[object|null/.test(t);
const SHOW = process.argv.includes('-v');
const mi = (g) => g.date.year * 12 + g.date.month;
const next = (g, n = 1) => { for (let i = 0; i < n; i++) { g.date.month += 1; if (g.date.month > 12) { g.date.month = 1; g.date.year += 1; } } };
const fresh = (seed, fam = 'farmer') => { const g = newGame({ name: '되풀이', sex: 'm', familyId: fam, mode: 'free', seed }); me(g).ageMonths = 25 * 12; return g; };

// 1) again
{
  const g = fresh(5901);
  const a = again(g, 'x', '처음', ['둘', '셋']);
  ok(a === '처음', 'again 처음', a);
  ok(again(g, 'x', '처음', ['둘', '셋']) === '처음', '같은 달엔 같은 글');
  next(g); ok(again(g, 'x', '처음', ['둘', '셋']) === '둘', 'again 둘째');
  next(g); ok(again(g, 'x', '처음', ['둘', '셋']) === '셋', 'again 셋째');
  next(g); ok(again(g, 'x', '처음', ['둘', '셋']) === '둘', 'again 돌려 쓰기');
  ok(seenSoFar(g, 'x') === 4, '센 횟수', seenSoFar(g, 'x'));
  runHooks('heir', g); next(g);
  ok(again(g, 'x', '처음', ['둘']) === '처음', '대가 바뀌면 처음부터');
}

// 2) 체포
{
  const g = fresh(5902);
  const c = crimeState(g), pl = L(g).place;
  reportCrime(g, 'burglary', pl);
  loseTrail(g, pl, 4);
  ok(trailLost(g, pl), '뒤를 놓침');
  next(g, 2); ok(trailLost(g, pl), '두 달 뒤에도 놓침');
  reportCrime(g, 'pickpocket', pl);
  ok(!trailLost(g, pl), '새 죄를 지으면 다시 쫓음');
  loseTrail(g, pl, 3); next(g, 3);
  ok(!trailLost(g, pl), '때가 지나면 다시 쫓음');
  // 한 해 동안 열기가 높아도 뒤를 놓친 동안은 체포 장면이 없다
  const g2 = fresh(5903);
  const pl2 = L(g2).place;
  reportCrime(g2, 'burglary', pl2); crimeState(g2).heat[pl2] = 100;
  loseTrail(g2, pl2, 6);
  let arrests = 0;
  for (let m = 0; m < 5; m++) {
    crimeState(g2).heat[pl2] = 100;
    runHooks('afterNpc', g2, makeRng({ s: 5903 + m }), []);
    if (L(g2).queue.some((s) => s.kind === 'arrest')) arrests++;
    L(g2).queue = []; next(g2);
  }
  ok(arrests === 0, '뒤를 놓친 동안 체포 없음', arrests);
  for (let m = 0; m < 6; m++) { crimeState(g2).heat[pl2] = 100; runHooks('afterNpc', g2, makeRng({ s: 5913 + m }), []); if (L(g2).queue.some((s) => s.kind === 'arrest')) arrests++; L(g2).queue = []; next(g2); }
  ok(arrests > 0, '때가 지나면 다시 체포', arrests);
}

// 3) 두 번째 첫 글
function twice(g, kind, data, label) {
  const def = SCENES[kind];
  const s = { kind, ...data };
  const t1 = def.text(g, s); next(g);
  const t2 = def.text(g, s);
  ok(!bad(t1) && !bad(t2), `${label} 글 깨짐`, t1, t2);
  ok(t1 !== t2, `${label} 두 번째 첫 글이 같다`, t1);
  ok(t2.length < t1.length + 20, `${label} 두 번째가 짧지 않다`, t2);
  if (SHOW) console.log(`${label}\n  1: ${t1}\n  2: ${t2}`);
  return [t1, t2];
}
{
  const g = fresh(5904);
  faithState(g).devotion = 60;
  twice(g, 'oath_vow', {}, '서원');
  const vow = ACTIONS.find((a) => a.id === 'oath_vow');
  ok(vow.available(g), '서원 할 수 있음');
  SCENES.oath_vow.resolve(g, makeRng({ s: 1 }), { kind: 'oath_vow' }, 'none');
  ok(!vow.available(g), '바칠 것 없다 한 뒤 쉼');
  next(g, 6); ok(vow.available(g), '반년 뒤 다시 서원');

  const rng = makeRng({ s: 5904 });
  const f = makePerson(rng, { ageMonths: 30 * 12, job: 'farmer' }); f.place = L(g).place; f.known = true; f.affection = 80; g.people.push(f);
  twice(g, 'oath_blood', { ids: [f.id] }, '의형제');
  const ob = ACTIONS.find((a) => a.id === 'oath_blood');
  ok(ob.available(g), '의형제 할 수 있음');
  SCENES.oath_blood.resolve(g, rng, { kind: 'oath_blood', ids: [f.id] }, 'no');
  ok(!ob.available(g), '물린 뒤 쉼');
  ok(oathState(g).bloodRest > mi(g), '쉼 기록');

  twice(g, 'border', { to: 'valhart' }, '국경');
}
{
  const g = fresh(5905);
  const rng = makeRng({ s: 5905 });
  const p = makePerson(rng, { ageMonths: 30 * 12, job: 'farmer' }); p.place = 'leocast'; p.known = true; p.affection = 60; g.people.push(p);
  twice(g, 'letters_send', { to: p.id }, '편지 보내기');
}

// 4) 같은 사람의 안부 편지
{
  const g = fresh(5906);
  const rng = makeRng({ s: 5906 });
  const p = makePerson(rng, { ageMonths: 30 * 12, job: 'farmer' }); p.place = 'leocast'; p.known = true; p.affection = 60; g.people.push(p);
  const v = lettersState(g);
  const send = () => v.inbox.push({ id: v.seq++, from: p.id, name: p.name, lk: 'news', sent: mi(g) - 2, arrive: mi(g), need: 0, toOld: false, lost: false });
  send();
  runHooks('afterMonth', g, rng);
  ok(L(g).queue.some((s) => s.kind === 'letters_arrive'), '첫 편지는 장면');
  L(g).queue = []; next(g, 3);
  const n0 = g.news.length;
  send();
  runHooks('afterMonth', g, rng);
  ok(!L(g).queue.some((s) => s.kind === 'letters_arrive'), '열 달 안 같은 사람 안부는 장면 아님');
  const line = g.news.slice(0, g.news.length - n0 + 1).find((x) => /안부 편지/.test(x.text));
  ok(line && !bad(line.text), '안부 편지 소식 한 줄', line?.text);
  if (SHOW) console.log('편지 소식:', line?.text);
  next(g, 3);
  v.inbox.push({ id: v.seq++, from: p.id, name: p.name, lk: 'sick', sent: mi(g) - 2, arrive: mi(g), need: 0, toOld: false, lost: false });
  runHooks('afterMonth', g, rng);
  ok(L(g).queue.some((s) => s.kind === 'letters_arrive'), '앓는다는 편지는 늘 장면');
}

// 5) 이웃 굽이 소식
{
  const g = fresh(5907);
  const rng = makeRng({ s: 5907 });
  const stranger = makePerson(rng, { ageMonths: 40 * 12, job: 'farmer' }); stranger.place = L(g).place; stranger.known = false; g.people.push(stranger);
  const friend = makePerson(rng, { ageMonths: 40 * 12, job: 'farmer' }); friend.place = L(g).place; friend.known = true; friend.affection = 40; g.people.push(friend);
  const s1 = [], s2 = [];
  NB.act(g, s1, stranger, 'windfall', rng);
  NB.act(g, s2, friend, 'windfall', rng);
  ok(s1[0]?.small && s1[0].weight <= 1, '모르는 이웃 굽이는 작은 소문', JSON.stringify(s1[0]));
  ok(s2[0] && !s2[0].small && s2[0].weight > 1, '아는 사람 굽이는 소식', JSON.stringify(s2[0]));
}

// 6) 법정 사건 간격
{
  const g = fresh(5908);
  const evs = ['law_accused', 'law_wrong', 'law_witness'].map((id) => EVENTS.find((e) => e.id === id));
  ok(evs.every(Boolean), '법정 사건 있음');
  LS(g).evAt = mi(g) - 5;
  ok(evs.every((e) => { try { return !e.cond(g); } catch { return true; } }), '두 해 안에는 법정 사건 없음');
  evs[1].prepare(g, makeRng({ s: 2 }));
  ok(LS(g).evAt === mi(g), '법정 사건 표시');
}

// 7) 짧은 삶 셋 (마흔 해)
{
  const fams = ['farmer', 'fallen_knight', 'merchant'];
  let arrests = 0, worst = 0, years = 0;
  const KINDS = new Set(['oath_vow', 'oath_blood', 'border', 'realm_office', 'letters_send', 'letters_write']);
  for (let run = 0; run < 3; run++) {
    const g = newGame({ name: '점검', sex: run % 2 ? 'm' : 'f', familyId: fams[run], mode: 'once', seed: 59100 + run * 7 });
    const txt = {};
    let m = 0;
    for (; m < 12 * 40 && !g.over; m++) {
      const rng = rngOf(g);
      const acts = availableActions(g);
      const choices = [];
      for (let i = 0; i < slotsFor(g); i++) {
        let a = rng.pick(acts.filter((x) => x.id !== 'travel' && !/move/.test(x.id)));
        if (!a || g.player.fatigue > 70) a = acts.find((x) => x.id === 'rest') ?? acts[0];
        const c = { id: a.id };
        if (a.needsTarget) c.target = g.people.find((p) => p.known && !p.isPlayer && p.alive && !p.away)?.id;
        choices.push(c);
      }
      endMonth(g, choices);
      let guard = 0;
      while (g.pendingEvent && guard++ < 6) {
        const pe = g.pendingEvent;
        const k = pe.id === 'life_scene' ? L(g).scene?.kind : pe.id;
        if (k === 'arrest') arrests++;
        if (KINDS.has(k)) { const key = `${k}|${(pe.text ?? '').slice(0, 40)}`; txt[key] = (txt[key] ?? 0) + 1; }
        resolveEvent(g, rngOf(g), rngOf(g).int(0, pe.choices.length - 1));
      }
    }
    years += m / 12;
    worst = Math.max(worst, ...Object.values(txt), 0);
  }
  console.log(`짧은 삶 셋 ${years.toFixed(0)}년: 체포 ${arrests}번, 같은 첫 글 최다 ${worst}번`);
  ok(arrests <= 45, '체포 장면이 너무 많다', arrests);
  ok(worst <= 6, '같은 첫 글이 너무 많이 되풀이', worst);
}

if (problems) { console.log(`samescenetest: ${problems}개 문제`); process.exit(1); }
console.log('samescenetest: 모두 통과');
