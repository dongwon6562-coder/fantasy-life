import '../src/content.js';
// 어른 삶의 높낮이 점검 (53단계 도우미4): 고비 여섯과 작은 고비 일곱의 모든 장면·선택이 깨지지 않는지,
// 고비 철·조용한 철이 제대로 돌고 끝맺는지, 화면 묶음(arcInfo·arcStop) 모양, 저장 왕복·대 잇기,
// 일 결과 글 꼬리가 본 글에만 붙고 오른 값 괄호를 맨 뒤에 남기는지. 운에 기대지 않는다(여러 시드를 다 돈다).
import { newGame, endMonth, me, rngOf } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { L, SCENES, SCENE_STRICT, queueScene } from '../src/adventure/core.js';
import { run } from '../src/hooks.js';
import { takeJob } from '../src/jobs.js';
import { makeRng } from '../src/rng.js';
import { arcInfo, arcStop, tenseMonth, KINDS, SMALL, QUIET, catOf, tailFor, varyResults } from '../src/arc/index.js';
import { pickCalmLine, pickCrisisLine } from '../src/arc/calm.js';
import { A, fresh, mi } from '../src/arc/state.js';

SCENE_STRICT.on = true;
const t0 = Date.now();
let bad = 0;
const fail = (...a) => { bad++; console.log('FAIL', ...a); };
const JOSA_BAD = /([가-힣])(이가|을를|은는|과와|으로로)\b|undefined|NaN|\[object/;
const checkText = (where, t) => { if (typeof t !== 'string' || !t.trim()) fail('empty text', where); else if (JOSA_BAD.test(t)) fail('bad text', where, t.slice(0, 80)); };

// 어른 하나: 25살, 일자리, 짝·아이·부모가 있는 집
function adult(seed, { job = true, money = 120 } = {}) {
  const g = newGame({ name: '하린', sex: seed % 2 ? 'm' : 'f', familyId: 'farmer', mode: 'once', seed });
  me(g).ageMonths = 25 * 12;
  g.player.money = money;
  L(g).home = 'rent';
  if (job) takeJob(g, 'laborer');
  // 짝과 아이
  const others = g.people.filter((p) => !p.isPlayer && p.alive && !g.player.familyIds.includes(p.id));
  const sp = others.find((p) => p.sex !== me(g).sex && !p.spouseId);
  if (sp) { sp.spouseId = g.player.id; me(g).spouseId = sp.id; sp.known = true; sp.affection = 40; }
  const fr = others.find((p) => p !== sp && !p.spouseId);
  if (fr) { fr.known = true; fr.affection = 35; }
  const kid = others.find((p) => p !== sp && p !== fr);
  if (kid) { kid.ageMonths = 8 * 12; if (me(g).sex === 'm') kid.fatherId = g.player.id; else kid.motherId = g.player.id; kid.known = true; }
  return g;
}
const S = (k) => SCENES[k];

// 1) 큰 고비마다: 시작 → 첫 장면의 모든 선택 → 사이 장면 모두의 모든 선택 → 끝맺음과 맺는 장면
for (const K of Object.values(KINDS)) {
  let opened = 0, mids = new Set(), ends = new Set();
  for (let seed = 1; seed <= 24; seed++) {
    const g = adult(900 + seed * 7, { money: [0, 20, 120, 600][seed % 4] });
    if (K.id === 'war') g.realm.balhart.war = true;
    const rng = makeRng({ s: seed * 31 });
    const a = A(g);
    if (!(K.weight(g) > 0)) { if (K.id !== 'family' && K.id !== 'job') fail('weight 0', K.id); continue; }
    Object.assign(a, { phase: 'crisis', kind: K.id, sub: null, flags: {}, score: 0, start: mi(g), step: 0, out: null, startedAt: mi(g), len: K.len[1] });
    K.begin(g, rng, a);
    const def = S(`ar_${K.id}`);
    // 첫 장면: 선택마다 따로 갈라 본다
    const s0 = { kind: `ar_${K.id}`, step: 0 };
    if (!def.need(g, s0)) { fail('open need false', K.id); continue; }
    checkText(`${K.id} open title`, def.title(g, s0)); checkText(`${K.id} open text`, def.text(g, s0));
    const ch0 = def.choices(g, s0);
    if (!ch0.length || ch0.length > 8) fail('open choices', K.id, ch0.length);
    const keyPick = ch0[seed % ch0.length].key;
    for (const c of ch0) {
      const g2 = structuredClone(g); const a2 = A(g2); const s = { ...s0, choices: ch0 };
      try { checkText(`${K.id} open ${c.key}`, def.resolve(g2, makeRng({ s: seed }), s, c.key)); } catch (e) { fail('open resolve', K.id, c.key, e.message); }
      if (!(g2.player.money >= 0)) fail('money', K.id, c.key, g2.player.money);
      void a2;
    }
    try { def.resolve(g, rng, { ...s0, choices: ch0 }, keyPick); } catch (e) { fail('open', K.id, e.message); }
    // 56단계: 일터 고비에서 버텨 자리를 지킨 판도 본다 (주사위에 매이지 않게 몇 판은 버틴 처지로 둔다)
    if (K.id === 'job' && seed % 3 === 0 && !a.flags.kept) { if (!L(g).job) takeJob(g, a.flags.was); a.flags.kept = 1; }
    if (K.id === 'job') { const ex = def.extra(g, { ...s0, choices: ch0 }); if (!ex?.stake?.length || ex.loses?.length !== ch0.length) fail('job stake/loses', JSON.stringify(ex)); else ex.stake.forEach((x) => checkText('job stake', x)); }
    opened++;
    // 사이 장면들
    for (const m of K.mids) {
      if (m.need && !m.need(g, a)) continue;
      const s = { kind: `ar_${K.id}`, step: 1, mid: m.id };
      checkText(`${K.id}/${m.id} title`, def.title(g, s)); checkText(`${K.id}/${m.id} text`, def.text(g, s));
      const ch = def.choices(g, s); s.choices = ch;
      if (!ch.length || ch.length > 8) fail('mid choices', K.id, m.id);
      for (const c of ch) { const g2 = structuredClone(g); try { checkText(`${K.id}/${m.id}/${c.key}`, def.resolve(g2, makeRng({ s: seed + 3 }), { ...s }, c.key)); } catch (e) { fail('mid resolve', K.id, m.id, c.key, e.message); } if (!(g2.player.money >= 0)) fail('money', K.id, m.id, c.key); }
      mids.add(m.id);
      try { def.resolve(g, rng, s, ch[(seed + 1) % ch.length].key); } catch (e) { fail('mid', e.message); }
    }
    // 끝맺음
    const out = K.outcome(g, rng, a);
    if (!out?.end || !out?.text) fail('outcome', K.id); else { checkText(`${K.id} end`, out.end); checkText(`${K.id} end text`, out.text); ends.add(out.end); }
    a.out = out; a.endAt = mi(g); a.phase = 'after';
    const se = { kind: `ar_${K.id}`, step: 'end' };
    if (!def.need(g, se)) fail('end need', K.id);
    const che = def.choices(g, se);
    for (const c of che) checkText(`${K.id} close ${c.key}`, def.resolve(structuredClone(g), rng, { ...se, choices: che }, c.key));
  }
  if (!opened) fail('never opened', K.id);
  const allMids = K.mids.map((m) => m.id).filter((id) => !mids.has(id));
  if (allMids.length) fail('mids never shown', K.id, allMids.join(','));
  if (ends.size < 2) fail('only one ending', K.id, [...ends].join(' / '));
  console.log(`${K.id}: 시작 ${opened}, 사이 장면 ${mids.size}/${K.mids.length}, 끝 모양 ${ends.size}`);
}

// 2) 작은 고비: 모든 선택
for (const x of SMALL) {
  const g = adult(4242);
  const s = { kind: 'ar_small', which: x.id };
  if (!S('ar_small').need(g, s)) { fail('small need', x.id); continue; }
  checkText(`small ${x.id}`, S('ar_small').text(g, s));
  const ch = S('ar_small').choices(g, s); s.choices = ch;
  for (const c of ch) for (let k = 0; k < 6; k++) { const g2 = structuredClone(g); checkText(`small ${x.id}/${c.key}`, S('ar_small').resolve(g2, makeRng({ s: k * 17 + 1 }), s, c.key)); if (!(g2.player.money >= 0)) fail('money small', x.id); }
}

// 2-2) 54단계: 오래 조용할 때 오는 작은 일. 일 있는 사람·없는 사람·돈 없는 사람으로 모든 선택을 골라 본다
{
  const themes = new Set();
  for (const x of QUIET) {
    let shown = 0;
    for (const opt of [{}, { job: false }, { job: false, money: 0 }]) {
      const g = adult(4343, opt);
      const s = { kind: 'ar_calm', which: x.id };
      if (!S('ar_calm').need(g, s)) continue;
      shown++; themes.add(x.theme);
      checkText(`calm ${x.id}`, S('ar_calm').title(g, s)); checkText(`calm ${x.id}`, S('ar_calm').text(g, s));
      const ch = S('ar_calm').choices(g, s);
      if (ch.length < 2 || ch.length > 8) fail('calm choices', x.id, ch.length);
      for (const c of ch) { checkText(`calm ${x.id} label`, c.label); for (let k = 0; k < 4; k++) { const g2 = structuredClone(g); checkText(`calm ${x.id}/${c.key}`, S('ar_calm').resolve(g2, makeRng({ s: k * 31 + 7 }), s, c.key)); if (!(g2.player.money >= 0)) fail('money calm', x.id, c.key); } }
    }
    if (!shown) fail('calm never possible', x.id);
  }
  if (themes.size < 4) fail('calm themes', [...themes]);
  // 띠 글: 서른 해 조용히 살아도 같은 글이 세 번을 넘지 않는다, 고비 띠 글도 갈래마다 덜 본 줄부터
  const g = adult(4444), a = A(g), cnt = {};
  a.past = [{ name: '일터를 잃은 철', kind: 'job', y: g.date.year, end: '새 일을 얻었다' }]; a.endAt = mi(g); a.endName = '일터를 잃은 철';
  for (let m = 0; m < 360; m++) { g.date.month = (g.date.month % 12) + 1; if (g.date.month === 1) g.date.year++; pickCalmLine(g, a, makeRng({ s: m + 3 })); checkText('calm line', a.calmText); cnt[a.calmText] = (cnt[a.calmText] ?? 0) + 1; }
  const worst = Math.max(...Object.values(cnt));
  if (worst > 3) fail('calm line repeats', worst);
  a.kind = 'sick'; const seenC = new Set();
  for (let m = 0; m < 7; m++) { const l = pickCrisisLine(g, a, makeRng({ s: m }), '열이 오른다.'); checkText('crisis line', l); seenC.add(l); }
  if (seenC.size < 7) fail('crisis lines repeat', seenC.size);
  console.log(`조용할 때 작은 일 ${QUIET.length}가지(${[...themes].join(',')}), 띠 글 서른 해 ${Object.keys(cnt).length}가지 가장 많이 ${worst}번`);
}

// 3) 고비 철과 조용한 철: 어른 열 해를 달마다 굴린다 (장면은 첫 선택을 고른다)
{
  let crises = 0, smalls = 0, tense = 0, months = 0, stops = 0, calmQuiet = 0, kinds = new Set();
  for (let seed = 1; seed <= 6; seed++) {
    const g = adult(7000 + seed * 13);
    for (let m = 0; m < 120 && !g.over; m++) {
      const before = A(g).past.length;
      endMonth(g, [{ id: 'work' }, { id: 'work' }, { id: 'rest' }, { id: 'work' }]);
      if (arcStop(g)) { stops++; if (!g.people.find((p) => p.id === g.player.id)?.alive) continue; /* 고비가 시작된 달에 죽으면 장면은 거두어진다 */ if (g.life.scene?.kind?.startsWith('ar_') !== true && !L(g).queue.some((q) => q.kind?.startsWith('ar_'))) fail('stop without scene'); }
      let k = 0;
      while (g.pendingEvent && k++ < 10) resolveEvent(g, rngOf(g), 0);
      const info = arcInfo(g);
      if (!info) { if (me(g).ageMonths >= 18 * 12) fail('arcInfo null for adult'); break; } // 죽고 어린 자식이 이으면 끝
      for (const f of ['phase', 'line', 'monthsIn', 'stakes', 'quietSuggest', 'past']) if (!(f in info)) fail('arcInfo field', f);
      if (info.phase === 'crisis') { if (!info.name || !info.kind || info.quietSuggest) fail('crisis info', JSON.stringify(info)); kinds.add(info.kind); }
      if (info.phase === 'calm' && info.quietSuggest) calmQuiet++;
      if (A(g).past.length > before) crises++;
      months++; if (tenseMonth(g)) tense++;
    }
    smalls += A(g).smalls ?? 0;
  }
  const perYear = tense / (months / 12);
  console.log(`열 해×6: 큰 고비 ${crises}, 작은 고비 ${smalls}, 손에 땀 달/해 ${perYear.toFixed(2)}, 석 달 보내기 멈춤 ${stops}, 갈래 ${[...kinds].join(',')}`);
  if (crises < 12) fail('too few crises', crises);
  if (smalls < 20) fail('too few small', smalls);
  if (perYear < 1.5 || perYear > 4.5) fail('tense months per year', perYear);
  if (stops !== crises && stops < crises - 6) fail('arcStop', stops, crises);
  if (!calmQuiet) fail('never quiet');
  if (kinds.size < 4) fail('few kinds', [...kinds]);
}

// 4) 아이는 null, 저장 왕복, 대 잇기
{
  const kid = newGame({ name: '하린', sex: 'f', familyId: 'farmer', mode: 'once', seed: 11 });
  if (arcInfo(kid) !== null) fail('kid arcInfo');
  const g = adult(31337);
  for (let m = 0; m < 40; m++) { endMonth(g, [{ id: 'work' }]); let k = 0; while (g.pendingEvent && k++ < 10) resolveEvent(g, rngOf(g), 0); }
  const back = JSON.parse(JSON.stringify(g)); delete back.arc.smallAt;
  run('migrate', back);
  if (!back.arc || back.arc.past.length !== g.arc.past.length) fail('save round trip');
  const old = structuredClone(g.arc);
  run('heir', g, rngOf(g), me(g));
  if (g.arc.phase !== 'calm' || g.arc.past.length || Object.keys(g.arc.seen).length !== Object.keys(old.seen).length) fail('heir reset');
}

// 5) 일 결과 글 꼬리
{
  const g = adult(555);
  if (catOf('work') !== 'work' || catOf('trade_market') !== 'trade' || catOf('train_body') !== 'train' || catOf('rest') !== 'rest' || catOf('jail_endure') !== 'jail' || catOf('visit') !== 'visit' || catOf(undefined, '잠자리') !== 'lodge' || catOf('travel')) fail('catOf');
  const text = '하루 종일 짐을 날랐다. 은화 3닢을 받았다. (힘 +0.2)';
  const r1 = [{ name: '일하러 가기', id: 'work', text }];
  varyResults(g, rngOf(g), r1);
  if (r1[0].text !== text) fail('tail on first sight', r1[0].text);
  const tails = new Set(), rests = new Set();
  for (let i = 0; i < 40; i++) {
    g.date.month = (i % 12) + 1; if (i % 12 === 11) g.date.year++;
    const r = [{ name: '일하러 가기', id: 'work', text }, { name: '쉬기', id: 'rest', text: '늦잠을 잤다.' }];
    varyResults(g, rngOf(g), r);
    // 55단계: 쉬기도 두 번째부터 꼬리가 붙는다 (첫 바퀴는 처음 보는 글)
    if (i > 0 && r[1].text === '늦잠을 잤다.') fail('no tail on rest', i);
    checkText('rest tail', r[1].text); rests.add(r[1].text);
    if (!r[0].text.endsWith('(힘 +0.2)')) fail('gains not last', r[0].text);
    if (r[0].text === text) fail('no tail on repeat');
    checkText('tail', r[0].text); tails.add(r[0].text);
  }
  if (tails.size < 34) fail('tails repeat', tails.size);
  if (rests.size < 38) fail('rest tails repeat', rests.size);
  for (const cat of ['work', 'trade', 'train', 'rest', 'jail', 'visit', 'lodge']) for (let i = 0; i < 30; i++) { const a = fresh(); a.year = null; checkText(`tail ${cat}`, tailFor(g, makeRng({ s: i }), cat, a)); }
}

console.log(bad ? `arctest: ${bad} problems` : `arctest OK (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
process.exit(bad ? 1 : 0);
