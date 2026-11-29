// 54단계: '정세' 카드의 나라는 지금 사는 나라. 레오니아 밖(다른 왕국·주인 없는 땅)에 살면 그 나라 정세를 먼저, 레오니아는 한 줄로 뒤에.
// hereRealm(game): 지금 사는 나라 id ('wild'면 주인 없는 땅), realmTitle(game): 카드 제목, abroadRows(game, leoniaRows): [k, v] 줄
import { L } from '../adventure/core.js';
import { currentRealm, realmInfo, realmName } from '../realms/index.js';
import { REALMS } from '../realms/data.js';
import { rulerLine, warsOf, relOf, relWord } from '../politics/index.js';
import { foeIn, edgeOf } from '../politics/state.js';
import { crownInfo } from '../crowns/index.js';

const safe = (fn, d = null) => { try { return fn() ?? d; } catch (e) { console.error(e); return d; } };

export function hereRealm(game) {
  const pl = safe(() => L(game).place, null) ?? 'ern';
  if (pl === 'estella' || String(pl).startsWith('fr_')) return 'wild';
  return safe(() => currentRealm(game), 'leonia') ?? 'leonia';
}

export function realmTitle(game) {
  const id = hereRealm(game);
  if (id === 'leonia') return '레오니아 정세';
  if (id === 'wild') return '변경 정세';
  return `${REALMS[id]?.short ?? safe(() => realmName(id), '이 땅')} 정세`;
}

// 레오니아 줄에서 큰 일만 골라 한 줄로 (밖에 살 때 고향 소식)
function leoniaLine(rows, alarm) {
  const hot = rows.filter(([k, v]) => k && alarm.test(v) && k !== '봉인' && k !== '하늘과 땅');
  const king = rows.find(([k]) => k === '국왕');
  if (hot.length) return hot.slice(0, 2).map(([k, v]) => `${k} ${v}`).join(' · ');
  return king ? `국왕 ${king[1]} · 큰 변고는 없다` : '큰 변고는 없다';
}

/** 밖에 살 때 줄: 그 나라 줄 + 세상 줄(봉인·하늘과 땅) + 레오니아 한 줄. 레오니아에 살면 null */
export function abroadRows(game, rows, alarm) {
  const id = hereRealm(game);
  if (id === 'leonia') return null;
  const world = rows.filter(([k]) => k === '봉인' || k === '하늘과 땅');
  const out = [];
  if (id === 'wild') {
    out.push(['이 땅', '어느 왕도 다스리지 않는다. 법보다 칼이 가깝다']);
  } else {
    const r = safe(() => realmInfo(game, id));
    const c = safe(() => crownInfo(game, id));
    const ruler = safe(() => rulerLine(game, id)) || r?.ruler;
    if (ruler) out.push(['다스리는 이', ruler]);
    if (c?.stabWord) out.push(['나라 형편', c.stabWord + (c.stab < 30 ? ' (붕괴 직전)' : '')]);
    const wars = safe(() => warsOf(game, id), []) ?? [];
    out.push(['전쟁', wars.length ? wars.slice(0, 2).map((w) => { const e = edgeOf(w, id); return `${REALMS[foeIn(w, id)]?.short ?? '이웃'}와(과) 전쟁 중 (${e < -3 ? '밀리는 중' : e > 3 ? '우세' : '팽팽함'})`; }).join(' · ') : '잠잠함']);
    const rel = safe(() => relOf(game, id, 'leonia'));
    if (rel != null) out.push(['레오니아와', relWord(rel)]);
    if (r?.priceWord) out.push(['물가', r.priceWord]);
    if (r?.standing) out.push(['내 처지', r.standing === '모름' || r.standing === '가 봄' ? '나그네' : r.standing]);
    const n = c?.news?.[0];
    if (n?.text) out.push(['요즘', n.text]);
  }
  out.push(...world);
  out.push([safe(() => realmInfo(game, 'leonia')?.citizen, false) ? '고향 레오니아' : '레오니아', leoniaLine(rows, alarm)]);
  return out;
}
