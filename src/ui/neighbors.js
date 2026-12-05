// 58단계 이웃 근황 화면. 읽기만 한다.
// 이웃의 삶 기록(p.history {y,m,text})에서 최근 바뀜을 골라 보여 준다. 도우미2·3·4가 기록을 더 쌓으면 그대로 늘어난다.
// renderNeighborNews: 사람 화면 '이웃 근황' (아는 이웃의 최근 한 해 바뀜, 사람마다 한 줄)
// renderTownNow: 사람 화면 '요즘 마을' (지금 사는 고장에 두 해 사이 새로 온 사람·떠난 사람·세상 떠난 사람·새 가게·닫은 가게)
// 도우미4 hireInfo(내 일꾼·제자·주인·맞수·옛 일꾼·마을 큰손)는 근황 줄 꼬리표와 '내 사람들' 한 줄로.
// 에른 마을이면 도우미3 townInfo(사람 수·형편·까닭·집·가게·최근 드나듦)를 머리에 얹는다. townLine은 소식(g.news)에 이미 들어가서 이번 달 화면엔 다시 안 띄운다.
// renderNeighborNow: 이번 달 화면 이웃 소식 한 줄 (한 번 보인 소식은 다시 안 보임, prefs.nbSeen)
import { knownPeople, fullName } from '../game.js';
import { L } from '../adventure/core.js';
import { PLACES } from '../places.js';
import { portrait } from '../art/portrait.js';
import { prefs, setPref } from './settings.js';
import { lifeId } from './saves.js';
import { esc } from './util.js';
import { hireInfo } from '../hire/index.js';
import { townInfo } from '../townflow/index.js';

const safe = (fn, d = null) => { try { return fn() ?? d; } catch (e) { console.error(e); return d; } };
const mk = (y, m) => y * 12 + (m ?? 1);
const nowOf = (g) => mk(g.date.year, g.date.month);
const lifeKey = (g) => (g.uid ? lifeId(g) : `${g.player?.id}|${g.player?.familyId ?? ''}|${g.mode}`);

// 바뀜의 갈래: 기록 글로 가른다 (앞의 것이 먼저)
const KINDS = [
  ['dead', '세상을 떠남', /세상을 떠났|화형|숨을 거두|돌아오지 않았다/],
  ['jail', '옥살이', /감옥|옥에 갇|붙잡혀|풀려났|유배/],
  ['back', '돌아옴', /돌아왔|돌아와|다시 왔/],
  ['left', '떠남', /떠났|떠나갔|이사 갔|집을 나갔/],
  ['came', '이사 옴', /이사 왔|이사를 왔|마을로 왔|자리를 잡았|흘러들/],
  ['widow', '사별', /배우자.{0,8}잃|홀로 되|사별/],
  ['wed', '혼인', /혼인|결혼|부부가|짝을 맺|재혼/],
  ['kid', '아이', /아이를 낳|아이가 태어|딸을 낳|아들을 낳|첫아이|(아들|딸) \S+(이|가) 태어/],
  ['rich', '넉넉해짐', /넉넉한 집|손꼽히게 넉넉|큰손/],
  ['job', '일', /일터|로서 이름|로 이름을|일을|길을 걷|견습|장인|명장|날품|품꾼|일꾼|하인|도제|승급|자리를 얻|그만두/],
  ['shop', '가게', /가게|상단|공방|주점|좌판|문을 닫|문을 열/],
];
// 도우미2 p.turns[{y,m,kind,text}]의 갈래 → [화면 갈래, 꼬리표]
const TURN = {
  craft_up: ['job', '장인이 됨'], apprentice: ['job', '견습'], switch: ['job', '일을 바꿈'], hand_down: ['job', '일 물려줌'],
  open_shop: ['shop', '가게를 엶'], shop_fail: ['shop', '가게를 닫음'], shop_boom: ['shop', '장사 잘됨'],
  big_loss: ['loss', '큰 손해'], debt: ['loss', '빚'], debt_clear: ['good', '빚을 갚음'], windfall: ['good', '뜻밖의 돈'],
  quarrel: ['feud', '다툼'], reconcile: ['good', '화해'], remarry: ['wed', '재혼'],
  leave: ['left', '떠남'], back_rich: ['back', '벌어서 돌아옴'], back_poor: ['back', '빈손으로 돌아옴'], give_away: ['good', '나눠 줌'],
};
/** 한 사람의 기록: history에 turns 갈래를 붙인다 (turns에만 있는 것도 넣음) */
function lines(p) {
  const hs = (p.history ?? []).map((h) => ({ ...h }));
  for (const t of p.turns ?? []) {
    if (!TURN[t.kind]) continue;
    const hit = hs.find((h) => h.y === t.y && (h.m ?? 1) === (t.m ?? 1) && h.text === t.text) ?? hs.find((h) => h.y === t.y && (h.m ?? 1) === (t.m ?? 1) && !h.turn);
    if (hit) hit.turn = t.kind; else hs.push({ y: t.y, m: t.m, text: t.text, turn: t.kind });
  }
  return hs.sort((a, b) => mk(a.y, a.m) - mk(b.y, b.m));
}
const kindOfLine = (h) => (h.turn ? TURN[h.turn] : kindOf(h.text));
const kindOf = (t) => KINDS.find(([, , re]) => re.test(t)) ?? ['etc', '근황', null];
const SKIP = /^태어났다\.?$|어릴 적 젖이름|고아원에서 자랐다/;

