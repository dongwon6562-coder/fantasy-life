// 56단계 '내 일' 카드 (이번 달 화면). 읽기만 한다.
// 일 이름·단계, 다음 단계까지 얼마, 한 번 일할 때 품삯, 이 일을 한 햇수, 모은 돈을 쓸 곳 한 줄.
// 접힌 한 줄이 기본이고, 누르면 펼친다(ui.jobOpen).
// 정보: 도우미4 jobInfo(지난달 품삯·이어진 달·가업·깎인 품삯), 도우미2 hearthInfo(집 사다리), 도우미3 spendInfo(큰 쓸 곳).
// 일이 없는 어른이면 '일 없음' 한 줄과 일자리 구하기 단추.
import { jobDef, jobRank, WORK } from '../jobs.js';
import { jobInfo } from '../career/index.js';
import { L, isAdult } from '../adventure/core.js';
import { PLACES } from '../places.js';
import { ACTIONS } from '../actions.js';
import { houseStatus, hearthInfo } from '../house/index.js';
import { spendInfo } from '../spend/index.js';
import { esc } from './util.js';

const safe = (fn, d = null) => { try { return fn() ?? d; } catch (e) { console.error(e); return d; } };
const meter = (v) => `<span class="ws-bar"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></span>`;
const SK = { sword: '검술', magic: '마법', letters: '글과 학문', farming: '농사', cooking: '요리', trade: '장사', herbs: '약초', smithing: '대장일', sailing: '뱃일' };
const yearsWord = (m) => (m < 12 ? `${Math.max(1, Math.round(m))}달째` : `${Math.floor(m / 12)}해째`);
const avail = (g, id) => !!id && !!safe(() => { const a = ACTIONS.find((x) => x.id === id); return a?.available?.(g) && !a.block?.(g); }, false);
const actName = (id) => ACTIONS.find((x) => x.id === id)?.name ?? '그 일';

/** 지금 일의 모습: jobInfo에 사다리·일터 여부·능력 반영 품삯을 더한다 */
export function jobView(g) {
  const life = L(g), j = life.job, def = jobDef(g);
  if (!j || !def) return null;
  const info = safe(() => jobInfo(g)) ?? {};
  const rk = jobRank(g), ranks = def.ranks ?? ['견습', '숙련', '장인', '명장'];
  const next = info.next ? { ...info.next, what: info.next.what === '기술' ? (SK[def.skill] ?? '솜씨') : info.next.what === '달' ? '일한 달' : info.next.what } : null;
  const pl = PLACES[j.place] ?? PLACES[life.place];
  const statV = g.player.stats[def.stat] ?? 0;
  const wage = Array.isArray(def.wage) ? Math.max(1, Math.round((def.wage[rk] ?? def.wage[0]) * (pl?.wage ?? 1) * (0.85 + statV / 250))) : info.wage ?? null;
  return { id: j.id, name: def.name, rank: rk, rankName: ranks[rk], ranks, place: j.place, placeName: pl?.name ?? '', months: j.months ?? 0, next, wage, here: j.place === life.place,
    paid: info.paid ?? 0, kept: info.kept ?? 0, family: info.family ?? null, cut: !!info.cut };
}

/** 모은 돈을 쓸 곳 후보: 집(사다리·짓기) + 큰 쓸 곳 */
export function spendCands(g) {
  const money = g.player.money ?? 0, life = L(g), out = [];
  if (!life.travel) {
    const hi = safe(() => hearthInfo(g));
    const hs = safe(() => houseStatus(g));
    for (const b of hi?.buy ?? []) {
      if (b.key === 'rent') continue;
      const name = b.key === 'up' ? '작은 집을 집으로 늘리기' : b.key === 'grow' ? `집을 ${b.kind}으로 늘리기` : `${b.kind} 사기`;
      out.push({ id: `home-${b.key}`, name, cost: b.price, can: b.can, where: b.placeName, act: null, home: true, wait: b.key === 'small' || b.key === 'house' ? '매물 말이 오면' : null });
    }
    if (hs && !hs.homes.some((h) => h.here) && !hs.build) {
      for (const [k, c] of Object.entries(hs.buildCosts ?? {})) if (k === 'house' || (k === 'hut' && hs.hutOk)) out.push({ id: `build-${k}`, name: `${k === 'hut' ? '오두막' : '집'} 짓기`, cost: c, can: money >= c, where: hs.placeName, act: 'house_build', home: true });
    }
  }
  for (const x of safe(() => spendInfo(g), []) ?? []) out.push({ id: x.id, name: x.name, cost: x.cost, can: x.can, where: x.where, act: x.open ? x.act : null });
  return out.filter((x) => x.cost > 0);
}
/** 한 줄: { text, ok, act } — 지금 할 수 있는 것(내 집이 먼저), 없으면 가장 가까운 것까지 얼마 */
export function spendLine(g) {
  const money = g.player.money ?? 0, list = spendCands(g);
  if (!list.length) return null;
  const go = list.filter((x) => x.can && x.act && avail(g, x.act)).sort((a, b) => (b.home ? 1 : 0) - (a.home ? 1 : 0) || b.cost - a.cost)[0];
  if (go) return { text: `${go.name}${go.where ? ` (${go.where})` : ''}, 은화 ${go.cost}닢`, ok: true, act: go.act };
  const can = list.filter((x) => x.can).sort((a, b) => (b.home ? 1 : 0) - (a.home ? 1 : 0) || b.cost - a.cost)[0];
  if (can) return { text: `${can.name}${can.where ? ` (${can.where})` : ''}, 은화 ${can.cost}닢${can.wait ? ` · ${can.wait}` : ''}`, ok: true, act: null };
  const near = [...list].sort((a, b) => a.cost - b.cost)[0];
  return { text: `${near.name}${near.where ? ` (${near.where})` : ''}까지 은화 ${near.cost - money}닢 더`, ok: false, act: null };
}

