import './lsshim.js';
import '../src/content.js';

// 53단계 되풀이와 먼 소식, 문 두드리기 점검 (도우미스레드3). 1분 안.
import { newGame, endMonth, availableActions, slotsFor, rngOf, playerAge } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { L, showScene, SCENE_STRICT, queueScene } from '../src/adventure/core.js';
import { HOOKS } from '../src/hooks.js';
import { makeRng } from '../src/rng.js';
import { crimeState } from '../src/crime.js';
import { encodeSave, decodeSave } from '../src/save.js';
import { newsNear, sortNews, placesIn, newsAct } from '../src/rumor/near.js';
import { freshLines, pickFresh, seenRecently, markSeen } from '../src/rumor/seldom.js';
import { doorsFor } from '../src/rumor/knock.js';
import { todayLines, renderToday } from '../src/ui/today.js';
import { sceneLine } from '../src/senses/index.js';
import { worldSummary } from '../src/world.js';
import { famineLine, natureLine, natureInfo } from '../src/nature/index.js';
import { trackRuns, phaseOf } from '../src/rumor/phase.js';
import { rumorInfo } from '../src/rumor/index.js';
import { M as MY, makeCase } from '../src/mystery/core.js';
import { mysteryStatus } from '../src/mystery/index.js';
import { frontierLine, frontierInfo } from '../src/frontier/index.js';
import { FS } from '../src/frontier/state.js';
import { spendInfo, spendStatus, SP, bigPrice } from '../src/spend/index.js';
import { realmState } from '../src/realms/index.js';
import { AG, genInfo, changedLines } from '../src/aftergen/index.js';
import { heirsOf, becomeHeir } from '../src/heir.js';
import { TF, townInfo, townLine } from '../src/townflow/index.js';
import { living } from '../src/npc.js';
import { EVENTS } from '../src/events/core.js';
import { skyEvent } from '../src/stars/index.js';
import { OS } from '../src/omen/state.js';
import { ACTIONS } from '../src/actions.js';
import { SCENES } from '../src/adventure/core.js';

