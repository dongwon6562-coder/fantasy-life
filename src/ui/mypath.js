// 61단계 내 길 화면 (힘을 키우는 길). 읽기만 한다.
// pathInfo(g): 지금 걷는 길(마법·검·모험가)마다 { id, name, level, next, bars[], learn, block }
//   level: 지금 높이(서클·검 등급·길드 등급), next: 다음 문턱 이름, bars: [{ k, have, need }]
//   learn: 배울 곳 한 줄(여기서 되는 일, 아니면 가까운 고장), block: 막힌 까닭 한 줄(없으면 null)
// renderMyPath(game): '나' 화면 맨 위 '내 길' 덩이. renderPathNow(game): 이번 달 한 줄(막혔을 때, 같은 까닭은 한 해에 한 번)
// 다른 갈래가 더할 자리: PATH_HOOKS.push((g, path) => ({ learn?, block?, extra?: [줄] }))  (도우미2·3·4 정보 함수)
import { ACTIONS } from '../actions.js';
import { circleOf, playerAge, CIRCLE_MANA, CIRCLE_SKILL } from '../game.js';
import { magicPathInfo } from '../magic/path.js';
import { pathfolkInfo, pathfolkLine } from '../pathfolk/index.js';
import { swordwayInfo } from '../swordway/index.js';
import { L } from '../adventure/core.js';
import { PLACES, travelMonths } from '../places.js';
import { living } from '../npc.js';
import { TEACH, RANKS, RANK_NEED, schoolOf, rankOf, schoolName, mastersHere } from '../duel/schools.js';
import { FACTIONS, fac } from '../factions.js';
import { playerPower } from '../adventure/combat.js';
import { prefs, setPref } from './settings.js';
import { esc } from './util.js';
import { J } from '../narrative/text.js';

const safe = (fn, d = null) => { try { return fn() ?? d; } catch (e) { console.error(e); return d; } };
const mi = (g) => g.date.year * 12 + g.date.month;
export const PATH_HOOKS = [];
// 61단계 도우미3: 스승 찾기·마탑 입문·헌책 마법서 (src/magic/path.js). 여기서 되는 일을 배울 곳에 더하고, 배울 곳이 생겼으면 '혼자로는 더디다'를 뗀다
const MP_ACTS = ['magic_teacher', 'magic_towerwork', 'magic_tower', 'magic_book', 'magic_bookshop', 'magic_seek'];
PATH_HOOKS.push((g, path) => {
  if (path.id !== 'magic' || !g.player.manaAwakened) return null;
  const mine = MP_ACTS.filter((id) => can(g, id)).map(actName);
  const info = magicPathInfo(g), out = {};
  if (mine.length) out.learn = path.learn?.startsWith('여기서: ') ? `${path.learn}, ${mine.slice(0, 2).join(', ')}` : `여기서: ${mine.slice(0, 3).join(', ')}`;
  if (info.where && path.block?.includes(' · 스승 없이')) out.block = path.block.replace(' · 스승 없이 혼자로는 더디다', '');
  if (info.press >= 1.3 && path.block) out.extra = ['넘치는 마력이 배움을 조금 밀어 준다'];
  return out;
});

