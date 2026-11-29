// 공성의 한 달: 전쟁 중 성이 에워싸이고, 배급이 줄고, 성벽이 깎이고, 병이 돌고, 사절이 오가다 끝난다. 플레이어 없이도 굴러간다.
// 끝은 다른 갈래의 결과를 따른다: 발하르트 전선은 점령(occupied)·전선(realm.balhart), 북부는 그라우벨 함락(realm.north),
// 나라 사이 전쟁은 땅 주인(politics). 공성이 잘 풀리거나 꺾이면 그 전쟁에 작은 힘(w.push)을 보탠다.
import { WORLD_TICKS } from '../world.js';
import { J } from '../narrative/text.js';
import { PLACES } from '../places.js';
import { kill, ageYears } from '../npc.js';
import { chron } from '../adventure/core.js';
import { FRONT } from '../occupied/state.js';
import { PS, landOwner, contested, foeIn } from '../politics/state.js';
import { LANDS } from '../politics/data.js';
import {
  SG, active, clamp, mi, sgRng, placeName, sideName, sideShort, armyOf, landPlace, landName, nearOf, weaponsOf, weaponPower, wardOf, foodPct, slog,
} from './state.js';

export const FEED = { fact: null };
const playerAt = (g, pl) => !!pl && !!g.life && !g.life.travel && g.life.place === pl;
// 내가 있는 곳이 그 성이거나 이웃이면 작은 소식도 들린다
const nearMe = (g, S) => { const h = g.life?.place; return !!h && (h === S.place || h === S.near || !!PLACES[h]?.links?.[S.place ?? S.near]); };

/* ---------- 시작 ---------- */
export function startSiege(g, o, rng, say) {
  const W = SG(g);
  const key = o.place ?? `land:${o.land}`;
  if (active(g).some((S) => (S.place ?? `land:${S.land}`) === key)) return null;
  if (mi(g) - (W.cool[key] ?? -999) < 36) return null;
  const house = PLACES[o.place]?.house ?? 300;
  const fort = o.kind === 'north' || !o.place || house >= 600;
  const foodMax = Math.round(clamp((fort ? 14 : 7) + rng.int(0, fort ? 12 : 6) + house / 200, 5, 30));
  const S = {
    id: `sg${W.seq++}`, key, place: o.place ?? null, land: o.land ?? null, name: o.place ? placeName(o.place) : landName(o.land),
    near: o.near ?? nearOf(o.place, o.land), by: o.by, def: o.def, kind: o.kind, at: o.at ?? null, war: o.war ?? null,
    start: mi(g), foodMax, food: foodMax, morale: rng.int(55, 75), walls: fort ? rng.int(80, 100) : rng.int(55, 80), sick: 0,
    trenches: 5, tunnel: 0, campSick: 0, assaults: 0, starve: 0, envoy: null, told: {}, out: null, end: null,
  };
  W.list.push(S);
  W.tally.started += 1;
  // 먼 데까지 들리는 건 북부 성채와 큰 도시뿐 (이름만 있는 요새는 가까이 있을 때만)
  const big = o.kind === 'north' || (!!o.place && house >= 600);
  const wpn = weaponsOf(g, S.by);
  const text = [
    `${armyOf(S.by)}이 ${J(S.name, '을/를')} 에워쌌다. 성문이 닫히고, 성 밖에 ${J(wpn[0], '이/가')} 서기 시작했다.`,
    `${S.name} 성문이 닫혔다. ${armyOf(S.by)} 천막이 성벽을 빙 둘렀고, ${J(wpn[1] ?? wpn[0], '을/를')} 끌고 오는 소리가 밤새 들린다고 한다.`,
    `${armyOf(S.by)}이 ${S.name} 둘레에 참호를 파기 시작했다. 성 안으로 들어가는 길이 모두 끊겼다.`,
  ][W.seq % 3];
  if (big || nearMe(g, S)) say(text, big);
  slog(g, `${J(S.name, '이/가')} ${armyOf(S.by)}에 에워싸였다.`);
  if (big) chron(g, `${armyOf(S.by)}, ${J(S.name, '을/를')} 에워싸다.`, S.place === g.life?.place ? 100 : 60);
  FEED.fact?.(g, 'sg_start', { pl: S.place ?? S.near, name: S.name, by: sideShort(S.by) });
  return S;
}

