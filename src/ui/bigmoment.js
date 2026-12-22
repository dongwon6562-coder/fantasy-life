// 62단계 '이야기의 앞뒤': 내 삶의 큰일과 식구의 어려움을 이번 달 맨 위에. 읽기만 한다.
// renderBigNow(game, ui): 이번 달에 적힌 큰일(src/fit.js bigNow). 가장 무거운 것 하나는 큰 카드, 나머지는 그 아래 한 줄씩.
// renderKinTrouble(game): 식구(와 나)가 앓거나 갇혀 있는 동안 달마다 서는 줄. 그 달의 큰 카드가 이미 말한 사람은 뺀다.
import { bigNow } from '../fit.js';
import { availableActions, blockedActions } from '../game.js';
import { healthInfo, healthState } from '../health/index.js';
import { prisonInfo } from '../prison/index.js';
import { relationLabel } from '../relations.js';
import { byId } from '../npc.js';
import { portrait } from '../art/portrait.js';
import { icon } from '../art/icons.js';
import { esc } from './util.js';

const safe = (fn, d = null) => { try { return fn() ?? d; } catch (e) { console.error(e); return d; } };
const EYE = { jail: '옥에 갇힘', sick: '병', death: '떠나보냄', teacher: '스승', fight: '싸움', wed: '혼인', birth: '태어남', job: '일', magic: '마법', circle: '마법', awaken: '마법', plague: '역병', quest: '의뢰', home: '집', leave: '떠남' };
const KIND_IC = { jail: 'bars', sick: 'flask', death: 'candle', teacher: 'book', fight: 'sword', wed: 'ring', birth: 'heart', job: 'labor', magic: 'meditate', circle: 'meditate', awaken: 'meditate', plague: 'skull', quest: 'flag', home: 'home', leave: 'cart' };
const WEIGHT = { grave: 3, bad: 2, good: 1 };
const KIN = /배우자|아들|딸|아버지|어머니|형|오빠|누나|언니|동생|연인/;
const mo = (m) => (m >= 24 ? `${Math.floor(m / 12)}년${m % 12 ? ` ${m % 12}달` : ''}` : `${m}달`);

/** 이어서 할 일: 지금 할 수 있으면 계획에 넣는 단추, 막혔으면 까닭, 목록에 없으면 아무것도 */
function todoOf(game, id) {
  if (!id) return '';
  const a = safe(() => availableActions(game), []).find((x) => x.id === id);
  if (a) return `<button type="button" class="ghost sm td-act bm-do" data-act="${esc(a.id)}"><b>${esc(a.name)}</b> 계획에 넣기</button>`;
  const b = safe(() => blockedActions(game), []).find((x) => x.action.id === id);
  return b ? `<p class="bm-why">${esc(b.action.name)}: ${esc(b.why)}</p>` : '';
}

export function renderBigNow(game) {
  const list = safe(() => bigNow(game), []);
  if (!list.length) return '';
  const [top, ...rest] = list.slice().sort((a, b) => (WEIGHT[b.tone] ?? 1) - (WEIGHT[a.tone] ?? 1));
  const p = top.who != null ? safe(() => byId(game, top.who)) : null;
  const face = p && !p.isPlayer
    ? `<span class="bm-face">${safe(() => portrait(game, p, { size: 76, bust: true, title: p.name }), '')}</span>`
    : `<span class="bm-ic" aria-hidden="true">${icon(KIND_IC[top.kind] ?? 'flag', 30)}</span>`;
  return `<section class="card big-now t-${esc(top.tone ?? 'good')}" aria-label="이번 달의 큰일">
    <div class="bm-top">${face}
      <div class="bm-txt"><span class="bm-eye">${esc(EYE[top.kind] ?? '큰일')}</span><h2>${esc(top.title)}</h2><p>${esc(top.text)}</p>${todoOf(game, top.todo)}</div></div>
    ${rest.length ? `<ul class="bm-rest">${rest.map((x) => `<li class="t-${esc(x.tone ?? 'good')}"><b>${esc(x.title)}</b> <span>${esc(x.text)}</span>${todoOf(game, x.todo)}</li>`).join('')}</ul>` : ''}
  </section>`;
}

/** 식구의 병과 옥살이, 그리고 내 병: [{ who, text, bad }] */
function troubles(game) {
  const told = new Set(safe(() => bigNow(game), []).filter((b) => b.kind === 'sick' || b.kind === 'jail').map((b) => b.who));
  const rel = (p) => { const r = safe(() => relationLabel(game, p), ''); return KIN.test(r) ? `${r} ${p.name}` : p.name; };
  const raw = new Map(safe(() => healthState(game).sick, []).map((s) => [s.id, s.who]));
  const out = [];
  for (const s of (safe(() => healthInfo(game))?.sick ?? []).slice().sort((a, b) => b.sev - a.sev)) {
    const id = raw.get(s.id), p = s.me ? null : safe(() => byId(game, id));
    if (s.me ? ['me', null, game.player.id].some((x) => told.has(x)) : told.has(id)) continue;
    out.push({ kind: 'sick', bad: s.sev >= 55, who: s.me ? '나' : p ? rel(p) : s.who, text: `${s.name} · ${s.sevWord}${s.months ? ` · ${s.months}달째` : ''} · ${s.treat ? `${s.treat}에게 맡김` : '아직 아무도 돌보지 않는다'}`, open: !s.treat });
  }
  for (const k of safe(() => prisonInfo(game))?.kin ?? []) {
    if (told.has(k.id)) continue;
    const p = safe(() => byId(game, k.id));
    out.push({ kind: 'jail', bad: false, who: p ? rel(p) : k.name, text: `${k.place} 감옥에 갇혀 있다${k.left ? ` · ${mo(k.left)} 남음` : ''}` });
  }
  return out;
}

export function renderKinTrouble(game) {
  const list = safe(() => troubles(game), []);
  if (!list.length) return '';
  // 아이는 '치료 구하기' 대신 제가 할 수 있는 돌봄을 권한다 (health/child.js)
  const seek = list.some((x) => x.open) ? ['health_kid_call', 'health_kid_nurse', 'health_seek'].map((id) => (id === 'health_seek' || safe(() => availableActions(game), []).some((x) => x.id === id) ? todoOf(game, id) : '')).find(Boolean) ?? '' : '';
  const li = (x) => `<li class="${x.bad ? 'bad' : ''}"><span class="kt-ic" aria-hidden="true">${icon(KIND_IC[x.kind], 16)}</span><span><b>${esc(x.who)}</b> ${esc(x.text)}</span></li>`;
  return `<section class="kin-trouble${list.some((x) => x.bad) ? ' bad' : ''}" aria-label="식구의 병과 옥살이">
    <ul>${list.slice(0, 3).map(li).join('')}</ul>
    ${list.length > 3 ? `<p class="note">그 밖에 ${list.length - 3}명이 더 있다. 아래 '지금 내 형편'에 다 적혀 있다.</p>` : ''}${seek}
  </section>`;
}
