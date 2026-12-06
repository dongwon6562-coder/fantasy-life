// 60단계 사는 나라 화면 (다른 나라에서 뿌리내리기). 화면은 읽기만 한다.
// - 살아 본 고장 기록: g.rooted.places[고장] = { m: 산 달 수, from, to } (달 끝에 지금 머무는 고장에 한 달씩. 길 위의 달은 세지 않는다)
// - renderRealmLife(game): 지도 화면 '사는 나라' 한 장 (말 수준·국적·귀화 조건·법이 다른 점·신앙과 신분·나를 보는 눈·물가·살아 본 고장)
// - renderRealmNow(game): 이번 달 화면 그 나라 냄새 한 줄 (밖에 살 때만, 달마다 다른 줄)
// - renderPlacesLived(game): 연대기 '나' 맨 아래 살아 본 고장
// - 지도: 살아 본 고장에 표(note)와 설명 칸 한 줄
// 다른 갈래가 줄을 더할 자리: REALM_LIFE_ROWS.push((g, realmId) => [[이름, 값] ...]), REALM_LINES.push((g, realmId) => [줄 ...])
import { HOOKS } from '../hooks.js';
import { L } from '../adventure/core.js';
import { PLACES } from '../places.js';
import { realmStatus, realmOf, realmName, realmState, treatmentIn } from '../realms/index.js';
import { REALMS } from '../realms/data.js';
import { tongueLvl } from '../envoy/index.js';
import { abroadInfo, abroadLine } from '../abroad/index.js';
import { abroadJobInfo } from '../abroadjob/index.js';
import { realmLifeInfo } from '../realmlife/index.js';
import { J } from '../narrative/text.js';
import { esc } from './util.js';
import { MAP_INFO, MAP_MARKS } from '../art/map.js';

const safe = (fn, d = null) => { try { return fn() ?? d; } catch (e) { console.error(e); return d; } };
const mi = (g) => g.date.year * 12 + g.date.month;
export const REALM_LIFE_ROWS = [];
export const REALM_LINES = [];

/* ---------- 살아 본 고장 기록 ---------- */
export function rootedState(g) {
  g.rooted ??= {};
  g.rooted.places ??= {};
  return g.rooted;
}
function tick(g) {
  const life = g?.life;
  if (!life || life.travel || g.over) return;
  const pl = life.place ?? 'ern', S = rootedState(g), now = mi(g);
  const x = (S.places[pl] ??= { m: 0, from: now, to: now });
  x.m += 1; x.to = now;
}
HOOKS.afterMonth.push((g) => { try { tick(g); } catch (e) { console.error(e); } });

const yearsWord = (m) => (m < 12 ? `${Math.max(1, m)}달` : m % 12 >= 6 ? `${Math.floor(m / 12)}해 반` : `${Math.floor(m / 12)}해`);
const TONGUE_WORD = (v) => (v >= 100 ? '모국어' : v >= 80 ? '그 나라 사람처럼' : v >= 55 ? '궁정 말까지' : v >= 30 ? '장터 말은 통한다' : v >= 10 ? '인사말 몇 마디' : '모른다');
const TREAT = { welcome: ['반긴다', 'up'], normal: ['여느 사람처럼 본다', ''], wary: ['꺼린다', 'down'], scorn: ['업신여긴다', 'down'], banned: ['들이지 않는다', 'down'] };
const RACE = { human: '인간', elf: '엘프', dwarf: '드워프', beast: '수인', half_elf: '하프엘프', demon: '마족', half_demon: '반마족' };
const first = (s) => String(s ?? '').split(/(?<=[.!?])\s+/)[0] ?? '';

/** 살아 본 고장 목록: [{ place, name, realm, realmName, m, from, to, here }] (오래 산 순) */
export function placesLived(g) {
  const S = g.rooted?.places ?? {};
  const here = L(g).place;
  return Object.entries(S).map(([place, x]) => ({ place, name: PLACES[place]?.name ?? '먼 고장', realm: safe(() => realmOf(place), 'leonia'), realmName: safe(() => realmName(realmOf(place)), ''), m: x.m, from: x.from, to: x.to, here: place === here }))
    .sort((a, b) => b.m - a.m);
}

