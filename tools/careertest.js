import '../src/content.js';
// 56단계 도우미4 점검: 일의 이어짐. 같은 일을 다시 얻으면 단계가 이어지는지, 일자리 없는 고장의 일꾼 자리,
// 가업 잇기 장면, 단계가 오를 때의 글, '내 일' 카드(jobInfo), 일을 잃게 하는 장면의 걸린 것·잃는 것 꼬리표.
import { newGame, endMonth, me, rngOf } from '../src/game.js';
import { L, SCENES, SCENE_STRICT, queueScene } from '../src/adventure/core.js';
import { resolveEvent } from '../src/events.js';
import { WORK, takeJob, jobRank, jobTitle, jobsAt } from '../src/jobs.js';
import { leaveJob, PLACES } from '../src/places.js';
import { jobInfo, familyJob, canInherit, jobStake } from '../src/career/index.js';
import { makeRng } from '../src/rng.js';
import { run } from '../src/hooks.js';

SCENE_STRICT.on = true;
const t0 = Date.now();
let bad = 0;
const fail = (...a) => { bad++; console.log('FAIL', ...a); };
const JOSA_BAD = /([가-힣])(이가|을를|은는|과와|으로로)\b|[가-힣](일꾼|꾼|장)로서|undefined|NaN|\[object/;
const checkText = (where, t) => { if (typeof t !== 'string' || !t.trim()) fail('empty', where); else if (JOSA_BAD.test(t)) fail('bad text', where, t.slice(0, 90)); };
const adult = (seed, fam = 'farmer', age = 20) => { const g = newGame({ name: '하린', sex: seed % 2 ? 'm' : 'f', familyId: fam, mode: 'once', seed }); me(g).ageMonths = age * 12; return g; };
const month = (g, ids) => { endMonth(g, ids.map((id) => ({ id }))); let k = 0; while (g.pendingEvent && k++ < 8) resolveEvent(g, rngOf(g), 0); };

// 1) 같은 일을 다시 얻으면 달·공이 이어진다
{
  const g = adult(5601);
  L(g).place = 'harfen'; L(g).home = 'inn';
  takeJob(g, 'laborer');
  L(g).job.months = 40; L(g).job.merit = 120;
  run('endOfMonth', g, rngOf(g), []);
  const rk = jobRank(g);
  leaveJob(g, '잃었다.');
  if (L(g).job) fail('leaveJob');
  takeJob(g, 'laborer');
  if (L(g).job.months !== 40 || jobRank(g) !== rk || L(g).job.kept !== 40) fail('job memory', JSON.stringify(L(g).job));
  takeJob(g, 'smith');
  if (L(g).job.months !== 0) fail('other job starts fresh', L(g).job.months);
  // 대를 이으면 앞 사람의 기록은 없다
  L(g).jobPast = { laborer: { months: 40, merit: 1 } };
  run('heir', g, rngOf(g), null);
  if (Object.keys(L(g).jobPast ?? {}).length) fail('heir keeps jobPast');
  console.log(`같은 일 다시: 40달 ${jobTitle(g) ? '이어짐' : ''}`);
}

// 2) 일자리가 하나도 없는 고장에도 일꾼 자리는 있다
{
  const g = adult(5602);
  const bare = Object.keys(PLACES).find((id) => !Object.values(WORK).some((d) => !d.faction && d.places.includes(id) && !d.req?.(g)));
  if (bare) {
    L(g).place = bare;
    const js = jobsAt(g, bare);
    if (!js.some((d) => d.id === 'laborer')) fail('no laborer at bare place', bare);
    const s = { kind: 'seek_job' }; const ch = SCENES.seek_job.choices(g, s);
    if (!ch.some((c) => c.key === 'laborer')) fail('seek_job lacks laborer', bare);
  }
  console.log(`일자리 없던 고장(${bare ?? '없음'})에 일꾼 자리`);
}

// 3) 가업: 농부 집안 열여섯은 농사를 이어받을 수 있다. 장면의 모든 고르기
{
  const g = adult(5603, 'farmer', 16);
  L(g).home = 'family';
  const id = familyJob(g);
  if (id !== 'farmer') fail('family job', id);
  g.career = { home: L(g).place, famJob: null, askedAt: -99, said: null };
  if (!canInherit(g)) fail('cannot inherit');
  const def = SCENES.cr_family, s = { kind: 'cr_family' };
  if (!def.need(g, s)) fail('cr_family need');
  checkText('cr_family title', def.title(g, s)); checkText('cr_family text', def.text(g, s));
  const ch = def.choices(g, s); s.choices = ch;
  for (const c of ch) { const g2 = structuredClone(g); checkText(`cr_family ${c.key}`, def.resolve(g2, makeRng({ s: 3 }), s, c.key)); if (c.key === 'yes' && (L(g2).job?.id !== 'farmer' || !L(g2).job.family)) fail('inherit failed'); }
  // 달이 흐르면 스스로 묻는다
  const g3 = adult(5604, 'farmer', 16); L(g3).home = 'family';
  let asked = 0;
  for (let m = 0; m < 30 && !asked; m++) { endMonth(g3, [{ id: 'rest' }]); let k = 0; while (g3.pendingEvent && k++ < 8) { if (L(g3).scene?.kind === 'cr_family') asked++; resolveEvent(g3, rngOf(g3), L(g3).scene?.kind === 'cr_family' ? 0 : g3.pendingEvent.choices.length - 1); } }
  if (!asked) fail('cr_family never asked');
  if (asked && L(g3).job?.id !== 'farmer') fail('farmer job after yes', L(g3).job?.id);
  const info = jobInfo(g3);
  if (!info || info.family !== '농부' || !info.next || info.rankName !== '견습') fail('jobInfo family', JSON.stringify(info));
  // 일자리 구하기 목록에서도 가업이 맨 위
  const g4 = adult(5605, 'merchant', 18); L(g4).home = 'family';
  endMonth(g4, [{ id: 'rest' }]);
  const fj = g4.career?.famJob;
  if (fj) { const ch4 = SCENES.seek_job.choices(g4, { kind: 'seek_job' }); if (ch4[0].key !== fj || !/가업/.test(ch4[0].label)) fail('seek_job family first', ch4[0].label); }
  console.log(`가업: 농부 집안 ${asked ? '물어봄' : '안 물음'}, 상인 집안 가업 ${fj ?? '없음'}`);
}

// 4) 단계가 오르면 품삯·사람들 눈이 바뀌는 글
{
  const texts = new Set();
  for (const id of ['laborer', 'smith', 'farmer', 'cook']) {
    const g = adult(5606 + id.length); L(g).place = WORK[id].places[0]; L(g).home = 'inn';
    takeJob(g, id);
    for (let rk = 1; rk <= 3; rk++) {
      if (WORK[id].skill) g.player.skills[WORK[id].skill] = [0, 31, 56, 81][rk]; else L(g).job.months = [0, 13, 37, 85][rk];
      const res = [];
      run('afterActions', g, makeRng({ s: rk }), res);
      const r = res.find((x) => x.name === '승급');
      if (!r) { fail('no promotion', id, rk); continue; }
      checkText(`promote ${id} ${rk}`, r.text); texts.add(r.text);
      if (!/은화|품삯/.test(r.text)) fail('promotion without wage', r.text);
    }
  }
  console.log(`승급 글 ${texts.size}가지`);
}

// 5) '내 일' 카드와 이번 달 품삯
{
  const g = adult(5610); L(g).place = 'harfen'; L(g).home = 'inn';
  takeJob(g, 'laborer');
  month(g, ['work', 'work', 'rest']);
  const i = jobInfo(g);
  if (!i || i.paid <= 0 || i.wage <= 0 || i.next?.what !== '달' || typeof i.months !== 'number') fail('jobInfo', JSON.stringify(i));
  for (const k of ['name', 'rankName', 'place']) checkText(`jobInfo ${k}`, i?.[k]);
  leaveJob(g); if (jobInfo(g) !== null) fail('jobInfo no job');
}

// 6) 일을 잃게 하는 장면: 일이 있으면 걸린 것과 고르기마다 잃는 것이 붙는다
{
  const g = adult(5611); L(g).place = 'harfen'; L(g).home = 'inn';
  takeJob(g, 'laborer'); L(g).job.months = 30;
  const st = jobStake(g); checkText('jobStake', st);
  for (const kind of ['bounty_hunters', 'realm_inquisitor', 'bondage_taken', 'arrest']) {
    const def = SCENES[kind];
    if (!def?.extra) { fail('no extra', kind); continue; }
    const ch = [{ key: 'yield' }, { key: 'flee' }, { key: 'go' }, { key: 'pay' }];
    const ex = def.extra(g, { kind, choices: ch, total: 50 });
    if (!ex?.stake?.includes(st) || ex.loses?.length !== ch.length) fail('stake/loses', kind, JSON.stringify(ex));
  }
  leaveJob(g);
  const ex2 = SCENES.bounty_hunters.extra(g, { kind: 'bounty_hunters', choices: [{ key: 'yield' }], total: 50 });
  if (ex2?.stake?.length) fail('stake without job');
}

console.log(bad ? `careertest: ${bad} problems` : `careertest OK (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
process.exit(bad ? 1 : 0);
void queueScene;