function isMine(g, p) { return g.player.familyIds?.includes(p.id) || p.id === g.player.spouseId; }

/** 아는 이웃의 최근 바뀜 (사람마다 가장 최근 한 줄) */
export function neighborChanges(g, months = 12, opt = {}) {
  const now = nowOf(g), out = [];
  for (const p of knownPeople(g)) {
    if (!opt.family && isMine(g, p)) continue;
    const hs = lines(p);
    for (let i = hs.length - 1; i >= 0; i--) {
      const h = hs[i];
      const t = mk(h.y, h.m);
      if (now - t > months) break;
      if (!h.text || SKIP.test(h.text)) continue;
      const [kind, word] = kindOfLine(h);
      out.push({ p, h, t, kind, word, key: `${p.id}:${t}:${h.text.length}` });
      break;
    }
  }
  return out.sort((a, b) => b.t - a.t || Math.abs(b.p.affection ?? 0) - Math.abs(a.p.affection ?? 0));
}

const ago = (g, t) => { const d = nowOf(g) - t; return d <= 0 ? '이번 달' : d === 1 ? '지난달' : d < 12 ? `${d}달 전` : '한 해 전'; };

/** 나와 엮인 사이: id → 꼬리표 (hireInfo) */
export function relMap(g) {
  const h = safe(() => hireInfo(g));
  const m = new Map();
  if (!h) return { m, h: null };
  for (const x of h.former ?? []) m.set(x.id, x.rival ? '맞수' : '옛 일꾼');
  if (h.big) m.set(h.big.id, '마을 큰손');
  for (const x of h.rivals ?? []) m.set(x.id, '맞수');
  for (const x of h.apprentices ?? []) m.set(x.id, '내 제자');
  for (const x of h.crew ?? []) m.set(x.id, `내 ${x.role || '일꾼'}`);
  if (h.boss) m.set(h.boss.id, '내 주인');
  return { m, h };
}

function hireLine(h) {
  if (!h) return '';
  const who = (x) => `<span class="nb-who" data-ws-person="${x.id}" role="button" tabindex="0">${esc(x.name)}</span>`;
  const bits = [];
  if (h.boss) bits.push(`주인 ${who(h.boss)}`);
  if (h.crew?.length) bits.push(`일꾼 ${h.crew.slice(0, 3).map(who).join(', ')}${h.crew.length > 3 ? ` 외 ${h.crew.length - 3}명` : ''}${h.wages ? ` <small>(달마다 은화 ${h.wages}닢)</small>` : ''}`);
  if (h.apprentices?.length) bits.push(`제자 ${h.apprentices.slice(0, 2).map(who).join(', ')}`);
  if (h.rivals?.length) bits.push(`맞수 ${h.rivals.slice(0, 2).map(who).join(', ')}`);
  if (h.big && !h.rivals?.some((r) => r.id === h.big.id) && h.boss?.id !== h.big.id) bits.push(`마을&nbsp;큰손 ${who(h.big)}${h.big.job ? ` <small>(${esc(h.big.job)})</small>` : ''}`);
  return bits.length ? `<p class="nb-hire note"><b>내 사람들</b> ${bits.join(' · ')}</p>` : '';
}