// 61단계 도우미4: 검과 모험가의 길 (src/swordway/). 어디서든 배울 곳(마을 퇴역병·도시 도장)과 길드 연락소
PATH_HOOKS.push((g, path) => {
  if (path.id !== 'sword' && path.id !== 'guild') return null;
  const info = swordwayInfo(g), out = {};
  if (path.id === 'sword') {
    const t = info.teacher;
    const acts = ['sword_veteran', 'sword_hall', 'sword_hall_travel'].filter((id) => can(g, id)).map(actName);
    if (t && acts.length) {
      const rest = path.learn?.startsWith('여기서: ') ? path.learn.slice(5).split(' · ')[0].split(', ').filter((x) => !acts.includes(x)) : [];
      const last = String(t.who ?? '').split(' ').pop(), who = last && t.name.startsWith(last) ? t.who.slice(0, -last.length).trim() : t.who;
      out.learn = `여기서: ${[...acts, ...rest].slice(0, 3).join(', ')} · ${who ? `${who} ` : ''}${t.name}`;
    }
    // 배울 사람이 있으면 '혼자 휘둘러서는 멈춘다'가 아니다
    if (t && path.block?.includes('유파나 스승이') && (can(g, 'sword_veteran') || can(g, 'sword_hall'))) out.block = null;
    if (t?.capped && !path.block) out.block = t.kind === 'vet' ? `${t.who}에게 배울 것은 다 배웠다 (검술 ${t.cap}까지) · 도시 도장에 가야 더 오른다` : `${J(t.who, '이/가')} 끌어올릴 수 있는 데까지 왔다 (검술 ${t.cap})`;
  } else {
    if (!info.guild && can(g, 'guild_post')) out.learn = '여기 길드 연락소에서 등록할 수 있다';
    else if (info.guild?.post) {
      const acts = ['guild_errand', 'guild_review', 'guild_drill'].filter((id) => can(g, id)).map(actName);
      if (acts.length) out.learn = `여기 연락소: ${acts.slice(0, 2).join(', ')}`;
    }
  }
  return out;
});
// 61단계 도우미2: 길 위의 사람 (src/pathfolk/). 스승·동문·맞수·제자를 한 줄로, 스승 밑에서 배우는 중이면 '스승이 없어 막힘'을 지운다
const PF_PATH = { magic: 'magic', sword: 'sword', guild: 'adventure' };
PATH_HOOKS.push((g, path) => {
  const w = (pathfolkInfo(g).ways ?? []).find((x) => x.path === PF_PATH[path.id]);
  if (!w) return null;
  const bits = [], out = {};
  const m = w.master;
  if (m) {
    if (m.state === '배우는 중') {
      const yrs = Math.max(1, Math.floor((m.months ?? 0) / 12));
      bits.push(`${w.masterWord} ${m.name} 밑에서 ${yrs}해째`);
      // 스승이 있는데 '스승이 없어서' 막혔다고 하지 않는다
      if (path.block?.includes('유파나 스승이')) out.block = null;
      else if (path.block?.includes(' · 스승 없이')) out.block = path.block.replace(' · 스승 없이 혼자로는 더디다', '');
    } else bits.push(`${w.masterWord} ${m.name} (${m.state})`);
  }
  if (w.fellow) bits.push(`${w.fellow.word} ${w.fellow.name}${w.fellow.alive ? '' : ' (세상을 떠남)'}`);
  if (w.rival) bits.push(`맞수 ${w.rival.name} (${!w.rival.alive ? '세상을 떠남' : w.rival.done ? '겨루기 끝남' : w.rival.lead})`);
  if (w.pupils) bits.push(`제자 ${w.pupils}명`);
  if (bits.length) out.extra = [bits.join(' · ')];
  return out;
});

const can = (g, id) => !!safe(() => { const a = ACTIONS.find((x) => x.id === id); return a?.available?.(g) && !a.block?.(g); }, false);
const actName = (id) => ACTIONS.find((a) => a.id === id)?.name ?? id;
const pname = (pl) => PLACES[pl]?.name ?? '먼 고장';
const far = (g, pl) => safe(() => travelMonths(L(g).place, pl), 99) ?? 99;
const nearest = (g, places, n = 2) => [...new Set(places)].filter((p) => PLACES[p] && p !== L(g).place).sort((a, b) => far(g, a) - far(g, b)).slice(0, n);
const placesWord = (g, list) => list.map((p) => `${pname(p)}(${far(g, p)}달 길)`).join(', ');

function magicPath(g) {
  const p = g.player;
  if (!p.manaAwakened) return (p.skills.magic ?? 0) >= 5 ? { id: 'magic', name: '마법', level: '마력이 아직 잠들어 있다', next: null, bars: [], learn: null, block: '마력이 깨어나야 서클에 오를 수 있다' } : null;
  const c = circleOf(g), n = c + 1, skill = Math.round(p.skills.magic ?? 0), mana = Math.round(p.mana ?? 0);
  const out = { id: 'magic', name: '마법', level: c ? `${c}서클` : '서클 없음', next: n < CIRCLE_MANA.length ? `${n}서클` : null, bars: [], learn: null, block: null };
  if (out.next) out.bars = [{ k: '마력', have: mana, need: CIRCLE_MANA[n] }, { k: '솜씨', have: skill, need: CIRCLE_SKILL[n] }];
  const here = ['magic_lesson', 'tower_join', 'tower_duty', 'magic_selfstudy', 'spell_study', 'circle_exam'].filter((id) => can(g, id));
  if (here.length) out.learn = `여기서: ${here.slice(0, 3).map(actName).join(', ')}`;
  else {
    const mages = nearest(g, living(g).filter((q) => q.job === 'hedge_mage' && !q.isPlayer).map((q) => q.place ?? 'ern'));
    const tower = L(g).place !== 'serenia' && PLACES.serenia ? ` · 마탑은 ${placesWord(g, ['serenia'])}${skill < 15 ? ', 솜씨 15부터 받아 준다' : ''}` : '';
    out.learn = (mages.length ? `가르칠 마법사가 있는 곳: ${placesWord(g, mages)}` : '근처에 가르칠 마법사가 없다') + tower;
  }
  if (out.next) {
    const manaOk = mana >= CIRCLE_MANA[n], skillOk = skill >= CIRCLE_SKILL[n];
    // 마력으로는 몇 서클까지 닿았나
    let byMana = 0; for (let i = 1; i < CIRCLE_MANA.length; i++) if (mana >= CIRCLE_MANA[i]) byMana = i;
    if (manaOk && !skillOk) out.block = `마력은 ${byMana}서클 문턱까지 찼는데 마법 솜씨가 따라오지 못한다 (솜씨 ${skill}/${CIRCLE_SKILL[n]})${here.some((id) => id === 'magic_lesson' || id === 'tower_duty') ? '' : ' · 스승 없이 혼자로는 더디다'}`;
    else if (!manaOk && skillOk) out.block = `솜씨는 됐는데 마력이 모자란다 (마력 ${mana}/${CIRCLE_MANA[n]}) · 명상으로 채운다`;
  }
  return out;
}

