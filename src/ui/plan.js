// 이번 달 계획: 위에 칸(주), 아래에 행동 카드. 칸을 누르고 카드를 누르면 들어간다.
import { J, splitResult } from '../narrative/text.js';
import { availableActions, blockedActions, slotsFor, knownPeople, fullName, me } from '../game.js';
import { isAdult, L } from '../adventure/core.js';
import { ACTIONS } from '../actions.js';
import { actionIcon, icon } from '../art/icons.js';
import { portrait } from '../art/portrait.js';
import { esc } from './util.js';
import { crisisActDesc } from './crisis.js';
import { prefs, setPref } from './settings.js';
import { lifeId } from './saves.js';
import { waysButton } from './ways.js';

const LABELS = { 4: ['첫째 주', '둘째 주', '셋째 주', '넷째 주'], 3: ['상순', '중순', '하순'], 2: ['전반', '후반'], 1: ['이번 달'] };

const visitable = (game) => knownPeople(game).filter((p) => p.alive && !p.away).sort((a, b) => b.affection - a.affection);

/** 계획을 지금 할 수 있는 행동에 맞게 다듬는다 */
export function normalizePlan(game, ui) {
  const n = slotsFor(game);
  if (!n) { ui.plan = []; return; }
  const acts = availableActions(game);
  const fallback = acts.find((a) => a.id === 'rest') ? 'rest' : acts[0].id;
  while (ui.plan.length < n) ui.plan.push({ id: fallback });
  ui.plan.length = n;
  const people = visitable(game);
  // 62단계: 지난달 하던 일이 막혔으면(돈·자격) 말없이 쉬기로 바뀌던 것을 까닭과 함께 알린다. 그 달 동안 보인다
  const mk = game.date.year * 12 + game.date.month;
  if (ui.blockNote && ui.blockNote.mk !== mk) ui.blockNote = null;
  const stuck = blockedOf(game);
  for (const c of ui.plan) {
    if (!acts.some((a) => a.id === c.id)) {
      const b = stuck.find((x) => x.action.id === c.id);
      if (b) ui.blockNote = { mk, text: `${J(b.action.name, '은/는')} 이번 달에 못 한다. ${b.why}. 그 칸은 ${J(actName(fallback), '으로/로')} 바꿔 두었다.` };
      c.id = fallback; delete c.target;
    }
    const act = ACTIONS.find((a) => a.id === c.id);
    if (act?.needsTarget && !people.some((p) => p.id === c.target)) c.target = people[0]?.id;
  }
  ui.active = Math.min(ui.active ?? 0, n - 1);
}

/** 지금은 막힌 일과 까닭 [{ action, why }] (src/game.js blockedActions). 하나가 망가져도 화면은 그려진다 */
function blockedOf(game) { try { return blockedActions(game); } catch (e) { console.error(e); return []; } }

/* ---------- 할 일 틀: 지난달 그대로, 저장한 틀 (이 기기에만 저장) ---------- */
const TPL_MAX = 6;
const tpls = () => (Array.isArray(prefs().planTpls) ? prefs().planTpls.filter((t) => t && Array.isArray(t.plan) && t.plan.length) : []);
const samePlan = (a, b) => a.length === b.length && a.every((c, i) => c.id === b[i].id && (c.target ?? null) === (b[i].target ?? null));
const actName = (id) => ACTIONS.find((a) => a.id === id)?.name ?? id;
/** 틀 이름 기본값: 들어 있는 일 이름을 많은 순으로 */
function tplDefaultName(plan) {
  const n = {};
  plan.forEach((c) => { n[c.id] = (n[c.id] ?? 0) + 1; });
  return Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 3).map(actName).join('·').slice(0, 20);
}
/** 틀을 지금 칸 수에 맞춰 넣는다. 칸이 더 많으면 틀을 되풀이한다. 지금 못 하는 일은 다듬기에서 바뀐다. */
function applyTpl(game, ui, src, keepTargets) {
  const n = slotsFor(game);
  ui.plan = Array.from({ length: n }, (_, i) => { const c = { ...src[i % src.length] }; if (!keepTargets) delete c.target; return c; });
  const want = ui.plan.map((c) => c.id);
  ui.active = 0;
  normalizePlan(game, ui);
  const lost = [...new Set(want.filter((id, i) => ui.plan[i].id !== id))];
  ui.tplNote = lost.length ? `지금은 할 수 없는 일(${lost.map(actName).join(', ')})은 다른 일로 바뀌었다.` : null;
}

const bareTpl = (ui) => !tpls().length && !ui.tplEdit && !ui.tplNote && !(ui.lastPlan?.length && !samePlan(ui.lastPlan, ui.plan));
function renderTpl(game, ui) {
  const list = tpls();
  const last = ui.lastPlan?.length && !samePlan(ui.lastPlan, ui.plan) ? ui.lastPlan : null;
  const chips = [
    last ? `<button class="ghost sm tpl" data-tpl="last" title="${esc(last.map((c) => actName(c.id)).join(', '))}">지난달 그대로</button>` : '',
    ...list.map((t, i) => `<button class="ghost sm tpl" data-tpl="${i}" aria-pressed="${samePlan(t.plan, ui.plan)}" title="${esc(t.plan.map((c) => actName(c.id)).join(', '))}">${esc(t.name)}</button>`),
    `<button class="ghost sm tpl add" id="tpl-open" aria-expanded="${!!ui.tplEdit}">${list.length ? '틀 정리' : '이 계획을 틀로 저장'}</button>`,
  ].join('');
  let edit = '';
  if (ui.tplEdit) {
    const full = list.length >= TPL_MAX;
    edit = `<div class="tpl-edit">
      ${full ? `<p class="note">틀은 ${TPL_MAX}개까지 둘 수 있다. 하나를 지우면 새로 저장할 수 있다.</p>` : `<label class="tpl-name"><span>지금 계획을 틀로 저장</span>
        <span class="tpl-in"><input id="tpl-name" maxlength="20" value="${esc(tplDefaultName(ui.plan))}" aria-label="틀 이름"><button class="primary sm" id="tpl-save">저장</button></span></label>
        <p class="note">${esc(ui.plan.map((c) => actName(c.id)).join(' → '))}</p>`}
      ${list.length ? `<ul class="tpl-list">${list.map((t, i) => `<li><span class="txt"><strong>${esc(t.name)}</strong><span class="note">${esc(t.plan.map((c) => actName(c.id)).join(' → '))}</span></span>${ui.tplDel === i
        ? `<span class="sv-confirm"><button class="danger sm" data-tpl-del="${i}">정말 지우기</button><button class="ghost sm" data-tpl-keep>그만두기</button></span>`
        : `<button class="ghost sm" data-tpl-ask="${i}">지우기</button>`}</li>`).join('')}</ul>` : ''}
      <div class="actions-row"><button class="ghost sm" id="tpl-close">닫기</button></div>
    </div>`;
  }
  // 62단계: 틀이 하나도 없고 지난달 계획도 그대로면 '틀로 저장' 단추 하나뿐이라 아래 도구 줄에 같이 둔다 (폰 높이)
  if (bareTpl(ui)) return '';
  return `<div class="plan-tpl">
    <div class="tpl-row"><span class="lbl">틀</span>${chips}</div>
    ${ui.tplNote ? `<p class="note warn">${esc(ui.tplNote)}</p>` : ''}
    ${edit}
  </div>`;
}

