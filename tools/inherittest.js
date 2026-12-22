import '../src/content.js';
// 57단계 도우미2: 물려받기와 이을 사람.
// 1) 어른 상속자는 선대 돈(한 할 뗀 것)을 모두 받는다. 다 큰 형제가 있으면 유산 나누기(쥔다·고루·집은 내가)
// 2) 어린 상속자: 후견인이 맡았다가 열여섯에 넘긴다. 남이면 품삯, 굽은 후견인은 더 뗀다. 후견인이 죽으면 교구로
// 3) 후견인 손에서 자라는 동안 건너뛰기
// 4) 자식이 없으면 의붓자식·제자·사촌이 잇는다
// 5) 화면 연결점, 옛 저장
import { newGame, endMonth, playerAge, rngOf, me } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { run as runHooks } from '../src/hooks.js';
import { L, SCENES } from '../src/adventure/core.js';
import { makePerson, byId } from '../src/npc.js';
import { heirsOf, heirWord, becomeHeir } from '../src/heir.js';
import { IS, inheritInfo, skipToAdult } from '../src/inherit/index.js';

let problems = 0;
const fail = (...a) => { problems++; console.log('FAIL', ...a); };
const ok = (c, ...a) => { if (!c) fail(...a); };
const bad = (t) => typeof t !== 'string' || /undefined|NaN|\[object|null/.test(t);
const josa = (t) => /\(으\)|을\(를\)|이\(가\)|은\(는\)|과\(와\)/.test(t);
const SHOW = process.argv.includes('-v');
const samples = [];

function adult(seed, age = 40) {
  const g = newGame({ name: '하넬', sex: 'm', familyId: 'merchant', mode: 'free', seed });
  while (playerAge(g) < age && !g.over) { endMonth(g, [{ id: 'rest' }]); let k = 0; while (g.pendingEvent && k++ < 8) resolveEvent(g, rngOf(g), 0); }
  L(g).queue = []; L(g).scene = null; g.pendingEvent = null;
  me(g).childIds = []; // 정해 둔 판: 저절로 생긴 자식은 빼고 점검마다 자식을 만든다 (58단계: 이웃 삶이 흐름을 바꿈)
  return g;
}
// 이 집안 사람 하나를 만든다 (부모는 플레이어 쪽)
function mk(g, age, extra = {}) {
  const p = makePerson(rngOf(g), { ageMonths: age * 12 + 1, job: age >= 15 ? 'farmer' : 'child', lastName: g.player.lastName, ...extra });
  p.place = L(g).place; p.known = true; g.people.push(p); return p;
}
function child(g, age, extra = {}) {
  const P = me(g), c = mk(g, age, { fatherId: P.id, ...extra });
  c.wealth = 0; // 제 돈은 따로 점검한다 (58단계)
  P.childIds.push(c.id); return c;
}
// 죽음을 흉내 내고 이 아이가 잇게 한다
function pass(g, heir) {
  const P = me(g);
  L(g).ancestors.push({ name: g.player.name, lastName: g.player.lastName, id: P.id, born: g.date.year - 50, died: g.date.year, age: 50, cause: '병', summary: '' });
  P.alive = false; g.player.alive = false;
  L(g).queue = []; L(g).scene = null; g.pendingEvent = null;
  const out = becomeHeir(g, rngOf(g), heir);
  if (bad(out) || josa(out)) fail('becomeHeir 글', out);
  return out;
}
function direct(g, kind, key) {
  const q = L(g).queue.find((s) => s.kind === kind) ?? (L(g).scene?.kind === kind ? L(g).scene : null);
  if (!q) return { missing: true };
  const def = SCENES[kind];
  if (def.need && !def.need(g, q)) return { skipped: true };
  const t = def.text(g, q), ch = def.choices(g, q), ti = def.title(g, q);
  if (bad(t) || bad(ti) || josa(t) || ch.some((c) => bad(c.label) || josa(c.label))) fail('scene text', kind, ti, t, ch.map((c) => c.label));
  if (!ch.some((c) => c.key === key)) return { nokey: true, keys: ch.map((c) => c.key) };
  const out = def.resolve(g, rngOf(g), q, key);
  if (bad(out) || josa(out)) fail('scene out', kind, key, out);
  if (g.player.money < 0) fail('negative money', kind, key);
  samples.push(`[${ti}] ${t}\n   ${ch.map((c) => c.label).join(' / ')}\n   ${key} → ${out}`);
  L(g).queue = L(g).queue.filter((s) => s !== q); if (L(g).scene === q) L(g).scene = null;
  return { out };
}
const tick = (g) => { runHooks('afterMonth', g, rngOf(g)); g.date.month = g.date.month % 12 + 1; if (g.date.month === 1) g.date.year += 1; for (const p of g.people) if (p.alive) p.ageMonths += 1; };

// 1) 어른 상속자: 돈이 온전히 온다, 형제와 나누기
{
  for (const key of ['keep', 'even', 'house']) {
    const g = adult(5701);
    const a = child(g, 24), b = child(g, 21), c = child(g, 19);
    if (key === 'house' && !L(g).houses.includes(L(g).place)) L(g).houses.push(L(g).place);
    g.player.money = 1000;
    pass(g, a);
    ok(g.player.id === a.id, '맏이가 이음');
    const info = inheritInfo(g).last;
    ok(info && info.estate === 900 && info.age === 24, '유산 기록', JSON.stringify(info));
    const left = L(g).ancestors.at(-1).left;
    ok(left && left.money === 900 && left.to === a.name && Array.isArray(left.houses) && left.word, 'ancestors left', JSON.stringify(left));
    ok(g.player.money >= 850, '어른 상속자 돈이 거의 온전히', g.player.money, key);
    ok(L(g).queue.some((s) => s.kind === 'inh_split'), '유산 나누기 장면', key, L(g).queue.map((s) => s.kind));
    const before = g.player.money, w0 = (b.wealth ?? 0) + (c.wealth ?? 0), af0 = b.affection;
    const r = direct(g, 'inh_split', key);
    ok(!r.missing && !r.nokey, '나누기 고름', key, JSON.stringify(r));
    if (key === 'keep') ok(g.player.money === before && b.affection < af0, '혼자 쥠: 돈 그대로, 형제 서운', g.player.money, b.affection, af0);
    if (key === 'even') ok(Math.abs(g.player.money - 300) <= 3 && (b.wealth + c.wealth) - w0 >= 590, '고루: 형제 둘과 세 몫', g.player.money);
    if (key === 'house') ok(g.player.money < 300 && b.wealth > (w0 / 2), '집은 내가, 돈은 형제', g.player.money);
    ok(inheritInfo(g).last.share, '몫 기록', key);
    ok(!JSON.stringify(inheritInfo(g)).match(/NaN|undefined/), 'inheritInfo', JSON.stringify(inheritInfo(g)));
  }
  // 형제가 없으면 나누기 장면이 없다
  const g = adult(5702);
  // 58단계 도우미3: 마을 흐름이 바뀌어 이 씨앗에 다 큰 자식이 이미 있어, 차림에서 다른 자식을 치운다
  for (const id of me(g).childIds ?? []) { const x = byId(g, id); if (x) x.alive = false; }
  const a = child(g, 22);
  g.player.money = 500;
  pass(g, a);
  ok(!L(g).queue.some((s) => s.kind === 'inh_split'), '외동은 나누기 없음');
  ok(g.player.money >= 440, '외동 상속', g.player.money);
}

// 1-2) 58단계: 다 큰 상속자는 제가 모은 돈·제 일·제 고장 살림을 그대로 가지고 잇는다
{
  const g = adult(5705);
  const a = child(g, 42);
  a.wealth = 340; a.job = 'carpenter'; a.place = 'harfen';
  const sp = mk(g, 40, { sex: 'f' }); a.spouseId = sp.id; sp.spouseId = a.id; sp.place = 'harfen';
  L(g).place = 'ern'; L(g).home = 'inn'; L(g).houses = L(g).houses.filter((x) => x !== 'harfen');
  g.player.money = 200;
  const out = pass(g, a);
  ok(g.player.money === 180 + 340, '유산과 제 돈', g.player.money);
  ok(a.wealth === 0, '사람 기록의 돈은 옮겨짐', a.wealth);
  ok(L(g).place === 'harfen' && L(g).home === 'rent', '제 고장 제 셋집', L(g).place, L(g).home);
  ok(L(g).job?.id === 'carpenter', '제 일', L(g).job?.id);
  ok(/모아 둔 은화 340닢/.test(out), '글에 제 돈', out);
  ok(inheritInfo(g).last.own === 340 && inheritInfo(g).last.money === 520, 'last.own', JSON.stringify(inheritInfo(g).last));
  if (SHOW) samples.push(`[이음] ${out}`);
}

// 2) 어린 상속자: 후견인이 맡아 두었다 열여섯에
{
  // (가) 남은 어머니가 맡으면 품삯 없이 그대로
  // 62단계(도우미3): 씨앗 5703은 서른다섯이 되기 전에 상처로 죽는 판이 되어 씨앗만 옮긴다
  const g = adult(5713, 35);
  const mom = mk(g, 32, { sex: 'f' }); me(g).spouseId = mom.id; mom.spouseId = me(g).id;
  const kid = child(g, 10, { motherId: mom.id }); mom.childIds.push(kid.id);
  g.player.money = 800;
  pass(g, kid);
  ok(g.player.money === 0, '어린 상속자 손엔 돈 없음', g.player.money);
  const s = IS(g);
  ok(s.trust === 720 && s.guardian === mom.id && s.gKind === 'parent' && s.fee === 0, '어머니가 맡음', JSON.stringify(s));
  ok(L(g).queue.some((x) => x.kind === 'inh_ward'), '후견 장면');
  const w = inheritInfo(g).ward;
  ok(w && w.trust === 720 && w.yearsLeft === 6 && w.guardian === mom.name, 'ward 정보', JSON.stringify(w));
  const r = direct(g, 'inh_ward', 'watch');
  ok(r.out, '지켜본다');
  for (let i = 0; i < 12 * 6 + 1 && playerAge(g) < 16; i++) tick(g);
  tick(g); // 열여섯이 된 달의 끝에 받는다
  ok(playerAge(g) >= 16, '열여섯이 됨', playerAge(g));
  ok(g.player.money >= 720, '맡긴 돈 그대로 받음', g.player.money);
  ok(IS(g).trust === 0 && !IS(g).guardian && !inheritInfo(g).ward, '후견 끝', JSON.stringify(IS(g)));
  ok(IS(g).log.some((x) => /열여섯/.test(x.text)), '기록');
}
{
  // (나) 부모가 모두 없고 삼촌이 맡으면 품삯 한 할, 굽은 마음이면 더
  let sawGreedy = false, sawFair = false;
  for (let k = 0; k < 14 && !(sawGreedy && sawFair); k++) {
    const g = adult(5730 + k, 35); // 57단계 도우미4: 자식 키우기 장면이 서른다섯 해 흐름을 바꿔 5710대는 더 넉넉한 삼촌이 이미 있어 씨앗만 바꿈
    const P = me(g);
    const kid = child(g, 9);
    const gpa = byId(g, P.fatherId) ?? mk(g, 70, { sex: 'm' });
    if (!P.fatherId) P.fatherId = gpa.id;
    for (const id of [P.fatherId, P.motherId]) { const x = byId(g, id); if (x) x.alive = false; }
    // 58단계 도우미3: 마을 흐름이 바뀌어 다른 삼촌이 살아 있는 씨앗이 생겨, 차림에서 다른 삼촌은 치운다
    for (const id of gpa.childIds ?? []) { const x = byId(g, id); if (x && !x.isPlayer && id !== P.id) x.alive = false; }
    const unc = mk(g, 38, { fatherId: gpa.id, sex: 'm' }); gpa.childIds = [...(gpa.childIds ?? []), unc.id];
    unc.affection = 0; unc.wealth = 5000; // 58단계: 이웃이 목돈을 쥐기도 해 가장 넉넉한 삼촌이 되게 넉넉히
    g.player.money = 1000;
    pass(g, kid);
    const s = IS(g);
    ok(s.gKind === 'uncle' && s.guardian === unc.id && s.fee === 0.1, '삼촌이 맡음', JSON.stringify(s));
    ok(unc.place === L(g).place, '후견인이 곁으로 옴');
    const greedy = s.greedy;
    for (let i = 0; i < 12 * 8 && playerAge(g) < 16; i++) tick(g);
    tick(g);
    if (!unc.alive) continue; // 58단계: 삼촌이 징집되어 전사하기도 한다. 후견인이 죽는 판은 (다)에서 따로 본다
    if (greedy) { sawGreedy = true; ok(g.player.money <= 900 * 0.65 + 2, '굽은 후견인이 더 뗌', g.player.money); }
    else { sawFair = true; ok(Math.abs(g.player.money - 810) <= 2, '품삯 한 할', g.player.money); }
  }
  ok(sawGreedy && sawFair, '굽은 후견인과 바른 후견인 둘 다', sawGreedy, sawFair);
}
{
  // (다) 후견인이 먼저 죽으면 교구 장부로
  const g = adult(5730, 35);
  const mom = mk(g, 40, { sex: 'f' }); me(g).spouseId = mom.id;
  const kid = child(g, 12, { motherId: mom.id }); mom.childIds.push(kid.id);
  g.player.money = 500;
  pass(g, kid);
  mom.alive = false;
  tick(g);
  ok(IS(g).gKind === 'parish' && !IS(g).guardian && IS(g).trust === 450, '교구로 옮김', JSON.stringify(IS(g)));
  for (let i = 0; i < 12 * 5 && playerAge(g) < 16; i++) tick(g);
  tick(g);
  ok(g.player.money === 360, '교구는 두 할', g.player.money);
}

// 3) 건너뛰기
{
  const g = adult(5740, 35);
  const kid = child(g, 11);
  g.player.money = 600;
  pass(g, kid);
  const y0 = g.date.year, sk0 = IS(g).tally.skipped; // 자라는 동안 제 부모를 일찍 여의고 건너뛰었을 수도 있다
  const r = direct(g, 'inh_ward', 'skip');
  ok(r.out && /흘렀다/.test(r.out), '건너뛴 글', r.out);
  if (!g.over && !L(g).heirPending) {
    ok(playerAge(g) >= 16 && g.date.year - y0 >= 4, '열여섯까지 건너뜀', playerAge(g), g.date.year - y0);
    ok(g.player.money >= 400, '건너뛴 뒤 맡긴 돈 받음', g.player.money);
    ok(IS(g).tally.skipped === sk0 + 1, 'tally', JSON.stringify(IS(g).tally));
  }
}

// 4) 자식이 없을 때 잇는 사람
{
  // 의붓자식
  const g = adult(5750, 45);
  const P = me(g);
  P.childIds = [];
  const wife = mk(g, 42, { sex: 'f' }); P.spouseId = wife.id; wife.spouseId = P.id;
  const step = mk(g, 18, { motherId: wife.id }); wife.childIds = [step.id];
  // 다른 핏줄은 치운다
  P.fatherId = null; P.motherId = null; // 58단계: 이사 온 사람·재혼으로 성이 바뀐 형제가 남아 있어 부모 줄을 끊어 둔다
  for (const p of g.people) if (p.alive && !p.isPlayer && p.id !== wife.id && p.id !== step.id && (p.fatherId === P.fatherId || p.lastName === P.lastName)) p.alive = false;
  const hs = heirsOf(g);
  ok(hs[0]?.id === step.id, '의붓자식이 이음', hs.map((x) => x.name));
  ok(/의붓/.test(heirWord(g, step)), '의붓 낱말', heirWord(g, step));
  // 제자
  step.alive = false;
  const disc = mk(g, 17, { lastName: '베른' }); disc.affection = 40;
  g.mentor = g.mentor ?? {}; g.mentor.disciples = { ...(g.mentor.disciples ?? {}), [disc.id]: { since: 0 } };
  const hs2 = heirsOf(g);
  ok(hs2[0]?.id === disc.id, '제자가 이음', hs2.map((x) => x.name));
  ok(heirWord(g, disc) === '제자', '제자 낱말', heirWord(g, disc));
  disc.affection = 0;
  ok(!heirsOf(g).some((x) => x.id === disc.id), '정 안 든 제자는 아님');
}
{
  // 사촌
  const g = adult(5760, 45);
  const P = me(g);
  P.childIds = []; P.spouseId = null;
  const gpa = mk(g, 80, { sex: 'm' }); const dad = byId(g, P.fatherId) ?? mk(g, 60, { sex: 'm' });
  P.fatherId = dad.id; dad.fatherId = gpa.id;
  const unc = mk(g, 58, { fatherId: gpa.id }); gpa.childIds = [dad.id, unc.id];
  const cou = mk(g, 30, { fatherId: unc.id }); unc.childIds = [cou.id];
  for (const p of g.people) if (p.alive && !p.isPlayer && ![unc.id, cou.id].includes(p.id)) { if ((dad.childIds ?? []).includes(p.id) || p.id === dad.id) p.alive = false; }
  // 58단계 도우미3: 마을 흐름이 바뀌어 조카가 살아 있는 씨앗이 생겨, 형제의 자식도 치운다
  for (const p of g.people) if (p.alive && !p.isPlayer && ![unc.id, cou.id].includes(p.id) && (dad.childIds ?? []).some((sid) => sid !== P.id && (p.fatherId === sid || p.motherId === sid))) p.alive = false;
  if (g.mentor) g.mentor.disciples = {};
  const hs = heirsOf(g);
  ok(hs[0]?.id === cou.id, '사촌이 이음', hs.map((x) => `${x.name}/${heirWord(g, x)}`));
  ok(/사촌/.test(heirWord(g, cou)), '사촌 낱말', heirWord(g, cou));
  cou.alive = false;
  ok(heirsOf(g)[0]?.id === unc.id, '삼촌이 이음');
}

// 5) 옛 저장
{
  const g = adult(5770, 20);
  delete g.inherit;
  runHooks('migrate', g, rngOf(g));
  ok(g.inherit && g.inherit.trust === 0 && Array.isArray(g.inherit.log) && g.inherit.tally.split === 0, 'migrate', JSON.stringify(g.inherit));
  g.inherit = { trust: 'x', tally: null };
  runHooks('migrate', g, rngOf(g));
  ok(g.inherit.trust === 0 && g.inherit.tally.wards === 0, 'migrate 망가진 값');
  ok(inheritInfo(g).ward === null && inheritInfo(g).last === null, '빈 정보');
}

if (SHOW) for (const s of samples) console.log(s + '\n');
console.log(problems ? `inherittest: ${problems} problem(s)` : 'inherittest: ok');
process.exit(problems ? 1 : 0);
