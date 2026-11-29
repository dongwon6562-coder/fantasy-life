// 52단계 '성을 둘러싼 싸움(공성전)' 화면(src/siege). 읽기만 한다.
// siegeNowView(s): 이번 달 화면 카드 — 내가 얽힌 공성 하나 (성 안: 식량·사기·성벽·병 / 성 밖: 참호·땅굴·공성 무기, 협상)
// siegesView(s): 지도 화면 카드 '공성' — 지금 에워싸인 성들과 지난 공성
import { siegeInfo } from '../siege/index.js';
import { vignetteImage } from '../art/vignette.js';
import { esc } from './util.js';

const safe = (fn, d = null) => { try { return fn() ?? d; } catch (e) { console.error(e); return d; } };
let G = null;
const art = (variant) => (G ? safe(() => vignetteImage({ plate: 'siege', variant, year: G.date.year, month: G.date.month }), '') : '');
const list = (x) => (Array.isArray(x) ? x : []);
const num = (v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
const bar = (v, cls = '') => `<span class="wd-bar ${cls}"><i style="width:${num(v)}%"></i></span>`;
// 성 안 수치는 낮을수록 위태롭다 (병은 높을수록)
const row = (name, v, { bad = false } = {}) => {
  const n = num(v), warn = bad ? n >= 50 : n < 30;
  return `<div class="wd-row kn-row sg-row"><span>${name}<b class="${warn ? 'down' : ''}">${n}</b></span>${bar(n, warn ? 'warn' : bad ? '' : 'kin')}</div>`;
};
const span = (m) => { const n = Math.max(0, Math.round(Number(m) || 0)); return n >= 12 ? `${Math.floor(n / 12)}년${n % 12 ? ` ${n % 12}달` : ''}째` : `${n}달째`; };
const HOW = { fell: '함락', surrendered: '항복', lifted: '풀림' };

function inside(x) {
  return `<div class="sg-side sg-in"><p class="ac-h">성 안</p>
    ${row('식량', x.food)}${row('사기', x.morale)}${row('성벽', x.walls)}${row('병', x.sick, { bad: true })}
  </div>`;
}
function outside(x) {
  const c = x.camp ?? {}, eng = list(c.engines);
  return `<div class="sg-side sg-out"><p class="ac-h">성 밖 진지</p>
    ${row('참호', c.trenches)}${row('땅굴', c.tunnel)}
    ${eng.length ? `<p class="sg-eng">${eng.map((e) => `<span class="chip">${esc(e)}</span>`).join('')}</p>` : ''}
  </div>`;
}

export function siegeNowView(s) {
  const x = s?.here;
  if (!x) return '';
  const role = s.myRole === 'outside' ? 'outside' : 'inside';
  const src = art(role === 'outside' ? 'camp' : num(x.food) < 30 ? 'hunger' : 'walls');
  const who = [x.attacker && `${x.attacker}의 군대`, x.defender && `${x.defender}의 성`].filter(Boolean).map(esc).join(' → ');
  // 내가 선 쪽을 먼저
  const sides = role === 'outside' ? outside(x) + inside(x) : inside(x) + outside(x);
  return `<section class="card sg-card${role === 'outside' ? ' out' : ''}">
    <h2>${esc(x.placeName ?? '')} 공성 <small>${span(x.monthsIn)}${x.stage ? ` · ${esc(x.stage)}` : ''}</small></h2>
    ${src ? `<img class="blk-art" src="${src}" alt="에워싸인 성">` : ''}
    <p class="note">${who}${who ? ' · ' : ''}나는 ${role === 'outside' ? '성 밖 진지에' : '성 안에'} 있다.</p>
    <div class="sg-sides">${sides}</div>
    ${x.weapons ? `<p class="note">${esc(x.weapons)}</p>` : ''}
    ${x.envoy ? `<p class="note"><b class="warn">협상</b> ${esc(x.envoy)}</p>` : ''}
  </section>`;
}

function siegeRow(x) {
  return `<li class="sx-one${x.mine ? ' here' : ''}">
    <div class="pi-top"><b>${esc(x.placeName ?? '')}</b><em class="${num(x.food) < 30 || num(x.walls) < 30 ? 'down' : 'plain'}">${esc(x.stage ?? span(x.monthsIn))}</em></div>
    <p class="note">${[x.attacker && `${x.attacker} → ${x.defender ?? ''}`, span(x.monthsIn), x.mine ? '내가 얽힌 공성' : ''].filter(Boolean).map(esc).join(' · ')}</p>
    <div class="sg-mini"><span>식량</span>${bar(x.food, num(x.food) < 30 ? 'warn' : 'kin')}<span>성벽</span>${bar(x.walls, num(x.walls) < 30 ? 'warn' : '')}</div>
  </li>`;
}

export function siegesView(s) {
  const now = list(s?.sieges), past = list(s?.past);
  if (!now.length && !past.length) return '';
  const src = now.length ? art('walls') : '';
  return `<section class="card sg-map">
    <h2>공성 <small>${now.length ? `지금 ${now.length}곳` : '지금은 없음'}</small></h2>
    ${src ? `<img class="blk-art" src="${src}" alt="에워싸인 성">` : ''}
    ${now.length ? `<ul class="pi-crews">${now.slice(0, 5).map(siegeRow).join('')}</ul>` : ''}
    ${now.length > 5 ? `<details class="pl-more"><summary>다른 공성 ${now.length - 5}곳</summary><ul class="pi-crews">${now.slice(5).map(siegeRow).join('')}</ul></details>` : ''}
    ${past.length ? `<details class="pl-more"><summary>지난 공성 ${past.length}번</summary><ul class="pl-news">${past.slice().reverse().map((p) => `<li><time>${esc(String(p.year ?? ''))}년</time><span>${esc(`${p.placeName ?? ''} ${HOW[p.how] ?? p.how ?? ''}`)}</span></li>`).join('')}</ul></details>` : ''}
  </section>`;
}

const withG = (g, fn) => { G = g; try { return fn(safe(() => siegeInfo(g))); } finally { G = null; } };
export const renderSiegeNow = (game) => withG(game, siegeNowView);
export const renderSiegesMap = (game) => withG(game, siegesView);