function swordPath(g) {
  const p = g.player, skill = Math.round(p.skills.sword ?? 0), sc = schoolOf(g), rk = rankOf(g);
  if (skill < 5 && !sc) return null;
  const out = { id: 'sword', name: '검', level: sc && rk >= 0 ? `${schoolName(g)} ${RANKS[rk]}` : `검술 ${skill}`, next: null, bars: [], learn: null, block: null };
  if (sc && rk >= 0 && rk + 1 < RANKS.length) { out.next = RANKS[rk + 1]; out.bars = [{ k: '검술', have: skill, need: RANK_NEED[rk + 1] }]; }
  else if (!sc) { out.next = '유파 입문'; out.bars = [{ k: '검술', have: skill, need: Math.max(skill, 25) }]; }
  // 61단계 도우미4: 마을 퇴역병·도시 도장·혼자 형 수련(src/swordway/)도 배울 곳이다
  const here = ['sword_school_join', 'sword_school_train', 'sword_rank_test', 'sword_hall', 'sword_veteran', 'sword_father', 'sword_hall_travel', 'sword_drill', 'sword_spar', 'sword_guard'].filter((id) => can(g, id));
  const masters = safe(() => mastersHere(g), []) ?? [];
  if (here.length) out.learn = `여기서: ${here.slice(0, 3).map(actName).join(', ')}${masters.length ? ` · 스승 ${masters.slice(0, 2).map((m) => m.name).join(', ')}` : ''}`;
  else {
    const spots = nearest(g, Object.values(TEACH).flat().map((t) => t.place));
    out.learn = spots.length ? `검을 가르치는 곳: ${placesWord(g, spots)}` : '근처에 검을 가르칠 사람이 없다';
  }
  if (!here.some((id) => !['sword_spar', 'sword_guard', 'sword_drill'].includes(id)) && skill >= 25 && !sc) out.block = '혼자 휘두르는 것으로는 검술이 30 언저리에서 멈춘다 · 유파나 스승이 있어야 한다';
  else if (sc && rk >= 0 && rk + 1 < RANKS.length && skill >= RANK_NEED[rk + 1] && !can(g, 'sword_rank_test')) out.block = `${RANKS[rk + 1]} 시험을 볼 만큼 됐다 · 유파 도장이 있는 고장에서 본다`;
  return out;
}

function guildPath(g) {
  const f = fac(g, 'guild'), F = FACTIONS.guild;
  const seats = Object.keys(F.seats);
  if (!f?.member) {
    if (playerAge(g) < 15 || ((g.player.skills.sword ?? 0) < 15 && !(L(g).fac?.adventurer))) return null;
    const hereSeat = seats.includes(L(g).place);
    return { id: 'guild', name: '모험가', level: '길드에 들지 않음', next: 'F급 등록', bars: [], learn: hereSeat ? '여기 길드 지부에서 등록할 수 있다 (은화 2닢)' : can(g, 'guild_post') ? '여기 길드 연락소에서 등록할 수 있다 (은화 2닢)' : `길드 지부: ${placesWord(g, nearest(g, seats))}`, block: null };
  }
  const n = f.rank + 1, pow = Math.round(safe(() => playerPower(g), 0) ?? 0);
  const out = { id: 'guild', name: '모험가', level: `${F.ranks[f.rank]}급`, next: n < F.ranks.length ? `${F.ranks[n]}급` : null, bars: [], learn: null, block: null };
  if (out.next) out.bars = [{ k: '공적', have: Math.round(f.merit ?? 0), need: F.merit[n] }, { k: '실력', have: pow, need: F.power[n] }];
  out.learn = seats.includes(L(g).place) ? '여기 길드 지부에서 의뢰와 등급 심사' : can(g, 'guild_errand') ? '여기 길드 연락소에서 작은 의뢰와 등급 심사' : `길드 지부: ${placesWord(g, nearest(g, seats))}`;
  if (out.next && (f.merit ?? 0) >= F.merit[n] && pow < F.power[n]) out.block = `공적은 찼는데 실력이 모자라 심사에서 밀린다 (실력 ${pow}/${F.power[n]})`;
  return out;
}

