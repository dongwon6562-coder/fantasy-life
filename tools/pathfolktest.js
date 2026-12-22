import '../src/content.js';
// 61단계 도우미2: 길 위의 사람 (src/pathfolk/).
// 1) 세 길마다 장면 열셋의 글·고르기·결과 (깨짐·조사·돈)
// 2) 그 길만 파는 삶 30해: 스승을 모시고 시험·하산까지 가는지, 장면이 너무 많거나 적지 않은지, 10년에 갈래 수
// 3) 스승이 죽으면 죽음 장면, 하산 뒤 옛 스승, 맞수 끝, 옛 저장·대 잇기·화면 정보
import { newGame, endMonth, availableActions, slotsFor, rngOf, me, playerAge } from '../src/game.js';
import { resolveEvent } from '../src/events.js';
import { run as runHooks } from '../src/hooks.js';
import { L, SCENES, SCENE_STRICT } from '../src/adventure/core.js';
import { makeRng } from '../src/rng.js';
import { byId } from '../src/npc.js';
import { pathfolkState, pathfolkInfo, pathfolkLine, PF_KINDS, _test } from '../src/pathfolk/index.js';
import { PATHS, PATH_IDS } from '../src/pathfolk/data.js';

let problems = 0;
const fail = (...a) => { problems++; console.log('FAIL', ...a); };
const ok = (c, ...a) => { if (!c) fail(...a); };
const bad = (t) => typeof t !== 'string' || !t.trim() || /undefined|NaN|\[object|null/.test(t);
const josa = (t) => /\(으\)|을\(를\)|이\(가\)|은\(는\)|과\(와\)|사부을|스승를|선배을|사부이 |선배이 |스승가 /.test(t);
const SHOW = process.argv.includes('-v');
SCENE_STRICT.on = true;

function adult(seed, age = 22) {
  const g = newGame({ name: '길손', sex: seed % 2 ? 'm' : 'f', familyId: 'farmer', mode: 'free', seed });
  me(g).ageMonths = age * 12;
  g.player.money = 60;
  g.player.skills.sword = 50; g.player.skills.magic = 50; g.player.manaAwakened = true;
  return g;
}

// 1) 장면마다
let samples = 0;
for (const [i, path] of PATH_IDS.entries()) {
  const g = adult(6401 + i, 40);
  const w = _test.wayOf(g, path);
  pathfolkState(g).path = path;
  for (const kind of PF_KINDS) {
    const def = SCENES[`${PATHS[path].pre}_${kind}`];
    ok(def, '장면 없음', path, kind);
    for (let v = 0; v < 3; v++) {
      const h = structuredClone(g);
      const hw = _test.wayOf(h, path);
      // 장면에 맞게 상태를 차린다
      if (kind !== 'take') {
        const m = byId(h, hw.master) ?? (() => { const s0 = { kind: `${PATHS[path].pre}_take`, path, t: 0 }; SCENES[s0.kind].text(h, s0); SCENES[s0.kind].resolve(h, makeRng({ s: 1 }), s0, 'chore'); return byId(h, hw.master); })();
        if (kind === 'death' || kind === 'memory') { m.alive = false; m.deathCause = '노환'; }
        if (kind === 'memory') hw.mourned = true;
        if (['visit', 'news', 'legacy'].includes(kind)) { hw.sent = h.date.year * 12 + h.date.month - 30; hw.token = '스승의 물건'; }
        if (kind === 'rivalend') { const s0 = { kind: `${PATHS[path].pre}_rival`, path, t: 0 }; SCENES[s0.kind].text(h, s0); hw.rbouts = 4; }
        if (kind === 'news' && v === 1) { const f = byId(h, hw.fellows[0]); f.alive = false; f.deathCause = '돌림병'; }
      }
      const s = { kind: `${PATHS[path].pre}_${kind}`, path, t: h.date.year * 12 + h.date.month };
      if (def.need && !def.need(h, s)) { if (kind !== 'pupil') fail('need 거짓', path, kind); continue; }
      const ch = def.choices(h, s); s.choices = ch;
      const text = def.text(h, s), title = def.title(h, s);
      if (bad(text) || josa(text)) fail('글', path, kind, text);
      if (bad(title) || josa(title)) fail('제목', path, kind, title);
      for (const c of ch) {
        if (bad(c.label) || josa(c.label)) fail('고르기', path, kind, c.label);
        const h2 = structuredClone(h);
        const out = def.resolve(h2, makeRng({ s: 7 + v }), { ...s }, c.key);
        if (bad(out) || josa(out)) fail('결과', path, kind, c.key, out);
        if (!Number.isFinite(h2.player.money) || h2.player.money < 0) fail('돈', path, kind, c.key, h2.player.money);
        if (SHOW && v === 0 && samples < 400) { samples++; console.log(`[${path} ${kind}] ${text}\n   > ${c.label} → ${out}`); }
      }
      g.date.month = (g.date.month % 12) + 1;
    }
  }
}

// 2) 그 길만 파는 삶 30해 (15살부터)
const ACT = { sword: /sword|duel|train_body|fencing|knight|sw_/, magic: /magic|spell|^sp_|circle|meditate|tower|mana|mg_|mage/, adventure: /guild|quest|dungeon|delve|dv_|explore|bounty|party|ruin|hunt/ };
for (const [i, path] of PATH_IDS.entries()) {
  const g = newGame({ name: '길손', sex: i % 2 ? 'm' : 'f', familyId: ['fallen_knight', 'tower_blood', 'farmer'][i], mode: 'free', seed: 6501 + i * 7 });
  me(g).ageMonths = 15 * 12;
  const rng = makeRng({ s: 6501 + i });
  const cnt = {}, dec = {};
  for (let m = 0; m < 30 * 12 && !g.over; m++) {
    const acts = availableActions(g).filter((a) => !a.needsTarget && !/travel|move|migrat|emigr|sail|exile|frontier|pilgrim|journey|flee|realm_office/.test(a.id) && !(path === 'magic' && /crime|gang|army|dv_go|wilds/.test(a.id))); // 62단계: 전에는 마법의 길 칸 셋에 둘이 아무 일 없는 마나 샘(지금은 까닭과 함께 막힘)이었다. 빈자리를 도둑질·원정이 채워 옥살이와 죽음이 길을 끊지 않게 뺀다
    const fa = acts.filter((a) => ACT[path].test(a.id)), ch = [];
    for (let k = 0; k < slotsFor(g); k++) { let a = fa.length && rng.next() < 0.7 ? rng.pick(fa) : (acts.find((x) => x.id === 'work') ?? rng.pick(acts)); if (g.player.fatigue > 70) a = acts.find((x) => x.id === 'rest') ?? a; if (a) ch.push({ id: a.id }); }
    endMonth(g, ch);
    let k = 0;
    while (g.pendingEvent && k++ < 8) {
      const pe = g.pendingEvent, kind = pe.id === 'life_scene' ? L(g).scene?.kind : pe.id;
      if (/_pf_/.test(kind ?? '')) { const sk = kind.replace(/^.*_pf_/, ''); cnt[sk] = (cnt[sk] ?? 0) + 1; const d = Math.floor((playerAge(g) - 15) / 10); (dec[d] ??= new Set()).add(sk); }
      resolveEvent(g, rngOf(g), kind === 'travel' ? Math.max(0, pe.choices.findIndex((c) => /그만둔다/.test(c))) : pe.choices.length - 1);
    }
    if (L(g).travel) L(g).travel = null;
  }
  const n = Object.values(cnt).reduce((a, b) => a + b, 0);
  const w = _test.wayOf(g, path);
  console.log(`${path} 30해: 길 장면 ${n}번 ${JSON.stringify(cnt)} · 10년마다 갈래 ${Object.values(dec).map((x) => x.size).join(',')} · 스승 시험 ${w.tests} 하산 ${w.sent ? 'o' : 'x'}`);
  if (g.over) continue;
  ok(n >= 15, '길 장면이 너무 적다', path, n);
  ok(n <= 50, '길 장면이 너무 많다', path, n);
  // 그 사이 죽어 자식으로 이어졌으면 스승은 앞 대의 사람이라 비어 있는 것이 맞다
  const passedOn = playerAge(g) < 40;
  ok(cnt.take >= 1 && (passedOn || w.master != null), '스승을 모시지 못했다', path);
  // 61단계 도우미4: 마지막 달에 45살이 되면 넷째 10년(한 달뿐)이 생겨 갈래 하나로 잡혔다. 다 채운 10년만 본다
  // 그 사이 대가 이어졌으면 앞 대의 마지막 10년은 덜 찬 것이고, 아이가 된 뒤(-1)는 세지 않는다
  const full = (d) => Number(d) >= 0 && Number(d) < (passedOn ? Math.max(1, ...Object.keys(dec).map(Number)) : 3);
  ok(Object.entries(dec).every(([d, x]) => !full(d) || x.size >= 4), '10년에 갈래가 적다', path);
  if (bad(pathfolkLine(g) ?? '없음') || /NaN|undefined/.test(JSON.stringify(pathfolkInfo(g)))) fail('화면 글', path, pathfolkLine(g), JSON.stringify(pathfolkInfo(g)));
}

// 3) 스승의 죽음·옛 저장·대 잇기
{
  const g = adult(6601, 30);
  const path = 'sword';
  pathfolkState(g).path = path;
  const s0 = { kind: 'sword_pf_take', path, t: 0 };
  SCENES.sword_pf_take.text(g, s0); SCENES.sword_pf_take.resolve(g, makeRng({ s: 2 }), s0, 'chore');
  const w = _test.wayOf(g, path);
  ok(w.master != null && w.fellows.length === 1, '스승과 동문이 생김');
  byId(g, w.master).alive = false;
  ok(_test.pickKind(g, makeRng({ s: 3 }), path) === 'death', '스승이 죽으면 죽음 장면이 먼저', _test.pickKind(g, makeRng({ s: 3 }), path));
  delete g.pathfolk;
  runHooks('migrate', g);
  ok(g.pathfolk && g.pathfolk.ways, '옛 저장');
  g.pathfolk.ways.sword = { master: 5 };
  runHooks('migrate', g);
  ok(Array.isArray(g.pathfolk.ways.sword.fellows) && g.pathfolk.ways.sword.rscore === 0, '옛 저장의 빈 칸 채움');
  runHooks('heir', g, makeRng({ s: 1 }), g.player);
  ok(Object.keys(g.pathfolk.ways).length === 0, '대를 이으면 새 길');
  if (JSON.stringify(pathfolkInfo(g)).match(/NaN|undefined/)) fail('정보');
}

// 4) 글에 쓴 능력치 이름이 실제 있는 것인지 (없는 이름은 NaN이 되어 판정이 늘 실패한다)
{
  const fs = await import('node:fs');
  const { STATS } = await import('../src/data.js');
  const ids = new Set(STATS.map((x) => x.id));
  for (const f of ['../src/pathfolk/index.js', '../src/pathfolk/data.js']) {
    const src = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
    for (const m of src.matchAll(/stats\.([a-z]+)|\bs: '([a-z]+)'|gainStat\(g, '([a-z]+)'/g)) { const id = m[1] ?? m[2] ?? m[3]; if (!ids.has(id)) fail('없는 능력치', f, id); }
  }
}

if (problems) { console.log(`pathfolktest: ${problems}개 문제`); process.exit(1); }
console.log('pathfolktest: 모두 통과');