/* ---------- 어디가 에워싸이나 ---------- */
function spawn(g, rng, say) {
  if (active(g).length >= 3) return;
  const r = g.realm, b = r?.balhart;
  // 1) 발하르트 전선: 전선이 밀려오면 점령되기 전에 먼저 성문이 닫힌다
  if (b?.war) {
    for (const f of FRONT) {
      if (!PLACES[f.pl] || g.occ?.places?.[f.pl]) continue;
      if (b.front <= f.at + 2 && b.front > f.at - 4 && rng.chance(0.3)) { startSiege(g, { place: f.pl, by: 'valhart', def: 'leonia', kind: 'front', at: f.at }, rng, say); return; }
    }
    // 레오니아가 밀어붙이면 빼앗긴 국경 요새를 되찾으러 간다
    if ((b.fortsLost ?? 0) > 0 && b.front >= 4 && rng.chance(0.08)) { startSiege(g, { land: b.fortsLost >= 2 ? 'stellen' : 'ort', by: 'leonia', def: 'valhart', kind: 'retake', at: b.fortsLost }, rng, say); return; }
  }
  // 2) 북부 전쟁: 가르베스의 군대가 성채도시를 에워싼다
  const n = r?.north;
  if (n?.war && !n.fallen && PLACES.graubel && n.warMonths >= 2 && rng.chance(0.15)) { startSiege(g, { place: 'graubel', by: 'demon', def: 'march', kind: 'north' }, rng, say); return; }
  // 3) 나라 사이 전쟁: 앞선 쪽이 다음에 빼앗을 땅을 에워싼다 (politics가 고를 땅과 같은 것)
  for (const w of PS(g).wars ?? []) {
    if (Math.abs(w.score) < 6 || !rng.chance(0.12)) continue;
    const win = w.score > 0 ? w.a : w.b, lose = foeIn(w, win);
    const cands = contested(g, win, lose).filter((l) => landOwner(g, l) === lose);
    if (!cands.length) continue;
    cands.sort((x, y) => (LANDS[y].home === win) - (LANDS[x].home === win));
    const land = cands[0];
    startSiege(g, { place: landPlace(land), land, by: win, def: lose, kind: 'war', war: `${w.a}|${w.b}` }, rng, say);
    return;
  }
}

/* ---------- 끝 ---------- */
const END_TEXT = {
  fell: (S) => `${J(S.name, '이/가')} 함락되었다. ${monthsWord(S)} 버틴 성벽이 끝내 무너지고 ${armyOf(S.by)}이 성 안으로 들어갔다.`,
  surrendered: (S) => `${J(S.name, '이/가')} 항복했다. ${monthsWord(S)} 만에 성문이 안에서 열렸다. 굶주린 사람들이 성벽 위에서 흰 천을 흔들었다.`,
  lifted: (S) => `${S.name}의 포위가 풀렸다. ${armyOf(S.by)}이 진지를 불태우고 물러갔다. ${monthsWord(S)} 만에 성문이 열리고 사람들이 들판으로 나왔다.`,
};
const monthsWord = (S) => { const n = Math.max(1, (S.end ?? S.start) - S.start); return n >= 12 ? `${Math.floor(n / 12)}년 ${n % 12 ? `${n % 12}달` : ''}`.trim() : `${n}달`; };
export function endSiege(g, S, how, say, quiet = false) {
  if (S.out) return;
  const W = SG(g);
  S.out = how; S.end = mi(g);
  W.tally[how] = (W.tally[how] ?? 0) + 1;
  W.cool[S.key] = mi(g);
  W.past.push({ id: S.id, place: S.place, name: S.name, by: S.by, def: S.def, y: g.date.year, m: g.date.month, how, months: S.end - S.start });
  if (W.past.length > 30) W.past.splice(0, W.past.length - 30);
  if (S.place && how !== 'lifted') W.scars[S.place] = { y: g.date.year, how, by: S.by };
  const big = S.kind === 'north' || (!!S.place && (PLACES[S.place]?.house ?? 0) >= 600);
  // 나라 사이 전쟁의 땅은 politics가 이미 '함락'을 알렸다. 그때는 가까이 있을 때만 성 안 이야기를 덧붙인다
  // 함락·항복은 점령지·전선·politics 쪽이 먼저 알린다. 멀리서는 큰 성의 포위가 풀린 소식만 따로 들린다
  if (nearMe(g, S) || (big && how === 'lifted' && !quiet && S.end - S.start >= 3)) say(END_TEXT[how](S), big);
  slog(g, `${S.name}: ${how === 'fell' ? '함락' : how === 'surrendered' ? '항복' : '포위가 풀림'} (${monthsWord(S)}).`);
  if (big || playerAt(g, S.place)) chron(g, `${S.name} ${how === 'fell' ? '함락' : how === 'surrendered' ? '항복' : '포위가 풀리다'} (${monthsWord(S)}).`, playerAt(g, S.place) ? 100 : 60);
  FEED.fact?.(g, 'sg_end', { pl: S.place ?? S.near, name: S.name, by: sideShort(S.by), how, months: S.end - S.start });
  // 지난 일 목록은 끝난 포위를 몇 해 들고 있다가 버린다
  W.list = W.list.filter((x) => !x.out || mi(g) - x.end < 24);
}

