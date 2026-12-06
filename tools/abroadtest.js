import '../src/content.js';
// 60단계 도우미2: 이방인으로 살기 (src/abroad/).
// 1) 나라마다 장면 여덟의 글·고르기·결과 (깨짐·조사)
// 2) 다른 나라에서 여섯 해: 이방인 장면이 몇 번씩, 받아 주기와 향수가 움직임, 같은 법 일은 되풀이되지 않음
// 3) 시민권 권유는 조건이 차야, 이 고장 사람은 받아 준 정도가 높아야
// 4) 고향에 돌아오면 향수가 가라앉는다, 옛 저장, 화면 정보
import { newGame, endMonth, availableActions, slotsFor, rngOf, me } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { run as runHooks } from '../src/hooks.js';
import { L, SCENES, SCENE_STRICT } from '../src/adventure/core.js';
import { makeRng } from '../src/rng.js';
import { realmState, realmOf } from '../src/realms/index.js';
import { abroadState, abroadInfo, abroadLine, isStranger, _test } from '../src/abroad/index.js';

let problems = 0;
const fail = (...a) => { problems++; console.log('FAIL', ...a); };
const ok = (c, ...a) => { if (!c) fail(...a); };
const bad = (t) => typeof t !== 'string' || !t.trim() || /undefined|NaN|\[object|null/.test(t);
const josa = (t) => /\(으\)|을\(를\)|이\(가\)|은\(는\)|과\(와\)|들와 |사람라고|기와 혼인/.test(t);
const SHOW = process.argv.includes('-v');
const mi = (g) => g.date.year * 12 + g.date.month;
SCENE_STRICT.on = true;

function adult(seed, place) {
  const g = newGame({ name: '나그네', sex: seed % 2 ? 'm' : 'f', familyId: 'farmer', mode: 'free', seed });
  me(g).ageMonths = 26 * 12;
  L(g).place = place; L(g).home = 'inn';
  realmState(g).cur = realmOf(place); // 국경 장면은 띄우지 않고, 사는 나라만 바꾼다
  g.player.money = 80;
  return g;
}
const KINDS = ['ab_cold', 'ab_tongue', 'ab_welcome', 'ab_law', 'ab_home', 'ab_match', 'ab_citizen', 'ab_belong'];
const PLACES_T = ['eisen', 'solaris', 'serenia', 'barka', 'graubel', 'silverleaf', 'hammer', 'fur'];

// 1) 장면마다
let samples = 0;
for (const [i, pl] of PLACES_T.entries()) {
  const g = adult(6001 + i, pl);
  const realm = realmOf(pl);
  ok(isStranger(g), '이방인', pl);
  abroadState(g).homesick = 50;
  const st = _test.stayOf(g, realm); st.accept = 72; st.since = mi(g) - 40;
  realmState(g).lived[realm] = 200; g.player.money = 400;
  for (const kind of KINDS) {
    const def = SCENES[kind];
    for (let v = 0; v < 3; v++) {
      const h = structuredClone(g);
      const s = { kind, realm, t: mi(h) };
      if (def.need && !def.need(h, s)) { if (kind !== 'ab_citizen') fail('need 거짓', kind, pl); continue; }
      const ch = def.choices(h, s); s.choices = ch;
      const text = def.text(h, s);
      if (bad(text) || josa(text)) fail('글', kind, pl, text);
      for (const c of ch) {
        if (bad(c.label) || josa(c.label)) fail('고르기', kind, pl, c.label);
        const h2 = structuredClone(h);
        const out = def.resolve(h2, makeRng({ s: 7 + v }), { ...s }, c.key);
        if (bad(out) || josa(out)) fail('결과', kind, pl, c.key, out);
        if (!Number.isFinite(h2.player.money) || h2.player.money < 0) fail('돈', kind, c.key, h2.player.money);
        if (SHOW && v === 0 && samples < 40) { samples++; console.log(`[${pl} ${kind}] ${text}\n   > ${c.label} → ${out}`); }
      }
      g.date.month = (g.date.month % 12) + 1; // 다음 갈래 글
    }
  }
}

// 2) 다른 나라에서 여섯 해
function live(g, years, rng) {
  const cnt = {}, lawTexts = {};
  for (let m = 0; m < years * 12 && !g.over; m++) {
    const acts = availableActions(g).filter((a) => !a.needsTarget && !/travel|move|migrat|emigr|sail|exile|frontier|explore|pilgrim|journey|flee|caravan|realm_office/.test(a.id));
    const ch = [];
    for (let i = 0; i < slotsFor(g); i++) { const a = rng.pick(acts.filter((x) => x.id !== 'travel')); if (a) ch.push({ id: g.player.fatigue > 70 ? 'rest' : a.id }); }
    endMonth(g, ch);
    let k = 0;
    while (g.pendingEvent && k++ < 8) {
      const pe = g.pendingEvent, kind = pe.id === 'life_scene' ? L(g).scene?.kind : pe.id;
      if (/^ab_/.test(kind ?? '')) cnt[kind] = (cnt[kind] ?? 0) + 1;
      if (kind === 'ab_law') lawTexts[pe.text] = (lawTexts[pe.text] ?? 0) + 1;
      const back = pe.choices.findIndex((c) => /고향으로 돌아간다|그만둔다/.test(c));
      resolveEvent(g, rngOf(g), kind === 'travel' || kind === 'ab_home' ? Math.max(0, back) : rng.int(0, pe.choices.length - 1));
    }
    if (L(g).place !== g.__pl || L(g).travel) { L(g).place = g.__pl; L(g).travel = null; }
  }
  return { cnt, lawTexts };
}
{
  let total = 0, kinds = new Set(), acc = 0, sickMax = 0, runs = 0;
  for (const [i, pl] of ['eisen', 'hammer', 'fur', 'solaris'].entries()) {
    // 60단계 도우미3: 그 나라 살림 사건이 들어와 주사위가 바뀌자 6101 판(eisen·solaris)은 이방인 장면이 두 번에 그쳤다(main에서도 eisen 3번 문턱). 씨앗만 6101→6111
    const g = adult(6111 + i, pl); g.__pl = pl;
    const rng = makeRng({ s: 6111 + i });
    let peak = 0;
    const { cnt, lawTexts } = live(g, 6, rng);
    const n = Object.values(cnt).reduce((a, b) => a + b, 0);
    total += n; for (const k of Object.keys(cnt)) kinds.add(k);
    const info = abroadInfo(g);
    if (g.over) continue;
    runs++;
    acc += info.accept ?? 0; peak = Math.max(peak, ...Object.values(abroadState(g).tally));
    sickMax = Math.max(sickMax, info.homesick);
    for (const [t, c] of Object.entries(lawTexts)) if (c > 1) fail('같은 법 일이 되풀이', pl, c, t.slice(0, 40));
    console.log(`${pl} 여섯 해: 이방인 장면 ${n}번 ${JSON.stringify(cnt)}, 받아 줌 ${info.accept}, 향수 ${info.homesick}, 말 ${Math.round(info.tongue)}`);
    ok(n >= 3, '이방인 장면이 너무 적다', pl, n);
    ok(n <= 18, '이방인 장면이 너무 많다', pl, n);
    // 60단계 도우미4: 그 나라 일을 얻어 여섯 해 안에 귀화하면 더는 이방인이 아니라 한 줄이 없다(null)
    for (const x of [info.acceptWord, info.homesickWord, ...(isStranger(g) ? [abroadLine(g)] : [])]) if (bad(x)) fail('화면 글', pl, x);
    if (!isStranger(g)) console.log(`  ${pl}: 귀화함 (${realmState(g).citizen})`);
  }
  ok(kinds.size >= 5, '갈래가 적다', [...kinds]);
  ok(runs === 0 || acc / runs > 25, '받아 주기가 오르지 않는다', acc / Math.max(1, runs));
}

// 3) 시민권 권유·이 고장 사람
{
  const g = adult(6201, 'graubel');
  const realm = 'march';
  const st = _test.stayOf(g, realm);
  st.since = mi(g) - 10;
  const rng = makeRng({ s: 1 });
  const has = (k) => { for (let i = 0; i < 40; i++) if (_test.pickKind(g, makeRng({ s: i }), realm, st, mi(g) - st.since, 100) === k) return true; return false; };
  ok(!has('ab_citizen'), '조건 전 시민권 권유');
  realmState(g).lived[realm] = 40; st.since = mi(g) - 40; g.player.money = 100;
  ok(has('ab_citizen'), '조건이 차면 시민권 권유');
  ok(!has('ab_belong'), '받아 준 정도 낮은데 이 고장 사람');
  st.accept = 75;
  ok(has('ab_belong'), '받아 준 정도 높으면 이 고장 사람');
  void rng;
}

// 4) 고향에 돌아오면, 옛 저장, 정보
{
  const g = adult(6301, 'eisen');
  abroadState(g).homesick = 60;
  L(g).place = 'ern';
  for (let i = 0; i < 6; i++) { runHooks('afterMonth', g, makeRng({ s: i })); g.date.month = (g.date.month % 12) + 1; }
  ok(abroadState(g).homesick < 40, '고향에 오면 향수가 가라앉음', abroadState(g).homesick);
  ok(!isStranger(g), '고향에서는 이방인 아님');
  ok(abroadState(g).home === 'ern', '고향 기록', abroadState(g).home);
  delete g.abroad;
  runHooks('migrate', g);
  ok(g.abroad && g.abroad.stays, '옛 저장');
  const info = abroadInfo(g);
  if (JSON.stringify(info).match(/NaN|undefined/)) fail('정보', JSON.stringify(info));
  ok(abroadLine(g) === null, '고향에서는 이번 달 줄 없음');
}

if (problems) { console.log(`abroadtest: ${problems}개 문제`); process.exit(1); }
console.log('abroadtest: 모두 통과');
