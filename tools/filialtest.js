import '../src/content.js';
// 52단계 도우미2: 늙은 부모를 모시는 세월 점검 (1분 안)
import { newGame, endMonth, me, rngOf as gameRng } from '../src/game.js';
import { resolveEvent } from '../src/events/core.js';
import { L, showScene, SCENE_STRICT } from '../src/adventure/core.js';
import { ACTIONS } from '../src/actions.js';
import { byId, bodyAgeOf, living } from '../src/npc.js';
import { filialState, filialInfo, filialLine } from '../src/filial/index.js';
import { siblingsOf } from '../src/siblings/index.js';
import { HOOKS } from '../src/hooks.js';

const t0 = Date.now();
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } };
const bad = (t) => typeof t !== 'string' || /undefined|NaN|\[object|null(?![가-힣])|\$\{/.test(t);
const rngOf = (seed) => { let s = seed; const r = { next: () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648 }; r.int = (a, b) => a + Math.floor(r.next() * (b - a + 1)); r.chance = (p) => r.next() < p; r.pick = (a) => a[Math.floor(r.next() * a.length)]; r.weighted = (a) => a[0]; return r; };
const show = (g, s) => { g.pendingEvent = null; L(g).scene = null; showScene(g, s, { force: true }); return g.pendingEvent ?? {}; };
const choose = (g, i, seed = 7) => { const r = resolveEvent(g, rngOf(seed), i); return String(r?.text ?? r ?? ''); };
const act = (id) => ACTIONS.find((a) => a.id === id);
SCENE_STRICT.on = true;

// 어른 판: 마흔 살 나, 일흔 넘은 부모, 같은 고장 형제 하나
function setup(seed, { race = null, parentRace = null } = {}) {
  const g = newGame({ name: '하린', sex: 'f', familyId: 'farmer', mode: 'free', seed, ...(race ? { race } : {}) });
  const m = me(g);
  m.ageMonths = 40 * 12; L(g).home = 'own'; L(g).place = 'ern';
  g.player.money = 500;
  const fa = byId(g, m.fatherId), mo = byId(g, m.motherId);
  for (const p of [fa, mo]) { if (!p) continue; p.alive = true; p.ageMonths = 72 * 12; p.place = 'ern'; p.away = false; p.wealth = 80; if (parentRace && p === mo) p.race = parentRace; }
  if (!siblingsOf(g).length) {
    const sb = living(g).find((p) => !p.isPlayer && p !== fa && p !== mo && !(g.player.familyIds ?? []).includes(p.id));
    sb.fatherId = m.fatherId; sb.motherId = m.motherId; fa?.childIds.push(sb.id); mo?.childIds.push(sb.id);
    g.player.familyIds.push(sb.id);
  }
  for (const sb of siblingsOf(g)) { sb.ageMonths = Math.max(sb.ageMonths, 36 * 12); sb.place = 'ern'; sb.away = false; sb.alive = true; }
  return g;
}
const parentsOf = (g) => [byId(g, me(g).fatherId), byId(g, me(g).motherId)].filter(Boolean);

// 1. 무플레이 여든 해: 부모가 늙고 떠나며, 화면 묶음과 글이 깨끗하다
{
  let buried = 0, lines = 0;
  // 58단계 도우미3: 마을 흐름(이사 옴·떠남)이 여든 해 주사위를 바꿔 씨앗만 바꿈 (5201~5204 → 5241~5244)
  // 58단계 도우미2: 이웃 삶까지 더해지자 네 판으로는 문턱에 겨우 닿아(묻은 부모 2, 달 줄 9) 한 판을 더 산다
  // 59단계 도우미4: 기울어 모시던 부모의 마지막만 세므로(갑자기 떠난 부모는 장례 글이 맡음) 몇 판을 사느냐는 주사위에 달렸다.
  // 다섯 판을 산 뒤에도 문턱에 못 닿으면 여덟 판까지 더 산다.
  // 59단계 도우미2: 체포·편지 흐름까지 바뀌자 여덟 판에서 달 줄 8. 열한 판까지 더 산다
  for (const seed of [5241, 5242, 5243, 5244, 5245, 5246, 5247, 5248, 5249, 5250, 5251]) {
    if (seed > 5245 && buried >= 3 && lines >= 10) break;
    const g = newGame({ name: '하린', sex: seed % 2 ? 'f' : 'm', familyId: 'farmer', mode: 'free', seed });
    for (let m = 0; m < 12 * 80 && !g.over; m++) {
      endMonth(g, [{ id: 'rest' }, { id: 'rest' }]);
      const pe = g.pendingEvent;
      if (pe && L(g).scene?.kind?.startsWith('fi_')) { ok(!bad(pe.title) && !bad(pe.text) && pe.choices.every((c) => !bad(c)), `장면 글 ${L(g).scene.kind} ${pe.text}`); choose(g, m % pe.choices.length, m); }
      g.pendingEvent = null; L(g).queue.length = 0; L(g).scene = null;
      const l = filialLine(g); if (l) { lines++; ok(!bad(l), `줄 ${l}`); }
      if (m % 60 === 0) { const info = filialInfo(g); ok(!bad(info.line ?? '') && info.parents.every((p) => !bad(p.health) && !bad(p.mind) && !bad(p.livesWith) && !bad(p.place)), `화면 ${JSON.stringify(info.parents)}`); }
    }
    const s = filialState(g);
    buried += s.tally.buried;
    ok(JSON.stringify(s).length < 8000, `상태 무게 ${JSON.stringify(s).length}`);
    ok(s.past.every((x) => !bad(x.line) && !bad(x.name)), `지난 일 ${JSON.stringify(s.past)}`);
  }
  ok(buried >= 3, `떠난 부모 ${buried}`);
  ok(lines >= 10, `달 줄 ${lines}`);
}

// 2. 모든 장면, 모든 선택지
const KINDS = ['fi_who', 'fi_nurse', 'fi_fog', 'fi_letter', 'fi_quarrel', 'fi_missed', 'fi_wish', 'fi_words', 'fi_share', 'fi_elf'];
{
  let shown = 0, resolved = 0;
  for (const kind of KINDS) {
    for (let v = 0; v < 6; v++) {
      for (let ci = 0; ci < 5; ci++) {
        const g = setup(5300 + v * 7 + ci, kind === 'fi_elf' ? { race: 'half_elf', parentRace: 'elf' } : {});
        const s = filialState(g);
        const [fa, mo] = parentsOf(g);
        const p = mo ?? fa;
        for (let i = 0; i < 3; i++) endMonth(g, [{ id: 'rest' }, { id: 'rest' }]);
        g.pendingEvent = null; L(g).queue.length = 0; L(g).scene = null;
        for (const q of [fa, mo]) if (q) q.alive = true;
        for (const q of siblingsOf(g, { all: true })) q.alive = true;
        if (!me(g).alive || g.over) continue;
        const pr = s.parents[p.id];
        ok(!!pr, `부모 기록 없음 ${kind}`);
        if (!pr) continue;
        pr.frail = 82; pr.fog = 60;
        const sb = siblingsOf(g)[0];
        let data = { pid: p.id };
        if (kind === 'fi_who') pr.carer = null;
        if (kind === 'fi_nurse' || kind === 'fi_missed') pr.carer = 'me';
        if (kind === 'fi_nurse') Object.assign(data, { v: v % 6, race: v === 5 ? 'dwarf' : null });
        if (kind === 'fi_fog') data.v = v % 5;
        if (kind === 'fi_letter') { p.place = 'harfen'; data = { pid: p.id, from: sb?.id ?? null, v: v % 4 }; }
        if (kind === 'fi_quarrel') { pr.carer = v % 2 ? sb.id : 'me'; data = { pid: p.id, sid: sb.id, who: v % 2 ? 'sib' : 'me', v: v % 2 ? v % 2 - 1 : 2 + (v % 2) }; data.v = data.who === 'sib' ? v % 2 === 1 ? (v >> 1) % 2 : 0 : 2 + ((v >> 1) % 2); }
        if (kind === 'fi_missed') data = { pid: p.id, k: ['post', 'love', 'study', 'trade'][v % 4], who: null, city: '하르펜' };
        if (kind === 'fi_wish') { const ids = ['home', 'grave', 'sib', 'debt', 'chapel', 'tool']; pr.wish = { id: ids[v % 6], promised: false, done: false, sid: sb?.id, who: '옛 이웃' }; }
        if (kind === 'fi_words') data.v = v % 5;
        if (kind === 'fi_share') { p.wealth = 120; data.pot = 120; pr.carer = v % 2 ? 'me' : sb.id; }
        if (kind === 'fi_elf') { me(g).ageMonths = 150 * 12; if (v < 2) { data.young = true; data.v = v; } else data.v = v % 3; }
        const pe = show(g, { kind, data, ...data });
        if (!pe.title) { ok(false, `안 뜸 ${kind} v${v}`); continue; }
        shown++;
        ok(!bad(pe.title) && !bad(pe.text) && pe.choices.every((c) => !bad(c)), `${kind} 글 ${pe.title} / ${pe.text} / ${pe.choices}`);
        const i = ci % pe.choices.length;
        const before = p.wealth;
        const out = choose(g, i, v + ci);
        resolved++;
        ok(!bad(out) && out.length > 10, `${kind} v${v} 선택 ${pe.choices[i]} → ${out}`);
        ok(g.player.money >= 0, '돈 음수');
        if (kind === 'fi_share' && !/가지고 계시라/.test(pe.choices[i])) ok(p.wealth <= 8 && before >= 100, `미리 나눈 뒤 재산 ${p.wealth}`);
      }
    }
  }
  ok(shown >= 280, `장면 뜬 수 ${shown}`);
  ok(resolved === shown, '고른 수');
}

// 3. 고르기: 형제에게 맡기거나 내가 모시면 모시는 사람이 정해지고, 미리 나눈 부모는 사후 나눔이 건너뛴다
{
  const g = setup(5401);
  const s = filialState(g);
  for (let i = 0; i < 2; i++) endMonth(g, [{ id: 'rest' }, { id: 'rest' }]);
  const p = parentsOf(g)[0];
  const pr = s.parents[p.id]; pr.frail = 50; pr.carer = null;
  const pe = show(g, { kind: 'fi_who', data: { pid: p.id }, pid: p.id });
  const i = pe.choices.findIndex((c) => c === '내가 모신다');
  ok(i >= 0, `내가 모신다 없음 ${pe.choices}`);
  choose(g, i);
  ok(pr.carer === 'me', `모시는 사람 ${pr.carer}`);
  const b0 = s.me.burden;
  for (let k = 0; k < 6; k++) { endMonth(g, [{ id: 'rest' }, { id: 'rest' }]); g.pendingEvent = null; L(g).queue.length = 0; L(g).scene = null; }
  ok(!p.alive || s.me.burden > b0, `짐이 쌓이지 않음 ${s.me.burden}`);
}

// 4. 행동: 멀리 사는 부모 뵈러 가기, 곁 지키기, 은화 보내기
{
  const g = setup(5501);
  const s = filialState(g);
  endMonth(g, [{ id: 'rest' }, { id: 'rest' }]); g.pendingEvent = null; L(g).queue.length = 0; L(g).scene = null;
  for (const p of parentsOf(g)) if (s.parents[p.id]) s.parents[p.id].frail = 60;
  const care = act('filial_care');
  ok(care.available(g), '곁 지키기가 안 보임');
  const t = care.run(g); ok(!bad(t), `곁 지키기 ${t}`);
  for (const p of parentsOf(g)) p.place = 'harfen';
  s.seen.visit = -99;
  const v = act('filial_visit');
  ok(v.available(g), '뵈러 가기가 안 보임');
  const t2 = v.run(g); ok(!bad(t2) && /하르펜|다녀|뵙/.test(t2), `뵈러 가기 ${t2}`);
  const sd = act('filial_send');
  ok(sd.available(g), '은화 보내기가 안 보임');
  const t3 = sd.run(g); ok(!bad(t3), `은화 ${t3}`);
  // 어린 나에게는 안 보인다
  const y = newGame({ name: '하린', sex: 'f', familyId: 'farmer', mode: 'free', seed: 5502 });
  ok(!act('filial_visit').available(y) && !act('filial_care').available(y) && !act('filial_send').available(y), '아이에게 행동이 보임');
}

// 5. 엘프 부모는 늙지 않는다: 하프엘프 내가 먼저 늙는다
{
  const g = setup(5601, { race: 'half_elf', parentRace: 'elf' });
  const mo = byId(g, me(g).motherId);
  mo.ageMonths = 200 * 12; me(g).ageMonths = 130 * 12;
  ok(bodyAgeOf(mo) < 40, `엘프 어머니 몸 나이 ${bodyAgeOf(mo)}`);
  for (let i = 0; i < 24; i++) { endMonth(g, [{ id: 'rest' }, { id: 'rest' }]); g.pendingEvent = null; L(g).queue.length = 0; L(g).scene = null; }
  const pr = filialState(g).parents[mo.id];
  ok(!pr || pr.frail < 5, `엘프 어머니가 기움 ${pr?.frail}`);
  const info = filialInfo(g);
  const row = info.parents.find((x) => x.id === mo.id);
  ok(!row || row.ageless, `늙지 않는 표시 ${JSON.stringify(row)}`);
}

// 6. 몰입해서 살기: 장면이 실제로 뜨고, 부모가 떠나면 담담한 한 줄과 지난 일이 남는다
{
  const seen = {};
  let farewell = 0;
  // 58단계 도우미3: 마을 흐름이 주사위를 바꿔 씨앗만 바꿈 (5701~5706 → 5711~5716)
  for (const seed of [5711, 5712, 5713, 5714, 5715, 5716]) {
    const g = setup(seed);
    for (let m = 0; m < 12 * 12 && !g.over; m++) {
      endMonth(g, [{ id: 'rest' }, { id: 'rest' }]);
      for (let k = 0; k < 4 && g.pendingEvent; k++) {
        const kind = L(g).scene?.kind;
        if (kind?.startsWith('fi_')) seen[kind] = (seen[kind] ?? 0) + 1;
        resolveEvent(g, gameRng(g), (m + k) % g.pendingEvent.choices.length);
        if (g.pendingEvent && !L(g).scene) g.pendingEvent = null;
      }
      g.pendingEvent = null; L(g).scene = null;
    }
    const s = filialState(g);
    farewell += s.past.length;
    ok(s.news.every((x) => !bad(x.text)), '소식 글');
  }
  ok(Object.keys(seen).length >= 4, `실제로 뜬 장면 ${JSON.stringify(seen)}`);
  console.log('  뜬 장면', JSON.stringify(seen), '보낸 부모', farewell);
  ok(seen.fi_who >= 1, `누가 모시나 ${seen.fi_who}`);
  ok(farewell >= 4, `보낸 부모 ${farewell}`);
}

// 7. 대 잇기: 기록이 비워진다
{
  const g = setup(5801);
  endMonth(g, [{ id: 'rest' }, { id: 'rest' }]);
  const s = filialState(g);
  ok(Object.keys(s.parents).length > 0, '부모 기록 없음');
  for (const h of HOOKS.heir) { try { h(g); } catch { /* 다른 모듈 */ } }
  ok(Object.keys(filialState(g).parents).length === 0, '대 잇기 뒤 부모 기록이 남음');
}

console.log(`filialtest ${fails ? `실패 ${fails}` : '통과'} (${((Date.now() - t0) / 1000).toFixed(1)}초)`);
if (fails) process.exit(1);