const T0 = Date.now();
SCENE_STRICT.on = true;
let fail = 0;
const check = (ok, msg) => { if (!ok) { fail++; console.log('FAIL', msg); } };
const BAD = /undefined|NaN|\[object|null(?![가-힣])|\(으\)|을\(를\)|이\(가\)/;
const mk = (seed = 53) => newGame({ name: '하린', sex: 'f', familyId: 'farmer', mode: 'free', seed });
const grown = (g, y) => { for (const p of g.people) p.ageMonths += y * 12; g.date.year += y; (g.flags ??= {}).adult = true; };
const stay = (g, place) => { L(g).place = place; L(g).travel = null; crimeState(g).jailed = null; g.pendingEvent = null; L(g).scene = null; L(g).queue = []; };
const next = (g) => { g.date.month = g.date.month % 12 + 1; if (g.date.month === 1) g.date.year += 1; };

// 1. 가까운 소식 가리기
{
  const g = mk(); grown(g, 20); stay(g, 'ern');
  check(newsNear(g, { text: '하르펜에서 돌림병이 돌기 시작했다는 소식이 들려온다.', rel: 60 }), '이웃 고장은 가깝다');
  check(newsNear(g, { text: '강 유역에 늪 열병이 돈다는 소식이 들려온다.', rel: 60 }), '내 나라 땅 묶음은 가깝다');
  check(!newsNear(g, { text: '천룡 산맥에 기침병이 돈다는 소식이 들려온다.', rel: 60 }), '남의 나라 산맥은 멀다');
  check(!newsNear(g, { text: '이 달 성도 솔라리스에서 마상 시합이 열린다.', rel: 60 }), '성도 솔라리스는 멀다');
  check(newsNear(g, { text: '성도 솔라리스에 사는 동생이 아이를 낳았다.', rel: 90 }), '내 사람 일은 멀어도 가깝다');
  check(newsNear(g, { text: '조종이 울렸다. 국왕께서 승하하셨다.', rel: 60 }), '이름 없는 우리 나라 일은 가깝다');
  check(placesIn('순례의 마을 아벨에서').length === 1, '긴 이름과 끝 낱말을 두 번 세지 않는다');
  const S = sortNews(g, [{ text: '천룡 산맥의 혹한이 끝났다고 한다.', rel: 60 }, { text: '먼 드워프 왕국 왕이 죽었다. 산악 왕국이 상복을 입었다.', rel: 60, big: true }, { text: '에른 마을 우물이 말랐다.', rel: 60 }]);
  check(S.near.length === 1 && S.farBig.length === 1 && S.farFold.length === 1, `줄 세우기 ${JSON.stringify(S).slice(0, 200)}`);
  // 할 일 꼬리
  check(newsAct(g, '하르펜에서 돌림병이 돈다', new Set(['health_tend'])) === 'health_tend', '돌림병 소식 → 병자 돌보기');
  check(newsAct(g, '하르펜에서 돌림병이 돈다', new Set()) == null, '할 수 없는 일은 붙이지 않는다');
}

// 2. 되풀이 막기
{
  const g = mk(2); grown(g, 20); stay(g, 'ern');
  const a = freshLines(g, ['가', '나', '다', '라'], 2), b = freshLines(g, ['가', '나', '다', '라'], 2);
  check(a.join() === '가,나' && b.join() === '가,나', `같은 달엔 같은 줄 ${a} ${b}`);
  next(g);
  const c = freshLines(g, ['가', '나', '다', '라'], 2);
  check(c.join() === '다,라', `다음 달엔 본 줄을 건너뛴다 ${c}`);
  next(g);
  const d = freshLines(g, ['가', '나'], 2);
  check(d.length === 1, '다 본 줄뿐이면 하나만');
  for (let i = 0; i < 20; i++) next(g);
  check(!seenRecently(g, '가', 18), '한 해 반이 지나면 다시 새 줄');
  const rng = makeRng({ s: 1 }), seen = new Set();
  for (let i = 0; i < 5; i++) { next(g); seen.add(pickFresh(g, ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ'], rng)); }
  check(seen.size === 5, `pickFresh는 다 쓰기 전엔 되풀이하지 않는다 ${[...seen]}`);
  // 감옥 풍경 줄은 달마다 바뀐다
  const j = mk(3); grown(j, 20); stay(j, 'harfen'); crimeState(j).jailed = { place: 'harfen', months: 12 };
  const lines = new Set(); for (let i = 0; i < 12; i++) { next(j); const l = sceneLine(j); if (l) lines.add(l); }
  check(lines.size >= 4, `감옥 풍경 줄 ${lines.size}가지`);
  // 화면: 풍경은 한 달에 최대 셋, 연속 두 달에 똑같은 줄이 다 같지는 않다
  const h = mk(4); grown(h, 25); stay(h, 'harfen');
  const l1 = todayLines(h).lead.join('|'); next(h); const l2 = todayLines(h).lead.join('|');
  check(l1 && l2 && l1 !== l2, `풍경이 다음 달에 그대로 되풀이되지 않는다\n  ${l1}\n  ${l2}`);
  const html = renderToday(h, {});
  check(typeof html === 'string' && !BAD.test(html.replace(/<[^>]+>/g, '')), '오늘 카드 글');
  h.news = [{ text: '천룡 산맥의 혹한이 끝났다고 한다.', rel: 60 }, { text: '하르펜에서 돌림병이 돈다는 소식이 들려온다.', rel: 60 }];
  const html2 = renderToday(h, {});
  check(/먼 소식 1가지/.test(html2), '먼 소식은 접힌다');
  // 저장 왕복
  const back = decodeSave(encodeSave(h));
  check(JSON.stringify(back.lineSeen) === JSON.stringify(h.lineSeen), '본 줄 기록이 저장된다');
}

// 3. 문 두드리기
{
  const g = mk(5); grown(g, 20); stay(g, 'harfen'); g.player.money = 300;
  const doors = doorsFor(g);
  check(doors.length >= 3 && doors.every((a) => !a.crime && !/^(crime|jail|bondage)/.test(a.id)), `문 후보 ${doors.map((a) => a.id).slice(0, 10)}`);
  g.knock.at = -999; g.knock.pid = g.player.id;
  // 다른 갈래가 먼저 장면을 채우는 달이 있어, 몇 번 돌린다 (조용한 달을 기다림)
  for (let i = 0; i < 6 && !L(g).queue.some((s) => s.kind === 'kn_door'); i++) { L(g).queue = []; g.pendingEvent = null; for (const f of HOOKS.afterMonth) f(g, makeRng({ s: i })); }
  const q = L(g).queue.find((s) => s.kind === 'kn_door');
  check(!!q, '오래 조용하면 문을 두드린다');
  if (q) {
    for (const key of ['none', 'go']) {
      stay(g, 'harfen'); g.player.money = 300; queueScene(g, 'kn_door', { act: q.act });
      const s = L(g).queue.splice(L(g).queue.findIndex((x) => x.kind === 'kn_door'), 1)[0];
      check(showScene(g, s, { force: true }), '문 장면이 뜬다');
      const pe = g.pendingEvent;
      check(!BAD.test(pe.text) && !BAD.test(pe.title), `문 글: ${pe.text}`);
      const out = resolveEvent(g, makeRng({ s: 2 }), s.choices.findIndex((c) => c.key === key));
      check(typeof out === 'string' && !BAD.test(out), `문 결과(${key}): ${out}`);
    }
    check(!doorsFor(g).some((a) => a.id.split('_')[0] === q.act.split('_')[0]), '두드린 갈래는 다시 두드리지 않는다');
  }
  const kid = mk(6); grown(kid, 12); stay(kid, 'ern'); kid.knock.at = -999; kid.knock.pid = kid.player.id;
  for (const f of HOOKS.afterMonth) f(kid, makeRng({ s: 1 }));
  check(!L(kid).queue.some((s) => s.kind === 'kn_door'), '열여섯 전엔 두드리지 않는다');
  // 짧은 삶: 열 해에 문이 몇 번
  const p = mk(7); grown(p, 18); stay(p, 'ern'); p.player.money = 200;
  let knocks = 0;
  for (let m = 0; m < 120 && !p.over; m++) {
    const acts = availableActions(p), rng = rngOf(p), ch = [];
    for (let i = 0; i < slotsFor(p); i++) ch.push({ id: rng.pick(acts.filter((a) => /^(work|rest|herbs|day_labor)$/.test(a.id)).concat(acts.slice(0, 1))).id });
    endMonth(p, ch);
    for (let k = 0; k < 6 && p.pendingEvent; k++) {
      const pe = p.pendingEvent; if (pe.id === 'life_scene' && L(p).scene?.kind === 'kn_door') knocks++;
      check(!BAD.test(pe.text), `플레이 글: ${pe.text}`);
      resolveEvent(p, rngOf(p), 0);
    }
  }
  check(knocks >= 4 && knocks <= 12, `열 해에 문 두드림 ${knocks}번`);
}

// 54단계: 오래 가는 세상 일은 시작·한창·지침·끝 무렵으로, 정세·흉년 줄이 달마다 똑같지 않게
{
  check(phaseOf(1) === 'start' && phaseOf(5) === 'peak' && phaseOf(20) === 'tired' && phaseOf(8, true) === 'end', '단계 가르기');
  const g = mk(54); grown(g, 20); stay(g, 'ern');
  const r = g.realm; r.balhart.war = true; r.balhart.warMonths = 0; r.balhart.front = 0;
  g.world.famine = true; g.world.famineMonths = 30; r.king.health = 10;
  const seenW = new Set(), seenF = new Set(), phases = new Set();
  for (let m = 0; m < 40; m++) {
    g.date.month += 1; if (g.date.month > 12) { g.date.month = 1; g.date.year += 1; }
    r.balhart.warMonths = m; r.balhart.front = m > 34 ? 7 : 0; g.world.famineMonths = 40 - m;
    trackRuns(g);
    const war = worldSummary(g).find((x) => x.startsWith('발하르트')), king = worldSummary(g).find((x) => x.startsWith('국왕'));
    check(/전쟁/.test(war) && !BAD.test(war), `전쟁 줄: ${war}`);
    check(/위독/.test(king) && !BAD.test(king), `왕 줄: ${king}`);
    seenW.add(war);
    const f = famineLine(g), nl = natureLine(g);
    check(/흉년|흉년/.test(f + nl) && !BAD.test(f) && !BAD.test(nl), `흉년 줄: ${f} | ${nl}`);
    seenF.add(f);
    phases.add(/막 터졌다|첫머리/.test(war) ? 'start' : /끝 무렵/.test(war) ? 'end' : /해째/.test(war) ? 'tired' : 'peak');
  }
  check(phases.size === 4, `전쟁 줄이 네 단계를 지난다 ${[...phases]}`);
  check(seenW.size >= 10, `마흔 달 전쟁 줄 갈래 ${seenW.size}`);
  check(seenF.size >= 7, `마흔 달 흉년 줄 갈래 ${seenF.size}`);
  r.succession = 'civilwar'; r.civilWarMonths = 5;
  check(!worldSummary(g).some((x) => /내전: 내전/.test(x)), '내전 줄이 겹치지 않는다');
  // 철 하늘 줄: 한 해 열두 달, 같은 철 같은 달이라도 해마다 다르게
  const sky = new Set();
  for (let y = 0; y < 3; y++) { g.date.year += 1; g.date.month = 7; sky.add(natureInfo(g).sky); }
  g.world.famine = false; g.nature.active = [];
  const sky2 = new Set();
  for (let y = 0; y < 3; y++) { g.date.year += 1; g.date.month = 7; sky2.add(natureInfo(g).sky); }
  check(sky2.size === 3, `여름 일곱째 달 하늘이 해마다 다르다 ${[...sky2]}`);
  // 축제: 풀이는 처음 한 번, 이듬해부터는 그해의 작은 일
  const h = mk(55); stay(h, 'ern'); h.date.month = 3;
  const feastOf = () => { for (const f of HOOKS.afterMonth) { try { f(h, makeRng({ s: 3 })); } catch {} } return rumorInfo(h).feast; };
  h.date.month = 4; const f1 = feastOf();
  h.date.year += 1; h.date.month = 4; const f2 = feastOf();
  h.date.year += 1; h.date.month = 4; const f3 = feastOf();
  check(f1 && f2 && f3 && f1.name === f2.name, `축제 이름 ${f1?.name} ${f2?.name}`);
  check(f1 && f2 && f1.text !== f2.text && f2.text !== f3.text && !BAD.test(f2.text), `축제 글이 해마다 다르다: ${f1?.text} / ${f2?.text} / ${f3?.text}`);
}

// 55단계: 오래 진전 없는 일은 맺거나 접힌다
{
  const g = mk(55); grown(g, 20); stay(g, 'verden');
  const step = () => { g.date.month += 1; if (g.date.month > 12) { g.date.month = 1; g.date.year += 1; } for (const f of HOOKS.afterMonth) { try { f(g, makeRng({ s: g.date.month })); } catch {} } stay(g, 'verden'); };
  // 풀리지 않은 일: 손대지 않으면 열여덟 달에 흐지부지
  const c = makeCase(g, makeRng({ s: 9 }), 'verden');
  for (let m = 0; m < 7; m++) step();
  check(mysteryStatus(g).open.find((x) => x.id === c.id)?.stalled === true, '손 안 댄 사건은 여섯 달 뒤 stalled');
  for (let m = 0; m < 13; m++) step();
  check(c.state === 'cold', `손 안 댄 사건은 열여덟 달에 식는다 ${c.state}`);
  check(MY(g).log.some((x) => /흐지부지|잊혀|덮었다|묻지 않게/.test(x.text ?? x)), '맺는 한 줄이 기록에');
  // 개척단: 0집은 한 해 뒤 흩어진다, 손대면 다시 센다
  const F = FS(g); F.party = { site: Object.keys(F.sites)[0], settlers: 0, food: 0, tools: false, guards: false, legal: true, going: false };
  step();
  check(!!frontierLine(g), '갓 꾸린 개척단 줄');
  for (let m = 0; m < 7; m++) step();
  check(!frontierLine(g) && frontierInfo(g).party?.stalled, `여섯 달 손 안 댄 개척단은 이번 달 줄에서 빠진다 ${frontierLine(g)}`);
  for (let m = 0; m < 6; m++) step();
  check(!F.party, '0집 개척단은 한 해 뒤 흩어진다');
  F.party = { site: Object.keys(F.sites)[0], settlers: 10, food: 3, tools: false, guards: false, legal: true, going: false };
  for (let m = 0; m < 20; m++) step();
  check(!!F.party, '모은 집이 있으면 더 기다린다');
  for (let m = 0; m < 20; m++) step();
  check(!F.party, '세 해 손대지 않으면 열 집도 흩어진다');
}

// 56단계: 같은 사건이 해마다 치지 않고 잃을 것을 고른다, 모은 돈을 쓸 큰 곳
{
  const scene = (g, kind, data, key) => {
    queueScene(g, kind, data);
    const s = L(g).queue.splice(L(g).queue.findIndex((x) => x.kind === kind), 1)[0];
    check(showScene(g, s, { force: true }), `${kind} 장면이 뜬다`);
    const pe = g.pendingEvent;
    check(!BAD.test(pe.text) && !BAD.test(pe.title), `${kind} 글: ${pe.text}`);
    const i = key == null ? 0 : s.choices.findIndex((c) => c.key === key);
    const out = resolveEvent(g, makeRng({ s: 3 }), i);
    check(typeof out === 'string' && !BAD.test(out), `${kind} 결과(${key}): ${out}`);
    return { pe, s };
  };
  // 이단심문관: 잃을 것이 고르기마다 붙고, 서약하면 다섯 해 쉰다
  const g = mk(56); grown(g, 20); stay(g, 'solaris'); L(g).job = { id: 'porter', place: 'solaris' }; g.player.money = 100;
  const { pe } = scene(g, 'realm_inquisitor', {}, 'vow');
  check(pe.stake?.includes('일자리') && pe.loses?.length === pe.choices.length && pe.loses.every((x) => typeof x === 'string'), `심문관 stake/loses ${JSON.stringify([pe.stake, pe.loses])}`);
  check(realmState(g).calmUntil?.realm_inquisitor === 60 && L(g).job, '서약하면 일을 지키고 다섯 해 쉰다');
  // spendInfo 모양
  stay(g, 'milles'); g.player.money = 2000;
  const list = spendInfo(g);
  check(list.length >= 6 && list.every((x) => x.id && x.name && x.cost > 0 && typeof x.can === 'boolean' && typeof x.open === 'boolean' && x.where && x.act), `spendInfo 모양 ${JSON.stringify(list[0])}`);
  check(list.some((x) => x.id === 'manor' && x.open && x.can), '들판 마을에서 장원 세가 열린다');
  // 장원: 다섯 해 소작료를 받고 돌려준다. 받는 돈은 세의 0.8~2.2배
  scene(g, 'spend_manor', { place: 'milles' }, 'small');
  const m = SP(g).manor;
  check(m && g.player.money === 2000 - m.paid, `작은 장원 세 ${m?.paid}`);
  check(!spendInfo(g).some((x) => x.id === 'manor'), '세 든 동안은 목록에서 빠진다');
  for (let k = 0; k < 61 && SP(g).manor; k++) { next(g); stay(g, 'milles'); for (const f of HOOKS.afterMonth) { try { f(g, makeRng({ s: k })); } catch {} } }
  check(!SP(g).manor && m.got >= m.paid * 0.8 && m.got <= m.paid * 2.2, `다섯 해 소작료 ${m.got} / 세 ${m.paid}`);
  if (process.env.V) console.log("장원", m.paid, m.got, m.years);
  check(spendStatus(g).manor === null, '세가 끝나면 장원 줄이 빠진다');
  // 큰 기부: 이름이 새겨지고 연대기에 남고, 한 해는 다시 못 한다
  const h = mk(57); grown(h, 30); stay(h, 'harfen'); h.player.money = 5000; const r0 = L(h).renown ?? 0, c0 = h.chronicle.length;
  scene(h, 'spend_endow', { place: 'harfen' }, 'alms:1000');
  check(SP(h).gifts.length === 1 && SP(h).gifts[0].name && h.chronicle.length > c0 && (L(h).renown ?? 0) >= r0 + 12, `큰 기부 ${JSON.stringify(SP(h).gifts)}`);
  check(!availableActions(h).some((a) => a.id === 'spend_endow'), '큰 기부는 한 해 쉰다');
  // 값은 빵값을 따라 오른다
  h.realm.bread = 1; const p1 = bigPrice(h, 500); h.realm.bread = 1.8; const p2 = bigPrice(h, 500);
  check(p2 > p1 * 1.3, `빵값이 오르면 큰돈 값도 오른다 ${p1}→${p2}`);
}

// 57단계: 대를 넘어 달라진 세상, 가문의 흔적이 돌아온다
{
  const runM = (g, k) => { next(g); for (const f of HOOKS.afterMonth) { try { f(g, makeRng({ s: k })); } catch {} } };
  const show = (g, kind, key) => {
    const i0 = L(g).queue.findIndex((x) => x.kind === kind);
    check(i0 >= 0, `${kind}가 줄에 선다`);
    if (i0 < 0) return null;
    const s = L(g).queue.splice(i0, 1)[0];
    check(showScene(g, s, { force: true }), `${kind} 장면이 뜬다`);
    const pe = g.pendingEvent;
    check(!BAD.test(pe.text) && !BAD.test(pe.title), `${kind} 글: ${pe.text}`);
    const i = key == null ? pe.choices.length - 1 : s.choices.findIndex((c) => c.key === key);
    const out = resolveEvent(g, makeRng({ s: 4 }), Math.max(0, i));
    check(typeof out === 'string' && !BAD.test(out), `${kind} 결과(${key}): ${out}`);
    if (process.env.SHOW) console.log(`[${kind}/${key}] ${pe.text}\n  > ${out}`);
    return pe;
  };
  // 실제로 대를 이으면: 어른 상속자는 곧장 '달라진 것'을 본다
  const g = mk(57); grown(g, 45); stay(g, 'harfen');
  const S = AG(g);
  check(!!S.snap, '첫 대 세상을 찍어 둔다');
  S.snap.bread = 0.8; S.snap.ruler = '옛 왕'; S.snap.era = 0; g.realm.era = Math.max(1, g.realm.era);
  // 이을 자식 하나를 세운다 (집안 사람 하나를 내 자식으로)
  const kid = g.people.find((p) => p.alive && !p.isPlayer && g.player.familyIds.includes(p.id));
  if (kid) { const meP = g.people.find((p) => p.id === g.player.id); meP.childIds = [...(meP.childIds ?? []), kid.id]; if (meP.sex === 'm') kid.fatherId = meP.id; else kid.motherId = meP.id; kid.lastName = meP.lastName; }
  const hh = heirsOf(g).find((p) => p.id === kid?.id) ?? heirsOf(g)[0];
  check(!!hh, '이을 사람이 있다');
  if (hh) {
    hh.ageMonths = Math.max(hh.ageMonths, 20 * 12);
    L(g).ancestors.push({ name: g.player.name, lastName: g.player.lastName, age: 65, cause: '병', gen: L(g).gen }); // 죽음 흐름이 남기는 기록
    becomeHeir(g, rngOf(g), hh); g.pendingEvent = null; L(g).scene = null;
    const pe = show(g, 'gen_world', 'grave');
    check(pe && /시대/.test(pe.text) && /왕좌/.test(pe.text) && /빵/.test(pe.text), `달라진 것에 시대·왕·빵값 ${pe?.text}`);
    check(genInfo(g).lines.length >= 3 && genInfo(g).who, `genInfo ${JSON.stringify(genInfo(g))}`);
    check(AG(g).snap.y === g.date.year, '새 대의 세상을 다시 찍는다');
  }
  // 아이 상속자는 열다섯에 본다
  const c = mk(58); grown(c, 10); stay(c, 'ern');
  AG(c).pending = { snap: { ...AG(c).snap, bread: 2 }, who: '어머니' };
  c.people.find((p) => p.id === c.player.id).ageMonths = 15 * 12;
  runM(c, 1);
  check(L(c).queue.some((x) => x.kind === 'gen_world') || AG(c).pending === null, '열다섯이 되면 달라진 것을 본다');
  // 흔적: 고장에 가면 돌아온다, 갈래마다 고르기마다
  for (const [kind, what, keys] of [['bad', null, ['amend', 'stand', 'leave']], ['good', null, ['claim', 'own', 'leave']], ['gift', 'alms', ['give', 'take', 'leave']], ['gift', 'school', ['take']], ['gift', 'bell', ['give']], ['stone', 'harfen_wall', ['give', 'story', 'leave']]]) {
    for (const key of keys) {
      const h = mk(59); grown(h, 30); stay(h, 'harfen'); h.player.money = 2000;
      const place = kind === 'stone' ? (Object.entries((h.works?.w) ?? {}).length ? 'harfen' : 'harfen') : 'harfen';
      AG(h).marks = [{ kind, place, what: kind === 'stone' ? Object.keys(h.works?.w ?? {})[0] : what, who: '할머니', name: '마르타', gen: 1, y: 540, y0: 538, used: false }];
      AG(h).markAt = -999;
      for (let k = 0; k < 60 && !L(h).queue.some((x) => x.kind === 'gen_mark'); k++) { stay(h, 'harfen'); runM(h, k); }
      const pe = show(h, 'gen_mark', key);
      if (pe && key === keys[0]) check(pe.stake?.length && pe.loses?.length === pe.choices.length, `흔적 stake/loses ${JSON.stringify([pe.stake, pe.loses])}`);
      check(AG(h).marks[0].used, '돌아온 흔적은 다시 오지 않는다');
    }
  }
  // 다른 고장에선 오지 않는다
  const o = mk(60); grown(o, 30); stay(o, 'ern');
  AG(o).marks = [{ kind: 'bad', place: 'harfen', what: null, who: '아버지', name: '한스', gen: 1, y: 540, used: false }]; AG(o).markAt = -999;
  for (let k = 0; k < 40; k++) { stay(o, 'ern'); runM(o, k); }
  check(!AG(o).marks[0].used, '흔적은 그 고장에서만 돌아온다');
  // 바뀐 게 없으면 한 줄
  const q = mk(61); check(changedLines(q, AG(q).snap, '아버지').length === 1, '바뀐 게 없으면 한 줄');
}

// 58단계: 마을이 늘고 줄기
{
  const tick = (g, k) => { const sim = []; for (const f of HOOKS.afterNpc) f(g, makeRng({ s: k }), sim); next(g); return sim; };
  const pop = (g) => living(g).filter((p) => !p.isPlayer).length;
  const bad = (sim) => sim.filter((e) => BAD.test(e.text));
  // 흉년이 길면 집이 떠나고, 풀리면 일부가 돌아온다
  const g = mk(58); grown(g, 20); stay(g, 'ern');
  const p0 = pop(g); let sims = [];
  g.world.famine = true;
  for (let k = 0; k < 24; k++) sims.push(...tick(g, k));
  const left = g.people.filter((p) => p.leftWhy === 'famine');
  check(left.length >= 2 && pop(g) < p0, `흉년 두 해에 떠난 사람 ${left.length}, ${p0}→${pop(g)}`);
  check(!left.some((p) => g.player.familyIds.includes(p.id)), '내 식구는 흉년 떠남에 끼지 않는다');
  g.world.famine = false;
  for (let k = 0; k < 60; k++) sims.push(...tick(g, 100 + k));
  check(g.people.some((p) => p.leftWhy === 'famine' && p.backAt), '흉년에 떠난 집 일부가 돌아온다');
  check(TF(g).n.back > 0 && TF(g).n.out > 0, `셈 ${JSON.stringify(TF(g).n)}`);
  check(bad(sims).length === 0, `마을 소식 글 ${bad(sims).map((e) => e.text)}`);
  if (process.env.SHOW) for (const e of sims.slice(0, 8)) console.log('[town]', e.text);
  // 사람이 적으면 들어온다, 형편 따라
  const h = mk(59); grown(h, 20); stay(h, 'ern');
  const fam = new Set([h.player.id, ...h.player.familyIds]);
  for (const p of living(h)) if (!fam.has(p.id) && pop(h) > 30) { p.away = true; p.awayAt = 0; }
  const h0 = pop(h);
  for (let k = 0; k < 36; k++) tick(h, k);
  check(pop(h) >= h0 + 4, `주저앉은 마을에 사람이 든다 ${h0}→${pop(h)}`);
  check(h.people.some((p) => p.cameWhy === 'family' || p.cameWhy === 'single' || p.cameWhy === 'refugee'), '이사 온 사람에 까닭이 붙는다');
  // 이 고장에 기술이 들어오면 그 가게가 선다
  (h.history.inventions ??= []).push('glass');
  for (let k = 0; k < 80 && !TF(h).shops.length; k++) tick(h, 300 + k);
  check(TF(h).shops.some((x) => x.tech === 'glass'), '유리 기술이 들어오면 유리 가게가 선다');
  const info = townInfo(h);
  check(info.pop > 0 && info.target >= 34 && info.houses && info.shops.length && info.recent.length && ['grow', 'shrink', 'steady'].includes(info.trend), `townInfo ${JSON.stringify(info).slice(0, 200)}`);
  check(townLine(h) === null || typeof townLine(h) === 'string', 'townLine');
}

// 59단계: 같은 장면 덜 보기 (세상·사건·마법·신앙)
{
  // 사건을 pickEvent와 같은 차례로 띄운다: prepare → 본 횟수 +1 → text
  const fire = (g, id) => { const e = EVENTS.find((x) => x.id === id); const ctx = e.prepare ? e.prepare(g, makeRng({ s: 59 })) ?? {} : {}; (g.evSeen ??= {})[id] = (g.evSeen[id] ?? 0) + 1; return e.text(g, ctx); };
  const g = mk(59); grown(g, 25); stay(g, 'ern');
  // 꼬리별: 두 번째부터는 '또'를 아는 다른 글, 몇 해 만인지
  skyEvent(g, 'comet', () => {});
  const sky1 = fire(g, 'st_skynight');
  g.date.year += 6; skyEvent(g, 'comet', () => {});
  const ch = EVENTS.find((x) => x.id === 'st_skynight').chance(g);
  const sky2 = fire(g, 'st_skynight');
  check(sky1 !== sky2 && /또|다시/.test(sky2) && /6해 만에/.test(sky2) && !BAD.test(sky2), `꼬리별 두 번째 글 ${sky2}`);
  check(ch < 0.8, `얼마 전에 본 꼬리별은 덜 올려다본다 ${ch}`);
  // 징조: 같은 징조를 다시 보면 소문 글 대신 짧은 글, 꼬리 글은 돌린다
  const O = OS(g), now = g.date.year * 12 + g.date.month;
  O.signs.push({ id: 9901, kind: 'king', short: '흰 까마귀', text: '왕도의 종탑에 흰 까마귀가 내려앉아 사흘을 떠나지 않았다는 소식이 돈다.', start: now, read: false });
  const w1 = fire(g, 'omen_witness');
  O.signs.find((x) => x.id === 9901).read = true;
  O.signs.push({ id: 9902, kind: 'king', short: '흰 까마귀', text: '왕도의 종탑에 흰 까마귀가 내려앉아 사흘을 떠나지 않았다는 소식이 돈다.', start: now, read: false });
  const w2 = fire(g, 'omen_witness');
  check(/소문으로만/.test(w1) && w2.startsWith('흰 까마귀.') && !/소문으로만/.test(w2), `같은 징조 두 번째 ${w2}`);
  // 거짓 예언자·봉인 첩자·저주 물건·한밤 소리·미궁: 두 번 띄우면 첫 글이 다르다
  const twice = (id, setup = () => {}) => { setup(); const a = fire(g, id); setup(); const b = fire(g, id); check(a.slice(0, 20) !== b.slice(0, 20) && !BAD.test(b), `${id} 두 번째 글이 첫 번째와 같다: ${b.slice(0, 40)}`); };
  twice('omen_false_prophet');
  twice('seal_spy_found');
  twice('haunt_cursed_buy');
  twice('dungeon_overflow_rumor');
  // 시대 가게: 두 번째 구경부터 풀이 없이 이름만
  const shop = SCENES.era_shop;
  (g.history.inventions ??= []).push('firestone', 'lantern');
  g.player.money = 500;
  const t1 = shop.text(g, {}), t2 = shop.text(g, {});
  check(t1.includes(":") && !t2.includes(":") && !t2.includes("불씨 없이") && !BAD.test(t2), `시대 가게 두 번째 ${t1} / ${t2}`);
  // 순례: 미루면 두 해 쉬고, 다시 열 때 첫 글이 다르다
  const pg = mk(60); grown(pg, 25); stay(pg, 'ern');
  const pf = pg.faith; pf.devotion = 60;
  const pil = ACTIONS.find((a) => a.id === 'pilgrimage');
  if (pil.available(pg)) {
    const ps = SCENES.pilgrim_pick, p1 = ps.text(pg, {});
    ps.resolve(pg, makeRng({ s: 1 }), {}, 'no');
    check(!pil.available(pg), '순례를 미루자마자 다시 열린다');
    pg.date.year += 2;
    check(pil.available(pg), '두 해 지나면 다시 순례를 생각한다');
    const p2 = ps.text(pg, {});
    check(p1 !== p2 && !BAD.test(p2), `순례 두 번째 첫 글 ${p2}`);
  } else check(false, '순례 행동이 안 열린다');
}

console.log(fail ? `neartest: 실패 ${fail}` : `neartest: 통과 (${Date.now() - T0}ms)`);
process.exit(fail ? 1 : 0);
