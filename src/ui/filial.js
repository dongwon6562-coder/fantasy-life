// 52단계 '늙은 부모를 모시는 세월' 화면(src/filial). 읽기만 한다.
// filialView(s): '사람들' 화면 카드 '부모 모시기' (부모마다 몸·정신·사는 곳·모시는 사람·마지막 부탁, 형제 몫, 내 마음, 놓친 일, 소식, 떠난 부모)
import { filialInfo } from '../filial/index.js';
import { vignetteImage } from '../art/vignette.js';
import { esc } from './util.js';
import { J } from '../narrative/text.js';

const safe = (fn, d = null) => { try { return fn() ?? d; } catch (e) { console.error(e); return d; } };
let G = null;
const art = (variant) => (G ? safe(() => vignetteImage({ plate: 'filial', variant, year: G.date.year, month: G.date.month }), '') : '');
const list = (x) => (Array.isArray(x) ? x : []);
const num = (v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
const bar = (v, cls = '') => `<span class="wd-bar ${cls}"><i style="width:${num(v)}%"></i></span>`;
// 몸과 정신은 글로 온다: 나쁠수록 붉게
const BODY = { '정정함': 'up', '기력이 줆': 'plain', '쇠약': 'warn', '병석': 'down' };
const MIND = { '또렷': 'up', '깜빡깜빡': 'plain', '흐려짐': 'warn', '나를 못 알아봄': 'down' };
const tag = (t, map) => (t ? `<span class="fi-tag ${map[t] ?? 'plain'}">${esc(t)}</span>` : '');

// '삯을 받는 사람과'처럼 조사가 붙어 오면 그대로
const lives = (w) => (!w ? '' : w === '혼자' ? '혼자 산다' : /[과와]$/.test(w) ? `${w} 산다` : `${J(w, '과/와')} 산다`);
const when = (n) => (n && n.y ? `${n.y}년${n.m ? ` ${n.m}월` : ''}` : '');

function parentRow(p, sibs) {
  const carer = p.carerId != null ? (sibs.find((x) => x.id === p.carerId)?.name ?? (G?.player?.id === p.carerId ? '나' : '')) : '';
  return `<li class="fi-parent${p.health === '병석' ? ' bad' : ''}">
    <div class="pi-top"><b>${esc(p.name ?? '')}</b><em class="plain">${esc(p.rel ?? '')}${p.age != null ? ` · ${esc(String(p.age))}살` : ''}</em></div>
    <p class="fi-tags">${tag(p.health, BODY)}${tag(p.mind, MIND)}${p.ageless ? '<span class="fi-tag up">늙지 않는 핏줄</span>' : ''}</p>
    <p class="note">${[p.place, lives(p.livesWith), carer ? `모시는 사람 ${carer}` : '', p.far ? '먼 곳' : '', p.lastVisit > 0 ? `${p.lastVisit}달 전 뵈었다` : ''].filter(Boolean).map(esc).join(' · ')}</p>
    ${p.wish ? `<p class="fi-wish">${esc(p.wish)}</p>` : ''}
  </li>`;
}

export function filialView(s) {
  const parents = list(s?.parents), sibs = list(s?.siblings), past = list(s?.past), m = s?.mine ?? {};
  if (!parents.length && !past.length) return '';
  // 그림(vignettePlates28 filial): 병석·흐려진 정신이면 머리맡, 형제 사이가 틀어졌으면 다툼, 아니면 편지
  const worst = parents.some((p) => p.health === '병석' || p.health === '쇠약' || p.mind === '흐려짐' || p.mind === '나를 못 알아봄') ? 'bedside' : sibs.some((x) => x.grudge) ? 'quarrel' : 'letter';
  const src = art(worst);
  const shares = [{ name: '나', share: m.share, stance: m.stance, me: true }, ...sibs.map((x) => ({ ...x, name: x.call ? `${x.name}(${x.call})` : x.name }))].filter((x) => x.share != null || x.stance);
  const grudges = sibs.filter((x) => x.grudge);
  return `<section class="card fi-card">
    <h2>부모 모시기 ${parents.length ? `<small>${parents.length}분</small>` : ''}</h2>
    ${src ? `<img class="blk-art" src="${src}" alt="부모 모시기">` : ''}
    ${s.line && !parents.length ? `<p class="note">${esc(s.line)}</p>` : ''}
    ${parents.length ? `<ul class="pi-crews fi-parents">${parents.map((p) => parentRow(p, sibs)).join('')}</ul>` : ''}
    ${shares.length > 1 || sibs.length ? `<p class="ac-h">짐을 나눠 진 몫</p>${shares.map((x) => `<div class="wd-row kn-row fi-share${x.me ? ' me' : ''}"><span>${esc(x.name ?? '')}${x.stance ? ` · ${esc(x.stance)}` : ''}${x.lastVisit != null && !x.me ? ` · ${esc(String(x.lastVisit))}달 전 다녀감` : ''}</span>${bar(x.share, x.me ? 'mana' : 'kin')}</div>`).join('')}${m.burden ? `<p class="note">내가 모신 지 ${esc(String(m.burden))}년</p>` : ''}${grudges.length ? `<p class="note">${grudges.map((x) => `<b class="warn">${esc(x.name ?? '')}</b> ${esc(x.grudge)}`).join(' · ')}</p>` : ''}` : ''}
    ${m.filial != null || m.guilt != null || m.resent != null ? `<p class="ac-h">내 마음</p>
      ${m.filial != null ? `<div class="wd-row kn-row"><span>효심</span>${bar(m.filial, 'kin')}</div>` : ''}
      ${m.guilt != null && num(m.guilt) > 0 ? `<div class="wd-row kn-row"><span>죄책감${m.guiltWord ? ` · ${esc(m.guiltWord)}` : ''}</span>${bar(m.guilt, num(m.guilt) >= 50 ? 'warn' : '')}</div>` : ''}
      ${m.resent != null && num(m.resent) > 0 ? `<div class="wd-row kn-row"><span>원망</span>${bar(m.resent, num(m.resent) >= 50 ? 'warn' : '')}</div>` : ''}` : ''}
    ${list(m.missed).length ? `<details class="pl-more"><summary>모시느라 놓친 것 ${m.missed.length}가지</summary><ul class="pl-news">${m.missed.map((t) => `<li><span>${esc(t)}</span></li>`).join('')}</ul></details>` : ''}
    ${list(s.news).length ? `<details class="pl-more"><summary>부모 소식 ${s.news.length}가지</summary><ul class="pl-news">${s.news.slice().reverse().map((t) => `<li>${when(t) ? `<time>${when(t)}</time>` : ''}<span>${esc(typeof t === 'string' ? t : t?.text ?? '')}</span></li>`).join('')}</ul></details>` : ''}
    ${past.length ? `<details class="pl-more"><summary>떠나신 분 ${past.length}</summary><ul class="pl-news">${past.map((p) => `<li><time>${esc(String(p.year ?? ''))}년</time><span>${esc(`${p.name ?? ''}${p.age ? `(${p.age}살)` : ''}${p.line ? ` · ${p.line}` : ''}`)}</span></li>`).join('')}</ul></details>` : ''}
  </section>`;
}

const withG = (g, fn) => { G = g; try { return fn(safe(() => filialInfo(g))); } finally { G = null; } };
export const renderFilial = (game) => withG(game, filialView);