function renderNoJob(game) {
  if (!safe(() => isAdult(game), false) || L(game).travel || !avail(game, 'seek_job')) return '';
  const here = L(game).place;
  const n = Object.values(WORK).filter((d) => !d.faction && d.places?.includes(here)).length;
  return `<section class="card job-none"><p class="note"><b>내 일</b> 아직 일이 없다${n ? ` · 여기서 구할 만한 일 ${n}가지` : ''} <button class="ghost small" data-act="seek_job">일자리 구하기: 할 일에 넣기</button></p></section>`;
}

export function renderJobNow(game, ui = {}, opt = {}) {
  const j = safe(() => jobView(game));
  if (!j) return opt.others ? '' : renderNoJob(game); // 농장·가게·여관 같은 내 벌이 카드가 있으면 '일 없음'은 띄우지 않는다
  const sp = safe(() => spendLine(game));
  const nx = j.next;
  const pct = nx ? (nx.have / Math.max(1, nx.need)) * 100 : 100;
  const right = j.wage ? `한 번 은화 ${j.wage}닢쯤${j.cut ? ' (깎임)' : ''}` : '';
  const bits = [`${esc(j.placeName)}에서 ${esc(yearsWord(j.months))}`];
  if (j.family) bits.push('가업');
  if (j.kept) bits.push(`옮겨도 이어 온 ${yearsWord(j.kept).replace('째', '')}`);
  if (j.paid) bits.push(`<!--sfx-->지난달 품삯 은화 ${j.paid}닢<!--/sfx-->`);
  if (j.cut) bits.push('<b class="warn">일터 고비를 버티느라 품삯이 깎였다</b>');
  if (!j.here) bits.push('<b class="warn">일터를 떠나 있다</b>');
  return `<details class="card workshop job-now"${ui.jobOpen ? ' open' : ''}>
    <summary>
      <span class="ws-title"><span class="lbl">${j.family ? '가업' : '내 일'}</span><strong>${esc(j.rankName && j.rankName !== j.name ? `${j.name} · ${j.rankName}` : j.name)}</strong></span>
      <span class="ws-demand${j.cut ? ' down' : ''}">${esc(right)}</span>
      ${sp?.ok ? `<span class="jn-can">${esc(sp.text)}</span>` : ''}
    </summary>
    <div class="ws-body">
      <div class="ws-ladder" aria-label="일 단계">${j.ranks.map((r, i) => `<span class="${i < j.rank ? 'past' : i === j.rank ? 'now' : ''}">${esc(r)}</span>`).join('<i aria-hidden="true"></i>')}</div>
      ${nx ? `<div class="ws-stat"><span>${esc(nx.rankName)}까지</span>${meter(pct)}<span class="v"><!--sfx-->${esc(nx.what)} ${nx.have}/${nx.need}<!--/sfx--></span></div>` : j.rank >= j.ranks.length - 1 ? '<p class="note">이 일의 끝 단계에 올랐다.</p>' : ''}
      <p class="note">${bits.join(' · ')}</p>
      ${sp ? `<p class="jn-spend${sp.ok ? ' ok' : ''}"><span><!--sfx-->모은 돈 은화 ${game.player.money}닢${sp.ok ? '' : ` · ${esc(sp.text)}`}<!--/sfx--></span>${sp.act ? `<button class="ghost small" data-act="${esc(sp.act)}">${esc(actName(sp.act))}: 할 일에 넣기</button>` : ''}</p>` : ''}
    </div>
  </details>`;
}

/** 사건 창: 일을 잃을 수 있는 사건이면 걸린 것 띠 (pendingEvent.stake: [짧은 말]) */
export function stakeBand(e) {
  const s = Array.isArray(e?.stake) ? e.stake.filter(Boolean) : [];
  if (!s.length) return '';
  return `<p class="ev-stake"><b>걸린 것</b> ${s.map((x) => `<span>${esc(x)}</span>`).join('')}</p>`;
}
/** 고르기마다 잃는 것 꼬리표 (pendingEvent.loses: [짧은 말 | null]) */
export const loseTag = (e, i) => (Array.isArray(e?.loses) && e.loses[i] ? `<span class="opt-lose">잃는다: ${esc(e.loses[i])}</span>` : '');

/** 고르기 전후로 잃은 것 (일·집): 고르기 직전에 snap, 결과 창에 lostBand */
export function stakeSnap(game) {
  const life = L(game), j = life.job, def = j ? WORK[j.id] : null;
  return { job: j && def ? { id: j.id, name: def.name, rank: safe(() => def.ranks[jobRank(game)], ''), months: j.months } : null, houses: [...(life.houses ?? [])] };
}
export function lostOf(game, snap) {
  if (!snap) return [];
  const life = L(game), out = [];
  if (snap.job && life.job?.id !== snap.job.id) out.push(`${snap.job.name} 일${snap.job.rank ? ` (${snap.job.rank}, ${yearsWord(snap.job.months).replace('째', '')} 쌓은 것)` : ''}`);
  const now = new Set(life.houses ?? []);
  const gone = snap.houses.filter((p) => !now.has(p));
  if (gone.length) out.push(`${gone.map((p) => PLACES[p]?.name ?? '먼 고장').join('·')}의 내 집`);
  return out;
}
export const lostBand = (list) => (list?.length ? `<p class="ev-stake lost"><b>잃은 것</b> ${list.map((x) => `<span>${esc(x)}</span>`).join('')}</p>` : '');
