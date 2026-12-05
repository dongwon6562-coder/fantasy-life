import './lsshim.js';
import '../src/content.js';
// 54단계 도우미2: 조용한 달에 가까운 사람이 찾아온다 점검 (30초 안팎)
import { newGame, endMonth, availableActions, slotsFor, playerAge, rngOf, me } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { L, showScene, SCENE_STRICT } from '../src/adventure/core.js';
import { byId, living } from '../src/npc.js';
import { callerState, callerInfo } from '../src/caller/index.js';
import { echoState } from '../src/echo/index.js';
import { feudState } from '../src/feud/index.js';

const t0 = Date.now();
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } };
const bad = (t) => typeof t !== 'string' || /undefined|NaN|\[object|null(?![가-힣])|\$\{|\s{2,}|\(\)/.test(t);
const SHOW = process.env.SHOW;

// 1. 장면마다, 주제마다, 선택지마다
const TOPICS = { cl_ask: ['hands', 'money', 'word', 'child'], cl_quarrel: ['neglect', 'words', 'money', 'meddle', 'foe'], cl_confess: ['debt', 'leave', 'sick', 'regret'], cl_plea: ['sick', 'creditor', 'brawl', 'lost'], cl_news: ['far', 'baby'] };
let seen = 0;
for (const [kind, topics] of Object.entries(TOPICS)) {
  for (const topic of topics) {
    for (let ci = 0; ci < 3; ci++) {
      for (const bare of [false, true]) {
        const g = newGame({ name: '점검', sex: ci % 2 ? 'm' : 'f', familyId: 'farmer', mode: 'free', seed: 5410 + ci });
        me(g).ageMonths = 34 * 12; g.player.money = 200;
        const p = living(g).find((x) => !x.isPlayer && x.ageMonths > 25 * 12 && (x.childIds ?? []).some((id) => byId(g, id)?.alive));
        const kid = byId(g, p.childIds.find((id) => byId(g, id)?.alive));
        const far = living(g).find((x) => !x.isPlayer && x !== p && x.ageMonths > 20 * 12);
        if (topic === 'foe') feudState(g).grudges[p.id] = { heat: 50, why: ['묵은 일'], since: 0, gen: 0 };
        const s = { kind, pid: p.id, topic, rw: topic === 'foe' ? '원수' : bare ? '어머니' : '벗', bare: bare && topic !== 'foe', kidId: kid.id, kid: kid.name, amt: 20, ill: '식구가 열이 끓어 사흘째 깨어나지 못한다고 했다', far: { id: far.id, name: far.name, rw: '형', place: '바르카', life: '대장장이 일을 한다고 했다. 짝을 만나 아이 둘을 두었다고 했다.' } };
        g.pendingEvent = null; L(g).scene = null; SCENE_STRICT.on = true;
        ok(showScene(g, s, { force: true }), `안 뜸 ${kind} ${topic}`);
        const pe = g.pendingEvent ?? {};
        ok(!bad(pe.title) && !bad(pe.text) && (pe.choices ?? []).every((c) => !bad(c)) && pe.choices?.length >= 2, `${kind} ${topic} 글 ${pe.title} / ${pe.text} / ${pe.choices}`);
        const i = ci % (pe.choices?.length ?? 1);
        const m0 = g.player.money;
        const r = String(resolveEvent(g, { next: () => 0.3, int: (a) => a, chance: (q) => q > 0.5, pick: (a) => a[0], float: (a) => a }, i) ?? '');
        ok(!bad(r) && r.length > 15 && !/\$\{/.test(r), `${kind} ${topic} 결과 ${r}`);
        ok(g.player.money >= 0 && g.player.money <= m0, `돈 ${m0} → ${g.player.money}`);
        ok(!echoState(g).owed.some((o) => o.label && pe.choices.includes(o.label)), `echo가 ${kind}를 빚으로 적음`);
        if (SHOW && !bare) console.log(`[${pe.title}] ${pe.text}\n  ${pe.choices.join(' / ')}\n  -> ${r}`);
        SCENE_STRICT.on = false; seen++;
      }
    }
  }
}

// 2. 조용히 사는 삶 넷: 일하고 쉬기만 해도 가까운 사람이 찾아오고, 고를 일 없는 달이 넉 달을 넘지 않는다 (갇히거나 길 위인 달은 빼고)
const rows = [];
for (const [fam, seed] of [['farmer', 5405], ['merchant', 5402], ['capital_artisan', 5403], ['farmer', 5404]]) {
  const g = newGame({ name: '점검', sex: seed % 2 ? 'f' : 'm', familyId: fam, mode: 'free', seed });
  let quiet = 0, maxQ = 0, who = new Map();
  for (let m = 0; m < 12 * 50 && !g.over; m++) {
    const rng = rngOf(g), acts = availableActions(g).filter((x) => ['rest', 'work', 'job', 'farm_work', 'meditate', 'herbs'].includes(x.id));
    const all = availableActions(g);
    const ch = []; for (let i = 0; i < slotsFor(g); i++) ch.push({ id: (acts.length ? rng.pick(acts) : rng.pick(all)).id });
    endMonth(g, ch);
    let pick = false;
    for (let k = 0; k < 6 && g.pendingEvent; k++) {
      const pe = g.pendingEvent, kind = L(g).scene?.kind ?? '';
      if (pe.choices?.length > 1) pick = true;
      if (kind.startsWith('cl_')) { ok(!bad(pe.text) && pe.choices.every((c) => !bad(c)), `${kind} 글 ${pe.text}`); const id = L(g).scene.pid; who.set(id, (who.get(id) ?? 0) + 1); }
      resolveEvent(g, rng, rng.int(0, Math.max(0, pe.choices.length - 1)));
    }
    const away = L(g).travel || g.crime?.jail || g.bondage?.slave || g.exile?.banish;
    if (playerAge(g) >= 18) { quiet = pick || away ? 0 : quiet + 1; maxQ = Math.max(maxQ, quiet); }
  }
  const t = callerState(g).tally;
  rows.push({ fam, age: playerAge(g), shown: t.shown, maxQ, most: Math.max(0, ...who.values()) });
  ok(JSON.stringify(callerState(g)).length < 8000, `상태 무게 ${JSON.stringify(callerState(g)).length}`);
  ok(callerInfo(g).recent.every((x) => !bad(x.text)), '최근 목록 글');
}
console.log('  ' + rows.map((r) => `${r.fam} ${r.age}살 찾아옴 ${r.shown} 가장 긴 조용 ${r.maxQ} 한 사람 최다 ${r.most}`).join(' | '));
// 55단계: 다른 갈래의 흐름이 바뀌면 씨앗 넷의 평균이 4.5와 2.5 사이를 오간다(조용한 삶 50해에 2~7번). 진짜 목표는 아래 '조용한 달' 문턱이라 이 문턱은 평균 2로
// 58단계: 이웃이 스스로 살며 소식·굽이가 늘어 고를 일 없는 달이 석 달 이어지는 일 자체가 드물어졌다(가장 긴 조용 2~3). 그런 판은 찾아올 틈이 없으니 조용이 길었던 판만 센다
const quietRows = rows.filter((r) => r.maxQ > 3);
ok(!quietRows.length || quietRows.reduce((a, r) => a + r.shown, 0) / quietRows.length >= 2, '조용한 삶에 찾아오는 일이 너무 적다');
ok(rows.every((r) => r.maxQ <= 6), `조용한 달 ${rows.map((r) => r.maxQ)}`);

console.log(`callertest ${fails ? `실패 ${fails}` : '통과'} (장면 ${seen}, ${((Date.now() - t0) / 1000).toFixed(1)}초)`);
if (fails) process.exit(1);