function bindTpl(game, ui, rerender) {
  const $ = (q) => document.querySelector(q);
  const $$ = (q) => [...document.querySelectorAll(q)];
  $$('[data-tpl]').forEach((b) => b.onclick = () => {
    const k = b.dataset.tpl;
    if (k === 'last') applyTpl(game, ui, ui.lastPlan, true);
    else { const t = tpls()[+k]; if (t) applyTpl(game, ui, t.plan, t.life === lifeKey(game)); }
    rerender();
  });
  const open = $('#tpl-open');
  if (open) open.onclick = () => { ui.tplEdit = !ui.tplEdit; ui.tplDel = null; rerender(); };
  const close = $('#tpl-close');
  if (close) close.onclick = () => { ui.tplEdit = false; ui.tplDel = null; rerender(); };
  const save = $('#tpl-save');
  if (save) save.onclick = () => {
    const name = ($('#tpl-name')?.value ?? '').trim() || tplDefaultName(ui.plan);
    const list = tpls();
    if (list.length >= TPL_MAX) return;
    list.push({ name: name.slice(0, 20), plan: ui.plan.map((c) => (c.target != null ? { id: c.id, target: c.target } : { id: c.id })), life: lifeKey(game) });
    setPref('planTpls', list);
    ui.tplEdit = false; ui.tplNote = null;
    rerender();
  };
  const name = $('#tpl-name');
  if (name) name.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); save?.click(); } };
  $$('[data-tpl-ask]').forEach((b) => b.onclick = () => { ui.tplDel = +b.dataset.tplAsk; rerender(); });
  $$('[data-tpl-keep]').forEach((b) => b.onclick = () => { ui.tplDel = null; rerender(); });
  $$('[data-tpl-del]').forEach((b) => b.onclick = () => { const list = tpls(); list.splice(+b.dataset.tplDel, 1); setPref('planTpls', list); ui.tplDel = null; rerender(); });
}

