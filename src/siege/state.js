// 52단계 성을 둘러싼 싸움(공성전) (도우미스레드3). 상태는 g.siege 하나.
// 전쟁(world의 발하르트 전선·북부 전선, politics의 나라 사이 전쟁) 중 성이 에워싸인다. 성 안은 배급·굶주림·병·성벽·항복 회의,
// 성 밖은 진지·참호·공성 무기·땅굴·사절. 몇 달에서 몇 해 이어지고 함락·항복·풀림으로 끝난다. 플레이어 없이도 굴러간다.
// war·army·occupied·migrate·aftermath는 읽기만 한다. 끝은 그 갈래들의 결과(점령·전선·땅 주인)에 맞춘다.
//   g.siege = { seq, list[포위], past[], scars{고장:{y,how,by}}, cool{열쇠:달}, me{...}, log[], tally{} }
//   포위: { id, key, place(고장 id|null), land(politics 땅|null), name, near(성 밖 진지가 붙는 고장), by, def, kind('front'|'north'|'war'|'retake'),
//           at(전선 문턱), start, foodMax, food(달 수), morale, walls, sick, trenches, tunnel, campSick, assaults, starve, envoy(한 줄|null), told{} }
//   me: { role('inside'|'outside'|null), sid, job, since, wall, dug, fed, hid, voice, sneak, seen{포위id:1}, log[], at{장면:달} }
import { HOOKS } from '../hooks.js';
import { PLACES } from '../places.js';
import { makeRng } from '../rng.js';
import { REALMS } from '../realms/data.js';
import { LANDS } from '../politics/data.js';
import { invented, eraIdx } from '../era/state.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const mi = (g) => g.date.year * 12 + g.date.month;
export const placeName = (pl) => PLACES[pl]?.name ?? '먼 고장';
export const sgRng = (g, salt = 0) => makeRng({ s: ((g.rngState?.s ?? 787) ^ Math.imul(mi(g) * 211 + salt + 83, 2654435761)) | 0 });

// 에워싸는 쪽·지키는 쪽 이름
const DEMON = { demon: '붉은 마왕 가르베스의 군대' };
export const sideName = (id) => DEMON[id] ?? REALMS[id]?.name ?? '먼 나라';
export const sideShort = (id) => (id === 'demon' ? '마족군' : REALMS[id]?.short ?? REALMS[id]?.name ?? '먼 나라');
export const armyOf = (id) => (id === 'demon' ? '마족군' : `${sideShort(id)}군`);

// politics 땅 → 고장 (같은 id면 그대로). 고장이 없는 땅은 이름만 있는 요새다
export const landPlace = (land) => (PLACES[land] ? land : null);
export const landName = (land) => LANDS[land]?.name ?? '이름 없는 요새';
// 성 밖 진지가 서는 이웃 고장 (요새만 있는 땅은 그 나라 수도 가까이)
const LAND_NEAR = { ort: 'gruental', stellen: 'gruental', ostmark: 'krossen', kars: 'krossen', gard: 'krossen', wolffort: 'graubel', irongate: 'graubel', mist: 'abel', roots: 'silverleaf', pearl: 'portel' };
export function nearOf(place, land) {
  if (land && LAND_NEAR[land]) return LAND_NEAR[land];
  const links = Object.keys(PLACES[place]?.links ?? {}).filter((p) => PLACES[p] && !PLACES[p].hidden);
  return links.sort((a, b) => (PLACES[b].house ?? 0) - (PLACES[a].house ?? 0))[0] ?? null;
}

