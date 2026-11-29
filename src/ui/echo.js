// 53단계: 돌아온 일(src/echo)을 화면에 분명하게. 읽기만 한다.
// echoTag(e): 사건 창 머리 "그때 그 일" 꼬리표 (pendingEvent.echo)
// renderEchoBlock(game): '나' 화면 덩이 '남긴 빚과 돌아온 일'
import { echoInfo } from '../echo/index.js';
import { esc } from './util.js';

const safe = (fn, d = null) => { try { return fn() ?? d; } catch (e) { console.error(e); return d; } };
const list = (x) => (Array.isArray(x) ? x : []);
const when = (n) => (n?.y ? `${n.y}년${n.m ? ` ${n.m}월` : ''}` : '');

export function echoTag(e) {
  const x = e?.echo;
  if (!x || !x.what) return '';
  const ago = x.ago ? `${x.ago}해 전` : '';
  return `<div class="ev-echo ${x.kind === 'reckon' ? 'reckon' : 'repay'}"><span class="echo-tag">그때 그 일${ago ? ` · ${ago}` : ''}</span><p>${esc(x.what)}${x.who ? ` <span class="note">(${esc(x.who)})</span>` : ''}</p></div>`;
}

export function renderEchoBlock(game) {
  const s = safe(() => echoInfo(game));
  const owed = list(s?.owed), back = list(s?.back);
  if (!owed.length && !back.length) return '';
  // what에 이미 '531년 여름, …'처럼 때가 들어 있다. 앞에는 무슨 일인지(type) 꼬리표
  const row = (o) => `<li class="${o.kind === 'bad' || o.kind === 'reckon' ? 'bad' : 'good'}">${o.type ? `<time>${esc(o.type)}</time>` : ''}<span>${esc(o.what ?? '')}${o.who ? ` · ${esc(o.who)}` : ''}${o.inherited ? ' <em class="note">(선대의 일)</em>' : ''}</span></li>`;
  return `<div class="block ec-block">
    <h3>남긴 빚과 돌아온 일 <small>${back.length ? `돌아온 일 ${back.length}` : ''}</small></h3>
    <p class="note">내가 고른 것은 사람과 고장에 남는다. 언젠가 갚으러, 또는 따지러 온다.</p>
    ${owed.length ? `<p class="ac-h">아직 돌아오지 않은 일 ${owed.length}</p><ul class="pl-news ec-list">${owed.slice(-6).reverse().map(row).join('')}</ul>` : ''}
    ${owed.length > 6 ? `<details class="pl-more"><summary>더 오래된 일 ${owed.length - 6}</summary><ul class="pl-news ec-list">${owed.slice(0, -6).reverse().map(row).join('')}</ul></details>` : ''}
    ${back.length ? `<details class="pl-more"${owed.length ? '' : ' open'}><summary>돌아온 일 ${back.length}가지</summary><ul class="pl-news ec-list">${back.map((o) => `<li class="${o.kind === 'reckon' || o.kind === 'bad' ? 'bad' : 'good'}"><time>${when(o)}</time><span>${esc(o.text ?? o.what ?? '')}${o.inherited ? ' <em class="note">(선대의 일)</em>' : ''}</span></li>`).join('')}</ul></details>` : ''}
  </div>`;
}
