// 56단계 '내 일' 카드 (이번 달 화면). 읽기만 한다.
// 일 이름·단계, 다음 단계까지 얼마, 한 번 일할 때 품삯, 이 일을 한 햇수, 모은 돈을 쓸 곳 한 줄.
// 접힌 한 줄이 기본이고, 누르면 펼친다(ui.jobOpen). 정보는 jobs.js(WORK·jobRank)와 집(houseStatus)에서 어림한다.
// 도우미4가 jobInfo(g)를, 도우미3이 큰 쓸 곳을 주면 그쪽을 먼저 쓴다(opt.info, opt.spend).
import { WORK, jobDef, jobRank } from '../jobs.js';
import { L } from '../adventure/core.js';
import { PLACES } from '../places.js';
import { ACTIONS } from '../actions.js';
import { houseStatus } from '../house/index.js';
import { esc } from './util.js';

const safe = (fn, d = null) => { try { return fn() ?? d; } catch (e) { console.error(e); return d; } };
const meter = (v) => `<span class="ws-bar"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></span>`;
const SK = { sword: '검술', magic: '마법', letters: '글과 학문', farming: '농사', cooking: '요리', trade: '장사', herbs: '약초', smithing: '대장일', sailing: '뱃일' };
const SKILL_AT = [30, 55, 80];
const MONTH_AT = [12, 36, 84];
const yearsWord = (m) => (m < 12 ? `${Math.max(1, Math.round(m))}달째` : `${Math.floor(m / 12)}해째`);

/** 지금 일의 모습 (jobs.js만으로 어림) */
export function jobView(g) {
  const life = L(g), j = life.job, def = jobDef(g);
  if (!j || !def) return null;
  const rk = jobRank(g), ranks = def.ranks ?? ['견습', '숙련', '장인', '명장'];
  let next = null;
  if (rk < ranks.length - 1 && !def.rankOf) {
    if (def.skill) next = { rankName: ranks[rk + 1], what: SK[def.skill] ?? '솜씨', have: Math.floor(g.player.skills[def.skill] ?? 0), need: SKILL_AT[rk] };
    else next = { rankName: ranks[rk + 1], what: '일한 달', have: Math.floor(j.months), need: MONTH_AT[rk] };
  }
  const pl = PLACES[j.place] ?? PLACES[life.place];
  const statV = g.player.stats[def.stat] ?? 0;
  const wage = Array.isArray(def.wage) ? Math.max(1, Math.round((def.wage[rk] ?? def.wage[0]) * (pl?.wage ?? 1) * (0.85 + statV / 250))) : null;
  return { id: j.id, name: def.name, rank: rk, rankName: ranks[rk], ranks, place: j.place, placeName: pl?.name ?? '', months: j.months, next, wage, here: j.place === life.place };
}

/** 모은 돈을 쓸 곳 한 줄: { text, act } (가장 가까운 것 하나) */
export function spendLine(g, extra = []) {
  const money = g.player.money ?? 0;
  const life = L(g);
  const avail = (id) => !!safe(() => ACTIONS.find((a) => a.id === id)?.available?.(g), false);
  // 다른 갈래가 준 큰 쓸 곳: 지금 되는 것 중 가장 비싼 것, 없으면 가장 싼 것까지 얼마 남았나
  const list = (extra ?? []).filter((x) => x && x.cost > 0);
  const can = list.filter((x) => x.can ?? money >= x.cost).sort((a, b) => b.cost - a.cost)[0];
  if (can) return { text: `${can.name}${can.where ? ` (${can.where})` : ''}, 은화 ${can.cost}닢`, ok: true, act: can.act && avail(can.act) ? can.act : null };
  const hs = safe(() => houseStatus(g));
  if (hs && !life.travel && !hs.homes.some((h) => h.here) && !hs.build) {
    const kinds = Object.entries(hs.buildCosts ?? {}).filter(([k]) => k === 'house' || (k === 'hut' && hs.hutOk)).sort((a, b) => a[1] - b[1]);
    const ok = kinds.filter(([, c]) => money >= c).pop();
    if (ok) return { text: `${hs.placeName}에 ${ok[0] === 'hut' ? '오두막' : '집'}을 지을 수 있다 (은화 ${ok[1]}닢)`, ok: true, act: avail('house_build') ? 'house_build' : null };
    const near = kinds[0];
    if (near) {
      const cheaper = list.sort((a, b) => a.cost - b.cost)[0];
      if (cheaper && cheaper.cost < near[1]) return { text: `${cheaper.name}까지 은화 ${cheaper.cost - money}닢 더`, ok: false };
      return { text: `${hs.placeName}에 ${near[0] === 'hut' ? '오두막' : '집'}을 지으려면 은화 ${near[1] - money}닢 더 (집값 ${hs.houseValue}닢쯤)`, ok: false };
    }
  }
  const cheaper = list.sort((a, b) => a.cost - b.cost)[0];
  if (cheaper) return { text: `${cheaper.name}까지 은화 ${cheaper.cost - money}닢 더`, ok: false };
  return null;
}

export function renderJobNow(game, ui = {}, opt = {}) {
  const j = opt.info ?? safe(() => jobView(game));
  if (!j) return '';
  const sp = safe(() => spendLine(game, opt.spend));
  const nx = j.next;
  const pct = nx ? (nx.have / Math.max(1, nx.need)) * 100 : 100;
  const right = j.wage ? `한 번 은화 ${j.wage}닢쯤` : '';
  return `<details class="card workshop job-now"${ui.jobOpen ? ' open' : ''}>
    <summary>
      <span class="ws-title"><span class="lbl">내 일</span><strong>${esc(j.rankName && j.rankName !== j.name ? `${j.name} · ${j.rankName}` : j.name)}</strong></span>
      <span class="ws-demand">${esc(right)}</span>
      ${sp?.ok ? `<span class="jn-can">${esc(sp.text)}</span>` : ''}
    </summary>
    <div class="ws-body">
      <div class="ws-ladder" aria-label="일 단계">${j.ranks.map((r, i) => `<span class="${i < j.rank ? 'past' : i === j.rank ? 'now' : ''}">${esc(r)}</span>`).join('<i aria-hidden="true"></i>')}</div>
      ${nx ? `<div class="ws-stat"><span>${esc(nx.rankName)}까지</span>${meter(pct)}<span class="v"><!--sfx-->${esc(nx.what)} ${nx.have}/${nx.need}<!--/sfx--></span></div>` : j.rank >= j.ranks.length - 1 ? '<p class="note">이 일의 끝 단계에 올랐다.</p>' : ''}
      <p class="note">${esc(j.placeName)}에서 ${esc(yearsWord(j.months))}${j.kept ? ` · 옮겨 와도 이어진 ${Math.floor(j.kept / 12)}해` : ''}${j.paid ? ` · <!--sfx-->지난달 품삯 은화 ${j.paid}닢<!--/sfx-->` : ''}${j.here ? '' : ' · <b class="warn">일터를 떠나 있다</b>'}</p>
    ${sp ? `<p class="jn-spend${sp.ok ? ' ok' : ''}"><span><!--sfx-->모은 돈 은화 ${game.player.money}닢${sp.ok ? '' : ` · ${esc(sp.text)}`}<!--/sfx--></span>${sp.act ? `<button class="ghost small" data-act="${esc(sp.act)}">${esc(ACTIONS.find((x) => x.id === sp.act)?.name ?? '그 일')}: 할 일에 넣기</button>` : ''}</p>` : ''}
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