export function renderNeighborNews(game) {
  const list = safe(() => neighborChanges(game, 12), []) ?? [];
  const { m: rel, h } = safe(() => relMap(game), { m: new Map(), h: null }) ?? { m: new Map(), h: null };
  const hl = hireLine(h);
  if (!list.length && !hl) return '';
  const row = (x) => `<li class="nb-row k-${x.kind}"><button class="kn-face" data-person="${x.p.id}" aria-label="${esc(x.p.name)}의 기록">${portrait(game, x.p, { size: 36 })}</button>
    <span class="nb-txt"><span class="nb-top"><strong>${esc(fullName(x.p))}</strong><i class="nb-kind">${esc(x.word)}</i>${rel.get(x.p.id) ? `<i class="nb-rel">${esc(rel.get(x.p.id))}</i>` : ''}<time>${esc(ago(game, x.t))}</time></span><span class="nb-line">${esc(x.h.text)}</span></span></li>`;
  const N = 5;
  return `<section class="card nb-news">
    <h2>이웃 근황 <small>아는 사람의 지난 한 해</small></h2>
    ${hl}
    ${list.length ? `<ul class="nb-list">${list.slice(0, N).map(row).join('')}</ul>` : ''}
    ${list.length > N ? `<details class="pl-more"><summary>그 밖의 근황 ${list.length - N}가지</summary><ul class="nb-list">${list.slice(N).map(row).join('')}</ul></details>` : ''}
  </section>`;
}

/** 지금 고장의 두 해 사이 드나듦 (아는 사람이 아니어도) */
export function townChanges(g, months = 24) {
  const pl = L(g).place, now = nowOf(g);
  const came = [], left = [], dead = [], open = [], shut = [];
  for (const p of g.people) {
    if (p.isPlayer) continue;
    const at = (p.place ?? 'ern') === pl;
    if (!at) continue;
    for (const h of lines(p)) {
      const t = mk(h.y, h.m);
      if (now - t > months || !h.text) continue;
      if (h.turn === 'open_shop') { open.push({ p, text: h.text }); continue; }
      if (h.turn === 'shop_fail') { shut.push({ p, text: h.text }); continue; }
      const k = kindOfLine(h)[0];
      if (k === 'came' || (k === 'back' && (h.turn || /돌아왔|돌아와/.test(h.text)))) came.push(p);
      else if (k === 'left') left.push(p);
      else if (k === 'dead') dead.push(p);
      else if (k === 'shop') (/닫|망해|접었/.test(h.text) ? shut : /열|냈|세웠|차렸/.test(h.text) ? open : []).push({ p, text: h.text });
    }
  }
  const uniq = (a) => [...new Map(a.map((x) => [(x.p ?? x).id, x])).values()];
  return { place: pl, placeName: PLACES[pl]?.name ?? '이 고장', came: uniq(came), left: uniq(left), dead: uniq(dead), open: uniq(open), shut: uniq(shut) };
}

const TREND = { grow: ['사람이 느는 중', 'up'], shrink: ['사람이 주는 중', 'down'], steady: ['사람 수 그대로', ''] };
const LEFT_WHY = { famine: '흉년', plague: '돌림병', crowd: '일자리' };

/** 도우미3 townInfo: 에른 마을에서만 */
function townHead(g, pl) {
  if (pl !== 'ern') return null;
  const t = safe(() => townInfo(g));
  if (!t || !t.pop) return null;
  const now = nowOf(g);
  const recentY = (y) => (now - mk(y, 12)) <= 24;
  return {
    pop: t.pop, trend: TREND[t.trend] ?? TREND.steady,
    why: (t.why ?? []).filter((w) => w.word).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 2).map((w) => w.word),
    houses: t.houses,
    shops: (t.shops ?? []).filter((x) => recentY(x.y)), closed: (t.closed ?? []).filter((x) => recentY(x.y)),
    allShops: (t.shops ?? []).length,
  };
}

