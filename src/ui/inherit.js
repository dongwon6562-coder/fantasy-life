// 57단계 대를 잇는 화면. 읽기만 한다(건너뛰기 단추만 도우미2 skipToAdult를 부른다).
// renderInheritNow: 대를 이은 뒤 석 달 동안 이번 달 화면 맨 위 '물려받은 것' 한 장 (몇 대째·선대·돈·맡긴 돈·집·땅·가업·빚·원수·맹세·형제 몫·후견인)
//   어린 상속자는 후견 띠(누가 맡나·맡긴 돈·떼는 품삯·열여섯까지)와 '어른이 될 때까지 건너뛰기' 단추.
// inheritBand: 후견(inh_ward)·유산 나누기(inh_split) 사건 창 띠.
// heirPreview: 대 잇기 창(누구로 이을까)에 '넘어갈 것' 미리 보기(도우미2 heirloom).
import { inheritInfo } from '../inherit/index.js';
import { heirloom } from '../house/index.js';
import { genInfo } from '../aftergen/index.js';
import { L } from '../adventure/core.js';
import { prefs, setPref } from './settings.js';
import { esc } from './util.js';

const safe = (fn, d = null) => { try { return fn() ?? d; } catch (e) { console.error(e); return d; } };
const coin = (n) => `은화 ${Math.round(n)}닢`;
const chip = (k, v, cls = '') => `<span class="sm-chip${cls ? ` ${cls}` : ''}"><span>${esc(k)}</span><b>${esc(v)}</b></span>`;
const mk = (g) => g.date.year * 12 + g.date.month;
const genKey = (g) => `${g.uid ?? ''}|${g.player?.id}|${L(g).gen ?? 1}`;
const SHOW_MONTHS = 3;

/** 이 대에서 '물려받은 것'을 보여 줄 달인가 (처음 본 달부터 석 달, 접으면 끝) */
function showNow(game) {
  const k = genKey(game), now = mk(game);
  let m = prefs().inhSeen;
  if (!m || m.k !== k) { m = { k, at: now, shut: false }; setPref('inhSeen', m); }
  return !m.shut && now - m.at < SHOW_MONTHS;
}

function lastRows(x) {
  const rows = [];
  const goods = [];
  if (x.money > 0) goods.push(chip('받은 돈', coin(x.money), 'up'));
  else if (x.trust > 0) goods.push(chip('후견인이 맡은 돈', coin(x.trust)));
  else if (!x.estate) goods.push(chip('받은 돈', '없음'));
  for (const h of x.houses ?? []) goods.push(chip('집', h, 'up'));
  for (const l of x.land ?? []) goods.push(chip('땅', l));
  if (x.shop) goods.push(chip('가게', x.shop, 'up'));
  if (x.farm) goods.push(chip('밭', x.farm, 'up'));
  if (x.trade) goods.push(chip('가업', x.trade));
  if (goods.length) rows.push(['물려받은 것', goods.join('')]);
  const burdens = [];
  if (x.debt > 0) burdens.push(chip('빚', coin(x.debt), 'down'));
  if (x.foes?.length) burdens.push(chip('원수', x.foes.join(', '), 'down'));
  if (x.oaths > 0) burdens.push(chip('남은 맹세', `${x.oaths}가지`));
  if (burdens.length) rows.push(['함께 넘어온 것', burdens.join('')]);
  const name = [];
  if (x.renown > 0) name.push(chip('집안 이름값', String(x.renown)));
  if (x.share) name.push(chip('형제 몫', x.share));
  if (name.length) rows.push(['집안', name.join('')]);
  return rows.map(([k, v]) => `<div class="sm-row"><span class="lbl">${esc(k)}</span><div class="sm-chips">${v}</div></div>`).join('');
}

export function renderInheritNow(game) {
  const s = safe(() => inheritInfo(game));
  const x = s?.last;
  if (!x || !(x.gen > 1) || !showNow(game)) return '';
  const w = s.ward;
  const ward = w && w.yearsLeft > 0 ? `<div class="ih-ward">
      <p class="note"><b>후견</b> ${esc(w.kind ?? '후견인')}${w.guardian ? ` ${esc(w.guardian)}` : ''}의 손에서 자란다 · 열여섯까지 ${w.yearsLeft}해${w.trust ? ` · 맡긴 돈 ${coin(w.trust)}${w.fee ? `, 키운 품삯으로 ${coin(w.fee)}쯤 뗀다` : ''}` : ''}</p>
      <button class="ghost small" id="inh-skip">어른이 될 때까지 건너뛰기 (${w.yearsLeft}해)</button>
    </div>` : '';
  return `<section class="card ih-now" aria-label="물려받은 것">
    <h2>${x.gen}대째 <small>${esc(x.from)}의 ${esc(x.word || '뒤')}로 · ${x.age}살에 이음</small></h2>
    ${lastRows(x)}
    ${(() => { const gi = safe(() => genInfo(game)); const ls = (gi?.lines ?? []).filter(Boolean).slice(0, 3); return ls.length ? `<div class="ih-changed"><span class="lbl">${esc(gi.who ? `${gi.who} 때와 달라진 것` : '선대 때와 달라진 것')}</span><ul>${ls.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>` : ''; })()}
    ${ward}
    <div class="actions-row"><button class="ghost small" id="inh-shut">다 보았다</button></div>
  </section>`;
}

/** 후견·유산 나누기 사건 창 띠 */
export function inheritBand(game) {
  const sc = L(game).scene;
  const kind = sc?.kind;
  if (kind !== 'inh_ward' && kind !== 'inh_split') return '';
  const s = safe(() => inheritInfo(game));
  if (!s) return '';
  if (kind === 'inh_ward' && s.ward) {
    const w = s.ward;
    return `<p class="ev-stake ih-band"><b>후견</b><span>${esc(w.kind ?? '후견인')}${w.guardian ? ` ${esc(w.guardian)}` : ''}</span>${w.trust ? `<span>맡긴 돈 ${coin(w.trust)}</span>` : ''}${w.fee ? `<span>떼는 품삯 ${coin(w.fee)}쯤</span>` : ''}<span>열여섯까지 ${w.yearsLeft}해</span></p>`;
  }
  const x = s.last;
  if (kind === 'inh_split' && x) {
    const bits = [x.estate ? `은화 ${x.estate}닢` : null, ...(x.houses ?? []), x.trade, x.debt ? `빚 ${coin(x.debt)}` : null].filter(Boolean);
    return bits.length ? `<p class="ev-stake ih-band"><b>선대가 남긴 것</b>${bits.map((b) => `<span>${esc(b)}</span>`).join('')}</p>` : '';
  }
  return '';
}

/** 대 잇기 창: 넘어갈 것 미리 보기 */
export function heirPreview(game) {
  const list = safe(() => heirloom(game), []) ?? [];
  if (!list.length) return '';
  return `<div class="ev-stake ih-band ih-pre"><b>넘어갈 것</b>${list.map((x) => `<span>${esc(x.what)}: ${esc(x.name)}${x.share < 1 && x.what !== '돈' ? ` (${Math.round(x.share * 100)}%)` : ''}</span>`).join('')}</div>`;
}

export function bindInherit(game, { rerender, run }) {
  const shut = document.getElementById('inh-shut');
  if (shut) shut.onclick = () => { const m = prefs().inhSeen; if (m) setPref('inhSeen', { ...m, shut: true }); rerender(); };
  const sk = document.getElementById('inh-skip');
  if (sk) sk.onclick = () => run();
}
