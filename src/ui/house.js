// 17단계 '내 집 마련과 살림' 화면(src/house). 읽기만 한다. '나' 화면 덩이 ('집과 재산' 장부 바로 위).
// 잠자리, 짓는 중인 집, 가진 집(이름·내력·방과 살림), 이웃, 이사, 판 집·불탄 집, 기록.
import { houseStatus, hearthInfo, heirloom } from '../house/index.js';
import { spendStatus } from '../spend/index.js';
import { playerAge } from '../game.js';
import { J } from '../narrative/text.js';
import { estateStatus } from '../estate/index.js';
import { HOME_NAMES } from '../places.js';
import { esc } from './util.js';

const safe = (fn, d = null) => { try { return fn() ?? d; } catch (e) { console.error(e); return d; } };
const bar = (v, cls = '') => `<span class="wd-bar ${cls}"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></span>`;
const BUILD_MONTHS = { hut: 3, house: 6, rebuild: 4 }; // src/house/build.js BUILDS의 months
const coin = (n) => `은화 ${Math.round(n)}닢`;
const moodWord = (m) => (m >= 25 ? '사이가 좋다' : m >= 8 ? '인사를 나눈다' : m > -8 ? '데면데면하다' : m > -25 ? '껄끄럽다' : '원수 같다');

export function renderHouseBlock(game) {
  const s = safe(() => houseStatus(game));
  if (!s) return '';
  const hearth = renderHearth(game, s);
  if (!s.homes.length && !s.build && !s.lost.length && !s.moving && !s.log.length && !hearth) return '';
  const B = s.build;
  const total = B ? BUILD_MONTHS[B.kind] ?? Math.max(1, B.monthsLeft) : 1;
  // 낡음·세·하인은 '집과 재산'(estate)이 맡는다. 같은 집을 두 번 그리지 않게 여기에 함께 싣는다.
  const est = Object.fromEntries((safe(() => estateStatus(game))?.homes ?? []).map((e) => [e.place, e]));
  const home = (h) => {
    const e = est[h.place];
    const bits = [`${esc(h.kindWord)} · ${esc(h.placeName)}${h.here && !e ? ' · 여기' : ''}`];
    if (h.built) bits.push(`${h.built}년부터${h.by ? ` (${esc(h.by)})` : ''}`);
    if (h.gens > 1) bits.push(`${h.gens}대째`);
    const state = e ? (e.living ? '여기 산다' : e.rented ? `세놓음 · 달마다 ${coin(e.rent)}` : '비어 있다') : h.kindWord;
    return `<li class="${h.here ? 'here' : ''}"><div class="top"><strong>${esc(h.name)}</strong><span class="note">${esc(state)}</span></div>
      <span class="note">${bits.join(' · ')}${h.worth ? ` · 값 은화 ${h.worth}닢` : ''}${e?.servants ? ` · 하인 ${e.servants}명 (달마다 ${coin(e.servantWage)})` : ''}</span>
      ${e ? `<div class="wd-row kn-row"><span>${esc(e.condWord)}</span>${bar(e.cond, e.cond < 40 ? 'low' : '')}</div>` : ''}
      ${h.rooms.length ? `<div class="hs-rooms">${h.rooms.map((r) => `<span class="chip" title="${esc(r.desc)}">${esc(r.name)}</span>`).join('')}<span class="note">${h.rooms.length}/${h.roomCap}칸</span></div>` : `<span class="note">들인 살림이 없다 (${h.roomCap}칸까지)</span>`}
      ${h.marks.length ? `<span class="note">집에 남은 흔적: ${h.marks.map(esc).join(', ')}</span>` : ''}</li>`;
  };
  return `<div class="block house-block">
    <h3>내 집 마련</h3>
    <p class="note">잠자리: <b>${esc(HOME_NAMES[s.sleep] ?? '어딘가')}</b>${s.moving ? ` · ${esc(s.moving.toName)}로 이사하는 중` : ''}</p>
    ${B ? `<div class="hs-build"><div class="wd-row kn-row"><span>${esc(B.placeName)}에 ${esc(B.name)} 짓는 중 · ${B.monthsLeft ? `${B.monthsLeft}달 남음` : '곧 다 지음'}</span>${bar(((total - B.monthsLeft) / total) * 100, 'kin')}</div></div>` : ''}
    ${hearth}
    ${s.homes.length ? `<ul class="ct-houses hs-homes">${s.homes.map(home).join('')}</ul>` : ''}
    ${s.neighbor ? `<p class="note">옆집 ${esc(s.neighbor.name)}: ${moodWord(s.neighbor.mood)}${s.neighbor.quarrels ? ` · 다툰 일 ${s.neighbor.quarrels}번` : ''}</p>` : ''}
    ${s.moves || s.built ? `<p class="note">${[s.built ? `지은 집 ${s.built}채` : '', s.moves ? `이사 ${s.moves}번` : ''].filter(Boolean).join(' · ')}</p>` : ''}
    ${s.lost.length ? `<details class="pl-more"><summary>떠나보낸 집 ${s.lost.length}채</summary><ul class="pl-news">${s.lost.map((x) => `<li><time>${x.year}년</time><span>${esc(x.placeName)} ${esc(x.name)} · ${esc(x.how)}${x.gens > 1 ? ` · ${x.gens}대 살던 집` : ''} · 되사려면 은화 ${x.buyback}닢</span></li>`).join('')}</ul></details>` : ''}
    ${s.log.length ? `<details class="pl-more"><summary>집에서 있었던 일 ${s.log.length}가지</summary><ul class="pl-news">${s.log.map((n) => `<li><time>${n.y}년${n.m ? ` ${n.m}월` : ''}</time><span>${esc(n.text)}</span></li>`).join('')}</ul></details>` : ''}
  </div>`;
}