/* ---------- 시대마다 공성 무기 ---------- */
// 기술 눈금(era)과 발명(invented)에 따라 바뀐다. power: 성벽을 깎는 힘
export function weaponsOf(g, by) {
  const era = eraIdx(g), w = [];
  w.push(era >= 2 ? '마석 투석기' : '투석기');
  w.push('파성추');
  if (era < 3) w.push('공성탑');
  if (era >= 1) w.push('화석 불단지');
  if (era >= 3) w.push('마석로 공성 수레');
  if (invented(g, 'gun')) w.push('마도 총포');
  if (invented(g, 'airship') && by !== 'demon') w.push('비행선');
  if (by === 'serenia' || by === 'valhart') w.push('마법사 부대');
  if (by === 'demon') w.splice(0, w.length, '마족 투석기', '뿔 달린 파성수', '하늘을 나는 마물');
  return w;
}
export function weaponPower(g, by) {
  let p = 1 + eraIdx(g) * 0.18;
  if (invented(g, 'gun')) p += 0.6;
  if (invented(g, 'airship')) p += 0.2;
  if (by === 'demon') p += 0.35;
  if (by === 'serenia' || by === 'valhart') p += 0.15;
  return p;
}
// 지키는 쪽의 결계 (마법의 나라)
export const wardOf = (def) => (def === 'serenia' ? 0.55 : def === 'elf' ? 0.7 : def === 'dwarf' ? 0.75 : 1);
export const weaponLine = (g, S) => `${armyOf(S.by)}의 ${weaponsOf(g, S.by).slice(0, 3).join('·')}`;

/* ---------- 말 ---------- */
export function stageOf(g, S) {
  const n = mi(g) - S.start, f = foodPct(S);
  if (S.walls < 15 || S.morale < 15) return '함락 직전';
  if (f <= 0) return '굶주림';
  if (S.walls < 35) return '성벽이 무너져 간다';
  if (f < 25) return '배급이 줄었다';
  if (S.sick >= 50) return '성 안에 병이 돈다';
  if (n < 3) return '에워쌈';
  return '버티는 중';
}
export const foodPct = (S) => Math.round(clamp(S.food / Math.max(1, S.foodMax) * 100, 0, 100));
export const moraleWord = (v) => (v >= 70 ? '성 안 사람들이 아직 웃는다' : v >= 45 ? '다들 입을 다물고 버틴다' : v >= 25 ? '항복하자는 말이 골목에서 돈다' : '사람들 눈빛이 흐리다');
export const HOW_WORD = { fell: '함락', surrendered: '항복', lifted: '포위가 풀림' };

/* ---------- 상태 ---------- */
const freshMe = () => ({ role: null, sid: null, job: null, since: 0, wall: 0, dug: 0, fed: 0, hid: 0, voice: 0, sneak: 0, seen: {}, log: [], at: {} });
export const fresh = () => ({ seq: 1, list: [], past: [], scars: {}, cool: {}, me: freshMe(), log: [], tally: { started: 0, fell: 0, surrendered: 0, lifted: 0, dead: 0 } });
export const SG = (g) => (g.siege ??= fresh());
export function fill(g) {
  const W = SG(g), f = fresh();
  for (const k of Object.keys(f)) W[k] ??= f[k];
  W.tally = Object.assign(f.tally, W.tally ?? {});
  W.me = Object.assign(freshMe(), W.me ?? {});
  W.me.seen ??= {}; W.me.at ??= {}; W.me.log ??= [];
  return W;
}
export const active = (g) => (g.siege?.list ?? []).filter((S) => !S.out);
export const siegeById = (g, id) => (g.siege?.list ?? []).find((S) => S.id === id) ?? null;
export const siegeAt = (g, pl) => active(g).find((S) => S.place && S.place === pl) ?? null;
export function slog(g, text) {
  const W = SG(g);
  W.log.push({ y: g.date.year, m: g.date.month, text });
  if (W.log.length > 40) W.log.splice(0, W.log.length - 40);
}
export function mlog(g, text) {
  const M = SG(g).me;
  M.log.push({ y: g.date.year, m: g.date.month, text });
  if (M.log.length > 20) M.log.splice(0, M.log.length - 20);
}
HOOKS.newGame.push((g) => { g.siege = fresh(); });
HOOKS.migrate.push((g) => { fill(g); });
// 대 잇기: 성 안팎의 자리는 그 사람의 것
HOOKS.heir.push((g) => { if (!g.siege) return; const M = SG(g).me; Object.assign(M, { role: null, sid: null, job: null, wall: 0, dug: 0, fed: 0, hid: 0, voice: 0, sneak: 0 }); });