/** 지금 사는 나라 한 장의 정보 */
export function realmLife(g) {
  const st = realmStatus(g);
  const id = st.here, r = REALMS[id], info = st.info;
  if (!r || !info) return null;
  const R = realmState(g);
  const tongue = safe(() => tongueLvl(g, id), 100) ?? 100;
  const home = REALMS[R.citizen];
  const treat = safe(() => treatmentIn(g, id), 'normal') ?? 'normal';
  const nat = info.citizen ? null : { how: info.naturalize, block: info.naturalizeBlock, need: r.naturalize?.months ?? null };
  return {
    id, name: r.name, short: r.short, standing: info.standing, foreigner: st.foreigner, citizen: info.citizen, illegal: info.illegal, asylum: st.asylum === id,
    homeName: home?.short ?? realmName(R.citizen), lived: info.lived, tongue, tongueWord: TONGUE_WORD(tongue), accent: st.accent,
    law: r.law?.sum ?? '', homeLaw: home && R.citizen !== id ? home.law?.sum ?? '' : '',
    faith: r.faith?.name ?? '', faithDesc: first(r.faith?.desc), status: first(r.status), price: info.priceWord,
    treat, treatWord: TREAT[treat] ?? TREAT.normal, race: RACE[g.player.race ?? 'human'] ?? '인간', nat,
  };
}

const chip = (k, v, cls = '') => `<span class="sm-chip${cls ? ` ${cls}` : ''}">${k ? `<span>${esc(k)}</span>` : ''}<b>${esc(v)}</b></span>`;
const bar = (v) => `<span class="ws-bar"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></span>`;

function livedChips(g, list) {
  if (!list.length) return '';
  const byRealm = new Map();
  for (const x of list) { if (!byRealm.has(x.realm)) byRealm.set(x.realm, []); byRealm.get(x.realm).push(x); }
  return [...byRealm.entries()].map(([realm, xs]) => `<div class="sm-row"><span class="lbl">${esc(REALMS[realm]?.short ?? safe(() => realmName(realm), '먼 땅'))}</span><div class="sm-chips">${xs.map((x) => chip(x.name, yearsWord(x.m), x.here ? 'up' : '')).join('')}</div></div>`).join('');
}