// 56단계: 집 사다리(이 고장에서 셋방·작은 집·집, 가진 집은 늘리기), 살림 합침, 모신 부모, 선대의 일, 내가 떠나면 넘어갈 것, 모은 돈 쓴 곳
const KEY_WORD = { rent: '셋방', small: '작은 집', house: '집', up: '집으로 늘리기', grow: '늘리기' };
function renderHearth(game, s) {
  if ((safe(() => playerAge(game), 0) ?? 0) < 16) return '';
  const hi = safe(() => hearthInfo(game));
  const heir = safe(() => heirloom(game), []) ?? [];
  const sp = safe(() => spendStatus(game));
  const out = [];
  if (hi?.buy?.length && !s.moving) {
    const owns = s.homes.some((h) => h.here);
    out.push(`<div class="hs-ladder" aria-label="${esc(s.placeName)} 집 사다리">
      <p class="note"><b>${esc(s.placeName)}에서 ${owns ? '집 늘리기' : '내 집 마련'}</b> 가진 돈 ${coin(game.player.money)}</p>
      <ol>${hi.buy.map((b) => `<li class="${b.can ? 'can' : ''}"><span>${esc(b.key === 'grow' ? `${b.kind}으로 늘리기` : b.key === 'up' ? '작은 집을 집으로' : b.kind)}</span><b>${coin(b.price)}</b><em>${b.can ? (b.key === 'rent' ? '얻을 수 있다' : '살 수 있다') : esc(b.why ?? '')}</em></li>`).join('')}</ol>
      <p class="note">${owns ? '두 해 넘게 살고 넉넉하면 늘리자는 말이 온다.' : `여관·셋방에서 지내며 돈이 모이면 집이 나왔다는 말이 온다.${s.hutOk ? ' 터를 사서 오두막이나 집을 지을 수도 있다(할 일 ‘집을 짓는다’).' : ''}`}</p>
    </div>`);
  }
  const life = [];
  if (hi?.paid) life.push(`이 대에 방값으로 ${coin(hi.paid)}을 냈다`);
  if (hi?.pooled) life.push(`${esc(J(hi.pooled.name, '과/와'))} 살림을 합쳤다${hi.pooled.spouseWage ? ` · 배우자 벌이 달마다 ${coin(hi.pooled.spouseWage)}` : ''}${hi.pooled.total ? ` · 지금까지 살림에 보탠 돈 ${coin(hi.pooled.total)}` : ''}`);
  if (hi?.took?.length) life.push(`모시고 사는 부모: ${hi.took.map(esc).join(', ')}`);
  if (life.length) out.push(`<p class="note hs-life">${life.join('<br>')}</p>`);
  if (hi?.trade) out.push(`<p class="note hs-trade"><b>선대의 일</b> ${esc(J(hi.trade.from, '이/가'))} 하던 ${esc(hi.trade.name)} (${esc(hi.trade.place)}) · 이으면 ${hi.trade.months}달 해 온 셈으로 시작한다</p>`);
  if (sp?.manor) out.push(`<p class="note"><b>세 얻은 장원</b> ${esc(sp.manor.name)} (${esc(sp.manor.place)}${sp.manor.size ? ` · ${esc(sp.manor.size)}` : ''}) · 낸 세 ${coin(sp.manor.paid ?? 0)} · 거둔 것 ${coin(sp.manor.got ?? 0)} · ${sp.manor.leftMonths}달 남음</p>`);
  if (sp?.gifts?.length) out.push(`<p class="note"><b>이름을 남긴 곳</b> ${sp.gifts.map((x) => `${esc(x.place)} ${esc(x.what)}${x.carved ? ` '${esc(x.carved)}'` : ''} (${x.y}년)`).join(', ')}</p>`);
  if (heir.length) {
    const to = heir.find((x) => x.to)?.to;
    out.push(`<details class="pl-more hs-heir"><summary>내가 떠나면 넘어갈 것 ${heir.length}가지${to ? ` · ${esc(to)}에게` : ' · 이을 사람이 아직 없다'}</summary><ul class="pl-news">${heir.map((x) => `<li><time>${esc(x.what)}</time><span>${esc(x.name)}${x.share < 1 ? ` · ${Math.round(x.share * 100)}%만` : ''}</span></li>`).join('')}</ul></details>`);
  }
  return out.join('');
}
