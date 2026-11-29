// 52단계 '숲지기와 나무꾼' 화면(src/forest). 읽기만 한다.
// forestView(s): '나' 화면 덩이 '숲 일' (일·벌목권·가진 장작·목재·숯·숯가마·잡은 도벌꾼·최근 일)
// forestsView(s): '지도' 화면 카드 '숲' (고장별 숲 크기와 줄고 느는 흐름·임자·숲 법·산불·금기·시세)
import { forestInfo } from '../forest/index.js';
import { vignetteImage } from '../art/vignette.js';
import { esc } from './util.js';

const safe = (fn, d = null) => { try { return fn() ?? d; } catch (e) { console.error(e); return d; } };
let G = null;
const art = (variant) => (G ? safe(() => vignetteImage({ plate: 'forest', variant, year: G.date.year, month: G.date.month }), '') : '');
const list = (x) => (Array.isArray(x) ? x : []);
const num = (v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
const bar = (v, cls = '') => `<span class="wd-bar ${cls}"><i style="width:${num(v)}%"></i></span>`;
const TREND = { grow: ['느는 중', 'up'], shrink: ['주는 중', 'down'], steady: ['그대로', 'plain'] };
const GOODS = ['장작', '목재', '숯'];
const goods = (o, unit = '') => GOODS.filter((k) => o && o[k] != null).map((k) => `<span class="chip">${k} <b>${esc(String(o[k]))}</b>${unit}</span>`).join('');

export function forestView(s) {
  const m = s?.mine;
  if (!m || (!m.job && !m.licence && !m.keeper && !list(m.kilns).length && !list(m.log).length)) return '';
  const kilns = list(m.kilns);
  const src = art(m.job === '숲지기' ? 'keeper' : kilns.length || m.job === '숯쟁이' ? 'kiln' : 'fell');
  const stock = goods(m.stock);
  return `<div class="block fo-block">
    <h3>숲 일 <small>${esc(m.job ?? '')}</small></h3>
    ${src ? `<img class="blk-art" src="${src}" alt="숲 일">` : ''}
    <p class="note">${m.licence ? `벌목권 · ${esc(m.licence.forestName ?? '')}${m.licence.untilYear ? ` (${esc(String(m.licence.untilYear))}년까지)` : ''}` : '벌목권 없음 · 허가 없이 베면 도벌이다'}${m.keeper ? ` · 맡은 숲 ${esc(m.keeper)}` : ''}${m.caught ? ` · 잡은 밀렵·도벌꾼 ${esc(String(m.caught))}` : ''}</p>
    ${stock ? `<p class="fo-goods">${stock}</p>` : ''}
    ${kilns.length ? `<p class="ac-h">숯가마</p>${kilns.map((k) => `<div class="wd-row kn-row"><span>${esc(k.placeName ?? '')} · ${esc(k.state ?? '')}</span>${bar(k.charge, 'mana')}</div>`).join('')}` : ''}
    ${list(m.log).length ? `<details class="pl-more"><summary>숲에서 있었던 일 ${m.log.length}가지</summary><ul class="pl-news">${m.log.slice().reverse().map((t) => `<li><span>${esc(typeof t === 'string' ? t : t?.text ?? '')}</span></li>`).join('')}</ul></details>` : ''}
  </div>`;
}

function forestRow(f) {
  const [tw, tc] = TREND[f.trend] ?? TREND.steady;
  return `<li class="sx-one${f.fire ? ' fo-burn' : ''}">
    <div class="pi-top"><b>${esc(f.name ?? '')}</b><em class="${f.fire ? 'down' : tc}">${f.fire ? '산불' : tw}</em></div>
    <p class="note">${[f.placeName, f.rule && f.owner && String(f.rule).includes(f.owner) ? '' : f.owner, f.rule].filter(Boolean).map(esc).join(' · ')}</p>
    <div class="wd-row kn-row"><span>숲의 크기</span>${bar(f.size, num(f.size) < 30 ? 'warn' : 'kin')}</div>
    ${f.fire ? `<p class="note"><b class="down">산불</b> ${esc(f.fire)}</p>` : ''}
    ${f.taboo ? `<p class="note fo-taboo">${esc(f.taboo)}</p>` : ''}
  </li>`;
}

export function forestsView(s) {
  const all = list(s?.forests);
  if (!all.length) return '';
  // 불난 숲·줄어드는 숲을 먼저
  const rank = (f) => (f.fire ? 0 : f.trend === 'shrink' ? 1 : 2);
  const sorted = all.slice().sort((a, b) => rank(a) - rank(b));
  const src = art(sorted[0]?.fire ? 'fire' : 'grove');
  const prices = goods(s.prices, ' 은화');
  return `<section class="card fo-map">
    <h2>숲 <small>${all.length}곳</small></h2>
    ${src ? `<img class="blk-art" src="${src}" alt="숲">` : ''}
    ${prices ? `<p class="fo-goods"><span class="lbl">시세</span>${prices}</p>` : ''}
    <ul class="pi-crews">${sorted.slice(0, 5).map(forestRow).join('')}</ul>
    ${sorted.length > 5 ? `<details class="pl-more"><summary>다른 숲 ${sorted.length - 5}곳</summary><ul class="pi-crews">${sorted.slice(5).map(forestRow).join('')}</ul></details>` : ''}
  </section>`;
}

const withG = (g, fn) => { G = g; try { return fn(safe(() => forestInfo(g))); } finally { G = null; } };
export const renderForestBlock = (game) => withG(game, forestView);
export const renderForestsMap = (game) => withG(game, forestsView);
