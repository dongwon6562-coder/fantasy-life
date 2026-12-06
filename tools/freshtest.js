import '../src/content.js';
// 59단계 도우미4 점검: 같은 장면 덜 보기. 고친 장면을 여러 번 띄워 같은 첫 글이 몇 번 나오는지, 0이 보이지 않는지, 쉼이 지켜지는지 본다.
import { newGame, me } from '../src/game.js';
import { L, SCENES, SCENE_STRICT } from '../src/adventure/core.js';
import { seen, mark, rested, freshState } from '../src/fresh/index.js';
import { run } from '../src/hooks.js';
import { makeRng } from '../src/rng.js';

SCENE_STRICT.on = true;
const t0 = Date.now();
let bad = 0;
const fail = (...a) => { bad++; console.log('FAIL', ...a); };
const BAD = /undefined|NaN|\[object| 0(대|명|닢)/;
const adult = (seed) => { const g = newGame({ name: '하린', sex: 'f', familyId: 'merchant', mode: 'once', seed }); me(g).ageMonths = 30 * 12; return g; };
// 같은 장면을 n번 새로 띄워(장면 객체를 새로 만들어) 첫 글을 모은다
function texts(g, kind, mk, n = 8) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = { kind, ...mk(i) };
    const t = SCENES[kind].text(g, s);
    if (typeof t !== 'string' || !t.trim() || BAD.test(t)) fail('bad text', kind, String(t).slice(0, 80));
    if (SCENES[kind].text(g, s) !== t) fail('text not stable on redraw', kind);
    out.push(t.slice(0, 60));
  }
  return out;
}
const maxSame = (arr) => Math.max(...Object.values(arr.reduce((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {})));

// 1) 도구
{
  const g = adult(5901);
  if (seen(g, 'k') !== 0 || !rested(g, 'k', 12)) fail('fresh start');
  mark(g, 'k');
  if (seen(g, 'k') !== 1 || rested(g, 'k', 1)) fail('fresh mark');
  run('heir', g, makeRng({ s: 1 }), null);
  if (seen(g, 'k') !== 0 || rested(g, 'k', 1)) fail('heir resets seen, keeps rest');
  void freshState;
}

// 2) 약방 술집 이야기: 여덟 번에 같은 첫 글 두 번 아래
{
  const g = adult(5902);
  const t = texts(g, 'apo_event', (i) => ({ ev: 'rare', v: i }));
  if (maxSame(t) > 2) fail('apo rare repeats', maxSame(t));
  for (const k of ['buy', 'drink', 'no']) { const r = SCENES.apo_event.resolve(structuredClone(g), makeRng({ s: 2 }), { kind: 'apo_event', ev: 'rare', v: 3 }, k); if (BAD.test(r)) fail('apo resolve', k, r); }
}

// 3) 일자리·동료·전당포·도박·장물아비: 여덟 번에 같은 첫 글 두 번 아래
{
  const g = adult(5903);
  L(g).place = 'harfen';
  for (const [kind, mk] of [['seek_job', () => ({})], ['gather_party', () => ({})], ['credit_pawn', () => ({})], ['contest_gamble', () => ({})], ['heist_target', () => ({})]]) {
    if (!SCENES[kind]) { fail('no scene', kind); continue; }
    const t = texts(g, kind, mk);
    if (maxSame(t) > 2) fail('repeats', kind, maxSame(t), t[0]);
  }
}

// 4) 상단 차림: 0을 늘어놓지 않고, 값 설명은 처음 한 번만
{
  const g = adult(5904);
  const t = g.trade ?? {};
  void t;
  const s1 = { kind: 'trade_caravan' }, a = SCENES.trade_caravan.text(g, s1);
  const s2 = { kind: 'trade_caravan' }, b = SCENES.trade_caravan.text(g, s2);
  if (/0대|0명|은화 0닢/.test(a + b)) fail('caravan zeros', a);
  if (!/호위는 달마다/.test(a) || /호위는 달마다/.test(b)) fail('caravan explain once', a.slice(0, 60), b.slice(0, 60));
}

// 5) 목장 개울 다툼: 두 번째부터 다툼거리가 바뀐다
{
  const g = adult(5905);
  g.herd = g.herd ?? {};
  const st = g.herd; st.neighbor = { name: '쿠노 영감', grudge: 20 };
  const t = [0, 1, 2, 3, 4].map((v) => SCENES.herd_event.text(g, { kind: 'herd_event', ev: 'neighbor', v }).slice(0, 40));
  if (maxSame(t) > 1) fail('herd neighbor repeats', t);
}

// 6) 미궁 빈 짐: '은화 0닢어치'가 없다
{
  const g = adult(5906);
  const id = Object.keys((await import('../src/delve/index.js')).DELVES ?? {})[0];
  if (id) {
    const t = SCENES.dv_run.text(g, { kind: 'dv_run', id, floor: 0, bag: 0, steps: 0, hp: 100 });
    if (/0닢어치/.test(t)) fail('delve zero bag', t);
  }
}

console.log(bad ? `freshtest: ${bad} problems` : `freshtest OK (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
process.exit(bad ? 1 : 0);