export function renderTownNow(game) {
  if (L(game).travel) return '';
  const s = safe(() => townChanges(game));
  if (!s) return '';
  const hd = townHead(game, s.place);
  const names = (a, n = 4) => `${a.slice(0, n).map((p) => esc(p.name)).join(', ')}${a.length > n ? ` 외 ${a.length - n}명` : ''}`;
  const rows = [];
  if (s.came.length) rows.push(['새로 온 사람', `${s.came.length}명`, names(s.came), 'up']);
  if (s.left.length) {
    const ws = [...new Set(s.left.map((p) => LEFT_WHY[p.leftWhy]).filter(Boolean))];
    rows.push(['떠난 사람', `${s.left.length}명`, `${names(s.left)}${ws.length ? ` <small>(${esc(ws.join('·'))} 탓)</small>` : ''}`, '']);
  }
  if (s.dead.length) rows.push(['세상을 떠난 사람', `${s.dead.length}명`, names(s.dead), 'down']);
  const open = [...(hd ? [] : s.open.map((x) => esc(x.p.name))), ...(hd?.shops ?? []).map((x) => `${esc(x.name)}${x.owner ? ` <small>(${esc(x.owner.split(' ')[0])})</small>` : ''}`)];
  const shut = [...(hd ? [] : s.shut.map((x) => esc(x.p.name))), ...(hd?.closed ?? []).map((x) => esc(x.name))];
  if (open.length) rows.push(['새 가게', `${open.length}곳`, open.slice(0, 3).join(', '), 'up']);
  if (shut.length) rows.push(['닫은 가게', `${shut.length}곳`, shut.slice(0, 3).join(', '), 'down']);
  if (!rows.length && !hd) return '';
  const head = hd ? `<div class="sm-chips tn-head"><span class="sm-chip ${hd.trend[1]}"><span>사람</span><b>${hd.pop}명</b></span><span class="sm-chip ${hd.trend[1]}"><b>${esc(hd.trend[0])}</b></span>${hd.houses ? `<span class="sm-chip"><span>사는 집</span><b>${hd.houses.lived}채</b></span>${hd.houses.empty ? `<span class="sm-chip"><span>빈집</span><b>${hd.houses.empty}채</b></span>` : ''}` : ''}${hd.allShops ? `<span class="sm-chip"><span>가게</span><b>${hd.allShops}곳</b></span>` : ''}</div>${hd.why.length ? `<p class="note tn-why">${hd.why.map(esc).join(' · ')}</p>` : ''}` : '';
  return `<section class="card town-now">
    <h2>요즘 마을 <small>${esc(s.placeName)} · 지난 두 해</small></h2>
    ${head}
    ${rows.length ? `<ul class="tn-list">${rows.map(([k, n, who, cls]) => `<li class="${cls}"><span class="lbl">${esc(k)}</span><b>${esc(n)}</b><span class="note">${who}</span></li>`).join('')}</ul>` : ''}
  </section>`;
}

/** 이번 달 화면 이웃 소식 한 줄: 지난 두 달 안의 아는 이웃 바뀜 가운데 아직 안 보인 것 하나 */
export function renderNeighborNow(game) {
  const x = safe(() => {
    const now = nowOf(game), life = lifeKey(game);
    let m = prefs().nbSeen;
    if (!m || m.life !== life) m = { life, seen: [], cur: null };
    if (m.cur && m.cur.mk === now) {
      const hit = neighborChanges(game, 3).find((c) => c.key === m.cur.key);
      return hit ?? null;
    }
    // 같은 일을 두 사람 쪽에서 두 번 말하지 않게(혼인 둘 등): 지난 석 달 보인 사람 이름이 글에 있고 갈래가 같으면 건너뜀
    const recent = (m.recent ?? []).filter((r) => now - r.mk <= 3);
    const twin = (c) => recent.some((r) => r.kind === c.kind && (c.h.text.includes(r.name) || r.text?.includes(c.p.name)));
    const pick = neighborChanges(game, 2).find((c) => !m.seen.includes(c.key) && c.kind !== 'etc' && !twin(c)) ?? null;
    m = { life, seen: pick ? [...m.seen, pick.key].slice(-60) : m.seen, cur: pick ? { mk: now, key: pick.key } : { mk: now, key: null },
      recent: pick ? [...recent, { mk: now, kind: pick.kind, name: pick.p.name, text: pick.h.text }].slice(-6) : recent };
    setPref('nbSeen', m);
    return pick;
  });
  if (!x) return '';
  return `<section class="card nb-now"><p class="note"><b>이웃 소식</b> <span class="nb-who" data-ws-person="${x.p.id}" role="button" tabindex="0">${esc(x.p.name)}</span> · ${esc(x.h.text)}</p></section>`;
}