/** 지도 화면 '사는 나라' 한 장. 고향 나라에서만 살았으면 살아 본 고장 둘 넘을 때만 짧게 */
export function renderRealmLife(game) {
  const x = safe(() => realmLife(game));
  const lived = safe(() => placesLived(game), []) ?? [];
  if (!x) return '';
  const abroad = x.foreigner || !x.citizen || x.standing === '귀화' || lived.some((p) => p.realm !== x.id);
  if (!abroad && lived.length < 2) return '';
  const head = [chip('', x.illegal ? '몰래 사는 몸' : x.asylum ? '망명' : x.citizen ? (x.standing === '귀화' ? '귀화한 시민' : '이 나라 사람') : `외지인 (${x.homeName} 사람)`, x.illegal ? 'down' : x.citizen ? 'up' : ''), x.lived ? chip('산 지', yearsWord(x.lived)) : '', x.price && x.price !== '보통' ? chip('물가', x.price) : ''].join('');
  const rows = [];
  if (!abroad) {
    return `<section class="card realm-life"><h2>살아 본 고장 <small>${esc(x.short)}</small></h2>${livedChips(game, lived)}</section>`;
  }
  if (x.tongue < 100) rows.push(['말', `<div class="rl-tongue">${bar(x.tongue)}<span>${esc(x.tongueWord)}</span></div>${x.accent ? `<p class="note">아직 ${esc(x.accent)}가 남아 있다. 듣는 사람이 단번에 안다.</p>` : ''}`]);
  else if (x.accent) rows.push(['말', `<p class="note">말은 같지만 ${esc(x.accent)}가 남아 있다.</p>`]);
  if (x.nat) rows.push(['시민권', `<p class="note">${esc(x.nat.how ?? '')}${x.nat.block ? ` <b class="warn">${esc(x.nat.block)}</b>` : ' <b class="good">조건은 다 채웠다</b>'}</p>`]);
  // 도우미4 abroadJobInfo: 이 나라에서만 하는 일 (막힌 일은 무엇이 있어야 하는지)
  const aj = safe(() => abroadJobInfo(game));
  if (aj?.jobs?.length) rows.push(['일자리', `<div class="sm-chips">${aj.jobs.map((j) => chip('', j.name, j.why ? '' : 'up')).join('')}${aj.letter ? chip('', '소개장 있음', 'up') : ''}</div>${aj.jobs.some((j) => j.why) ? `<p class="note">${aj.jobs.filter((j) => j.why).map((j) => `${esc(j.name)}: ${esc(j.why)} 있어야`).join(' · ')}</p>` : ''}`]);
  // 도우미3 realmLifeInfo: 이 나라 살림 사건을 몇 가지 겪었나, 최근 넷
  const li = safe(() => realmLifeInfo(game));
  if (li?.total && li.realm === x.id) rows.push(['살림', `<p class="note">이 나라 살림 ${li.here}/${li.total}가지를 겪었다</p>${li.recent?.length ? `<div class="sm-chips">${li.recent.map((r) => chip(r.kind, r.title)).join('')}</div>` : ''}`]);
  if (x.law) rows.push(['법', `<p class="note">${esc(x.law)}${x.homeLaw && x.homeLaw !== x.law ? `<br><small>${esc(x.homeName)}에서는: ${esc(x.homeLaw)}</small>` : ''}</p>`]);
  if (x.faith || x.status) rows.push(['풍습', `<p class="note">${x.faith ? `<b>${esc(x.faith)}</b> ${esc(x.faithDesc)} ` : ''}${esc(x.status)}</p>`]);
  // 도우미2 abroadInfo: 이웃이 받아 준 정도·고향 생각·벗·혼인 (이방인일 때)
  const ab = safe(() => abroadInfo(game));
  const tw = x.treatWord;
  const raceLine = x.treat === 'normal' ? '' : `<b class="${tw[1] === 'down' ? 'warn' : tw[1] === 'up' ? 'good' : ''}">이곳 사람들은 ${esc(J(x.race, '을/를'))} ${esc(tw[0])}</b>`;
  if (ab?.stranger && ab.acceptWord) {
    const acc = Math.max(0, Math.min(100, ab.accept ?? 0));
    rows.push(['나를 보는 눈', `<div class="rl-tongue">${bar(acc)}<span>${esc(ab.acceptWord)}</span></div>${raceLine ? `<p class="note">${raceLine}</p>` : ''}${ab.friend || ab.wed || ab.belong ? `<p class="note">${[ab.belong ? '<b class="good">이제 이 고장 사람이다</b>' : '', ab.wed ? '이 나라 사람과 혼인했다' : '', ab.friend ? `벗 ${esc(ab.friend)}` : ''].filter(Boolean).join(' · ')}</p>` : ''}`]);
    if (ab.homesickWord) rows.push(['고향', `<p class="note">${ab.homesick >= 40 ? `<b class="warn">${esc(ab.homesickWord)}</b>` : esc(ab.homesickWord)}${ab.homeName ? ` <small>(${esc(ab.homeName)})</small>` : ''}</p>`]);
  } else {
    rows.push(['나를 보는 눈', `<p class="note">${raceLine || `이곳 사람들은 ${esc(J(x.race, '을/를'))} 여느 사람처럼 본다`}</p>`]);
  }
  for (const fn of REALM_LIFE_ROWS) for (const [k, v] of safe(() => fn(game, x.id), []) ?? []) rows.push([k, `<p class="note">${esc(v)}</p>`]);
  const others = lived.length > 1 ? `<details class="pl-more"><summary>살아 본 고장 ${lived.length}곳</summary>${livedChips(game, lived)}</details>` : '';
  return `<section class="card realm-life">
    <h2>사는 나라 <small>${esc(x.name)}</small></h2>
    <div class="sm-chips rl-head">${head}</div>
    ${rows.map(([k, v]) => `<div class="rl-row"><span class="lbl">${esc(k)}</span><div>${v}</div></div>`).join('')}
    ${others}
  </section>`;
}