// 다른 갈래가 정한 끝을 따른다
function outcome(g, S) {
  const r = g.realm, b = r?.balhart, n = r?.north;
  const starving = S.food <= 0 || S.morale < 20;
  if (S.kind === 'front') {
    if (g.occ?.places?.[S.place]) return starving ? 'surrendered' : 'fell';
    // 전선은 달마다 크게 흔들린다. 석 달 내리 멀어져야 진지를 걷는다
    S.away = b?.war && b.front > S.at + 3 ? (S.away ?? 0) + 1 : 0;
    if (!b?.war || S.away >= 3) return 'lifted';
  } else if (S.kind === 'retake') {
    if ((b?.fortsLost ?? 0) < S.at) return 'fell';
    if (!b?.war || b.front < 1.5) return 'lifted';
  } else if (S.kind === 'north') {
    if (n?.fallen) return 'fell';
    if (!n?.war) return 'lifted';
  } else if (S.kind === 'war') {
    if (landOwner(g, S.land) === S.by) return starving ? 'surrendered' : 'fell';
    const w = (PS(g).wars ?? []).find((x) => `${x.a}|${x.b}` === S.war);
    if (!w) return 'lifted';
    const edge = w.a === S.by ? w.score : -w.score;
    if (edge < -6) return 'lifted';
    if (S.campSick >= 85) return 'lifted';
  }
  return null;
}

