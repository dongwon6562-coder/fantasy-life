// 53단계: 어른 삶의 고비 철(src/arc)과 돌아온 일(src/echo)을 화면에 분명하게. 읽기만 한다.
// renderArcBand(game, ui): 이번 달 맨 위 띠 — 고비 철이면 붉은 띠(이름·몇 달째·걸린 것), 끝난 뒤면 끝난 모양, 조용한 철이면 '지난달 그대로·석 달 보내기'
// echoTag(e): 사건 창 머리 "그때 그 일" 꼬리표 (pendingEvent.echo)
// renderEchoBlock(game): '나' 화면 덩이 '남긴 빚과 돌아온 일'
import { arcInfo } from '../arc/index.js';
import { echoInfo } from '../echo/index.js';
import { icon } from '../art/icons.js';
import { esc } from './util.js';

const safe = (fn, d = null) => { try { return fn() ?? d; } catch (e) { console.error(e); return d; } };
const list = (x) => (Array.isArray(x) ? x : []);
const ic = (n, s = 16) => safe(() => icon(n, s), '');
const KIND_IC = { job: 'labor', chance: 'coin', sick: 'flask', move: 'cart', family: 'home', war: 'sword' };
const when = (n) => (n?.y ? `${n.y}년${n.m ? ` ${n.m}월` : ''}` : '');

export function renderArcBand(game, ui) {
  const a = safe(() => arcInfo(game));
  if (!a) return '';
  if (a.phase === 'crisis') {
    const left = a.monthsLeft != null ? ` · 앞으로 ${a.monthsLeft}달 남짓` : '';
    return `<section class="arc-band crisis k-${esc(a.kind ?? '')}" aria-label="삶의 고비">
      <span class="arc-ic" aria-hidden="true">${ic(KIND_IC[a.kind] ?? 'flag', 20)}</span>
      <div class="arc-txt"><span class="arc-eye">삶의 고비 · ${a.monthsIn ?? 0}달째${left}</span><b>${esc(a.name ?? '')}</b>
        ${a.line ? `<p>${esc(a.line)}</p>` : ''}
        ${list(a.stakes).length ? `<ul class="arc-stakes">${a.stakes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>
    </section>`;
  }
  if (a.phase === 'after') {
    return `<section class="arc-band after" aria-label="지나간 고비">
      <span class="arc-ic" aria-hidden="true">${ic('sun', 20)}</span>
      <div class="arc-txt"><span class="arc-eye">고비가 지나갔다</span><b>${esc(a.name ?? '')}</b>${a.line ? `<p>${esc(a.line)}</p>` : ''}</div>
    </section>`;
  }
  if (a.quietSuggest) {
    const last = ui?.lastPlan?.length;
    return `<section class="arc-band calm" aria-label="조용한 철">
      <span class="arc-ic" aria-hidden="true">${ic('hourglass', 18)}</span>
      <div class="arc-txt"><span class="arc-eye">조용한 철</span>${a.line ? `<p>${esc(a.line)}</p>` : '<p>별일 없는 날들이 이어진다.</p>'}
        <div class="arc-go">${last ? '<button class="ghost sm" id="arc-last">지난달 그대로</button>' : ''}<button class="ghost sm" id="arc-skip3">석 달 보내기</button></div></div>
    </section>`;
  }
  return '';
}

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