/* ---------- 이번 달 그 나라 한 줄 ---------- */
const TONGUE_LINES = [
  [10, ['장터에서 알아듣는 말이 거의 없다. 손가락으로 값을 묻는다.', '아이들이 내 말을 흉내 내며 웃고 달아났다.']],
  [30, ['말을 반쯤 알아듣는다. 흥정이 길어지면 머리가 아프다.', '오늘 처음으로 이 나라 말로 농담을 알아들었다.']],
  [55, ['이제 장터 말은 막힘이 없다. 관청 글은 아직 더듬는다.', '꿈속에서 이 나라 말을 했다.']],
];
export function realmLines(g) {
  const x = realmLife(g);
  if (!x) return [];
  const out = [];
  const tl = TONGUE_LINES.find(([v]) => x.tongue < v);
  if (tl) out.push(...tl[1]);
  if (x.accent) out.push(`${x.accent} 탓에 처음 보는 사람은 꼭 어디서 왔느냐고 묻는다.`);
  if (x.faithDesc) out.push(x.faithDesc);
  if (x.status) out.push(x.status);
  if (x.law && x.homeLaw && x.law !== x.homeLaw) out.push(`이 나라 법은 다르다. ${x.law}`);
  const desc = String(REALMS[x.id]?.desc ?? '').split(/(?<=[.!?])\s+/).filter(Boolean).slice(1);
  out.push(...desc);
  if (x.treat === 'wary' || x.treat === 'scorn') out.push(`가게 주인이 ${x.race}인 나를 보고 값을 한 번 더 불렀다.`);
  if (x.treat === 'welcome') out.push(`이곳 사람들은 ${x.race}에게 먼저 인사를 건넨다.`);
  const al = safe(() => abroadLine(g));
  if (al) out.push(String(al).replace(new RegExp(`^(${[x.short, x.name].filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\s*`), ''));
  for (const fn of REALM_LINES) out.push(...(safe(() => fn(g, x.id), []) ?? []));
  return out.filter(Boolean);
}
export function renderRealmNow(game) {
  if (L(game).travel) return '';
  const x = safe(() => realmLife(game));
  if (!x || (x.citizen && x.standing !== '귀화' && x.id === 'leonia')) return '';
  if (x.citizen && x.lived > 60) return ''; // 다섯 해 넘게 산 내 나라면 더 말하지 않는다
  const ls = safe(() => realmLines(game), []) ?? [];
  if (!ls.length) return '';
  const t = ls[mi(game) % ls.length];
  return `<section class="card rl-now"><p class="note"><b>${esc(x.short)}</b> ${esc(t)}</p></section>`;
}

/** 연대기 '나' 맨 아래: 살아 본 고장 */
export function renderPlacesLived(game) {
  const list = safe(() => placesLived(game), []) ?? [];
  if (list.length < 2) return '';
  const rows = [...list].sort((a, b) => a.from - b.from).map((x) => `<li class="${x.here ? 'mine' : ''}"><time>${Math.floor((x.from - 1) / 12)}년</time><span>${esc(x.name)} <small>${esc(x.realmName)} · ${esc(yearsWord(x.m))}${x.here ? ' · 지금 사는 곳' : ''}</small></span></li>`).join('');
  return `<section class="card chron-card places-lived"><h2>살아 본 고장 <small>${list.length}곳</small></h2><ul class="chron">${rows}</ul></section>`;
}

// 지도: 살아 본 고장 (지금 사는 곳은 지도가 이미 보여 준다)
const span = (x) => { const a = Math.floor((x.from - 1) / 12), b = Math.floor((x.to - 1) / 12); return a === b ? `${a}년` : `${a}~${b}년`; };
MAP_MARKS.push((g) => (safe(() => placesLived(g), []) ?? []).filter((x) => !x.here && x.m >= 6).map((x) => ({ place: x.place, kind: 'note', text: `내가 ${yearsWord(x.m)} 산 곳 (${span(x)})` })));
MAP_INFO.push((g, place) => {
  const x = place?.id ? g?.rooted?.places?.[place.id] : null;
  if (!x) return '';
  const here = L(g).place === place.id;
  return `<p class="note"><b>${here ? '지금 사는 곳' : '내가 산 곳'}</b> · ${esc(yearsWord(x.m))} (${esc(span(x))})</p>`;
});