export function pathInfo(g) {
  const out = [magicPath, swordPath, guildPath].map((f) => safe(() => f(g))).filter(Boolean);
  for (const x of out) for (const fn of PATH_HOOKS) {
    const h = safe(() => fn(g, x));
    if (!h) continue;
    if (h.learn) x.learn = h.learn;
    if (h.block !== undefined) x.block = h.block;
    if (h.extra) x.extra = [...(x.extra ?? []), ...h.extra];
  }
  return out;
}

const meter = (v) => `<span class="ws-bar"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></span>`;

/** '나' 화면 덩이 */
export function renderMyPath(game) {
  const list = safe(() => pathInfo(game), []) ?? [];
  if (!list.length) return '';
  const one = (x) => `<div class="mp-path">
      <div class="mp-head"><b>${esc(x.name)}</b><span class="chip">${esc(x.level)}</span>${x.next ? `<small>다음: ${esc(x.next)}</small>` : '<small>끝까지 올랐다</small>'}</div>
      ${x.bars.map((b) => `<div class="ws-stat"><span>${esc(b.k)}</span>${meter((b.have / Math.max(1, b.need)) * 100)}<span class="v">${b.have}/${b.need}</span></div>`).join('')}
      ${x.block ? `<p class="note mp-block"><b class="warn">막힘</b> ${esc(x.block)}</p>` : ''}
      ${x.learn ? `<p class="note mp-learn">${esc(x.learn)}</p>` : ''}
      ${(x.extra ?? []).map((t) => `<p class="note">${esc(t)}</p>`).join('')}
    </div>`;
  return `<div class="block my-path"><h3>내 길</h3>${list.map(one).join('')}</div>`;
}

/** 이번 달 한 줄: 막힌 길이 있으면 (같은 까닭은 한 해에 한 번만) */
export function renderPathNow(game) {
  if (L(game).travel) return '';
  const x = safe(() => {
    const list = pathInfo(game).filter((p) => p.block);
    if (!list.length) return null;
    const now = mi(game);
    const seen = prefs().pathSeen && typeof prefs().pathSeen === 'object' ? prefs().pathSeen : {};
    const pick = list.find((p) => { const k = `${p.id}:${p.block.replace(/\d+/g, '#')}`; return seen[k] == null || seen[k] === now || now - seen[k] >= 12; });
    if (!pick) return null;
    const k = `${pick.id}:${pick.block.replace(/\d+/g, '#')}`;
    if (seen[k] !== now) setPref('pathSeen', { ...Object.fromEntries(Object.entries(seen).slice(-30)), [k]: now });
    return pick;
  });
  if (!x) return renderFolkNow(game);
  return `<section class="card mp-now"><p class="note"><b>${esc(x.name)}의 길</b> ${esc(x.block)}${x.learn ? ` · ${esc(x.learn)}` : ''}</p></section>`;
}

/** 막힘이 없을 때: 스승·맞수 한 줄 (같은 꼴은 한 해에 한 번) */
function renderFolkNow(game) {
  const t = safe(() => {
    const line = pathfolkLine(game);
    if (!line) return null;
    const now = mi(game), k = `folk:${line.replace(/\d+/g, '#')}`;
    const seen = prefs().pathSeen && typeof prefs().pathSeen === 'object' ? prefs().pathSeen : {};
    if (seen[k] != null && seen[k] !== now && now - seen[k] < 12) return null;
    if (seen[k] !== now) setPref('pathSeen', { ...Object.fromEntries(Object.entries(seen).slice(-30)), [k]: now });
    return line;
  });
  return t ? `<section class="card mp-now"><p class="note"><b>내 길</b> ${esc(t)}</p></section>` : '';
}