// 행동 묶음: 고르기 쉽게 성격별로 나눈다. 어두운 일은 접어 둔다(고르면 펼쳐진 채로).
const GROUPS = [
  ['bondage', '사슬', /^bondage_(serve|escape|ransom)$/],
  ['exile', '유배와 망명', /^exile_/],
  ['crisis', '나라의 큰일', /^crisis_/],
  ['founding', '내 나라', /^found_/],
  ['jail', '감옥', /^jail_/],
  ['work', '일과 벌이', /^(work|seek_job|ld_work$|day_labor|inn_kitchen|herbs|help_home|shop_manage|open_shop|domain_|realm_office|farmer|merchant|estate_|voc_|nature_|trade_)/],
  ['watch', '경비대', /^watch_/],
  ['cuisine', '요리사의 길', /^cuisine_/],
  ['inn', '내 가게', /^inn_(open|work|manage)$/],
  ['works', '큰 공사', /^works_/],
  ['mine', '광산', /^mine_/],
  ['farm', '내 농장', /^farm_/],
  ['apo', '약초와 약방', /^apo_/],
  ['brew', '양조장', /^brew_/],
  ['harbor', '포구와 고기잡이', /^harbor_/],
  ['cloth', '옷감과 바느질', /^cloth_/],
  ['demon', '해협 너머 마족', /^demon_/],
  ['demongod', '봉인과 마신', /^dg_/],
  ['newage', '새 시대', /^(na_|city_)/],
  ['builder', '목수와 석공', /^builder_/],
  ['carrier', '길 위의 일', /^carrier_/],
  ['credit', '돈놀이와 전당포', /^credit_/],
  ['undertaker', '장의사와 묘지기', /^ut_/],
  ['migrate', '피난민', /^mg_/],
  ['survey', '측량과 지도', /^sv_/],
  ['stars', '별 보기', /^st_/],
  ['magejob', '마법으로 먹고살기', /^mj_/],
  ['artifice', '마도구 공방', /^af_/],
  ['scholar', '서고와 책', /^sc_/],
  ['cloister', '수도원', /^cloister_/],
  ['hunter', '사냥', /^hunter_/],
  ['outlaw', '현상금 사냥', /^out_hunt$/],
  ['spread', '기술 퍼뜨리기', /^spread_/],
  ['herd', '목축과 유목', /^herd_/],
  ['frontier', '개척', /^frontier_/],
  ['learn', '배움과 수련', /^(school_|study|train_body|sword_|sw_(form|secret|aura|challenge|blade)$|meditate|magic_|spell_|circle_exam|sp_(school|chant|create)$|legend_lesson|research|seal_study|tower_(join|duty|exam|craft)|ruin_(read|restore|book))/],
  ['mana', '마나 샘', /^mana_/],
  ['spirit', '정령', /^spirit_/],
  ['ageless', '늙지 않는 몸', /^(noah_|dragonname_|after_rename|sealbreath_)/],
  ['arts', '글과 예술', /^arts_/],
  ['troupe', '유랑극단', /^troupe_/],
  ['faith', '믿음과 기도', /^(pray|worship|keep_feast|pilgrimage|faith_seek|holy_heal)$|^omen_/],
  ['sect', '새 교단', /^sect_/],
  ['witch', '주술', /^wi_/],
  ['council', '조합과 의회', /^council_/],
  ['bounty', '현상금 사냥', /^bh_/],
  ['siege', '공성', /^siege_/],
  ['forest', '숲 일', /^fo_/],
  ['filial', '부모 모시기', /^filial_/],
  ['revolt', '봉기와 반란', /^revolt_/],
  ['court', '궁정', /^(court_|crowns_)/],
  ['envoy', '사절과 외교', /^envoy_/],
  ['accord', '나라 사이 일', /^ac_/],
  ['claim', '숨은 왕가의 피', /^claim_/],
  ['relic', '성유물', /^relic_/],
  ['army', '군대', /^army_/],
  ['order', '기사단', /^order_/],
  ['mount', '하늘 짐승', /^mount_/],
  ['company', '용병단', /^company_/],
  ['aftermath', '전쟁 뒤', /^aftermath_/],
  ['people', '사람과 마을', /^(visit|play|wander|rel_|faction_door|bard|era_|kin_|love_|mentor_|sw_(found|hall)$|village_|mystery_|letters_|feud_reconcile|peoples_|repute_(boast|feast|clear))/],
  ['health', '병과 몸', /^health_/],
  ['oath', '맹세', /^oath_/],
  ['elder', '마지막 해들', /^elder_/],
  ['lineage', '가문', /^lineage_/],
  ['house', '집과 살림', /^(house_|household_)/],
  ['road', '길과 모험', /^(party_|gather_party|ld_pass$|travel|on_road|housing|quest|delve|dv_|deep_|pol_|explore_|gear|pioneer|buy_title|tower_dare|wolves|goblins|ruin_dig)/],
  ['wilds', '마물 사냥', /^wilds_/],
  ['dragon', '용의 땅', /^dragon_/],
  ['haunt', '망자와 저주', /^haunt_/],
  ['beast', '짐승', /^beast_/],
  ['law', '법과 재판', /^law_/],
  ['contest', '내기와 겨루기', /^contest_/],
  ['sea', '바다', /^(sail|sailing|at_sea|cargo|shipyard|sea_|serpent_lair|saltrock|pirate_|pi_)/],
  ['poor', '밑바닥', /^poor_/],
  ['secret', '비밀과 이중생활', /^secret_/],
  ['spy', '첩보와 밀정', /^spy_/],
  ['slavery', '노예와 자유', /^bondage_/],
  ['heist', '큰 한탕', /^heist_/],
  ['dark', '어두운 일', /^(crime_|gang_|out_|dawn_rite|repute_slander|forbidden_rite|feud_plot|vessel_rite|imprint_rite|bloodyears_rite)/],
  ['rest', '쉼', /^(rest|drift_years)$/],
];
// 고장마다 따로 있는 일(이름이 고장 이름으로 시작)과 어린아이 일은 하는 일에 맞는 묶음으로 보낸다.
const PLACE_ACTS = {
  work: ['harfen_market', 'barka_exchange', 'graubel_forge', 'silverleaf_trade', 'spell_work'],
  learn: ['harfen_dojo', 'harfen_library', 'verden_yard', 'leocast_library', 'leocast_tower', 'leocast_dojo', 'eisen_academy', 'serenia_lecture', 'silverleaf_tree', 'graubel_watch', 'spell_study', 'circle_exam'],
  faith: ['solaris_mass', 'solaris_pilgrims'],
  people: ['serenia_teahouse', 'barka_harbor', 'tag_along', 'beg_story', 'mud_play'],
  contest: ['eisen_arena', 'fur_trial'],
  dark: ['slums'],
};
const PLACE_GROUP = Object.fromEntries(Object.entries(PLACE_ACTS).flatMap(([g, ids]) => ids.map((id) => [id, g])));
const groupIndex = (id) => (PLACE_GROUP[id] ? GROUPS.findIndex(([g]) => g === PLACE_GROUP[id]) : GROUPS.findIndex(([, , re]) => re.test(id)));
export const groupNameOf = (id) => GROUPS[groupIndex(id)]?.[1] ?? '그 밖';
// 54단계: 묶음 순서는 요즘 자주 한 것부터. 두 해 넘게 손대지 않은 묶음(새로 생긴 일 없는)은 맨 아래 '그 밖에' 하나로 모은다.
const OLD_MONTHS = 24;
function orderGroups(game, groups, many, ui) {
  try {
    if (!many) return { groups, old: [] };
    const use = useMap(game), d = ui.actDone, now = game.date.year * 12 + game.date.month;
    const seen = seenMap(game) ?? {};
    const score = (l) => l.reduce((t, a) => t + (use[a.id] ?? 0), 0);
    const pin = (gid) => gid === 'crisis' || gid === 'dark';
    const tracked = d && now - (d.since ?? now) >= OLD_MONTHS;
    const isOld = (gid, l) => tracked && !pin(gid) && !l.some((a) => a.id === 'rest' || ui.newActs?.has(a.id) || (use[a.id] ?? 0) > 0
      || (d.at?.[a.id] != null && now - d.at[a.id] < OLD_MONTHS)) && Math.max(...l.map((a) => seen[a.id] ?? 0)) >= OLD_MONTHS;
    const keep = [], old = [];
    for (const g of groups) (isOld(g[0], g[2]) ? old : keep).push(g);
    const head = keep.filter(([gid]) => gid === 'crisis');
    const tail = keep.filter(([gid]) => gid === 'dark');
    const mid = keep.filter(([gid]) => !pin(gid)).map((g, i) => [g, score(g[2]), i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(([g]) => g);
    if (old.length < 2) return { groups: [...head, ...mid, ...old, ...tail], old: [] };
    return { groups: [...head, ...mid, ...tail], old };
  } catch (e) { console.error(e); return { groups, old: [] }; }
}
// 55단계: 묶음 타일이 서른 남짓이면 폰에서 천 픽셀. 앞(자주 한 순)의 여덟만 두고 나머지 접힌 타일은 '다른 묶음' 하나 안으로.
const TILE_MAX = 6, TILE_BUSY = 4; // 62단계: 할 일이 마흔 넘는 큰 도시와 어른 첫 해에는 넷만
function moreWrap(groups, opened, on, htmls, max = TILE_MAX) {
  if (!on) return htmls.join('');
  const pin = (gid) => gid === 'crisis' || gid === 'dark';
  let shown = 0; const head = [], more = [], tail = [];
  groups.forEach(([gid], i) => {
    const h = htmls[i];
    if (pin(gid)) { (gid === 'dark' ? tail : head).push(h); return; }
    if (/^<details[^>]*\sopen[\s>]/.test(h) || shown < max) { shown++; head.push(h); return; }
    more.push([groups[i], h]);
  });
  if (more.length < 3) return [...head, ...more.map(([, h]) => h), ...tail].join('');
  const n = more.reduce((t, [[, , l]]) => t + l.length, 0);
  const fresh = more.some(([, h]) => h.includes('new-tag'));
  const open = opened.includes('more');
  return head.join('') + `<details class="act-group act-more" id="ag-more" data-ag="more"${open ? ' open' : ''}><summary><h4><span class="ag-ic">${icon('compass', 18)}</span>다른 묶음</h4><span class="note">${more.length}묶음 · ${n}가지${fresh ? ' <i class="new-tag">새로</i>' : ''}</span></summary><div class="acts ag-tiles more-tiles">${more.map(([, h]) => h).join('')}</div></details>` + tail.join('');
}
function groupActs(acts) {
  const out = GROUPS.map(([id, name]) => [id, name, []]);
  const etc = ['etc', '그 밖', []];
  for (const a of acts) {
    const i = groupIndex(a.id);
    (i >= 0 ? out[i][2] : etc[2]).push(a);
  }
  return [...out, etc].filter(([, , l]) => l.length);
}
// 54단계: 설명은 처음 몇 번만 길게. 세 번 넘게 해 본 일은 지난 결과 수치 한 줄, 없으면 설명을 접는다 (40년에 쉬기 설명 272번 되풀이)
const DESC_FULL = 3;
function descOf(a, ui) {
  const d = ui.actDone;
  const n = d?.c?.[a.id] ?? 0;
  if (n < DESC_FULL || a.id?.startsWith?.('crisis')) return `<span class="ds">${esc(a.desc ?? '')}</span>`;
  const g = d.last?.[a.id];
  return g ? `<span class="ds ds-last">지난번 ${esc(g)}</span>` : '';
}
// 62단계: 막힌 일은 흐리게, 까닭 한 줄과 함께. data-act가 없어 눌러도 칸에 들어가지 않는다
const blockedCard = ({ action: a, why }) => `<button type="button" class="act is-blocked" aria-disabled="true" data-blocked="${esc(a.id)}">
          <span class="ic">${actionIcon(a, 30)}</span>
          <span class="nm">${esc(a.name)}</span>
          <span class="ds bl-why">${esc(why)}</span>
        </button>`;
// 62단계: 큰 도시에서 검 배울 곳이 비슷한 이름으로 셋넷 따로 섰다. 둘 넘으면 한 줄로 묶고, 누르면 그 자리에서 펼친다
const ALIKE = [['dojo', '검 배우기', '도장과 스승 가운데 고른다', /^(sword_(father|guard|veteran|hall|school_join|school_train)|harfen_dojo|leocast_dojo|verden_yard)$/]];
function alikeCards(list, blocked, ui, counts, card) {
  let rest = list, restB = blocked; const out = [];
  for (const [key, name, hint, re] of ALIKE) {
    const in1 = list.filter((a) => re.test(a.id)), in2 = blocked.filter((x) => re.test(x.action.id));
    if (in1.length + in2.length < 3) continue;
    rest = rest.filter((a) => !in1.includes(a)); restB = restB.filter((x) => !in2.includes(x));
    const on = in1.filter((a) => counts[a.id]);
    const open = ui.alikeOpen?.[key];
    out.push(`<details class="act-alike" data-alike="${key}"${open ? ' open' : ''}><summary><span class="ag-ic">${actionIcon(in1[0] ?? in2[0].action, 20)}</span><span class="al-t"><b>${esc(name)}</b><small>${esc(on.length ? `고름: ${on.map((a) => a.name).join(', ')}` : hint)}</small></span><span class="note">${in1.length + in2.length}곳</span></summary><div class="act-grid">${in1.map(card).join('')}${in2.map(blockedCard).join('')}</div></details>`);
  }
  return out.join('') + rest.map(card).join('') + restB.map(blockedCard).join('');
}
const actCard = (a, ui, counts, why = '') => `<button class="act${ui.newActs?.has(a.id) ? ' is-new' : ''}${(ui.actDone?.c?.[a.id] ?? 0) >= DESC_FULL ? ' is-known' : ''}" title="${esc(a.desc ?? '')}" data-act="${a.id}" aria-pressed="${ui.plan[ui.active].id === a.id}">
          <span class="ic">${actionIcon(a, 30)}</span>
          <span class="nm">${esc(a.name)}${ui.newActs?.has(a.id) ? '<i class="new-tag">새로</i>' : ''}${why ? `<i class="why-tag">${esc(why)}</i>` : ''}</span>
          ${descOf(a, ui)}
          ${counts[a.id] ? `<span class="cnt" aria-label="${counts[a.id]}칸에 들어 있음">${counts[a.id]}</span>` : ''}
        </button>`;

// 자주 하는 일: 이 삶에서 달마다 고른 일을 기억해 두고(이 기기, 오래된 달은 옅어진다) 맨 위에 모아 보인다.
// 보여 주는 방식만 바꾼다: 할 수 있는 일 목록(available)은 그대로.
// 이 삶의 열쇠. uid가 없는 예전 저장은 lifeId의 태어난 해가 생일 앞뒤로 한 해씩 흔들려 해마다 기록이 지워졌다(54단계에 찾음)
const lifeKey = (game) => (game.uid ? lifeId(game) : `${game.player?.id}|${game.player?.familyId ?? ''}|${game.mode}`);
function useMap(game) {
  const u = prefs().actUse;
  return u && u.life === lifeKey(game) && u.c && typeof u.c === 'object' ? u.c : {};
}
export function noteActUse(game, plan) {
  noteActSeen(game);
  try {
    const c = { ...useMap(game) };
    for (const k of Object.keys(c)) { c[k] = Math.round(c[k] * 0.85 * 100) / 100; if (c[k] < 0.3) delete c[k]; }
    for (const s of plan ?? []) if (s?.id && s.id !== 'rest') c[s.id] = (c[s.id] ?? 0) + 1;
    setPref('actUse', { life: lifeKey(game), c });
  } catch (e) { console.error(e); }
}
const usualActs = (game, acts) => {
  const c = useMap(game);
  return acts.filter((a) => (c[a.id] ?? 0) >= 1.5).sort((a, b) => c[b.id] - c[a.id]).slice(0, 6);
};

// 53단계: 이 삶에서 몇 달이나 보였는지(이 기기). 한 번도 못 본 일은 '새로', 드물게 보이는 일은 지금 형편에서 생긴 기회로 본다.
// 해 본 횟수와 지난 결과 수치 (이 삶, 이 기기). 달을 보낸 뒤 game.lastResults로 적는다
function doneMap(game) {
  const u = prefs().actDone;
  return u && u.life === lifeKey(game) && u.c && typeof u.c === 'object' ? u : null;
}
export function noteActDone(game) {
  try {
    const now = game.date.year * 12 + game.date.month;
    const d = doneMap(game) ?? { c: {}, last: {}, at: {}, since: now };
    const c = { ...d.c }, last = { ...(d.last ?? {}) }, at = { ...(d.at ?? {}) };
    for (const r of game.lastResults ?? []) {
      if (!r?.id || r.skip) continue;
      c[r.id] = Math.min(999, (c[r.id] ?? 0) + 1);
      at[r.id] = now;
      const g = (splitResult(r.text).gains || '').split(/,\s*/).filter((x) => x && !/[+-]0(\.0)?$/.test(x.trim())).join(', '); // '+0.0'은 빼고
      if (g) last[r.id] = g.length > 40 ? g.slice(0, 38) + '…' : g; else delete last[r.id];
    }
    setPref('actDone', { life: lifeKey(game), c, last, at, since: d.since ?? now });
  } catch (e) { console.error(e); }
}
function seenMap(game) {
  const u = prefs().actSeen;
  return u && u.life === lifeKey(game) && u.c && typeof u.c === 'object' ? u.c : null;
}
function noteActSeen(game) {
  try {
    const c = { ...(seenMap(game) ?? {}) };
    for (const a of availableActions(game)) c[a.id] = Math.min(999, (c[a.id] ?? 0) + 1);
    setPref('actSeen', { life: lifeKey(game), c });
  } catch (e) { console.error(e); }
}
/** 이번 달 처음 보는 할 일 (이 삶에서 처음 고를 수 있게 된 것). 기록이 없으면(첫 달·예전 저장) 아무것도 새로 치지 않는다 */
function newActsOf(game, acts) {
  const c = seenMap(game);
  if (!c || Object.keys(c).length < 3) return new Set();
  const fresh = acts.filter((a) => !c[a.id]).map((a) => a.id);
  // 55단계: 길 위(할 일 셋)에서 고장에 막 닿으면 모든 일이 '새로'가 되었다. 절반 넘게 새로면 표시하지 않는다
  if (fresh.length > 8 && fresh.length * 2 > acts.length) return new Set();
  return new Set(fresh);
}
const QUIET = /^(rest|travel|on_road|wander)$/;
/** 권할 일 여섯 남짓: 몸이 지쳤으면 쉬기, 자주 하던 일 둘, 새로 생긴 일, 드물게 열린 일(지금 형편에서 생긴 기회), 모자라면 묶음마다 하나씩.
 *  어두운 일·위기(따로 위에 있음)·길 떠나기는 권하지 않는다. 묶음이 겹치지 않게 고른다. */
function recommend(game, acts, newActs, jobless) {
  // 55단계: 폰(좁은 화면)에서는 권할 일 넷
  const REC_N = typeof matchMedia === 'function' && matchMedia('(max-width: 560px)').matches ? 3 : 6; // 57단계: 폰은 셋 (높이)
  const p = game.player, seen = seenMap(game) ?? {}, use = useMap(game);
  const gid = (a) => GROUPS[groupIndex(a.id)]?.[0] ?? 'etc';
  const pool = acts.filter((a) => !a.crime && gid(a) !== 'dark' && gid(a) !== 'crisis' && a.id !== 'travel');
  const out = [], why = {}, used = new Set();
  const add = (a, w, sameGroupOk = false) => {
    if (!a || out.length >= REC_N || out.includes(a)) return;
    if (!sameGroupOk && used.has(gid(a)) && gid(a) !== 'etc') return;
    out.push(a); why[a.id] = w; used.add(gid(a));
  };
  // 62단계: 일자리가 없는 어른에게는 '일자리 구하기'가 늘 보인다 (접힌 묶음 속에 있어 못 찾았다)
  if (jobless) add(pool.find((a) => a.id === 'seek_job'), '일이 없다', true);
  if ((p.fatigue ?? 0) > 60 || (p.stress ?? 0) > 70) add(pool.find((a) => a.id === 'rest'), '쉬어야 할 때', true);
  pool.filter((a) => (use[a.id] ?? 0) >= 1.5).sort((a, b) => use[b.id] - use[a.id]).slice(0, 2).forEach((a) => add(a, '자주 하던 일', true));
  pool.filter((a) => newActs.has(a.id)).forEach((a) => add(a, '새로 생긴 일'));
  // 드물게 열리는 일: 이 삶에서 보인 달이 적은 순 (기록이 없으면 묶음 차례대로)
  pool.filter((a) => !QUIET.test(a.id) && seen[a.id] && seen[a.id] <= 6).sort((a, b) => seen[a.id] - seen[b.id]).forEach((a) => add(a, '요즘 열린 일'));
  for (const a of pool) { if (out.length >= REC_N) break; if (!QUIET.test(a.id)) add(a, ''); }
  if (out.length < REC_N) add(pool.find((a) => a.id === 'rest'), '', true);
  return { list: out, why };
}

export function renderPlan(game, ui) {
  const n = slotsFor(game);
  if (n === 0) {
    return `
    <section class="card plan">
      <h2>아기 시절 <small>스스로 고를 수 있는 일은 아직 없다</small></h2>
      <p class="baby">하루의 대부분을 자고, 먹고, 운다. 세 살이 되면 스스로 하루를 보낼 수 있다.</p>
      <div class="actions-row plan-tools"><button class="ghost sm" id="skip">사건이 생기거나 세 살이 될 때까지 넘기기</button></div>
      <div class="sticky-go"><button class="primary go-btn" id="go">다음 달로</button></div>
    </section>`;
  }
  normalizePlan(game, ui);
  const acts = availableActions(game);
  const labels = LABELS[n] ?? ui.plan.map((_, i) => `${i + 1}번째`);
  const people = visitable(game);
  const activeAct = ACTIONS.find((a) => a.id === ui.plan[ui.active].id);
  const counts = {};
  ui.plan.forEach((c) => { counts[c.id] = (counts[c.id] ?? 0) + 1; });
  const groups0 = groupActs(acts);
  const stuck = blockedOf(game), stuckBy = {};
  for (const [gid, name, list] of groupActs(stuck.map((x) => x.action))) {
    stuckBy[gid] = stuck.filter((x) => list.includes(x.action));
    if (!groups0.some(([g]) => g === gid)) groups0.push([gid, name, []]); // 막힌 일만 있는 묶음도 보인다
  }
  // 62단계: 어른이 된 첫 해와 큰 도시(할 일 마흔 남짓)에서는 묶음을 넷만 두고 나머지는 '다른 묶음'으로
  const months = me(game)?.ageMonths ?? 0;
  const newAdult = isAdult(game) && months < 15 * 12 + 12;
  const jobless = isAdult(game) && !L(game).job && acts.some((a) => a.id === 'seek_job');
  const busy = acts.length > 40 || (newAdult && acts.length > 20);
  // 어린 시절이나 다른 고장에서 펼쳐 둔 묶음이 어른·큰 도시에서 열한 장으로 쏟아졌다. 어른이 되거나 고장이 바뀌면 한 번 접는다
  const openAt = `${lifeKey(game)}|${isAdult(game) ? 'a' : 'c'}|${L(game).place}`;
  if (busy && prefs().openActsAt !== openAt) { setPref('openActsAt', openAt); if (prefs().openActs?.length) setPref('openActs', []); }
  // 53단계: 할 일이 많으면 '권할 일' 여섯 남짓만 위에 펼치고, 나머지 묶음은 모두 접힌 타일로 (펼친 묶음은 기억한다)
  ui.newActs = newActsOf(game, acts);
  ui.actDone = doneMap(game);
  // 62단계: 어린아이처럼 할 일이 열둘 아래면 묶음마다 제목을 세우지 않고 한 목록으로 (다섯 살 화면이 폰에서 2700픽셀이었다)
  const few = acts.length <= 12 && groups0.length > 1;
  if (few) {
    const apart = (gid) => gid === 'crisis' || gid === 'dark';
    const flat = groups0.filter(([gid]) => !apart(gid));
    if (flat.length > 1) {
      stuckBy.few = flat.flatMap(([gid]) => stuckBy[gid] ?? []);
      groups0.splice(0, groups0.length, ...groups0.filter(([gid]) => gid === 'crisis'), ['few', '할 수 있는 일', flat.flatMap(([, , l]) => l)], ...groups0.filter(([gid]) => gid === 'dark'));
    }
  }
  const { groups, old } = orderGroups(game, groups0, acts.length > 12, ui);
  const learned = Object.values(ui.actDone?.c ?? {}).reduce((t, n) => t + n, 0) >= 12; // 54단계: 석 달쯤 해 보면 안내 글을 접는다
  const rec = acts.length > 12 ? recommend(game, acts, ui.newActs, jobless) : null;
  const usual = [];
  const folded = Array.isArray(prefs().foldActs) ? prefs().foldActs : [];
  const opened = Array.isArray(prefs().openActs) ? prefs().openActs : [];
  // 묶음이 많으면(48단계: 열여섯 살에 묶음 마흔 가까이, 폰에서 스크롤 1만 픽셀) 처음 묶음만 펼치고 나머지는 접어 둔다. 펼친 묶음은 기억한다.
  const manyGroups = groups.length > 6 || (!!rec && groups.length > 3);
  // 57단계: 묶음이 적어도 '쉼'은 권할 일이 있으면 처음엔 접어 둔다(쉬기는 칸 줄에서도 고른다, 폰 높이)
  const isOpen = (gid, i) => (manyGroups ? opened.includes(gid) || (!rec && i === 0 && !folded.includes(gid)) : gid === 'rest' && rec ? opened.includes(gid) : !folded.includes(gid));
  const foldable = groups.map(([gid]) => gid).filter((gid) => gid !== 'dark' && gid !== 'crisis');
  const allFolded = foldable.length > 0 && foldable.every((gid) => !isOpen(gid, groups.findIndex(([x]) => x === gid)));
  // 짧게 보기: 할 일 카드에서 설명을 빼고 이름만(이 기기에 기억). 고른 칸의 설명은 칸 줄 아래에 한 줄로.
  const many = acts.length > 12;
  const compact = many && !!prefs().actCompact;
  // 방금 누른 일의 설명을 먼저(칸이 다음으로 넘어가도), 칸을 고르면 그 칸의 일
  const nowAct = (ui.pickedAct && ACTIONS.find((a) => a.id === ui.pickedAct)) || activeAct;

  return `
  <section class="card plan">
    <h2${learned ? ' class="pl-learned"' : ''}>이번 달 계획${learned ? '' : ' <small class="hint-wide">칸을 고르고, 아래에서 할 일을 누른다</small><small class="hint-narrow">할 일을 누르면 아래 칸에 차례로 들어간다</small>'}</h2>
    ${many || few ? '' : `<div class="ways-row">${waysButton()}<span class="note">지금 해 볼 수 있는 일과 갈 수 있는 길</span></div>`}
    <div class="slotbar" role="tablist" aria-label="이번 달의 칸" style="--n:${n}">
      ${ui.plan.map((c, i) => {
        const act = ACTIONS.find((a) => a.id === c.id);
        const who = act?.needsTarget ? people.find((p) => p.id === c.target) : null;
        return `<button class="slotchip" role="tab" data-slot-i="${i}" aria-selected="${i === ui.active}">
          <span class="wk">${labels[i]}</span>
          <span class="ic">${actionIcon(act, 22)}</span>
          <span class="nm">${esc(act?.name ?? '')}</span>
          ${who ? `<span class="who">${esc(who.name)}</span>` : ''}
        </button>`;
      }).join('')}
    </div>
    ${ui.blockNote ? `<p class="note warn bl-note">${esc(ui.blockNote.text)}</p>` : ''}
    ${(compact || (few && ui.pickedAct)) && nowAct ? `<p class="note act-now"><b>${nowAct === activeAct ? `${esc(labels[ui.active])} · ` : ''}${esc(nowAct.name)}</b> ${esc(nowAct.desc ?? '')}</p>` : ''}
    ${activeAct?.needsTarget ? `
      <div class="targets">
        <p class="note">${labels[ui.active]}: 누구를 찾아갈까</p>
        <div class="target-row">
          ${people.map((p) => `<button class="target" data-target="${p.id}" aria-pressed="${p.id === ui.plan[ui.active].target}">
            ${portrait(game, p, { size: 48 })}
            <span class="nm">${esc(p.name)}</span>
            <span class="aff ${p.affection >= 20 ? 'pos' : p.affection < 0 ? 'neg' : ''}">${Math.round(p.affection)}</span>
          </button>`).join('')}
        </div>
      </div>` : ''}
    <div class="acts${compact ? ' compact' : ''}${manyGroups ? ' ag-tiles' : ''}${few ? ' acts-few' : ''}">
      ${many ? `<div class="plan-bar">
        <label class="act-find"><span class="pb-ic" aria-hidden="true">${icon('eye', 18)}</span><input type="search" id="act-q" value="${esc(ui.actQ ?? '')}" placeholder="할 일 ${acts.length}가지" aria-label="할 일 찾기" autocomplete="off"><span class="note" id="act-q-n" hidden></span></label>
        <div class="pb-tools">${waysButton('갈 수 있는 길')}<details class="pb-view"><summary class="ghost sm">보기</summary><div class="pb-pop">${groups.length > 3 ? `<button class="ghost sm" id="act-fold" data-fold="${allFolded ? 0 : 1}">${allFolded ? '다 펼치기' : '다 접기'}</button>` : ''}<button class="ghost sm" id="act-compact" aria-pressed="${compact}">${compact ? '설명 보기' : '이름만'}</button></div></details></div>
      </div>` : ''}
      ${rec?.list.length ? `<div class="act-group act-rec" id="ag-rec"><h4><span class="ag-ic">${icon('compass', 18)}</span>이번 달 권할 일</h4>${newAdult && months < 15 * 12 + 3 ? `<p class="note">이제 어른이다. 할 수 있는 일이 ${acts.length}가지로 늘었다. 처음엔 이 가운데서 고르고, 나머지는 아래 묶음에서 천천히 찾아보면 된다.</p>` : learned ? '' : `<p class="note">지금 형편에 맞춰 골랐다. 다른 일은 아래 묶음 ${groups.length}가지 안에 있다.</p>`}<div class="act-grid">${rec.list.map((a) => actCard(a, ui, counts, rec.why[a.id])).join('')}</div></div>` : ''}
      ${usual.length >= 2 ? `<div class="act-group act-usual" id="ag-usual"><h4><span class="ag-ic">${icon('hourglass', 18)}</span>자주 하는 일</h4><div class="act-grid">${usual.map((a) => actCard(a, ui, counts)).join('')}</div></div>` : ''}
      ${groups.length > 3 && acts.length > 12 && !manyGroups ? `<nav class="act-jump" aria-label="할 일 묶음으로 가기">${groups.map(([gid, name, list]) => `<button class="ghost sm" data-act-jump="${gid}">${esc(name)} <small>${list.length}</small></button>`).join('')}</nav>` : ''}
      ${moreWrap(groups, opened, !!rec && manyGroups, groups.map(([gid, name, list], gi) => {
        const bl = stuckBy[gid] ?? [], first = list[0] ?? bl[0].action;
        const cards = alikeCards(list, bl, ui, counts, (a) => actCard(gid === 'crisis' ? crisisActDesc(game, a) : a, ui, counts));
        const gic = `<span class="ag-ic">${actionIcon(first, 18)}</span>`;
        if (gid === 'crisis') return `<div class="act-group cr-acts" id="ag-${gid}"><h4>${gic}${name}</h4><div class="act-grid">${cards}</div></div>`;
        // 어두운 일은 처음부터 접어 둔다. 다른 묶음은 펼쳐 두되, 접은 묶음은 기억한다(이 기기). 고른 일이 든 묶음은 늘 펼친다.
        const chosen = list.some((a) => counts[a.id] && !(rec?.list.includes(a)) && !(a.id === 'rest' && rec));
        const open = chosen || (gid === 'dark' ? ui.darkOpen : isOpen(gid, gi));
        const fresh = list.filter((a) => ui.newActs?.has(a.id)).length;
        const peek = list.length > 1 ? `<span class="ag-peek" aria-hidden="true">${list.slice(1, 5).map((a) => actionIcon(a, 15)).join('')}</span>` : `<span class="ag-peek one">${esc(first.name)}</span>`;
        return `<details class="act-group${gid === 'dark' ? ' dark' : ''}" id="ag-${gid}" data-ag="${gid}"${open ? ' open' : ''}><summary><h4>${gic}${name}</h4><span class="note">${list.length ? `${list.length}가지` : ''}${bl.length ? `${list.length ? ' · ' : ''}막힘 ${bl.length}` : ''}${fresh ? ` <i class="new-tag">새로 ${fresh}</i>` : ''}</span>${gid === 'dark' ? '' : peek}</summary><div class="act-grid">${cards}</div></details>`;
      }), busy ? TILE_BUSY : TILE_MAX)}
      ${old.length ? (() => {
        const list = old.flatMap(([, , l]) => l);
        const open = opened.includes('old') || list.some((a) => counts[a.id] && !(rec?.list.includes(a)));
        return `<details class="act-group act-old" id="ag-old" data-ag="old"${open ? ' open' : ''}><summary><h4><span class="ag-ic">${icon('hourglass', 18)}</span>그 밖에 <small>몇 해 안 한 일</small></h4><span class="note">${old.slice(0, 3).map(([, n]) => n).join(' · ')}${old.length > 3 ? ` 외 ${old.length - 3}묶음` : ''} · ${list.length}가지</span></summary><div class="act-grid">${list.map((a) => actCard(a, ui, counts)).join('')}${old.flatMap(([gid]) => stuckBy[gid] ?? []).map(blockedCard).join('')}</div></details>`;
      })() : ''}
    </div>
    ${renderTpl(game, ui)}
    <div class="actions-row plan-tools">
      ${few ? waysButton('갈 수 있는 길') : ''}${bareTpl(ui) ? '<button class="ghost sm tpl add" id="tpl-open" aria-expanded="false" title="이 계획을 틀로 저장">틀로 저장</button>' : ''}<button class="ghost sm" id="fill">${esc(`모든 칸을 '${activeAct?.name ?? ''}'${J(activeAct?.name ?? '', '으로/로').slice((activeAct?.name ?? '').length)}`)}</button>
      <button class="ghost sm" id="skip3" title="같은 계획으로 석 달 보내기">이대로 석 달</button>
    </div>
    <div class="sticky-go"><button class="primary go-btn" id="go">이 달을 보낸다</button></div>
  </section>`;
}

export function bindPlan(game, ui, rerender) {
  document.querySelectorAll('[data-slot-i]').forEach((b) => b.onclick = () => { ui.active = +b.dataset.slotI; ui.pickedAct = null; rerender(); });
  document.querySelectorAll('[data-act]').forEach((b) => b.onclick = () => {
    const c = ui.plan[ui.active];
    c.id = b.dataset.act;
    ui.pickedAct = c.id;
    const act = ACTIONS.find((a) => a.id === c.id);
    if (act?.needsTarget) {
      if (!c.target) c.target = visitable(game)[0]?.id;
    } else if (ui.active < ui.plan.length - 1) {
      ui.active++; // 다음 칸으로
    }
    const fromNews = b.classList.contains('td-act');
    if (b.classList.contains('bm-do')) b.textContent = '계획에 넣었다'; // 큰일 카드의 단추 (계획 카드만 다시 그려진다)
    rerender();
    if (act?.needsTarget) document.querySelector('.targets')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    else if (fromNews) document.querySelector('.card.plan .slotbar')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); // 소식 끝 '→ 할 일'을 누르면 계획 칸으로
  });
  document.querySelectorAll('.td-act[data-act]').forEach((b) => b.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.click(); } });
  document.querySelectorAll('[data-target]').forEach((b) => b.onclick = () => {
    ui.plan[ui.active].target = +b.dataset.target;
    if (ui.active < ui.plan.length - 1) ui.active++;
    rerender();
  });
  // 막힌 일: 칸에 넣지 않고 까닭 줄만 한 번 도드라지게
  document.querySelectorAll('[data-blocked]').forEach((b) => b.onclick = () => { b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); });
  document.querySelectorAll('details.act-alike').forEach((d) => d.ontoggle = () => { (ui.alikeOpen ??= {})[d.dataset.alike] = d.open; });
  document.querySelectorAll('details.act-group[data-ag]').forEach((d) => { d.dataset.was = d.open ? '1' : '0'; d.ontoggle = () => {
    // 처음 그릴 때 open으로 그린 묶음도 toggle이 한 번 온다. 그건 사람이 누른 게 아니니 기억하지 않는다 (48단계: 고른 적 있는 묶음이 다 펼쳐져 남던 것)
    if ((d.open ? '1' : '0') === d.dataset.was) return;
    d.dataset.was = d.open ? '1' : '0';
    if (d.dataset.auto) { delete d.dataset.auto; return; } // 찾기가 잠깐 펼친 것은 기억하지 않는다
    const gid = d.dataset.ag;
    if (gid === 'dark') { ui.darkOpen = d.open; return; }
    const cur = Array.isArray(prefs().foldActs) ? prefs().foldActs : [];
    const curO = Array.isArray(prefs().openActs) ? prefs().openActs : [];
    const next = d.open ? cur.filter((x) => x !== gid) : [...new Set([...cur, gid])];
    const nextO = d.open ? [...new Set([...curO, gid])] : curO.filter((x) => x !== gid);
    if (next.length !== cur.length) setPref('foldActs', next);
    if (nextO.length !== curO.length) setPref('openActs', nextO);
  }; });
  // 묶음으로 가기: 접혀 있으면 펼치고 그 묶음 머리로 굴린다
  document.querySelectorAll('[data-act-jump]').forEach((b) => b.onclick = () => {
    const g = document.getElementById(`ag-${b.dataset.actJump}`);
    if (!g) return;
    if (g.tagName === 'DETAILS' && !g.open) g.open = true;
    g.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  // 할 일 찾기: 다시 그리지 않고 카드만 숨긴다. 찾는 동안은 묶음을 다 펼치고 '자주 하는 일'은 감춘다.
  const q = document.getElementById('act-q');
  if (q) q.oninput = () => {
    ui.actQ = q.value;
    const t = q.value.trim().toLowerCase();
    let shown = 0;
    document.querySelectorAll('.acts .act-group').forEach((g) => {
      if (g.id === 'ag-usual') { g.hidden = !!t; return; }
      let any = 0;
      g.querySelectorAll('.act').forEach((b) => { const hit = !t || b.textContent.toLowerCase().includes(t); b.hidden = !hit; if (hit) any++; });
      g.hidden = !!t && !any;
      if (g.tagName === 'DETAILS') {
        if (t && any && !g.open) { g.dataset.auto = '1'; g.dataset.searchOpened = '1'; g.open = true; }
        else if (!t && g.dataset.searchOpened) { delete g.dataset.searchOpened; g.dataset.auto = '1'; g.open = false; }
      }
      shown += any;
    });
    const nav = document.querySelector('.act-jump');
    if (nav) nav.hidden = !!t;
    const n = document.getElementById('act-q-n');
    if (n) { n.hidden = !t; n.textContent = shown ? `${shown}가지` : '맞는 일이 없다'; }
  };
  if (q && q.value) q.oninput();
  // 묶음 다 접기/펼치기: 접으면 묶음 이름만 남아 한눈에 고른다. 고른 일이 든 묶음은 그래도 펼친다.
  const fold = document.getElementById('act-fold');
  if (fold) fold.onclick = () => {
    const ids = [...document.querySelectorAll('.acts details.act-group[data-ag]')].map((d) => d.dataset.ag).filter((x) => x !== 'dark');
    setPref('foldActs', fold.dataset.fold === '1' ? ids : []);
    setPref('openActs', fold.dataset.fold === '1' ? [] : ids);
    rerender();
  };
  const cmp = document.getElementById('act-compact');
  if (cmp) cmp.onclick = () => { setPref('actCompact', !prefs().actCompact); rerender(); };
  bindTpl(game, ui, rerender);
  const fill = document.getElementById('fill');
  if (fill) fill.onclick = () => {
    const src = ui.plan[ui.active];
    ui.plan = ui.plan.map(() => ({ ...src }));
    ui.tplNote = null;
    rerender();
  };
}
