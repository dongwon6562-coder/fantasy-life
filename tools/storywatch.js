import '../src/content.js';
// 이야기 앞뒤 재기 (62단계 헤드): 여러 집안의 삶을 무작위로 살며 '게임이 이미 일어난 일을 잊은' 글의 후보를 찾는다.
// 횟수를 세는 자(repeatwatch·flawwatch)로는 죽은 사람이 말하는 일이 보이지 않아서 만들었다. 후보이니 글을 읽고 판단할 것.
// npm test에는 넣지 않는다. 직접 실행: node tools/storywatch.js [집안마다 삶 수] [해]
//   FAM=slum_orphan 한 집안만 · SHOW=20 갈래마다 보일 글 수 · LIFE=1 첫 삶의 글을 처음부터 다 찍기(읽어 보기용)
import { newGame, endMonth, availableActions, slotsFor, playerAge, rngOf } from '../src/game.js';
import { FAMILIES } from '../src/data.js';
import { PLACES } from '../src/places.js';
import { resolveEvent } from '../src/events.js';
import { L } from '../src/adventure/core.js';

const N = +(process.argv[2] ?? 1), YEARS = +(process.argv[3] ?? 25), SHOW = +(process.env.SHOW ?? 4), LIFE = !!process.env.LIFE;
const fams = process.env.FAM ? [process.env.FAM] : (Array.isArray(FAMILIES) ? FAMILIES : Object.values(FAMILIES)).map((f) => f.id);
const found = {}; // 갈래 → { 장면: { n, ex } }
const hit = (type, kind, ex) => { const t = (found[type] ??= {}); const k = (t[kind] ??= { n: 0, ex: [] }); k.n++; if (k.ex.length < 2) k.ex.push(ex.replace(/\s+/g, ' ').slice(0, 230)); };
const GONE = /무덤|묘|장례|유품|생전|떠난|떠났|죽|남긴|남기|기일|그리|꿈|옛|살아 있|잃|제사|유언|유산|물려|마지막|숨|관|없는|빈자리|상속|영혼|망자|혼백|가신|돌아가|초상|추모|때/;
const ALIVE = /["“]|(웃|말했|말한|물었|묻는다|기침|내밀|왔다|온다|앉아|고개를|손을|쳐다|불렀|부른다|건넸)/;
const SEASON = [[/봄비|얼음이 녹|새싹|봄이 왔/, [2, 3, 4, 5]], [/첫눈|눈보라|함박눈|눈이 (내린|내려|내렸|쌓)/, [10, 11, 12, 1, 2, 3]], [/낙엽|추수|가을걷이|단풍/, [8, 9, 10, 11]], [/한여름|매미|땡볕/, [6, 7, 8, 9]]];
const NUM = { 일곱: 7, 여덟: 8, 아홉: 9, 열: 10, 열하나: 11, 열둘: 12, 열셋: 13, 열넷: 14, 열다섯: 15 };
const OKEUL = /(가을|마을|노을|고을|이을|너울|여울|지을|나을|그을|모을)$/;
const batchim = (c) => { const n = c.charCodeAt(0) - 0xac00; return n >= 0 && n < 11172 && n % 28 !== 0; };

function look(g, kind, text, seen, m = g.date.month) {
  if (!text) return;
  const age = playerAge(g), now = g.date.year * 12 + m;
  const at = `[${g.player.familyId} ${age}살 ${g.date.year}.${m} ${L(g).place}] ${text}`;
  const sents = text.split(/(?<=[.!?”"])\s+/);
  const liveNames = new Set(g.people.filter((p) => p.alive).map((p) => p.name));
  for (const [id, d] of seen.dead) {
    if (now - d < 2) continue;
    const p = seen.byId.get(id);
    if (!p || liveNames.has(p.name) || p.name.length < 2) continue;
    const s = sents.find((x) => x.includes(p.name));
    if (s && ALIVE.test(s) && !GONE.test(text)) hit('죽은 사람이 움직임', kind, `(${p.name}) ${at}`);
  }
  for (const [re, ms] of SEASON) if (re.test(text) && !ms.includes(m)) hit('철이 안 맞음', kind, at);
  const n = text.match(/너도 (?:이제 )?(일곱|여덟|아홉|열하나|열둘|열셋|열넷|열다섯|열)(?:이다| 살)/);
  if (n && NUM[n[1]] !== age) hit('나이가 안 맞음', kind, at);
  const here = PLACES[L(g).place]?.name?.split(' ')[0];
  if (here && new RegExp(`(언젠가|나중에|먼) ${here}`).test(text)) hit('있는 곳이 안 맞음', kind, at);
  if (!seen.places.has('ern') && /에른/.test(text)) hit('가 본 적 없는 에른', kind, at);
  const en = text.replace(/\b(HP|MP|NPC|[SABCDEF]급)\b/g, '').match(/[a-z]{3,}|undefined|NaN/i);
  if (en) hit('영어가 보임', kind, `(${en[0]}) ${at}`);
  for (const w of text.match(/[가-힣]+(?=[\s.,"”])/g) ?? []) {
    const a = w.at(-2), z = w.at(-1); if (!a) continue;
    if ((z === '을' && !batchim(a) && !OKEUL.test(w)) || (z === '를' && batchim(a)) || (z === '와' && batchim(a) && w.length > 2) || /로로$/.test(w)) hit('조사가 틀림', w, at);
  }
}

for (const fam of fams) for (let run = 0; run < N; run++) {
  const g = newGame({ name: '하린', sex: run % 2 ? 'm' : 'f', familyId: fam, mode: 'free', seed: 62000 + run * 17 });
  const seen = { dead: new Map(), byId: new Map(), places: new Set([L(g).place]), rites: {}, estate: {} };
  const say = (kind, t, m) => { look(g, kind, t, seen, m); if (LIFE && run === 0) console.log(`${playerAge(g)}살 ${g.date.year}.${g.date.month} <${kind}> ${String(t).replace(/\s+/g, ' ')}`); };
  for (let mo = 0; mo < 12 * YEARS && !g.over; mo++) {
    const rng = rngOf(g), acts = availableActions(g).filter((a) => !a.needsTarget), ch = [];
    for (let i = 0; i < slotsFor(g); i++) { const a = g.player.fatigue > 70 ? acts.find((x) => x.id === 'rest') ?? acts[0] : rng.pick(acts); if (a) ch.push({ id: a.id }); }
    const did = g.date.month; // 한 일은 달이 넘어가기 전의 철이다
    const res = endMonth(g, ch) ?? [];
    seen.places.add(L(g).place);
    const now = g.date.year * 12 + g.date.month;
    for (const p of g.people) { seen.byId.set(p.id, p); if (!p.alive && !seen.dead.has(p.id)) seen.dead.set(p.id, now); }
    for (const r of res) { const t = Array.isArray(r.text) ? r.text.join(' ') : r.text; say(`일:${r.id ?? r.name}`, t, did); if (/없어 .*(돌아|발길)|돈이 모자라|돈이 없어/.test(t ?? '')) hit('못 하는 일로 칸을 날림', r.id ?? r.name, t); }
    let k = 0;
    while (g.pendingEvent && k++ < 8) {
      const pe = g.pendingEvent, sc = pe.id === 'life_scene' ? L(g).scene : null, kind = sc?.kind ?? pe.id;
      say(kind, `${pe.title}. ${pe.text}`);
      if (new Set(pe.choices).size < pe.choices.length) hit('같은 선택지가 둘', kind, `${pe.title}: ${pe.choices.join(' / ')}`);
      // 한 죽음에 장례·임종이 두 번: 이름이 나오는 장례 글을 사람마다 센다
      if (/장례|임종|무덤에 흙|관을/.test(`${pe.title} ${pe.text}`)) for (const id of seen.dead.keys()) { const p = seen.byId.get(id); if (p.name.length > 1 && pe.text.includes(p.name)) { const r = (seen.rites[id] ??= []); r.push(kind); if (r.length > 1) hit('한 죽음에 장례 글 여럿', [...new Set(r)].join('+'), `(${p.name}) ${pe.title}. ${pe.text}`); } }
      const before = g.pendingEvent, i = rngOf(g).int(0, pe.choices.length - 1), label = pe.choices[i];
      const out = resolveEvent(g, rngOf(g), i); say(`${kind}→${label}`, out);
      if (g.pendingEvent === before) break;
    }
  }
}
console.log(`집안 ${fams.length}곳 × ${N}삶 × ${YEARS}해. 후보이니 글을 읽고 판단할 것.`);
for (const [type, ks] of Object.entries(found)) {
  const all = Object.entries(ks).sort((a, b) => b[1].n - a[1].n);
  console.log(`\n== ${type}: ${all.reduce((s, x) => s + x[1].n, 0)}번, ${all.length}갈래`);
  for (const [k, v] of all.slice(0, SHOW)) { console.log(`  ${v.n}× ${k}`); for (const e of v.ex) console.log(`      ${e}`); }
}