/* ---------- 한 달 ---------- */
// 굶주림과 병은 늙고 약한 사람부터 데려간다 (플레이어의 핏줄은 빼고, 담담하게)
function takeWeak(g, S, rng) {
  if (!S.place || (S.food > 0 && S.sick < 40)) return;
  const fam = new Set(g.player?.familyIds ?? []), meId = g.player?.id;
  const ppl = g.people.filter((p) => p.alive && !p.isPlayer && !fam.has(p.id) && p.spouseId !== meId && p.fatherId !== meId && p.motherId !== meId && (p.place ?? 'ern') === S.place);
  const weak = ppl.filter((p) => ageYears(p) >= 60 || ageYears(p) < 4 || (p.health ?? 70) < 30);
  if (weak.length && rng.chance(0.08 + (S.food <= 0 ? 0.12 : 0) + S.sick * 0.002)) { kill(g, rng.pick(weak), S.food <= 0 ? '포위 속 굶주림' : '포위 속 돌림병'); SG(g).tally.dead += 1; }
}
const MID = {
  food: (S) => `${S.name} 성 안의 배급이 반으로 줄었다고 한다. 빵 대신 귀리죽이 나온다.`,
  starve: (S) => `${S.name} 성 안 곳간이 바닥났다고 한다. 성벽 위 사람들이 말라 간다.`,
  sick: (S) => `${S.name} 성 안에 돌림병이 돈다고 한다. 에워싸인 성에서 병은 빨리 번진다.`,
  walls: (S) => `${S.name}의 성벽 한쪽이 무너졌다. 밤새 돌과 흙을 지고 날라 메웠다고 한다.`,
  tunnel: (S) => `${armyOf(S.by)}이 ${S.name} 성벽 밑으로 판 땅굴이 무너지며 성벽 한 칸이 내려앉았다.`,
  envoy: (S) => `${S.name} 성문 앞에서 사절이 오갔다. 흰 깃발을 든 사람이 들어갔다가 해 질 녘에 나왔다.`,
  assault: (S) => `${armyOf(S.by)}이 ${S.name} 성문에 몰려들었다가 물러났다. 성벽 밑에 사다리가 부러진 채 남았다.`,
  campsick: (S) => `${J(S.name, '을/를')} 에워싼 ${armyOf(S.by)} 진지에 이질이 돈다고 한다. 밤마다 구덩이를 판다.`,
};
function tell(g, S, k, say) {
  if (S.told[k]) return;
  S.told[k] = mi(g);
  if (nearMe(g, S)) say(MID[k](S));
}
export function siegeMonth(g, S, rng, say) {
  const n = mi(g) - S.start, month = g.date.month, winter = month <= 2 || month === 12, summer = month >= 6 && month <= 8;
  // 곳간: 달마다 한 달 치가 준다. 피란 온 사람이 많을수록 빨리 준다. 몰래 들여오는 것이 조금 있다
  const crowd = 1 + Math.min(0.5, (PLACES[S.place]?.house ?? 300) / 2000);
  S.food = Math.max(0, S.food - crowd + (rng.chance(0.25) ? rng.float(0.1, 0.5) : 0) + (S.fed ?? 0));
  S.fed = 0;
  if (S.food <= 0) { S.starve += 1; tell(g, S, 'starve', say); } else if (foodPct(S) < 40) tell(g, S, 'food', say);
  // 병: 붐비고, 여름이고, 굶주리면
  S.sick = clamp(S.sick + 0.7 + (summer ? 1.2 : 0) + (S.food <= 0 ? 2.5 : foodPct(S) < 30 ? 1 : 0) - 1.3 + rng.normal(0, 0.8), 0, 100);
  if (S.sick >= 50) tell(g, S, 'sick', say);
  // 성 밖: 참호가 다가오고, 공성 무기가 성벽을 깎는다. 겨울엔 더디다
  S.trenches = clamp(S.trenches + (winter ? 3 : 8) + rng.float(0, 4), 0, 100);
  const pw = weaponPower(g, S.by) * wardOf(S.def) * (S.trenches / 100) * (winter ? 0.6 : 1);
  S.walls = clamp(S.walls - pw * rng.float(0.8, 3.2) + (S.morale > 40 && S.food > 0 ? 0.9 : 0.2) + (S.mend ?? 0), 0, 100);
  S.mend = 0;
  if (S.walls < 45) tell(g, S, 'walls', say);
  // 땅굴: 석 달째부터 판다. 맞굴을 파면 막힌다
  if (n >= 3 && S.by !== 'demon') S.tunnel = clamp(S.tunnel + rng.float(2, 7) + (S.dig ?? 0), 0, 100);
  S.dig = 0;
  if (S.tunnel >= 100) { S.tunnel = 0; S.walls = clamp(S.walls - 22, 0, 100); tell(g, S, 'tunnel', say); }
  // 진지의 병
  S.campSick = clamp(S.campSick + (summer ? 1.6 : 0.4) + (winter ? 1 : 0) - 1.1 + rng.normal(0, 0.9), 0, 100);
  if (S.campSick >= 45) tell(g, S, 'campsick', say);
  // 사기
  const pull = 55 - S.starve * 4 - S.sick * 0.3 - (100 - S.walls) * 0.2 + (S.voice ?? 0);
  S.voice = 0;
  S.morale = clamp(S.morale + (pull - S.morale) * 0.08 + rng.normal(0, 1.5), 0, 100);
  // 성문 공격: 성벽이 낮아지면
  if (S.walls < 35 && rng.chance(0.1)) { S.assaults += 1; S.morale = clamp(S.morale - 3, 0, 100); tell(g, S, 'assault', say); }
  // 사절: 오래 끌거나 성 안이 무너져 가면 협상이 붙는다
  if (!S.envoy && (n >= 8 || S.morale < 30) && rng.chance(0.08)) { S.envoy = rng.pick(['성문을 열면 목숨은 살려 준다는 조건', '성주 가족을 볼모로 내주면 물러가겠다는 조건', '배상금을 내면 포위를 풀겠다는 조건', '성 안 사람들이 짐 하나씩 들고 나가게 해 주겠다는 조건']); tell(g, S, 'envoy', say); }
  takeWeak(g, S, rng);
  // 나라 사이 전쟁: 성 안이 무너지면 에워싼 쪽에, 진지가 무너지면 지키는 쪽에 힘이 실린다
  if (S.kind === 'war') {
    const w = (PS(g).wars ?? []).find((x) => `${x.a}|${x.b}` === S.war);
    if (w) {
      const sgn = w.a === S.by ? 1 : -1;
      const push = (S.food <= 0 ? 1.2 : 0) + (S.walls < 25 ? 0.8 : 0) + (S.morale < 25 ? 0.6 : 0) - (S.campSick >= 60 ? 1.2 : 0);
      if (push) w.push = (w.push ?? 0) + sgn * push;
    }
  }
}

export function worldSiege(g, say) {
  if (!g.siege || !g.date) return;
  const rng = sgRng(g, 7);
  spawn(g, rng, say);
  for (const S of active(g)) {
    const pr = sgRng(g, 13 + S.id.length * 7 + (S.start % 97));
    siegeMonth(g, S, pr, say);
    const how = outcome(g, S);
    if (how) endSiege(g, S, how, say, S.kind === 'war' && how !== 'lifted');
  }
  // 흉터는 서른 해 지나면 잊힌다
  const W = SG(g);
  for (const [pl, s] of Object.entries(W.scars)) if (g.date.year - s.y > 30) delete W.scars[pl];
}
WORLD_TICKS.push((g, rng, say) => worldSiege(g, say));
export { sideName };
